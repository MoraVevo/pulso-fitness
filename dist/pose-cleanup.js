// Corrige los saltos del detector con la serie completa ya leída. El modelo decide
// fotograma a fotograma y a veces pone una rodilla o un tobillo en otro sitio con toda
// seguridad: aquí se compara cada punto con lo que hizo antes y después.
// Funciones puras: sin DOM ni dependencias. No recupera lo que nunca se vio.
import { interpolateGaps, median } from "./kinematics.js";

const WINDOW_S = 0.4; // a cada lado
const MAX_GAP_S = 0.5; // hueco más largo que se completa entre vecinos
const MIN_JUMP = 0.045; // parte del cuerpo (hombro-tobillo) que ya no puede ser ruido
const UNSURE = 0.3; // visibilidad de un punto que no se pudo corregir: nadie lo usa
// Segmentos cuyo largo aparente cambia poco a poco: si salta, falla el extremo.
const SEGMENTS = [[23, 25], [24, 26], [25, 27], [26, 28]];

// Marca lo que se aparta de la mediana de su ventana. En un movimiento continuo la
// mediana de una ventana simétrica sigue al punto; la tolerancia crece con la dispersión
// para no confundir una subida rápida con un salto.
export function outliers(values, half, floor) {
  return values.map((v, i) => {
    if (v === null) return false;
    const h = Math.min(half, i, values.length - 1 - i);
    if (h < 2) return false;
    const near = values.slice(i - h, i + h + 1).filter((x) => x !== null);
    if (near.length < 4) return false;
    const m = median(near);
    return Math.abs(v - m) > Math.max(floor, 2.5 * 1.4826 * median(near.map((x) => Math.abs(x - m))));
  });
}

// Ajuste cuadrático de 5 puntos: quita temblor sin recortar el fondo de la repetición,
// como haría una media móvil.
export function smoothQuadratic(xs) {
  return xs.map((v, i) => {
    const w = [xs[i - 2], xs[i - 1], v, xs[i + 1], xs[i + 2]];
    if (w.some((x) => x === null || x === undefined)) return v;
    return (-3 * w[0] + 12 * w[1] + 17 * w[2] + 12 * w[3] - 3 * w[4]) / 35;
  });
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// frames: [{ t, lm }]; aspect: ancho / alto del video. Devuelve { frames, corrected },
// con copias de los puntos y el número de posiciones reemplazadas.
export function cleanPose(frames, aspect = 1) {
  const seen = frames.filter((f) => f.lm);
  if (seen.length < 5) return { frames, corrected: 0 };
  const step = median(frames.slice(1).map((f, i) => f.t - frames[i].t)) || 1 / 15;
  const half = Math.max(2, Math.round(WINDOW_S / step));
  const maxGap = Math.max(1, Math.round(MAX_GAP_S / step));
  const joints = seen[0].lm.length;
  const track = Array.from({ length: joints }, (_, j) =>
    frames.map((f) => (f.lm?.[j] ? [f.lm[j].x * aspect, f.lm[j].y] : null)),
  );
  const body = median(
    seen.map((f) => {
      const p = (j) => [f.lm[j].x * aspect, f.lm[j].y];
      return Math.max(
        dist(p(11), p(23)) + dist(p(23), p(25)) + dist(p(25), p(27)),
        dist(p(12), p(24)) + dist(p(24), p(26)) + dist(p(26), p(28)),
      );
    }),
  );
  const floor = body * MIN_JUMP;

  const bad = track.map((points) => {
    const [x, y] = [0, 1].map((k) => outliers(points.map((p) => p && p[k]), half, floor));
    return points.map((_, i) => x[i] || y[i]);
  });
  for (const [a, b] of SEGMENTS) {
    const length = frames.map((_, i) => (track[a][i] && track[b][i] && !bad[a][i] ? dist(track[a][i], track[b][i]) : null));
    outliers(length, half, floor).forEach((out, i) => {
      if (out) bad[b][i] = true;
    });
  }

  let corrected = 0;
  const out = frames.map((f) => (f.lm ? { ...f, lm: f.lm.map((p) => ({ ...p })) } : f));
  track.forEach((points, j) => {
    const axes = [0, 1].map((k) =>
      smoothQuadratic(interpolateGaps(points.map((p, i) => (p && !bad[j][i] ? p[k] : null)), maxGap)),
    );
    out.forEach((f, i) => {
      if (!f.lm) return;
      const p = f.lm[j];
      if (axes[0][i] === null) {
        p.visibility = Math.min(p.visibility ?? 1, UNSURE);
        return;
      }
      p.x = axes[0][i] / aspect;
      p.y = axes[1][i];
      if (bad[j][i]) corrected++;
    });
  });
  return { frames: out, corrected };
}
