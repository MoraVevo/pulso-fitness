// Curva de la espalda vista de lado, a partir de la silueta que entrega el detector de
// pose. Los 33 puntos solo dan hombro y cadera, y entre ambos cualquier espalda es una
// recta; el contorno sí muestra si se redondea. Funciones puras: sin DOM.
//
// Mide el contorno, con la ropa incluida: distingue una espalda recta de una claramente
// redondeada, no una curva leve ni qué vértebras se mueven. Al deformar fotogramas
// reales con curvas conocidas de 20°, 40° y 60°, la medida se desvió unos 10°.

const visible = (p) => p && (p.visibility === undefined || p.visibility >= 0.5);
const STEP = 0.05;

// Contorno de la espalda: altura sobre la línea cadera-hombro, en fracción de su largo,
// y posición con el lado mayor de la imagen = 1. mask: { data, width, height } con la
// probabilidad de persona por píxel; lm: puntos relativos al ancho y al alto.
export function backProfile(mask, lm) {
  if (!mask || !lm || ![11, 12, 23, 24, 0].every((i) => visible(lm[i]))) return null;
  const { data, width: w, height: h } = mask;
  const mid = (a, b) => [((lm[a].x + lm[b].x) / 2) * w, ((lm[a].y + lm[b].y) / 2) * h];
  const hip = mid(23, 24), shoulder = mid(11, 12);
  const along = [shoulder[0] - hip[0], shoulder[1] - hip[1]];
  const length = Math.hypot(...along);
  if (length < 20) return null;
  // Perpendicular que sale por la espalda: el lado contrario a la cara.
  const side = (lm[0].x * w - shoulder[0]) * along[1] > 0 ? -1 : 1;
  const out = [(side * along[1]) / length, (-side * along[0]) / length];
  const points = [];
  for (let k = 1; k * STEP < 0.94; k++) {
    const s = k * STEP;
    const x0 = hip[0] + along[0] * s, y0 = hip[1] + along[1] * s;
    let last = null;
    let gap = 0;
    for (let q = 0; q < length * 0.7; q++) {
      const x = Math.round(x0 + out[0] * q), y = Math.round(y0 + out[1] * q);
      if (x < 0 || y < 0 || x >= w || y >= h) break;
      if (data[y * w + x] >= 0.5) {
        last = q;
        gap = 0;
      } else if (last !== null && ++gap > 6) break;
    }
    if (last === null) continue;
    const longest = Math.max(w, h);
    points.push({ s, h: last / length, x: (x0 + out[0] * last) / longest, y: (y0 + out[1] * last) / longest });
  }
  return points;
}

// Mínimos cuadrados de h = a + b·s + c·4s(1−s): c es lo que se separa el centro de la
// recta entre los extremos, sin que influya que la cadera sea más ancha que el hombro.
function sagitta(points) {
  const m = [0, 1, 2].map(() => [0, 0, 0, 0]);
  const basis = (s) => [1, s, 4 * s * (1 - s)];
  for (const { s, h } of points) {
    const f = basis(s);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) m[i][j] += f[i] * f[j];
      m[i][3] += f[i] * h;
    }
  }
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let r = i + 1; r < 3; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    [m[i], m[p]] = [m[p], m[i]];
    if (Math.abs(m[i][i]) < 1e-9) return null;
    for (let r = 0; r < 3; r++) {
      if (r === i) continue;
      const q = m[r][i] / m[i][i];
      for (let j = i; j < 4; j++) m[r][j] -= q * m[i][j];
    }
  }
  const c = m.map((row, i) => row[3] / row[i]);
  const error = Math.sqrt(
    points.reduce((n, { s, h }) => n + (h - basis(s).reduce((t, v, i) => t + v * c[i], 0)) ** 2, 0) / points.length,
  );
  return { value: c[2], error };
}

// Grados que gira la espalda entre la cadera y el hombro: 0 es recta y positivo,
// redondeada. plate: disco en ese instante; su borde no cuenta como espalda. Devuelve
// null si no se ve la parte baja, la media y la alta, o si el contorno no es una curva
// limpia (una barra o una persona detrás, por ejemplo).
export function backCurve(profile, plate = null) {
  if (!profile) return null;
  const points = profile.filter((p) => !plate || Math.hypot(p.x - plate.x, p.y - plate.y) > plate.r * 1.08);
  const between = (a, b) => points.filter((p) => p.s >= a && p.s < b).length;
  if (between(0, 0.33) < 3 || between(0.33, 0.64) < 3 || between(0.64, 1) < 3) return null;
  const fit = sagitta(points);
  if (!fit || fit.error > 0.02) return null;
  return (4 * Math.atan(2 * fit.value) * 180) / Math.PI;
}
