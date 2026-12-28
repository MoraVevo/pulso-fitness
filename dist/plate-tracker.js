// Seguimiento del disco de la barra en un video de lado. La pose solo ve el cuerpo;
// la posición de la barra se obtiene buscando el borde circular del disco en cada
// fotograma. Funciones puras sobre imágenes en gris: sin DOM.

// Tamaño de trabajo (lado mayor) y radios posibles del disco, en fracción de ese lado.
export const PLATE_FRAME_SIZE = 384;
const MIN_RADIUS = 0.055;
const MAX_RADIUS = 0.16;
const MIN_EDGE = 60;
// Fracción del borde circular que debe verse para considerar un candidato.
const MIN_SCORE = 0.25;

// Bordes de la imagen con la dirección de su gradiente: [x, y, gx, gy, x, y, …]. Con
// ring = { x, y, min, max } solo mira el anillo donde puede estar el borde del disco.
function findEdges(gray, w, h, ring = null) {
  const x0 = ring ? Math.max(1, Math.floor(ring.x - ring.max)) : 1;
  const y0 = ring ? Math.max(1, Math.floor(ring.y - ring.max)) : 1;
  const x1 = ring ? Math.min(w - 2, Math.ceil(ring.x + ring.max)) : w - 2;
  const y1 = ring ? Math.min(h - 2, Math.ceil(ring.y + ring.max)) : h - 2;
  const edges = new Float32Array(Math.max(0, (x1 - x0 + 1) * (y1 - y0 + 1) * 4));
  let n = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (ring) {
        const d2 = (x - ring.x) ** 2 + (y - ring.y) ** 2;
        if (d2 < ring.min ** 2 || d2 > ring.max ** 2) continue;
      }
      const i = y * w + x;
      const dx =
        gray[i - w + 1] + 2 * gray[i + 1] + gray[i + w + 1] - gray[i - w - 1] - 2 * gray[i - 1] - gray[i + w - 1];
      const dy =
        gray[i + w - 1] + 2 * gray[i + w] + gray[i + w + 1] - gray[i - w - 1] - 2 * gray[i - w] - gray[i - w + 1];
      const m = Math.sqrt(dx * dx + dy * dy);
      if (m < MIN_EDGE) continue;
      edges[n++] = x;
      edges[n++] = y;
      edges[n++] = dx / m;
      edges[n++] = dy / m;
    }
  return edges.subarray(0, n);
}

// Cada borde vota por los centros situados a una distancia r en la dirección de su
// gradiente (transformada de Hough circular). box limita dónde puede estar el centro.
function vote(edges, w, r, box, votes) {
  const [x0, y0, x1, y1] = box;
  for (let y = y0; y <= y1; y++) votes.fill(0, y * w + x0, y * w + x1 + 1);
  for (let k = 0; k < edges.length; k += 4)
    for (let s = -r; s <= r; s += 2 * r) {
      const cx = (edges[k] + edges[k + 2] * s + 0.5) | 0;
      const cy = (edges[k + 1] + edges[k + 3] * s + 0.5) | 0;
      if (cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1) votes[cy * w + cx]++;
    }
  const peaks = [];
  const min = MIN_SCORE * 2 * Math.PI * r;
  for (let y = y0 + 1; y < y1; y++)
    for (let x = x0 + 1; x < x1; x++) {
      const i = y * w + x;
      if (!votes[i]) continue;
      let total = 0;
      for (let v = -w; v <= w; v += w) total += votes[i + v - 1] + votes[i + v] + votes[i + v + 1];
      if (total >= min) peaks.push({ x, y, r, score: total / (2 * Math.PI * r) });
    }
  return peaks;
}

const best = (peaks, keep) => {
  peaks.sort((a, b) => b.score - a.score);
  const out = [];
  for (const p of peaks) {
    if (out.length >= keep) break;
    if (out.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > p.r * 0.5)) out.push(p);
  }
  return out;
};

const half = (gray, w, h) => {
  const W = w >> 1;
  const H = h >> 1;
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = 2 * y * w + 2 * x;
      out[y * W + x] = (gray[i] + gray[i + 1] + gray[i + w] + gray[i + w + 1]) / 4;
    }
  return [out, W, H];
};

// Círculos candidatos de un fotograma: búsqueda completa a media resolución y ajuste
// fino alrededor de los mejores. Devuelve [{ x, y, r, score }] en píxeles.
export function findPlates(gray, w, h, keep = 4) {
  const [small, sw, sh] = half(gray, w, h);
  const side = Math.max(sw, sh);
  const edges = findEdges(small, sw, sh);
  const votes = new Float32Array(sw * sh);
  const coarse = [];
  for (let r = Math.round(MIN_RADIUS * side); r <= MAX_RADIUS * side; r += 2)
    coarse.push(...vote(edges, sw, r, [0, 0, sw - 1, sh - 1], votes));
  const seeds = best(coarse, keep);
  if (!seeds.length) return [];

  const fullVotes = new Float32Array(w * h);
  return seeds
    .map((seed) => {
      const [x, y, r] = [seed.x * 2, seed.y * 2, seed.r * 2];
      const near = findEdges(gray, w, h, { x, y, min: r - 12, max: r + 12 });
      const box = [Math.max(0, x - 6), Math.max(0, y - 6), Math.min(w - 1, x + 6), Math.min(h - 1, y + 6)];
      const peaks = [];
      for (let k = r - 3; k <= r + 3; k++) peaks.push(...vote(near, w, k, box, fullVotes));
      if (!peaks.length) return null;
      const top = Math.max(...peaks.map((p) => p.score));
      // Promedio de los votos más altos: da el centro con precisión menor a un píxel.
      const strong = peaks.filter((p) => p.score >= top * 0.85);
      const weight = strong.reduce((n, p) => n + p.score ** 2, 0);
      const avg = (key) => strong.reduce((n, p) => n + p[key] * p.score ** 2, 0) / weight;
      return { x: avg("x"), y: avg("y"), r: avg("r"), score: top };
    })
    .filter(Boolean);
}

// Une los candidatos en una trayectoria continua (programación dinámica). Un
// fotograma puede quedarse sin disco. Devuelve un punto o null por fotograma.
function bestPath(frames) {
  const NONE = 0.3; // puntuación de no ver el disco
  const states = frames.map((c) => [...c, null]);
  const cost = [];
  const from = [];
  states.forEach((row, i) => {
    cost.push([]);
    from.push([]);
    row.forEach((p, j) => {
      const own = p ? p.score : NONE;
      if (!i) {
        cost[i][j] = own;
        return;
      }
      let top = -Infinity;
      states[i - 1].forEach((q, k) => {
        let jump = 0;
        if (p && q) {
          // Entre dos fotogramas la barra no recorre más de medio disco.
          const d = Math.hypot(p.x - q.x, p.y - q.y) / q.r;
          jump = d * 0.4 + (d > 0.8 ? 3 : 0) + (Math.abs(p.r - q.r) / q.r) * 0.8;
        } else if (p || q) jump = 0.5;
        const total = cost[i - 1][k] + own - jump;
        if (total > top) {
          top = total;
          from[i][j] = k;
        }
      });
      cost[i][j] = top;
    });
  });
  if (!states.length) return [];
  let j = cost.at(-1).indexOf(Math.max(...cost.at(-1)));
  const path = [];
  for (let i = states.length - 1; i >= 0; i--) {
    path[i] = states[i][j];
    j = from[i][j];
  }
  return path;
}

// Trayectoria del disco que se levanta. Los discos del fondo no se mueven: si la
// mejor trayectoria está quieta, se descarta y se busca la siguiente.
export function trackPlate(candidates) {
  let pool = candidates;
  for (let attempt = 0; attempt < 5; attempt++) {
    const path = bestPath(pool);
    const seen = path.filter(Boolean);
    if (seen.length < candidates.length * 0.2) return null;
    const ys = seen.map((p) => p.y).sort((a, b) => a - b);
    const r = seen.map((p) => p.r).sort((a, b) => a - b)[seen.length >> 1];
    if (ys[Math.floor(ys.length * 0.95)] - ys[Math.floor(ys.length * 0.05)] > r * 0.7) return path;
    pool = pool.map((row, i) =>
      path[i] ? row.filter((p) => Math.hypot(p.x - path[i].x, p.y - path[i].y) > p.r * 0.3) : row,
    );
  }
  return null;
}
