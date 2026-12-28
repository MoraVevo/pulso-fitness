// Corrige la perspectiva de un celular apoyado en el suelo que apunta hacia arriba. Lo
// que queda más alto está más lejos y se ve más corto: sin corregirlo, los brazos de
// quien cuelga de una barra encogen y las alturas no se pueden comparar.
//
// La inclinación se deduce del propio cuerpo con dos pistas. Al subir, la cadera, las
// rodillas y los tobillos recorren los mismos centímetros; y colgado, brazos, torso y
// muslos guardan sus proporciones. Se busca la inclinación que cumple ambas y se proyecta
// todo como si la cámara mirara en horizontal. Funciones puras: sin DOM.
import { median, visible } from "./kinematics.js";

// Distancia focal con el lado mayor del video = 1, la de la cámara principal de un
// celular grabando video. Un error aquí lo compensa casi por completo la inclinación.
const FOCAL = 0.83;
// Largo medio en fracción de la estatura (Winter, 2009) y cuánto puede variar. La
// espinilla no entra: con las rodillas dobladas apunta hacia la cámara.
const SEGMENTS = [
  { ends: [11, 15], ratio: 0.332, spread: 0.08 },
  { ends: [11, 23], ratio: 0.288, spread: 0.08 },
  { ends: [23, 25], ratio: 0.245, spread: 0.12 },
];
const RISING = [{ point: 25, spread: 0.04 }, { point: 27, spread: 0.05 }];
const MAX_TILT = 60;
// Una pista muy alejada (piernas que patean, por ejemplo) deja de pesar.
const capped = (v) => Math.min(9, v * v);

// Punto de la imagen → plano vertical visto de frente. y crece hacia arriba. center es el
// centro de la imagen, en la misma escala que p.
export function levelPoint(p, tilt, center, focal = FOCAL) {
  const u = (p.x - center.x) / focal;
  const v = (center.y - p.y) / focal;
  const [s, c] = [Math.sin((tilt * Math.PI) / 180), Math.cos((tilt * Math.PI) / 180)];
  const depth = c - s * v;
  return depth < 0.05 ? null : { x: u / depth, y: (s + c * v) / depth };
}

const thin = (xs, max) => xs.filter((_, i) => i % Math.ceil(xs.length / max) === 0);

// Cuánto sube un punto por cada unidad que sube la cadera (regresión simple).
function slope(pairs) {
  const mean = (k) => pairs.reduce((n, p) => n + p[k], 0) / pairs.length;
  const [mx, my] = [mean(0), mean(1)];
  const xx = pairs.reduce((n, p) => n + (p[0] - mx) ** 2, 0);
  const yy = pairs.reduce((n, p) => n + (p[1] - my) ** 2, 0);
  const xy = pairs.reduce((n, p) => n + (p[0] - mx) * (p[1] - my), 0);
  // Simétrica: el ruido de la cadera no sesga el resultado hacia abajo.
  return xy > 0 && xx > 0 ? Math.sqrt(yy / xx) : NaN;
}

// { tilt, scale } con la inclinación en grados y la estatura en unidades del plano, o
// null si no se ve lo suficiente. hanging: landmarks colgado; all: toda la serie.
export function estimateTilt(hanging, all, center, maxTilt = MAX_TILT) {
  const still = thin(hanging, 40);
  const moving = thin(all, 200).filter((lm) => [23, 24].every((i) => visible(lm[i])));
  let best = null;
  for (let tilt = 0; tilt <= maxTilt; tilt++) {
    const at = (lm, i) => (visible(lm[i]) ? levelPoint(lm[i], tilt, center) : null);
    const sizes = SEGMENTS.map(({ ends: [a, b], ratio, spread }) => {
      const lengths = still
        .flatMap((lm) => [0, 1].map((k) => [at(lm, a + k), at(lm, b + k)]))
        .filter(([p, q]) => p && q)
        .map(([p, q]) => Math.hypot(p.x - q.x, p.y - q.y));
      return { spread, value: lengths.length ? Math.log(median(lengths) / ratio) : NaN };
    }).filter((s) => Number.isFinite(s.value));
    if (sizes.length < 2) continue;
    const weight = sizes.reduce((n, s) => n + s.spread ** -2, 0);
    const size = sizes.reduce((n, s) => n + s.value * s.spread ** -2, 0) / weight;
    let cost = sizes.reduce((n, s) => n + capped((s.value - size) / s.spread), 0);
    for (const { point, spread } of RISING) {
      const pairs = moving
        .map((lm) => [23, 24, point, point + 1].map((i) => at(lm, i)?.y))
        .filter((p) => p.every(Number.isFinite))
        .map(([a, b, c, d]) => [(a + b) / 2, (c + d) / 2]);
      const ratio = pairs.length > 10 ? Math.log(slope(pairs)) : NaN;
      cost += Number.isFinite(ratio) ? capped(ratio / spread) : 9;
    }
    if (!best || cost < best.cost) best = { tilt, cost, scale: Math.exp(size) };
  }
  return best;
}
