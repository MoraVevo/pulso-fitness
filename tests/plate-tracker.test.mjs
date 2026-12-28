import test from "node:test";
import assert from "node:assert/strict";
import { findPlates, trackPlate } from "../dist/plate-tracker.js";

const W = 216;
const H = 384;

// Fondo con textura y discos oscuros con borde nítido.
function scene(discs) {
  const g = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let v = 150 + 12 * Math.sin(x / 9) + 10 * Math.cos(y / 13);
      // Borde suavizado en un píxel, como el de una imagen reducida.
      for (const d of discs) {
        const inside = Math.min(1, Math.max(0, d.r + 0.5 - Math.hypot(x - d.x, y - d.y)));
        v += (40 - v) * inside;
      }
      g[y * W + x] = v;
    }
  return g;
}

test("localiza el centro y el radio de un disco", () => {
  const [p] = findPlates(scene([{ x: 121, y: 236, r: 45 }]), W, H);
  assert.ok(Math.abs(p.x - 121) < 1.5 && Math.abs(p.y - 236) < 1.5, JSON.stringify(p));
  assert.ok(Math.abs(p.r - 45) < 2, JSON.stringify(p));
});

test("sigue el disco que se mueve y no el que está quieto al fondo", () => {
  const ys = Array.from({ length: 24 }, (_, i) => 236 - 100 * Math.sin((Math.PI * i) / 23));
  const candidates = ys.map((y, i) =>
    // En tres fotogramas el disco no se ve.
    findPlates(scene([{ x: 45, y: 330, r: 30 }, ...(i > 9 && i < 13 ? [] : [{ x: 140, y, r: 42 }])]), W, H),
  );
  const path = trackPlate(candidates);
  path.forEach((p, i) => {
    if (i > 9 && i < 13) assert.equal(p, null);
    else assert.ok(Math.abs(p.x - 140) < 3 && Math.abs(p.y - ys[i]) < 3, `${i}: ${JSON.stringify(p)}`);
  });
});

test("sin un disco en movimiento no inventa una trayectoria", () => {
  const still = Array.from({ length: 10 }, () => findPlates(scene([{ x: 60, y: 200, r: 35 }]), W, H));
  assert.equal(trackPlate(still), null);
  assert.equal(trackPlate(Array.from({ length: 10 }, () => findPlates(scene([]), W, H))), null);
});
