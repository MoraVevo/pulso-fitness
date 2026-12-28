// Cinemática de sentadilla a partir de landmarks de MediaPipe Pose (33 puntos).
// Funciones puras: sin DOM ni dependencias. El análisis ocurre sobre fotogramas
// ya extraídos, con la forma { t: segundos, lm: landmark[] | null }.
// Los índices de landmarks usados: cadera 23/24, rodilla 25/26, tobillo 27/28,
// muñeca 15/16; la revisión de sentadilla añade hombro 11/12, talón 29/30 y punta 31/32.

import { makeClip, validClips, MAX_CLIPS } from "./motion-clip.js";

const VIS_THRESHOLD = 0.5;
// Cadenas articulares por tipo de levantamiento, con índices del modelo de 33
// puntos de MediaPipe. La repetición se segmenta sobre el ángulo de la cadena:
// sentadilla mide la rodilla; press mide el codo.
const LIFT_JOINTS = {
  squat: {
    sides: [
      { chain: [23, 25, 27], name: "izquierdo" },
      { chain: [24, 26, 28], name: "derecho" },
    ],
    scaleRatio: 0.245, // fémur ≈ 24.5% de la estatura
  },
  bench: {
    sides: [
      { chain: [11, 13, 15], name: "izquierdo" },
      { chain: [12, 14, 16], name: "derecho" },
    ],
    scaleRatio: 0.186, // húmero ≈ 18.6% de la estatura
  },
};
const WRISTS = [15, 16];
const SHOULDERS = [11, 12];
const THIGH_HEIGHT_RATIO = 0.245;

export const sum = (items, fn) => items.reduce((n, item) => n + fn(item), 0);
export const mean = (xs) => (xs.length ? sum(xs, (x) => x) / xs.length : 0);
export const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)));
  return sorted[idx];
}

export const stdev = (xs) => {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(sum(xs, (x) => (x - m) ** 2) / (xs.length - 1));
};

export const deg = (rad) => (rad * 180) / Math.PI;

// Ángulo en el vértice b entre los puntos a y c, en grados 0-180.
export function jointAngle(a, b, c) {
  const v1 = [a.x - b.x, a.y - b.y];
  const v2 = [c.x - b.x, c.y - b.y];
  const dot = v1[0] * v2[0] + v1[1] * v2[1];
  const m = Math.hypot(v1[0], v1[1]) * Math.hypot(v2[0], v2[1]);
  return m === 0 ? 180 : deg(Math.acos(Math.min(1, Math.max(-1, dot / m))));
}

export const visible = (p) => p && (p.visibility === undefined || p.visibility >= VIS_THRESHOLD);

function sideScore(frames, side) {
  return sum(frames, (f) => {
    if (!f.lm) return 0;
    return side.chain.reduce((n, i) => n + (f.lm[i] ? f.lm[i].visibility ?? 1 : 0), 0);
  });
}

// Elige el lado con mejor visibilidad agregada y lo devuelve con su nombre.
export function chooseKneeSide(frames) {
  const sides = LIFT_JOINTS.squat.sides;
  const left = sideScore(frames, sides[0]);
  const right = sideScore(frames, sides[1]);
  const side = left >= right ? sides[0] : sides[1];
  return { ...side, chain: [...side.chain] };
}

// Serie de ángulos de la cadena articular por fotograma; null cuando no se ve.
export function kneeAngles(frames, side = null) {
  const s = side || chooseKneeSide(frames);
  return frames.map((f) => {
    if (!f.lm) return null;
    const [a, b, c] = s.chain;
    const p1 = f.lm[a];
    const p2 = f.lm[b];
    const p3 = f.lm[c];
    if (!visible(p1) || !visible(p2) || !visible(p3)) return null;
    return jointAngle(p1, p2, p3);
  });
}

// Filtro de mediana de ventana 3: elimina picos de un fotograma sin suavizar el ritmo.
// En los bordes, con ventana par, toma el valor bajo para no amplificar el pico.
export function medianFilter(xs) {
  return xs.map((_, i) => {
    const window = [xs[i - 1], xs[i], xs[i + 1]].filter((v) => v !== null && v !== undefined);
    if (!window.length) return null;
    const sorted = [...window].sort((a, b) => a - b);
    return sorted[Math.floor((sorted.length - 1) / 2)];
  });
}

// Media móvil centrada; los null se omiten del promedio. Cerca de los bordes la
// ventana se encoge por ambos lados: con una ventana asimétrica, una repetición que
// termina justo al cortar el video parecería no haber llegado arriba.
export function smoothSeries(values, halfWindow = 2) {
  return values.map((_, i) => {
    let total = 0;
    let n = 0;
    const half = Math.min(halfWindow, i, values.length - 1 - i);
    for (let j = i - half; j <= i + half; j++) {
      const v = values[j];
      if (v === null || v === undefined) continue;
      total += v;
      n++;
    }
    return n ? total / n : null;
  });
}

// Rellena huecos cortos (≤ maxGap) por interpolación lineal entre vecinos válidos.
export function interpolateGaps(xs, maxGap = 6) {
  const out = [...xs];
  let i = 0;
  while (i < out.length) {
    if (out[i] !== null) {
      i++;
      continue;
    }
    let end = i;
    while (end < out.length && out[end] === null) end++;
    const prev = out[i - 1];
    const next = out[end];
    const gap = end - i;
    if (prev !== undefined && prev !== null && next !== undefined && next !== null && gap <= maxGap) {
      for (let k = i; k < end; k++) {
        const w = (k - i + 1) / (gap + 1);
        out[k] = prev + (next - prev) * w;
      }
    }
    i = end;
  }
  return out;
}

// Referencia de la carga: punto medio del par visible, o el único lado visible.
// En press son las muñecas. En sentadilla son los hombros: la carga descansa en el
// torso y, en el fondo, el disco tapa las manos y su posición estimada se desvía.
export function loadPoint(lm, kind = "bench") {
  if (!lm) return null;
  const pts = (kind === "squat" || kind === "pull" ? SHOULDERS : WRISTS).map((i) => lm[i]).filter(visible);
  return pts.length ? { x: mean(pts.map((p) => p.x)), y: mean(pts.map((p) => p.y)) } : null;
}

export function barPoints(frames, kind = "bench") {
  return frames.map((f) => loadPoint(f.lm, kind));
}

// Rellena huecos del recorrido: en el fondo de la sentadilla la pesa suele ocluir
// las muñecas y su visibilidad cae unos instantes, pero la barra apenas se mueve.
export function interpolateBarPath(points, maxGap = 12) {
  const xs = interpolateGaps(points.map((p) => (p === null ? null : p.x)), maxGap);
  const ys = interpolateGaps(points.map((p) => (p === null ? null : p.y)), maxGap);
  return points.map((_, i) => (xs[i] === null || ys[i] === null ? null : { x: xs[i], y: ys[i] }));
}

// Convierte unidades normalizadas del video en centímetros usando el segmento
// proximal observado (fémur o húmero) y la estatura del perfil. Devuelve null si
// el rastreo es malo o no hay estatura; en ese caso las velocidades quedan en
// unidades relativas.
export function scaleFromEstatura(frames, side, estaturaCm, scaleRatio = THIGH_HEIGHT_RATIO) {
  if (!estaturaCm || estaturaCm < 100 || estaturaCm > 250) return null;
  const lengths = [];
  const [a, b] = side.chain;
  for (const f of frames) {
    if (!f.lm) continue;
    const p1 = f.lm[a];
    const p2 = f.lm[b];
    if (!visible(p1) || !visible(p2)) continue;
    const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
    if (d > 0.02 && d < 1) lengths.push(d);
  }
  if (lengths.length < Math.max(5, frames.length * 0.1)) return null;
  const cmPerUnit = (scaleRatio * estaturaCm) / mean(lengths);
  if (!isFinite(cmPerUnit) || cmPerUnit <= 0) return null;
  return round(cmPerUnit, 2);
}

// Segmenta repeticiones sobre la señal de ángulos con histéresis:
// baja desde la zona alta, confirma fondo y cuenta la subida hasta casi extender.
// Devuelve índices { start, bottom, end } sobre la serie provista.
export function segmentReps(angles, { minRomDeg = 25, } = {}) {
  const valid = angles.filter((a) => a !== null).sort((a, b) => a - b);
  if (valid.length < 8) return [];
  const lo = percentile(valid, 0.05);
  const hi = percentile(valid, 0.95);
  const range = hi - lo;
  if (range < minRomDeg) return [];
  // Frontera única de la zona alta: se considera que la persona volvió a extenderse
  // por encima de ella, y que empezó a bajar cuando la cruza hacia abajo.
  const topReturn = lo + range * 0.88;
  // Si la grabación se corta al terminar la última subida, basta con haber llegado casi
  // arriba y seguir subiendo: exigir el bloqueo completo perdería una repetición hecha.
  const last = angles.findLastIndex((a) => a !== null);
  const cutReturn = lo + range * 0.8;

  const reps = [];
  let start = -1;
  let bottom = -1;
  let armed = true; // evita armar una bajada mientras todavía sube de la rep anterior
  let i = 0;
  while (i < angles.length) {
    const a = angles[i];
    if (a === null) {
      i++;
      continue;
    }
    if (start < 0) {
      if (!armed) {
        if (a >= topReturn) armed = true;
      } else if (a < topReturn) {
        start = i;
        bottom = i;
      }
      i++;
      continue;
    }
    if (a < angles[bottom]) bottom = i;
    // Falsa alarma: bajó de la zona alta pero volvió a extenderse sin llegar al fondo.
    if (a >= topReturn) {
      start = -1;
      bottom = -1;
      i++;
      continue;
    }
    // El fondo se confirma cuando el ángulo vuelve a subir de la zona baja.
    if (a > angles[bottom] + range * 0.08 && angles[bottom] < lo + range * 0.35) {
      let end = -1;
      for (let j = i; j < angles.length; j++) {
        if (angles[j] === null) continue;
        if (angles[j] >= topReturn) {
          end = j;
          break;
        }
        if (angles[j] < angles[bottom]) {
          // Volvió a bajar antes de subir: el fondo era prematuro, seguir buscando.
          bottom = j;
        }
      }
      if (end < 0 && last >= angles.length - 2 && angles[last] >= cutReturn && angles[last] > (angles[last - 1] ?? 0))
        end = last;
      if (end > bottom) {
        const rom = Math.max(...angles.slice(Math.max(0, start - 2), bottom + 1)) - angles[bottom];
        if (rom >= range * 0.45) reps.push({ start, bottom, end });
        i = end; // reanudar desde la vuelta arriba, no desde el fondo
        start = -1;
        bottom = -1;
        armed = false;
        continue;
      }
      start = -1;
      bottom = -1;
    }
    i++;
  }
  return reps;
}

// Reduce la trayectoria a un máximo de puntos para persistirla compacta.
export function downsamplePoints(points, max = 60) {
  const tracked = points.filter((p) => p !== null);
  if (tracked.length <= max) return tracked;
  const step = tracked.length / max;
  const out = [];
  for (let i = 0; i < max; i++) out.push(tracked[Math.floor(i * step)]);
  return out;
}

// MediaPipe normaliza x por el ancho e y por el alto. En un video que no es cuadrado
// esas unidades no son comparables y deforman ángulos y distancias, así que se
// llevan a una escala común donde el lado mayor del video mide 1.
export function squarePixels(frames, aspect = 1) {
  if (!Number.isFinite(aspect) || aspect <= 0 || aspect === 1) return frames;
  const sx = Math.min(1, aspect);
  const sy = Math.min(1, 1 / aspect);
  return frames.map((f) =>
    f.lm ? { ...f, lm: f.lm.map((p) => (p ? { ...p, x: p.x * sx, y: p.y * sy } : p)) } : f,
  );
}

const lean = (a, b) => deg(Math.atan2(Math.abs(a.x - b.x), Math.abs(a.y - b.y)));

// Medidas de postura por repetición, vistas de lado. Cada una es null si las
// articulaciones que necesita no se ven. No incluye rodillas hacia dentro, que de lado no
// se ven, ni la curva de la espalda: el rack y quien pasa detrás ensucian su contorno.
function squatPosture(frames, side, angles, segments, bars) {
  const offset = side.chain[0] - 23;
  const series = (ids, fn) =>
    smoothSeries(
      medianFilter(
        frames.map((f) => {
          const pts = ids.map((i) => f.lm?.[i + offset]);
          return pts.every(visible) ? fn(...pts) : null;
        }),
      ),
      1,
    );
  const thigh = series([23, 25], (hip, knee) =>
    deg(Math.atan2(knee.y - hip.y, Math.abs(knee.x - hip.x))),
  );
  const torso = series([11, 23], lean);
  const shin = series([25, 27], lean);
  const heel = series([25, 27, 29, 31], (knee, ankle, h, toe) =>
    (100 * (toe.y - h.y)) / Math.max(0.01, Math.hypot(knee.x - ankle.x, knee.y - ankle.y)),
  );
  const mid = (xs) => {
    const valid = xs.filter((v) => v !== null && v !== undefined);
    return valid.length ? median(valid) : null;
  };
  const around = (xs, i) => mid(xs.slice(Math.max(0, i - 2), i + 3));
  const r1 = (v) => (v === null ? null : round(v));
  // Pie apoyado: referencia tomada con la persona de pie entre repeticiones.
  const standing = mid(
    heel.filter((_, i) => angles[i] !== null && angles[i] > 150 &&
      i >= (segments[0]?.start ?? 0) - 15 && i <= (segments.at(-1)?.end ?? 0) + 15),
  );
  return segments.map((seg) => {
    const torsoDeg = around(torso, seg.bottom);
    // Primera mitad de la subida: si el tronco se inclina más, la cadera sube antes.
    const half = angles[seg.bottom] + (angles[seg.end] - angles[seg.bottom]) / 2;
    let to = seg.bottom;
    while (to < seg.end && (angles[to] === null || angles[to] < half)) to++;
    const rising = torso.slice(seg.bottom, to + 1).filter((v) => v !== null);
    const heelBottom = around(heel, seg.bottom);
    const path = bars.slice(seg.start, seg.end + 1).filter((p) => p !== null);
    let barShiftPct = null;
    if (path.length > 4) {
      const xs = path.map((p) => p.x);
      const ys = path.map((p) => p.y);
      const height = Math.max(...ys) - Math.min(...ys);
      if (height > 0.02) barShiftPct = (100 * (Math.max(...xs) - Math.min(...xs))) / height;
    }
    return {
      thighDeg: r1(around(thigh, seg.bottom)),
      torsoDeg: r1(torsoDeg),
      shinDeg: r1(around(shin, seg.bottom)),
      torsoRiseDeg: torsoDeg === null || !rising.length ? null : r1(Math.max(0, Math.max(...rising) - torsoDeg)),
      heelLiftPct: heelBottom === null || standing === null ? null : r1(heelBottom - standing),
      barShiftPct: r1(barShiftPct),
    };
  });
}

// Hacia dónde mira la persona en la imagen: 1 a la derecha y -1 a la izquierda.
export function facingOf(frames) {
  const steps = frames.flatMap(({ lm }) =>
    [[29, 31], [30, 32]].filter(([h, t]) => visible(lm?.[h]) && visible(lm?.[t])).map(([h, t]) => lm[t].x - lm[h].x),
  );
  return steps.length && median(steps) < 0 ? -1 : 1;
}

// Cada sentadilla como movimiento para el modelo 3D: ángulos con signo, porque una
// espinilla o un torso pueden pasar de la vertical.
function squatClips(frames, side, angles, segments, times, facing) {
  const offset = side.chain[0] - 23;
  // Fuera de estos ángulos no es una sentadilla sino la pose fallando, por ejemplo al
  // salir de cuadro para detener la grabación: ese fotograma se descarta.
  const series = (from, to, sign, max) =>
    smoothSeries(
      medianFilter(
        frames.map((f) => {
          const [a, b] = [f.lm?.[from + offset], f.lm?.[to + offset]];
          if (!visible(a) || !visible(b)) return null;
          const v = sign * deg(Math.atan2(facing * (b.x - a.x), a.y - b.y));
          return v >= -15 && v <= max ? v : null;
        }),
      ),
      1,
    );
  const [shin, thigh, torso] = [series(27, 25, 1, 55), series(25, 23, -1, 130), series(23, 11, 1, 85)];
  return segments.slice(0, MAX_CLIPS).map((seg, k) => {
    const top = Math.max(...angles.slice(seg.start, seg.end + 1).filter((v) => v !== null));
    const low = angles[seg.bottom];
    const depth = angles.map((v) => (v === null ? null : (100 * (top - v)) / Math.max(1, top - low)));
    return makeClip({ type: "rep", rep: k + 1, times, from: seg.start, to: seg.end, series: { shin, thigh, torso, depth } });
  }).filter(Boolean);
}

// Cuánto se separan los dos hombros en la imagen frente al largo del tronco: cerca
// de 0 en una vista lateral y alto si la cámara está de frente o en diagonal.
export function shoulderSpread(frames, segments) {
  const ratios = [];
  for (const seg of segments)
    for (const f of frames.slice(seg.start, seg.end + 1)) {
      const [ls, rs, lh, rh] = [11, 12, 23, 24].map((i) => f.lm?.[i]);
      if (![ls, rs, lh, rh].every(visible)) continue;
      const trunk = Math.hypot((ls.x + rs.x - lh.x - rh.x) / 2, (ls.y + rs.y - lh.y - rh.y) / 2);
      if (trunk > 0.02) ratios.push(Math.abs(ls.x - rs.x) / trunk);
    }
  return ratios.length ? round(median(ratios), 2) : null;
}

export function analyzeLift(source, { estaturaCm = null, kind = "squat", aspect = 1 } = {}) {
  const frames = squarePixels(source, aspect);
  const joints = LIFT_JOINTS[kind] || LIFT_JOINTS.squat;
  const left = sideScore(frames, joints.sides[0]);
  const right = sideScore(frames, joints.sides[1]);
  const chosen = left >= right ? joints.sides[0] : joints.sides[1];
  const side = { ...chosen, chain: [...chosen.chain] };
  const raw = kneeAngles(frames, side);
  const angles = interpolateGaps(smoothSeries(medianFilter(raw), 2), 6);
  const times = frames.map((f) => f.t);
  const fps =
    times.length > 1
      ? round(1 / Math.max(0.001, median(times.slice(1).map((t, i) => t - times[i]))), 2)
      : 0;
  const durationS = times.length ? round(times[times.length - 1] - times[0], 2) : 0;

  const segments = segmentReps(angles);
  const loadTrack = interpolateBarPath(barPoints(frames, kind), 12);
  const smoothAxis = (k) => smoothSeries(medianFilter(loadTrack.map((p) => (p ? p[k] : null))), 1);
  const [barXs, barYs] = [smoothAxis("x"), smoothAxis("y")];
  const bars = barXs.map((x, i) => (x === null || barYs[i] === null ? null : { x, y: barYs[i] }));
  const cmPerUnit = estaturaCm ? scaleFromEstatura(frames, side, estaturaCm, joints.scaleRatio) : null;

  // Barra en el fotograma pedido; si esa muñeca no se ve, busca el punto válido más próximo.
  const barAt = (idx, maxOff = 10) => {
    for (let off = 0; off <= maxOff; off++) {
      const a = bars[idx - off];
      const b = bars[idx + off];
      if (a) return a;
      if (b) return b;
      if (idx - off < 0 && idx + off >= bars.length) break;
    }
    return null;
  };

  const posture = kind === "squat" ? squatPosture(frames, side, angles, segments, bars) : null;
  const facing = posture ? facingOf(frames) : 1;
  const reps = segments.map((seg, k) => {
    // El máximo se busca desde la vuelta arriba de la rep anterior: ahí está la
    // extensión completa, no solo el instante en que cruzó la zona alta.
    const searchFrom = k === 0 ? 0 : segments[k - 1].end;
    const approach = angles.slice(searchFrom, seg.bottom + 1);
    const maxDeg = Math.max(...approach.filter((v) => v !== null));
    const minDeg = angles[seg.bottom];
    // Pausa: tiempo en el fondo antes de que el ángulo suba de forma sostenida.
    let riseIdx = seg.bottom + 1;
    while (
      riseIdx < seg.end &&
      angles[riseIdx] !== null &&
      angles[riseIdx] < minDeg + (maxDeg - minDeg) * 0.08
    ) {
      riseIdx++;
    }
    const pauseMs = Math.max(0, Math.round((times[riseIdx - 1] - times[seg.bottom]) * 1000));
    const eccMs = Math.max(0, Math.round((times[seg.bottom] - times[seg.start]) * 1000));
    const conMs = Math.max(0, Math.round((times[seg.end] - times[seg.bottom]) * 1000));
    const barBottom = barAt(seg.bottom);
    const barEnd = barAt(seg.end);
    let conVel = null;
    if (barBottom && barEnd) {
      const rise = barBottom.y - barEnd.y; // y crece hacia abajo: subir la barra la reduce
      if (rise > 0) {
        const seconds = (times[seg.end] - times[seg.bottom]) || 1e-6;
        conVel = cmPerUnit ? round((rise * cmPerUnit) / seconds, 2) : round(rise / seconds, 3);
      }
    }
    return {
      romDeg: round(maxDeg - minDeg),
      minDeg: round(minDeg),
      maxDeg: round(maxDeg),
      eccentricMs: eccMs,
      concentricMs: conMs,
      pauseMs,
      concentricVel: conVel,
      ...(posture ? { posture: posture[k] } : {}),
    };
  });

  const roms = reps.map((r) => r.romDeg);
  const avgRom = mean(roms);
  const consistency = roms.length > 1 ? Math.max(0, round(100 * (1 - stdev(roms) / avgRom))) : null;

  // Solo dentro de las repeticiones: sacar la barra del soporte también la desplaza.
  const inReps = segments.length ? bars.slice(segments[0].start, segments.at(-1).end + 1) : bars;
  const tracked = inReps.filter((p) => p !== null);
  let barDriftPct = null;
  if (tracked.length > 4) {
    const xs = tracked.map((p) => p.x);
    const ys = tracked.map((p) => p.y);
    const xRange = Math.max(...xs) - Math.min(...xs);
    const yRange = Math.max(...ys) - Math.min(...ys);
    barDriftPct = yRange > 0 ? round((xRange / yRange) * 100) : null;
  }

  const visByFrame = frames.map((f) => {
    if (!f.lm) return 0;
    const idx = [...side.chain, ...(kind === "squat" ? SHOULDERS : WRISTS)];
    return mean(idx.map((i) => (f.lm[i] ? f.lm[i].visibility ?? 1 : 0)));
  });
  const framesTracked = visByFrame.filter((v) => v > 0).length;

  return {
    kind,
    side: side.name,
    fps,
    durationS,
    reps,
    summary: {
      repCount: reps.length,
      avgRomDeg: reps.length ? round(avgRom) : 0,
      romConsistencyPct: consistency,
      avgEccentricMs: reps.length ? Math.round(mean(reps.map((r) => r.eccentricMs))) : 0,
      avgConcentricMs: reps.length ? Math.round(mean(reps.map((r) => r.concentricMs))) : 0,
      tutMs: reps.length ? Math.round(sum(reps, (r) => r.eccentricMs + r.concentricMs)) : 0,
      meanConcentricVel:
        reps.length && reps.some((r) => r.concentricVel !== null)
          ? round(mean(reps.filter((r) => r.concentricVel !== null).map((r) => r.concentricVel)), 2)
          : null,
      barDriftPct,
    },
    barPath: { points: downsamplePoints(inReps).map((p) => [round(p.x, 4), round(p.y, 4)]) },
    quality: {
      visibilityPct: round(mean(visByFrame) * 100),
      framesAnalyzed: frames.length,
      framesTracked,
    },
    scaleCmPerUnit: cmPerUnit,
    ...(posture
      ? { shoulderSpread: shoulderSpread(frames, segments), facing, clips: squatClips(frames, side, angles, segments, times, facing) }
      : {}),
  };
}

// La sentadilla es el caso particular de medir la rodilla.
export function analyzeSquat(frames, opts = {}) {
  return analyzeLift(frames, { ...opts, kind: "squat" });
}

export function median(xs) {
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export const MIN_CLIP_SECONDS = 2;
export const MAX_CLIP_SECONDS = 120;

// Ajusta los extremos de un recorte a la duración del video y a su mínimo y máximo.
// Al chocar los extremos cede el que no se está moviendo.
export function clipRange(start, end, duration, moving = "start") {
  const min = Math.min(MIN_CLIP_SECONDS, duration);
  const fit = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  if (moving === "start") {
    const s = fit(start, 0, duration - min);
    return { start: s, end: fit(end, s + min, Math.min(duration, s + MAX_CLIP_SECONDS)) };
  }
  const e = fit(end, min, duration);
  return { start: fit(start, Math.max(0, e - MAX_CLIP_SECONDS), e - min), end: e };
}

// Convierte un análisis en el registro compacto que vive en el estado.
export function toVideoAnalysis(analysis, { id, date, exerciseId, createdAt }) {
  return {
    id,
    date,
    exerciseId,
    source: "video",
    // 2: ángulos corregidos por la proporción del video. Sin este campo, el registro
    // es anterior y sus grados y velocidades no son comparables con los nuevos.
    method: 2,
    kind: ["bench", "hinge", "pull"].includes(analysis.kind) ? analysis.kind : "squat",
    ...(analysis.kind === "hinge"
      ? { variant: analysis.variant, plateSeen: analysis.plateSeen, pulls: analysis.pulls }
      : {}),
    fps: analysis.fps,
    durationS: analysis.durationS,
    reps: analysis.reps.map((r) => ({
      romDeg: r.romDeg,
      minDeg: r.minDeg,
      maxDeg: r.maxDeg,
      eccentricMs: r.eccentricMs,
      concentricMs: r.concentricMs,
      pauseMs: r.pauseMs,
      ...(r.posture ? { posture: r.posture } : {}),
      ...(r.hinge ? { hinge: r.hinge } : {}),
      ...(r.pull ? { pull: r.pull } : {}),
    })),
    summary: {
      repCount: analysis.summary.repCount,
      avgRomDeg: analysis.summary.avgRomDeg,
      romConsistencyPct: analysis.summary.romConsistencyPct,
      avgEccentricMs: analysis.summary.avgEccentricMs,
      avgConcentricMs: analysis.summary.avgConcentricMs,
      tutMs: analysis.summary.tutMs,
      meanConcentricVel: analysis.summary.meanConcentricVel,
      barDriftPct: analysis.summary.barDriftPct,
    },
    velocityUnit: analysis.scaleCmPerUnit ? "cm" : "rel",
    barPath: { points: analysis.barPath.points },
    quality: analysis.quality,
    ...(analysis.shoulderSpread === undefined ? {} : { shoulderSpread: analysis.shoulderSpread }),
    // Movimiento para verlo en 3D. Los registros anteriores y el press no lo tienen.
    ...(analysis.clips?.length ? { facing: analysis.facing, clips: analysis.clips } : {}),
    createdAt,
  };
}

const num = (v, min, max) =>
  typeof v === "number" && isFinite(v) && v >= min && v <= max;

const optional = (v, min, max) => v === null || num(v, min, max);

const postureCheck = (p) =>
  p &&
  typeof p === "object" &&
  optional(p.thighDeg, -90, 90) &&
  optional(p.torsoDeg, 0, 90) &&
  optional(p.shinDeg, 0, 90) &&
  optional(p.torsoRiseDeg, 0, 90) &&
  optional(p.heelLiftPct, -1e5, 1e5) &&
  optional(p.barShiftPct, 0, 1e5);

// Medidas de peso muerto: del arranque desde el suelo o de la bisagra del rumano.
const HINGE_FIELDS = ["hipStartPct", "hipsFirstPct", "rollCm", "pathCm", "torsoDeg", "hipDropPct", "barForwardCm", "lockoutDeg", "backDeg", "backRoundDeg"];
const hingeCheck = (h) =>
  h && typeof h === "object" && HINGE_FIELDS.every((k) => h[k] === undefined || optional(h[k], -1e4, 1e4));

// Medidas de dominadas: barbilla sobre la barra, brazo al colgar, balanceo, piernas y
// diferencia entre hombros.
const PULL_FIELDS = ["chinCm", "hangDeg", "swingCm", "kickDeg", "unevenDeg"];
const pullCheck = (p) => p && typeof p === "object" && PULL_FIELDS.every((k) => optional(p[k], -1e4, 1e4));

const repCheck = (r) =>
  r &&
  typeof r === "object" &&
  num(r.romDeg, 0, 360) &&
  num(r.minDeg, 0, 360) &&
  num(r.maxDeg, 0, 360) &&
  num(r.eccentricMs, 0, 60000) &&
  num(r.concentricMs, 0, 60000) &&
  num(r.pauseMs, 0, 60000) &&
  (r.posture === undefined || postureCheck(r.posture)) &&
  (r.hinge === undefined || hingeCheck(r.hinge)) &&
  (r.pull === undefined || pullCheck(r.pull));

// Validador del registro persistido, al estilo de validCardioRecord.
export function validVideoAnalysis(r) {
  return (
    Boolean(r) &&
    typeof r === "object" &&
    typeof r.id === "string" &&
    r.id.length > 0 &&
    r.id.length <= 40 &&
    typeof r.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(r.date) &&
    typeof r.exerciseId === "string" &&
    r.exerciseId.length > 0 &&
    r.exerciseId.length <= 60 &&
    r.source === "video" &&
    (r.method === undefined || r.method === 2) &&
    (r.shoulderSpread === undefined || optional(r.shoulderSpread, 0, 1000)) &&
    (r.kind === undefined || ["squat", "bench", "hinge", "pull"].includes(r.kind)) &&
    (r.variant === undefined || r.variant === "rdl" || r.variant === "floor") &&
    (r.plateSeen === undefined || typeof r.plateSeen === "boolean") &&
    (r.pulls === undefined ||
      (Array.isArray(r.pulls) && r.pulls.length <= 50 && r.pulls.every((p) => hingeCheck(p) && num(p.atS, 0, 600)))) &&
    (r.facing === undefined || r.facing === 1 || r.facing === -1) &&
    (r.clips === undefined || validClips(r.clips)) &&
    num(r.fps, 0.5, 120) &&
    num(r.durationS, 0, 600) &&
    Array.isArray(r.reps) &&
    r.reps.length <= 200 &&
    r.reps.every(repCheck) &&
    r.summary &&
    typeof r.summary === "object" &&
    r.summary.repCount === r.reps.length &&
    num(r.summary.repCount, 0, 200) &&
    num(r.summary.avgRomDeg, 0, 360) &&
    (r.summary.romConsistencyPct === null || num(r.summary.romConsistencyPct, 0, 100)) &&
    num(r.summary.avgEccentricMs, 0, 60000) &&
    num(r.summary.avgConcentricMs, 0, 60000) &&
    num(r.summary.tutMs, 0, 3.6e6) &&
    (r.summary.meanConcentricVel === null || num(r.summary.meanConcentricVel, 0, 10000)) &&
    (r.summary.barDriftPct === null || num(r.summary.barDriftPct, 0, 1000)) &&
    (r.velocityUnit === "cm" || r.velocityUnit === "rel") &&
    r.barPath &&
    Array.isArray(r.barPath.points) &&
    r.barPath.points.length <= 120 &&
    r.barPath.points.every(
      (p) =>
        Array.isArray(p) &&
        p.length === 2 &&
        num(p[0], -1, 2) &&
        num(p[1], -1, 2),
    ) &&
    r.quality &&
    num(r.quality.visibilityPct, 0, 100) &&
    num(r.quality.framesAnalyzed, 0, 1e6) &&
    num(r.quality.framesTracked, 0, 1e6) &&
    num(r.createdAt, 0, Infinity)
  );
}
