import test from "node:test";
import assert from "node:assert/strict";
import { backProfile, backCurve } from "../dist/back-curve.js";

const W = 288, H = 512;
const HIP = [100, 300], SHOULDER = [190, 235];
const along = [SHOULDER[0] - HIP[0], SHOULDER[1] - HIP[1]];
const L = Math.hypot(...along);

// Persona inclinada mirando a la derecha (o a la izquierda) con la espalda en arco.
function scene(degrees, { mirror = false } = {}) {
  const data = new Float32Array(W * H);
  const sag = Math.tan((degrees * Math.PI) / 720) / 2;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [rx, ry] = [x - HIP[0], y - HIP[1]];
      const s = (rx * along[0] + ry * along[1]) / L ** 2;
      const out = (rx * along[1] - ry * along[0]) / L ** 2;
      // La cadera es más ancha que el hombro: no debe confundirse con una curva.
      const edge = 0.34 - 0.08 * s + sag * 4 * s * (1 - s);
      if (s > -0.2 && s < 1.15 && out > -0.4 && out < edge) data[y * W + (mirror ? W - 1 - x : x)] = 1;
    }
  const lm = Array.from({ length: 33 }, () => null);
  const put = (i, [x, y]) => (lm[i] = { x: (mirror ? W - 1 - x : x) / W, y: y / H, visibility: 1 });
  for (const i of [23, 24]) put(i, HIP);
  for (const i of [11, 12]) put(i, SHOULDER);
  put(0, [235, 240]);
  return { mask: { data, width: W, height: H }, lm };
}
const measure = (degrees, options) => {
  const { mask, lm } = scene(degrees, options);
  return backCurve(backProfile(mask, lm));
};

for (const degrees of [-20, 0, 20, 40, 60])
  test(`recupera una espalda curvada ${degrees}°`, () => {
    for (const mirror of [false, true]) {
      const value = measure(degrees, { mirror });
      assert.ok(Math.abs(value - degrees) < 5, `${value}`);
    }
  });

test("no opina si el disco tapa la espalda", () => {
  const { mask, lm } = scene(0);
  const profile = backProfile(mask, lm);
  const middle = profile[Math.floor(profile.length / 2)];
  assert.equal(backCurve(profile, { x: middle.x, y: middle.y, r: 0.08 }), null);
  assert.notEqual(backCurve(profile, { x: 0.9, y: 0.9, r: 0.08 }), null);
});

test("no opina si algo ensucia el contorno", () => {
  const { mask, lm } = scene(0);
  const profile = backProfile(mask, lm).map((p, i) => ({ ...p, h: p.h + (i % 3 ? 0 : 0.12) }));
  assert.equal(backCurve(profile), null);
  assert.equal(backCurve(null), null);
  assert.equal(backProfile(mask, null), null);
});
