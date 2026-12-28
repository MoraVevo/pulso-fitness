// Recorte del video antes de analizarlo: vista previa y tira de fotogramas con un
// tirador en cada extremo. El archivo no se modifica; solo se elige qué tramo leer.
import { clipRange, MIN_CLIP_SECONDS } from "./kinematics.js";
import { mountStraighten } from "./video-straighten.js";

const THUMBS = 8;
const KEY_STEP = 0.1;
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const spoken = (s) => `${s.toFixed(1).replace(".", ",")} segundos`;

const markup = `<div class="trim-preview"><video muted playsinline preload="auto"></video>
  <button type="button" class="trim-play" aria-label="Ver el tramo elegido">${PLAY}</button>
  <output class="trim-time"></output></div>
  <div class="trim-strip"><canvas aria-hidden="true"></canvas><i class="trim-shade left"></i><i class="trim-shade right"></i>
  <div class="trim-window"><button type="button" class="trim-handle start" role="slider" aria-label="Inicio del tramo"></button>
  <button type="button" class="trim-handle end" role="slider" aria-label="Fin del tramo"></button></div><i class="trim-head"></i></div>`;

const event = (target, name) =>
  new Promise((resolve) => {
    target.addEventListener(name, resolve, { once: true });
    setTimeout(resolve, 2500);
  });

// Llena la tira con un video aparte, para no mover la vista previa.
async function drawThumbs(canvas, url, duration, cancelled) {
  const video = document.createElement("video");
  Object.assign(video, { muted: true, playsInline: true, preload: "auto", src: url });
  if (video.readyState < 2) await event(video, "loadeddata");
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(canvas.clientWidth * ratio);
  canvas.height = Math.round(canvas.clientHeight * ratio);
  const ctx = canvas.getContext("2d");
  const w = canvas.width / THUMBS;
  for (let i = 0; i < THUMBS && !cancelled() && video.videoWidth; i++) {
    video.currentTime = ((i + 0.5) / THUMBS) * duration;
    await event(video, "seeked");
    // Rellena la celda recortando lo que sobra, centrado.
    const k = Math.max(w / video.videoWidth, canvas.height / video.videoHeight);
    const [sw, sh] = [w / k, canvas.height / k];
    ctx.drawImage(video, (video.videoWidth - sw) / 2, (video.videoHeight - sh) / 2, sw, sh, i * w, 0, w + 1, canvas.height);
  }
  video.removeAttribute("src");
  video.load();
}

// Monta el recorte en box. onChange recibe { start, end } en segundos y onStraighten, las
// esquinas para enderezar (o null) y si con ellas se puede analizar. Devuelve una
// función que libera el video. Si el navegador no puede mostrarlo, box queda oculto y
// el análisis explicará el motivo.
export function mountVideoTrim(box, file, onChange, onStraighten = () => {}) {
  const url = URL.createObjectURL(file);
  let closed = false;
  let clip = null;
  box.innerHTML = markup;
  const $ = (s) => box.querySelector(s);
  const [video, play, time, strip, frame, head] =
    ["video", ".trim-play", ".trim-time", ".trim-strip", ".trim-window", ".trim-head"].map($);
  const stopStraighten = mountStraighten(box, $(".trim-preview"), video, onStraighten);
  const handles = { start: $(".trim-handle.start"), end: $(".trim-handle.end") };
  const percent = (s) => `${(100 * s) / video.duration}%`;

  const showHead = () => {
    head.style.left = percent(Math.min(clip.end, Math.max(clip.start, video.currentTime)));
  };
  const set = (moving, seconds) => {
    const next = { ...clip, [moving]: seconds };
    clip = clipRange(next.start, next.end, video.duration, moving);
    frame.style.left = percent(clip.start);
    frame.style.right = percent(video.duration - clip.end);
    $(".trim-shade.left").style.width = percent(clip.start);
    $(".trim-shade.right").style.width = percent(video.duration - clip.end);
    time.textContent = clock(Math.round(clip.end - clip.start));
    for (const [name, handle] of Object.entries(handles)) {
      handle.setAttribute("aria-valuemin", "0");
      handle.setAttribute("aria-valuemax", video.duration.toFixed(1));
      handle.setAttribute("aria-valuenow", clip[name].toFixed(1));
      handle.setAttribute("aria-valuetext", spoken(clip[name]));
    }
    onChange(clip);
  };
  // Al mover un extremo, la vista previa enseña justo ese instante.
  const move = (name, seconds) => {
    video.pause();
    set(name, seconds);
    video.currentTime = name === "start" ? clip.start : Math.max(0, clip.end - 0.05);
  };

  for (const [name, handle] of Object.entries(handles)) {
    handle.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      handle.focus();
      handle.setPointerCapture(e.pointerId);
      const { left, width } = strip.getBoundingClientRect();
      // Se conserva la distancia al dedo para que el tirador no salte al tocarlo.
      const grab = e.clientX - left - (clip[name] / video.duration) * width;
      const drag = (m) => move(name, ((m.clientX - left - grab) / width) * video.duration);
      const drop = () => {
        handle.removeEventListener("pointermove", drag);
        handle.classList.remove("dragging");
        box.classList.remove("dragging");
      };
      handle.classList.add("dragging");
      // Mientras se arrastra, nada tapa la imagen.
      box.classList.add("dragging");
      handle.addEventListener("pointermove", drag);
      handle.addEventListener("pointerup", drop, { once: true });
      handle.addEventListener("pointercancel", drop, { once: true });
    });
    handle.addEventListener("keydown", (e) => {
      const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key];
      const to = by ? clip[name] + by * KEY_STEP : { Home: 0, End: video.duration }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      move(name, to);
    });
  }

  const toggle = () => {
    if (!video.paused) return video.pause();
    if (video.currentTime < clip.start || video.currentTime > clip.end - 0.2) video.currentTime = clip.start;
    video.play().catch(() => {});
  };
  play.addEventListener("click", toggle);
  video.addEventListener("click", toggle);
  const tick = () => {
    if (closed || video.paused) return;
    if (video.currentTime >= clip.end) video.pause();
    showHead();
    requestAnimationFrame(tick);
  };
  video.addEventListener("play", () => {
    play.classList.add("playing");
    play.setAttribute("aria-label", "Pausar");
    tick();
  });
  video.addEventListener("pause", () => {
    play.classList.remove("playing");
    play.setAttribute("aria-label", "Ver el tramo elegido");
  });
  video.addEventListener("seeked", () => clip && showHead());

  video.addEventListener("loadedmetadata", () => {
    if (!Number.isFinite(video.duration) || video.duration <= 0) return;
    clip = { start: 0, end: video.duration };
    box.hidden = false;
    strip.hidden = video.duration <= MIN_CLIP_SECONDS;
    set("start", 0);
    showHead();
    drawThumbs($(".trim-strip canvas"), url, video.duration, () => closed);
  });
  video.src = url;

  return () => {
    closed = true;
    stopStraighten();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  };
}
