// Pipeline de análisis por video en el navegador. Carga MediaPipe Pose bajo
// demanda, recorre el video por seeks y devuelve el análisis puro de kinematics.js.
// El archivo elegido nunca sale del dispositivo: se procesa con un elemento de
// video local y no se guarda ni se envía a ningún servidor.
import { analyzeLift, loadPoint, MAX_CLIP_SECONDS } from "./kinematics.js";
import { analyzeDeadlift } from "./deadlift.js";
import { analyzePullup } from "./pullup.js";
import { straightening, straightenFrames, straightPoint } from "./straighten.js";
import { cleanPose } from "./pose-cleanup.js";
import { backProfile } from "./back-curve.js";
import { findPlates, trackPlate, PLATE_FRAME_SIZE } from "./plate-tracker.js";

// Rutas relativas para funcionar también desde la subruta del repositorio.
const VENDOR = "./vendor/mediapipe";
const SAMPLE_HZ = 15;
const VIS_THRESHOLD = 0.4;

// Conexiones del esqueleto dibujadas sobre el video (subconjunto suficiente
// para lectura de postura; índices del modelo de 33 puntos de MediaPipe).
const POSE_PAIRS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27],
  [24, 26], [26, 28], [27, 31], [28, 32], [0, 11], [0, 12],
];

const visible = (p) => p && (p.visibility === undefined || p.visibility >= VIS_THRESHOLD);

// Dibuja esqueleto, articulaciones y rastro de la carga sobre el canvas.
// bar es la posición del disco, si se conoce; si no, se usa la referencia de la pose.
export function drawPoseFrame(ctx, lm, trail = [], kind = "bench", bar = null) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);
  if (trail.length > 1) {
    ctx.strokeStyle = "rgba(223,155,108,0.9)";
    ctx.lineWidth = Math.max(1.5, w / 300);
    ctx.lineJoin = "round";
    ctx.beginPath();
    trail.forEach((p, i) => (i ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h)));
    ctx.stroke();
  }
  if (!lm) return;
  const X = (p) => p.x * w;
  const Y = (p) => p.y * h;
  ctx.strokeStyle = "rgba(134,226,170,0.95)";
  ctx.lineWidth = Math.max(2, w / 180);
  ctx.lineCap = "round";
  for (const [a, b] of POSE_PAIRS) {
    if (!visible(lm[a]) || !visible(lm[b])) continue;
    ctx.beginPath();
    ctx.moveTo(X(lm[a]), Y(lm[a]));
    ctx.lineTo(X(lm[b]), Y(lm[b]));
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(246,247,243,0.95)";
  for (const p of lm) {
    if (!visible(p)) continue;
    ctx.beginPath();
    ctx.arc(X(p), Y(p), Math.max(2.2, w / 220), 0, Math.PI * 2);
    ctx.fill();
  }
  const grip = bar || loadPoint(lm, kind);
  if (grip) {
    ctx.fillStyle = "#df9b6c";
    ctx.beginPath();
    ctx.arc(X(grip), Y(grip), Math.max(3.5, w / 150), 0, Math.PI * 2);
    ctx.fill();
  }
}

let landmarkerPromise = null;
// MediaPipe exige marcas de tiempo siempre crecientes mientras viva el modelo, que se
// reutiliza entre videos. Si cada video empezara en 0, desde el segundo fallaría
// en todos los fotogramas.
let clockMs = 0;

async function ensureLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await import(`${VENDOR}/vision_bundle.mjs`);
      const files = await vision.FilesetResolver.forVisionTasks(`${VENDOR}/wasm`);
      const make = (delegate) =>
        vision.PoseLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: `${VENDOR}/models/pose_landmarker_full.task`, delegate },
          runningMode: "VIDEO",
          numPoses: 1,
        });
      try {
        return await make("GPU");
      } catch {
        return await make("CPU");
      }
    })();
    landmarkerPromise.catch(() => {
      landmarkerPromise = null;
    });
  }
  return landmarkerPromise;
}

// El modelo busca a la persona cerca de donde la vio por última vez. Un fotograma en
// negro le hace olvidar el video anterior; si no, el siguiente empieza desviado.
function forgetLastPose(landmarker) {
  const blank = document.createElement("canvas");
  blank.width = blank.height = 64;
  blank.getContext("2d").fillRect(0, 0, 64, 64);
  clockMs += 1000;
  try {
    landmarker.detectForVideo(blank, clockMs);
  } catch {
    // Si el modelo está dañado, el recorrido del video lo detecta e informa.
  }
}

export async function loadVideoAnalyzer() {
  return ensureLandmarker();
}

// Contorno de la espalda según la silueta del resultado. La máscara ocupa memoria
// gráfica: se libera siempre.
function readBack(result, aspect) {
  const mask = result.segmentationMasks?.[0];
  if (!mask) return null;
  try {
    // De pie no se mide la espalda, y leer la máscara es lo más lento de este paso.
    const lm = result.landmarks?.[0];
    if (!lm) return null;
    const across = Math.abs(lm[11].x + lm[12].x - lm[23].x - lm[24].x) * aspect;
    if (across < Math.abs(lm[23].y + lm[24].y - lm[11].y - lm[12].y) * 0.6) return null;
    return backProfile(
      { data: mask.getAsFloat32Array(), width: mask.width, height: mask.height },
      lm,
    );
  } finally {
    result.segmentationMasks.forEach((m) => m.close());
  }
}

// Buscar un instante esperando datos decodificados: "seeked" puede dispararse antes
// de que el fotograma exista si el video aún no tiene búfer.
function seekTo(video, t) {
  const target = Math.min(t, video.duration - 0.001);
  return (async () => {
    if (video.readyState < 2) {
      await new Promise((resolve) => {
        const ok = () =>
          video.readyState >= 2 ? resolve() : video.addEventListener("canplay", ok, { once: true });
        ok();
        setTimeout(resolve, 4000);
      });
    }
    await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        video.removeEventListener("seeked", done);
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, 1500);
      video.addEventListener("seeked", done);
      video.currentTime = target;
    });
  })();
}

// De la escala con lado mayor = 1 a la de MediaPipe, relativa al ancho y al alto.
const toFrame = (p, aspect) => ({ x: p.x / Math.min(1, aspect), y: p.y / Math.min(1, 1 / aspect) });

// Lee el fotograma actual en gris y reducido, y busca en él el disco de la barra. Los
// puntos se devuelven con el lado mayor del video = 1, la escala de kinematics.js.
function plateReader(video) {
  const k = PLATE_FRAME_SIZE / Math.max(video.videoWidth, video.videoHeight);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * k);
  canvas.height = Math.round(video.videoHeight * k);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const gray = new Float32Array(canvas.width * canvas.height);
  return () => {
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < gray.length; i++)
      gray[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
    return findPlates(gray, canvas.width, canvas.height).map((p) => ({
      x: p.x / PLATE_FRAME_SIZE,
      y: p.y / PLATE_FRAME_SIZE,
      r: p.r / PLATE_FRAME_SIZE,
      score: p.score,
    }));
  };
}

// Recorre el archivo y devuelve los landmarks por fotograma sin interpretarlos:
// { frames: [{ t, lm, world }], trail, video, overlay, release }. world son los
// landmarks 3D en metros (centrados en la cadera) que entrega MediaPipe; sirven
// para medir ángulos sin depender del ángulo de la cámara.
export async function extractPoseFrames(
  file,
  {
    onProgress = () => {},
    onFrame = null,
    shouldCancel = () => false,
    mount = null,
    kind = "bench",
    // Tramo del video que se analiza, en segundos. Sin él, el video completo.
    clip = null,
  } = {},
) {
  const landmarker = await ensureLandmarker();
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.preload = "auto";
  video.setAttribute("playsinline", "");
  const overlay = document.createElement("canvas");

  if (mount) {
    // Visible dentro del contenedor: los navegadores pueden congelar la
    // decodificación de un video sin componer y los seeks repetirían fotograma.
    video.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000";
    overlay.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
    mount(video, overlay);
  } else {
    video.style.cssText =
      "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1";
    document.body.appendChild(video);
  }

  const frames = [];
  const trail = [];

  const release = () => {
    video.removeAttribute("src");
    video.load();
    video.remove();
    overlay.remove();
    URL.revokeObjectURL(url);
  };

  try {
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error("video"));
      video.src = url;
    });
    if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error("duration");
    const from = clip ? Math.max(0, clip.start) : 0;
    const until = clip ? Math.min(video.duration, clip.end) : video.duration;
    if (until - from > MAX_CLIP_SECONDS + 0.5) throw new Error("long");
    overlay.width = video.videoWidth;
    overlay.height = video.videoHeight;
    if (video.readyState < 2) {
      await new Promise((resolve) => {
        video.addEventListener("canplay", resolve, { once: true });
        setTimeout(resolve, 8000);
      });
    }

    const step = 1 / SAMPLE_HZ;
    // La silueta solo se pide en peso muerto: en el resto no se usa y retrasa el análisis.
    await landmarker.setOptions({ outputSegmentationMasks: kind === "hinge" });
    forgetLastPose(landmarker);
    const startMs = clockMs + 1000;
    const readPlates = kind === "hinge" ? plateReader(video) : null;
    let failures = 0;
    let lastError = null;
    for (let t = from; t < until; t += step) {
      if (shouldCancel()) throw new Error("cancel");
      await seekTo(video, t);
      const ts = Math.max(clockMs + 1, startMs + Math.round((t - from) * 1000));
      clockMs = ts;
      let lm = null;
      let world = null;
      let back = null;
      try {
        const res = landmarker.detectForVideo(video, ts);
        lm = res.landmarks && res.landmarks[0] ? res.landmarks[0] : null;
        world = res.worldLandmarks && res.worldLandmarks[0] ? res.worldLandmarks[0] : null;
        back = readBack(res, video.videoWidth / video.videoHeight);
      } catch (err) {
        lm = null;
        world = null;
        back = null;
        failures++;
        lastError = err;
      }
      // Rastro acumulado con la misma regla que el motor.
      const plates = readPlates ? readPlates() : null;
      const point = plates
        ? plates[0]
          ? toFrame(plates[0], video.videoWidth / video.videoHeight)
          : null
        : loadPoint(lm, kind);
      if (point) trail.push(point);
      frames.push({ t, lm, world, ...(plates ? { plates, back } : {}) });
      // El disco definitivo se elige al final, con toda la serie: en vivo solo se
      // dibujan los últimos puntos.
      if (onFrame) onFrame(lm, plates ? trail.slice(-SAMPLE_HZ) : trail.slice(), plates ? point : null);
      frames[frames.length - 1].barCount = trail.length;
      onProgress(Math.min(1, (t - from) / (until - from)));
    }
    // Un fallo del modelo no es lo mismo que no ver a nadie: se informa y se descarta
    // el modelo para que el siguiente intento cargue uno nuevo.
    if (failures > frames.length / 2) {
      console.error("Pulso: falló la detección de pose", lastError);
      landmarkerPromise = null;
      landmarker.close();
      throw new Error("pose");
    }
    return { frames, trail, video, overlay, release };
  } catch (err) {
    release();
    throw err;
  }
}

// Analiza el archivo y devuelve { analysis, replay }. replay permite volver a ver
// el video con el mapeo dibujado mientras la pestaña viva; release() libera el
// blob y el elemento. Si mount se entrega, el video se muestra en ese contenedor
// en lugar de procesarse oculto.
export async function analyzeVideoFile(
  file,
  {
    onProgress = () => {},
    onFrame = null,
    shouldCancel = () => false,
    estaturaCm = null,
    kind = "squat",
    mount = null,
    clip = null,
    // Esquinas de algo rectangular del fondo, para corregir cómo estaba el celular.
    corners = null,
  } = {},
) {
  const { frames: read, video, overlay, release } = await extractPoseFrames(file, {
    onProgress,
    onFrame,
    shouldCancel,
    mount,
    kind,
    clip,
  });
  try {
    const aspect = video.videoWidth / video.videoHeight;
    // El análisis y la repetición del video usan los mismos puntos, ya corregidos.
    const { frames } = cleanPose(read, aspect);
    // Se mide sobre los puntos enderezados y se dibuja sobre el video tal como se grabó.
    const matrix = corners ? straightening(corners, aspect).matrix : null;
    const measured = matrix ? straightenFrames(frames, aspect, matrix) : frames;
    const trail = [];
    for (const f of frames) {
      const point = f.plates ? (f.plates[0] ? toFrame(f.plates[0], aspect) : null) : loadPoint(f.lm, kind);
      if (point) trail.push(point);
      f.barCount = trail.length;
    }
    if (kind !== "hinge") {
      const analysis =
        kind === "pull" ? analyzePullup(measured, { estaturaCm, aspect, leveled: Boolean(matrix) }) : analyzeLift(measured, { estaturaCm, kind, aspect });
      return { analysis, replay: { video, overlay, frames, trail, release } };
    }
    const plates = trackPlate(frames.map((f) => f.plates));
    const straightPlates = matrix ? plates?.map((p) => straightPoint(p, matrix)) : plates;
    const analysis = analyzeDeadlift(measured, straightPlates, { aspect });
    // Con el disco localizado, el video muestra el recorrido real de la barra.
    if (!plates) return { analysis, replay: { video, overlay, frames, trail, release } };
    const barTrail = [];
    frames.forEach((f, i) => {
      const p = plates[i];
      f.bar = p ? toFrame(p, aspect) : null;
      if (f.bar) barTrail.push(f.bar);
      f.barCount = barTrail.length;
    });
    return { analysis, replay: { video, overlay, frames, trail: barTrail, release } };
  } catch (err) {
    release();
    throw err;
  }
}
