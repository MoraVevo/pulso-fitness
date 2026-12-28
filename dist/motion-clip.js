// Movimiento de una repetición en pocos números, para volver a verla en 3D cuando el
// video ya no está. Funciones puras: sin DOM.
//
// Cada muestra es [espinilla, muslo, torso, espalda, barra, profundidad]: los tres
// ángulos en grados desde la vertical, la curva de la espalda en grados, los
// centímetros que la barra va por delante de donde termina y el avance en %, de 0 (de
// pie) a 100 (abajo).
export const CLIP_SAMPLES = 24;
export const MAX_CLIPS = 13;
const FIELDS = ["shin", "thigh", "torso", "back", "bar", "depth"];
const LIMITS = [[-90, 90], [-90, 180], [-90, 120], [-180, 180], [-100, 100], [0, 100]];

const present = (v) => typeof v === "number" && Number.isFinite(v);

// Valor de la serie en una posición con decimales; los huecos toman el dato más cercano.
function valueAt(xs, position, from, to) {
  const nearest = (i) => {
    for (let k = 0; k <= to - from; k++) {
      if (i - k >= from && present(xs[i - k])) return xs[i - k];
      if (i + k <= to && present(xs[i + k])) return xs[i + k];
    }
    return null;
  };
  const i = Math.floor(position);
  const [a, b] = [nearest(i), nearest(Math.min(to, i + 1))];
  return a === null ? null : a + (b - a) * (position - i);
}

// series: { shin, thigh, torso, back, bar, depth } por fotograma. Las piernas, el torso
// y el avance son imprescindibles; sin espalda o barra medidas se guarda 0.
export function makeClip({ type, rep, times, from, to, series }) {
  if (to - from < 4) return null;
  for (const k of ["shin", "thigh", "torso", "depth"]) {
    const seen = series[k].slice(from, to + 1).filter(present).length;
    if (seen < (to - from + 1) * 0.6) return null;
  }
  const s = Array.from({ length: CLIP_SAMPLES }, (_, n) => {
    const position = from + ((to - from) * n) / (CLIP_SAMPLES - 1);
    return FIELDS.map((k, j) => {
      const v = series[k] ? valueAt(series[k], position, from, to) : null;
      return Math.round(Math.min(LIMITS[j][1], Math.max(LIMITS[j][0], v ?? 0)));
    });
  });
  return { type, rep, ms: Math.round((times[to] - times[from]) * 1000), s };
}

// Postura en un instante de 0 a 1.
export function clipAt(clip, u) {
  const position = Math.min(1, Math.max(0, u)) * (clip.s.length - 1);
  const i = Math.min(clip.s.length - 2, Math.floor(position));
  const k = position - i;
  return Object.fromEntries(FIELDS.map((f, j) => [f, clip.s[i][j] + (clip.s[i + 1][j] - clip.s[i][j]) * k]));
}

export const validClips = (clips) =>
  Array.isArray(clips) &&
  clips.length <= MAX_CLIPS &&
  clips.every(
    (c) =>
      c &&
      (c.type === "rep" || c.type === "pull") &&
      Number.isInteger(c.rep) && c.rep >= 1 && c.rep <= 200 &&
      present(c.ms) && c.ms > 0 && c.ms <= 600000 &&
      Array.isArray(c.s) && c.s.length === CLIP_SAMPLES &&
      c.s.every((row) => Array.isArray(row) && row.length === FIELDS.length &&
        row.every((v, j) => present(v) && v >= LIMITS[j][0] && v <= LIMITS[j][1])),
  );
