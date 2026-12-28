import test from "node:test";
import assert from "node:assert/strict";
import { straightening, straightPoint, straightenFrames, cssMatrix, DEFAULT_CORNERS } from "../dist/straighten.js";
import { analyzeLift } from "../dist/kinematics.js";
import { analyzePullup } from "../dist/pullup.js";
import { simulate } from "./pullup-sim.mjs";

const rad = (d) => (d * Math.PI) / 180;
// Cámara de celular: x a la derecha, y arriba, z hacia ella; la escena mira de frente.
function camera({ height = 0.9, dist = 3, pitch = 0, yaw = 0, roll = 0, focal = 0.83, aspect = 9 / 16 } = {}) {
  const [w, h] = [Math.min(1, aspect), Math.min(1, 1 / aspect)];
  return ([x, y, z = 0]) => {
    const [X, Z] = [x * Math.cos(rad(yaw)) - z * Math.sin(rad(yaw)), dist - x * Math.sin(rad(yaw)) - z * Math.cos(rad(yaw))];
    const dy = y - height;
    const depth = Z * Math.cos(rad(pitch)) + dy * Math.sin(rad(pitch));
    const u = (focal * X) / depth, v = (-focal * (dy * Math.cos(rad(pitch)) - Z * Math.sin(rad(pitch)))) / depth;
    return [(w / 2 + u * Math.cos(rad(roll)) - v * Math.sin(rad(roll))) / w, (h / 2 + u * Math.sin(rad(roll)) + v * Math.cos(rad(roll))) / h];
  };
}
const DOOR = [[-0.5, 1.9, -1], [0.4, 1.9, -1], [0.4, 0.1, -1], [-0.5, 0.1, -1]];
const VIEWS = [
  { roll: 6 }, { roll: -10 }, { height: 0.08, pitch: 15 }, { height: 0.08, dist: 2.5, pitch: 20, roll: 5 }, { height: 1.7, pitch: -15 },
  { yaw: 20 }, { yaw: -30, dist: 3.5 }, { yaw: 20, pitch: 14, height: 0.08, roll: 4 }, { aspect: 16 / 9, roll: 7, yaw: 15 },
];

const angle = (a, b, c) => {
  const [u, v] = [[a.x - b.x, a.y - b.y], [c.x - b.x, c.y - b.y]];
  return (Math.acos((u[0] * v[0] + u[1] * v[1]) / Math.hypot(...u) / Math.hypot(...v)) * 180) / Math.PI;
};

test("una puerta en la pared del fondo recupera los ángulos del cuerpo", () => {
  for (const view of VIEWS) {
    const aspect = view.aspect ?? 9 / 16;
    const see = camera(view);
    const fix = straightening(DOOR.map(see), aspect);
    assert.equal(fix.error, undefined, JSON.stringify(view));
    const [w, h] = [Math.min(1, aspect), Math.min(1, 1 / aspect)];
    const body = [[0.1, 0.1], [0.3, 0.5], [-0.12, 0.5], [0.2, 0.95]].map((p) => {
      const [x, y] = see(p);
      return straightPoint({ x: x * w, y: y * h }, fix.matrix);
    });
    const [ankle, knee, hip, shoulder] = body;
    assert.ok(Math.abs(knee.y - hip.y) / Math.abs(knee.x - hip.x) < 0.01, `${JSON.stringify(view)} muslo`);
    const real = angle({ x: 0.1, y: 0.1 }, { x: 0.3, y: 0.5 }, { x: -0.12, y: 0.5 });
    assert.ok(Math.abs(angle(ankle, knee, hip) - real) < 0.5, `${JSON.stringify(view)} rodilla`);
    const lean = (Math.atan2(shoulder.x - hip.x, hip.y - shoulder.y) * 180) / Math.PI;
    assert.ok(Math.abs(lean - (Math.atan2(0.32, 0.45) * 180) / Math.PI) < 0.5, `${JSON.stringify(view)} torso`);
  }
});

test("unos píxeles de error al poner las esquinas apenas cambian los ángulos", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  const see = camera({ roll: 5, pitch: 14, height: 0.08 });
  for (let n = 0; n < 60; n++) {
    const fix = straightening(DOOR.map(see).map(([x, y]) => [x + rnd() * 0.006, y + rnd() * 0.004]), 9 / 16);
    const [a, b] = [[-0.2, 0.5], [0.25, 0.5]].map((p) => {
      const [x, y] = see(p);
      return straightPoint({ x: x * 0.5625, y }, fix.matrix);
    });
    assert.ok(Math.abs((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) < 2.5);
  }
});

test("un rectángulo ya recto no cambia nada", () => {
  const { matrix, roll, pitch, yaw } = straightening(DEFAULT_CORNERS, 9 / 16);
  for (const v of [roll, pitch, yaw]) assert.ok(Math.abs(v) < 1e-9);
  const p = straightPoint({ x: 0.2, y: 0.8, r: 0.05, visibility: 0.9 }, matrix);
  assert.ok(Math.abs(p.x - 0.2) + Math.abs(p.y - 0.8) + Math.abs(p.r - 0.05) < 1e-9);
  assert.equal(p.visibility, 0.9);
  assert.match(cssMatrix(matrix, 270, 480), /^matrix3d\(1,0,0,0,0,1,0,0,0,0,1,0,/);
});

test("rechaza lo que no puede ser un rectángulo del fondo", () => {
  const err = (c) => straightening(c, 9 / 16).error;
  assert.equal(err([[0.3, 0.3], [0.7, 0.7], [0.7, 0.3], [0.3, 0.7]]), "shape");
  assert.equal(err([[0.45, 0.45], [0.55, 0.45], [0.55, 0.5], [0.45, 0.5]]), "small");
  assert.equal(err([[0.1, 0.1], [0.6, 0.35], [0.9, 0.9], [0.4, 0.6]]), "shape");
  assert.equal(err(DOOR.map(camera({ yaw: 50, dist: 2.4 }))), "side");
});

test("en una serie completa, ladear el celular deja de cambiar la sentadilla", () => {
  const see = camera({ roll: 8, pitch: 14, height: 0.08 });
  const film = (cam) =>
    Array.from({ length: 135 }, (_, i) => {
      const k = (1 - Math.cos((2 * Math.PI * i) / 45)) / 2;
      const joints = { 11: [0.16 * k, 1.42 - 0.42 * k], 15: [0.16 * k, 1.42 - 0.42 * k], 23: [-0.3 * k, 0.93 - 0.42 * k], 25: [0.04 + 0.2 * k, 0.5], 27: [0, 0.08], 29: [-0.05, 0.03], 31: [0.18, 0.02], 0: [0.24 * k + 0.05, 1.6 - 0.4 * k] };
      const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
      for (const [j, p] of Object.entries(joints))
        for (const s of j === "0" ? [0] : [0, 1]) {
          const [x, y] = cam(p);
          lm[+j + s] = { x, y, visibility: 0.95 };
        }
      return { t: i / 15, lm };
    });
  const thigh = (frames) => analyzeLift(frames, { kind: "squat", aspect: 9 / 16 }).reps.map((r) => r.posture.thighDeg);
  const real = thigh(film(camera()));
  const tilted = film(see);
  const { matrix } = straightening(DOOR.map(see), 9 / 16);
  const fixed = thigh(straightenFrames(tilted, 9 / 16, matrix));
  assert.equal(fixed.length, real.length);
  assert.ok(Math.abs(thigh(tilted)[0] - real[0]) > 5);
  fixed.forEach((v, i) => assert.ok(Math.abs(v - real[i]) < 1.5, `${v} frente a ${real[i]}`));
});

test("en dominadas la corrección manual sustituye a la del cuerpo", () => {
  const { frames } = simulate({ noise: 0.001 });
  const level = simulate({ noise: 0.001, camY: 1.2, aim: 0 }).frames;
  const a = analyzePullup(level, { aspect: 9 / 16, estaturaCm: 175, leveled: true });
  assert.equal(a.tiltDeg, 0);
  assert.equal(a.reps.length, 4);
  assert.ok(analyzePullup(frames, { aspect: 9 / 16 }).tiltDeg > 5);
});
