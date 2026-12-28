import test from "node:test";
import assert from "node:assert/strict";
import { cleanPose, smoothQuadratic } from "../dist/pose-cleanup.js";
import { segmentReps } from "../dist/kinematics.js";

const FPS = 15;
// Sentadilla de lado: el tobillo queda fijo y la cadera y la rodilla bajan y suben.
function squat(seconds = 9) {
  return Array.from({ length: seconds * FPS }, (_, i) => {
    const t = i / FPS;
    const depth = (1 - Math.cos((2 * Math.PI * t) / 3)) / 2;
    const p = (x, y) => ({ x, y, visibility: 0.99 });
    const lm = Array.from({ length: 33 }, () => p(0.5, 0.5));
    for (const s of [0, 1]) {
      lm[11 + s] = p(0.5 - 0.05 * depth, 0.2 + 0.18 * depth);
      lm[23 + s] = p(0.5 + 0.12 * depth, 0.45 + 0.18 * depth);
      lm[25 + s] = p(0.5 - 0.08 * depth, 0.65 + 0.02 * depth);
      lm[27 + s] = p(0.5, 0.85);
    }
    return { t, lm };
  });
}
const copy = (frames) => structuredClone(frames);
const worst = (a, b, j) =>
  Math.max(...a.map((f, i) => Math.hypot(f.lm[j].x - b[i].lm[j].x, f.lm[j].y - b[i].lm[j].y)));

test("un movimiento limpio queda casi igual, también en el fondo", () => {
  const real = squat();
  const { frames, corrected } = cleanPose(real, 0.5625);
  assert.equal(corrected, 0);
  for (const j of [11, 23, 25, 27]) assert.ok(worst(frames, real, j) < 0.003, `punto ${j}`);
});

test("corrige saltos aislados y de varios fotogramas", () => {
  const real = squat();
  const noisy = copy(real);
  for (const i of [20, 41, 42, 43, 70, 90, 91]) {
    noisy[i].lm[25].x += 0.15;
    noisy[i].lm[27].y -= 0.2;
  }
  const { frames, corrected } = cleanPose(noisy);
  assert.ok(corrected >= 14);
  assert.ok(worst(frames, real, 25) < 0.03);
  assert.ok(worst(frames, real, 27) < 0.03);
});

test("no modifica los fotogramas recibidos y conserva sus otros datos", () => {
  const source = squat().map((f) => ({ ...f, plates: [1] }));
  const before = copy(source);
  const { frames } = cleanPose(source);
  assert.deepEqual(source, before);
  assert.deepEqual(frames[3].plates, [1]);
});

test("sin cuerpo no inventa nada", () => {
  const frames = squat();
  for (let i = 30; i < 60; i++) frames[i].lm = null;
  const { frames: out } = cleanPose(frames);
  assert.ok(out.slice(30, 60).every((f) => f.lm === null));
  assert.equal(cleanPose([]).corrected, 0);
});

test("suavizar no recorta el punto más bajo", () => {
  const xs = Array.from({ length: 21 }, (_, i) => (i - 10) ** 2);
  assert.ok(Math.abs(smoothQuadratic(xs)[10]) < 1e-9);
});

test("la última repetición cuenta si el video se corta casi arriba, no a media subida", () => {
  const cycle = Array.from({ length: 45 }, (_, i) => 125 + 50 * Math.cos((2 * Math.PI * i) / 45));
  const top = Array(10).fill(175);
  const base = [...top, ...cycle, ...top, ...cycle, ...top];
  const upTo = (deg) => cycle.slice(0, cycle.findIndex((v, i) => i > 23 && v >= deg) + 1);
  assert.equal(segmentReps([...base, ...upTo(158)]).length, 3);
  assert.equal(segmentReps([...base, ...upTo(130)]).length, 2);
});
