import test from "node:test";
import assert from "node:assert/strict";
import { analyzeLift, toVideoAnalysis, validVideoAnalysis } from "../dist/kinematics.js";
import { reviewTechnique, reviewPickup } from "../dist/technique-review.js";

const FPS = 15;
const rad = (d) => (d * Math.PI) / 180;
const mix = (a, b, k) => a + (b - a) * k;

// Cuerpo de lado, mirando a la izquierda, construido desde el tobillo con ángulos
// conocidos. thigh: muslo sobre la horizontal; shin y torso: desde la vertical.
function body({ thigh, shin, torso, heel = 0, spread = 0.02, shift = 0 }) {
  const lm = Array.from({ length: 33 }, () => null);
  const pt = (x, y) => ({ x, y, z: 0, visibility: 1 });
  const ankle = [0.6, 0.85];
  const knee = [ankle[0] - 0.2 * Math.sin(rad(shin)), ankle[1] - 0.2 * Math.cos(rad(shin))];
  const hip = [knee[0] + 0.2 * Math.cos(rad(thigh)), knee[1] - 0.2 * Math.sin(rad(thigh))];
  const shoulder = [hip[0] - 0.25 * Math.sin(rad(torso)) + shift, hip[1] - 0.25 * Math.cos(rad(torso))];
  const set = (i, [x, y], dx) => {
    lm[i] = pt(x - dx / 2, y);
    lm[i + 1] = pt(x + dx / 2, y);
  };
  set(11, shoulder, spread);
  set(23, hip, 0.01);
  set(25, knee, 0.01);
  set(27, ankle, 0.01);
  set(29, [ankle[0] + 0.02, 0.88 - heel], 0.01);
  set(31, [ankle[0] - 0.07, 0.89], 0.01);
  return lm;
}

// Serie de reps con 1 s de pie, bajada, 0.3 s de fondo y 1.2 s de subida.
function series(overrides = {}, perRep = []) {
  const frames = [];
  let t = 0;
  const reps = Math.max(4, perRep.length);
  for (let k = 0; k < reps; k++) {
    const o = { thigh: 5, shin: 28, torso: 32, heel: 0, shift: 0, down: 1.8, dive: 0, top: 88, ...overrides, ...perRep[k] };
    const at = (depth, extra = 0) =>
      body({
        thigh: mix(o.top, o.thigh, depth),
        shin: mix(o.top === 88 ? 3 : 25, o.shin, depth),
        torso: mix(5, o.torso, depth) + extra,
        heel: o.heel * depth,
        shift: o.shift * depth,
        spread: o.spread,
      });
    const phase = (seconds, fn) => {
      const n = Math.round(seconds * FPS);
      for (let i = 0; i < n; i++) {
        frames.push({ t, lm: fn(i / n) });
        t += 1 / FPS;
      }
    };
    phase(1, () => at(0));
    phase(o.down, (p) => at(p));
    phase(0.3, () => at(1));
    phase(1.2, (p) => at(1 - p, o.dive * Math.sin(Math.PI * Math.min(1, p * 1.6))));
  }
  for (let i = 0; i < FPS; i++, t += 1 / FPS) frames.push({ t, lm: body({ thigh: 88, shin: 3, torso: 5 }) });
  return frames;
}

const record = (frames) =>
  toVideoAnalysis(analyzeLift(frames, { estaturaCm: 175 }), {
    id: "vid-1", date: "2026-12-22", exerciseId: "squat", createdAt: 1,
  });
const review = (...args) => reviewTechnique(record(series(...args)));
const statusOf = (r) => Object.fromEntries(r.checks.map((c) => [c.id, c.status]));

test("mide los ángulos con los que se construyó el cuerpo", () => {
  const rec = record(series());
  assert.equal(rec.reps.length, 4);
  assert.equal(validVideoAnalysis(rec), true);
  for (const { posture } of rec.reps) {
    assert.ok(Math.abs(posture.thighDeg - 5) <= 4, `muslo ${posture.thighDeg}`);
    assert.ok(Math.abs(posture.torsoDeg - 32) <= 2, `torso ${posture.torsoDeg}`);
    assert.ok(Math.abs(posture.shinDeg - 28) <= 2, `espinilla ${posture.shinDeg}`);
  }
});

test("una serie correcta queda con todos los criterios en rango", () => {
  const r = review();
  assert.equal(r.verdict, "ok", JSON.stringify(statusOf(r)));
  assert.equal(r.okCount, 8);
});

for (const [id, name, change] of [
  ["depth", "profundidad corta", { thigh: 35 }],
  ["torso", "torso muy inclinado", { torso: 65 }],
  ["rise", "cadera que sube antes que el pecho", { dive: 25 }],
  ["heels", "talones levantados", { heel: 0.08 }],
  ["descent", "bajada sin control", { down: 0.6 }],
  ["bar", "carga que se va hacia delante", { shift: -0.12 }],
  ["lockout", "sin extenderse arriba", { top: 45 }],
])
  test(`detecta ${name}`, () => {
    const r = review(change);
    assert.equal(statusOf(r)[id], "review", JSON.stringify(r.checks.map((c) => [c.id, c.status, c.value])));
    assert.equal(r.verdict, "review");
  });

test("señala la repetición que perdió profundidad sin suspender toda la serie", () => {
  const r = review({}, [{}, {}, {}, {}, { thigh: 30 }]);
  const by = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  assert.equal(by.consistency.status, "review");
  assert.deepEqual(by.consistency.reps, [5]);
  assert.equal(by.depth.status, "limit");
  assert.deepEqual(by.depth.reps, [5]);
});

test("bajar más que el resto no cuenta como fallo", () => {
  assert.equal(statusOf(review({}, [{}, {}, {}, { thigh: -20 }])).consistency, "ok");
});

test("no revisa como sentadilla un movimiento en el que la cadera no baja", () => {
  const r = review({ thigh: 75, shin: 50, torso: 60 });
  assert.equal(r.verdict, "unknown");
  assert.equal(r.reason, "movement");
});

test("no opina si la cámara no está de lado o faltan articulaciones", () => {
  const diagonal = review({ spread: 0.2 });
  assert.equal(diagonal.verdict, "unknown");
  assert.equal(diagonal.reason, "view");

  const hidden = series();
  for (const f of hidden) for (const i of [11, 12]) f.lm[i].visibility = 0.1;
  const r = reviewTechnique(record(hidden));
  assert.equal(statusOf(r).torso, "unknown");
  assert.equal(r.checks.find((c) => c.id === "torso").value, "No se pudo medir");
});

test("los registros sin postura y los de press no se revisan", () => {
  const rec = record(series());
  assert.equal(reviewTechnique({ ...rec, kind: "bench" }), null);
  assert.equal(reviewTechnique({ ...rec, reps: rec.reps.map(({ posture, ...r }) => r) }), null);
  assert.equal(reviewTechnique(null), null);
});

test("la nota va de 1 a 10 y no contradice los criterios", () => {
  assert.equal(review().score, 10);
  const slightly = review({ thigh: 16 });
  assert.equal(slightly.verdict, "limit");
  assert.ok(slightly.score < 10 && slightly.score >= 7, `nota ${slightly.score}`);
  const oneFault = review({ thigh: 35 });
  assert.ok(oneFault.score <= 7, `nota ${oneFault.score}`);
  const awful = review({ thigh: 45, torso: 80, dive: 25, down: 0.5, heel: 0.1 });
  assert.ok(awful.score < oneFault.score && awful.score >= 1, `nota ${awful.score}`);
  assert.equal(review({ spread: 0.2 }).score, null);
});
