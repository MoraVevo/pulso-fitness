// Endereza un video grabado con el celular ladeado, inclinado o en diagonal, a partir de
// las cuatro esquinas de algo rectangular que la persona marca sobre un fotograma.
//
// En la imagen, los lados de un rectángulo apuntan hacia sus puntos de fuga y eso dice
// cómo estaba girada la cámara. Después se proyecta todo como si hubiera mirado de frente
// a ese rectángulo. Girar la cámara es exacto a cualquier distancia, así que vale para el
// cuerpo aunque el rectángulo esté en la pared del fondo, siempre que esa pared sea
// paralela al movimiento. Funciones puras: sin DOM.

// Distancia focal con el lado mayor del video = 1, la de un celular grabando video.
const FOCAL = 0.83;
const MIN_SIDE = 0.12; // lado más corto permitido, con el lado mayor del video = 1
const MAX_TURN = 40;
const MAX_SKEW = 20;

export const DEFAULT_CORNERS = [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]];

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => {
  const n = Math.hypot(...a);
  return n > 1e-12 ? a.map((v) => v / n) : null;
};
const deg = (r) => (r * 180) / Math.PI;

// corners: esquinas arriba-izquierda, arriba-derecha, abajo-derecha y abajo-izquierda, en
// fracción del ancho y del alto. Devuelve { error } ("small" | "shape" | "side") o
// { matrix, roll, pitch, yaw }. matrix lleva de la imagen a la imagen enderezada en
// píxeles cuadrados con el lado mayor = 1, y deja fijo el centro.
export function straightening(corners, aspect) {
  const [w, h] = [Math.min(1, aspect), Math.min(1, 1 / aspect)];
  const pts = corners.map(([x, y]) => [x * w, y * h]);
  const turns = pts.map((p, i) => {
    const [a, b] = [pts[(i + 1) % 4], pts[(i + 2) % 4]];
    return (a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0]);
  });
  // Las cuatro esquinas deben girar en el mismo sentido: sin cruces ni entrantes.
  if (turns.some((v) => v <= 1e-6)) return { error: "shape" };
  if (pts.some((p, i) => Math.hypot(p[0] - pts[(i + 1) % 4][0], p[1] - pts[(i + 1) % 4][1]) < MIN_SIDE)) return { error: "small" };

  const [tl, tr, br, bl] = pts.map(([x, y]) => [(x - w / 2) / FOCAL, (y - h / 2) / FOCAL, 1]);
  // Dirección real de los lados: donde se cortan los planos que forman con la cámara.
  let down = unit(cross(cross(tl, bl), cross(tr, br)));
  let right = unit(cross(cross(tl, tr), cross(bl, br)));
  if (!down || !right) return { error: "shape" };
  if (down[1] < 0) down = down.map((v) => -v);
  if (right[0] < 0) right = right.map((v) => -v);
  if (Math.abs(90 - deg(Math.acos(Math.max(-1, Math.min(1, dot(down, right)))))) > MAX_SKEW) return { error: "shape" };
  // La vertical manda; la horizontal se ajusta para que formen ángulo recto.
  right = unit(right.map((v, i) => v - dot(down, right) * down[i]));
  const ahead = cross(right, down);
  const [roll, pitch, yaw] = [deg(Math.atan2(-down[0], down[1])), deg(Math.asin(-down[2])), deg(Math.asin(right[2]))];
  if (Math.abs(yaw) > MAX_TURN) return { error: "side" };
  if (Math.abs(roll) > MAX_TURN || Math.abs(pitch) > MAX_TURN) return { error: "shape" };

  // Rotación entre dos cámaras iguales, centrada y al mismo tamaño que el original.
  const size = ahead[2] ** 1.5;
  const shift = [right[2] / ahead[2], down[2] / ahead[2]].map((v) => v * FOCAL * size);
  const rows = [right, down].map((axis, k) =>
    ahead.map((v, i) => axis[i] * FOCAL * size + v * ([w, h][k] / 2 - shift[k])),
  );
  // Compuesta con el paso de imagen a rayo: x → (x − w/2) / FOCAL.
  const matrix = [...rows, ahead].map(([a, b, c]) => [a / FOCAL, b / FOCAL, c - (a * w) / 2 / FOCAL - (b * h) / 2 / FOCAL]);
  return { matrix, roll, pitch, yaw };
}

// Punto con el lado mayor de la imagen = 1. Conserva el resto de sus campos y escala r,
// el radio de un disco, con el tamaño que toma la imagen en ese lugar.
export function straightPoint(p, matrix) {
  if (!p) return p;
  const [X, Y, Z] = matrix.map((r) => r[0] * p.x + r[1] * p.y + r[2]);
  if (Z < 0.05) return null;
  const moved = { ...p, x: X / Z, y: Y / Z };
  if (p.r !== undefined) {
    const at = (x, y) => {
      const [a, b, c] = matrix.map((r) => r[0] * x + r[1] * y + r[2]);
      return [a / c, b / c];
    };
    const [dx, dy] = [at(p.x + p.r, p.y), at(p.x, p.y + p.r)];
    const area = (dx[0] - moved.x) * (dy[1] - moved.y) - (dx[1] - moved.y) * (dy[0] - moved.x);
    moved.r = Math.sqrt(Math.abs(area));
  }
  return moved;
}

// Fotogramas enderezados para el análisis; los originales no cambian, porque el video se
// dibuja con ellos. Los landmarks van en fracción del ancho y del alto.
export function straightenFrames(frames, aspect, matrix) {
  const [w, h] = [Math.min(1, aspect), Math.min(1, 1 / aspect)];
  return frames.map((f) => ({
    ...f,
    lm: f.lm
      ? f.lm.map((p) => {
          const q = p && straightPoint({ ...p, x: p.x * w, y: p.y * h }, matrix);
          return q ? { ...q, x: q.x / w, y: q.y / h } : { x: 0, y: 0, visibility: 0 };
        })
      : f.lm,
    ...(f.back ? { back: f.back.map((p) => straightPoint(p, matrix)).filter(Boolean) } : {}),
  }));
}

// La misma corrección como transformación CSS de un elemento de width × height píxeles,
// con el origen en su esquina superior izquierda.
export function cssMatrix(matrix, width, height) {
  const k = Math.max(width, height);
  const [[a, b, c], [d, e, f], [g, h, i]] = matrix;
  return `matrix3d(${[a, d, 0, g / k, b, e, 0, h / k, 0, 0, 1, 0, c * k, f * k, 0, i].map((v) => +v.toFixed(8)).join(",")})`;
}
