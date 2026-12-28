import test from "node:test";
import assert from "node:assert/strict";
import { analyzePullup } from "../dist/pullup.js";
import { cleanPose } from "../dist/pose-cleanup.js";
import { toVideoAnalysis, validVideoAnalysis } from "../dist/kinematics.js";
import { reviewTechnique } from "../dist/technique-review.js";
import { simulate } from "./pullup-sim.mjs";

const ASPECT = 9 / 16;
const run = (o = {}) => {
  const sim = simulate({ noise: 0.002, ...o });
  const aspect = o.aspect ?? ASPECT;
  const analysis = analyzePullup(cleanPose(sim.frames, aspect).frames, { aspect, estaturaCm: 175 });
  const record = toVideoAnalysis(analysis, { id: "p", date: "2026-12-28", exerciseId: "pullup", createdAt: 1 });
  return { ...sim, analysis, record, review: reviewTechnique(record) };
};
const status = (r) => Object.fromEntries(r.review.checks.map((c) => [c.id, c.status]));

test("una serie limpia desde el suelo se cuenta y se aprueba, de frente y de espalda", () => {
  for (const view of ["front", "back"]) {
    const r = run({ view });
    assert.equal(r.record.summary.repCount, 4);
    assert.equal(validVideoAnalysis(r.record), true);
    assert.ok(r.review.score >= 9, `${view}: nota ${r.review.score}`);
    assert.ok(Math.abs(r.analysis.tiltDeg - r.pitch) < 8);
  }
});

test("la barbilla se distingue a cualquier distancia, lente o inclinación", () => {
  for (const view of ["front", "back"])
    for (const o of [{ dist: 2.5 }, { dist: 4.5 }, { focal: 1 }, { focal: 0.6 }, { camY: 1.2 }, { aim: 5 }, { aim: -4 },
      { limbs: [1.06, 0.97, 1, 1] }, { limbs: [0.95, 1.03, 1, 0.98] }, { knees: 0 }, { knees: 90 }, { yaw: 15 }, { height: 1.6 }, { aspect: 16 / 9, dist: 3.5 }]) {
      const [full, short] = [0.02, -0.18].map((chinOver) => run({ ...o, view, chinOver }));
      const name = `${view} ${JSON.stringify(o)}`;
      assert.equal(full.record.summary.repCount, 4, name);
      assert.equal(short.record.summary.repCount, 4, name);
      assert.equal(status(full).chin, "ok", name);
      assert.notEqual(status(short).chin, "ok", name);
      const drop = full.record.reps[0].pull.chinCm - short.record.reps[0].pull.chinCm;
      assert.ok(Math.abs(drop - 20) < 9, `${name}: ${drop}`);
    }
});

test("la barbilla se sigue aunque la barra tape la cara arriba", () => {
  const sim = simulate({ noise: 0.002 });
  const top = Math.min(...sim.frames.map((f) => f.lm[23].y));
  const hidden = sim.frames.map((f) =>
    f.lm[23].y < top + 0.05 ? { ...f, lm: f.lm.map((p, i) => (i <= 10 ? { ...p, y: p.y + 0.03, visibility: 0.1 } : p)) } : f,
  );
  const chin = (frames) => analyzePullup(frames, { aspect: ASPECT, estaturaCm: 175 }).reps[0].pull.chinCm;
  assert.ok(Math.abs(chin(hidden) - chin(sim.frames)) < 2);
});

test("distingue no estirar los brazos, tirar de un lado, patear y bajar de golpe", () => {
  for (const view of ["front", "back"]) {
    assert.equal(status(run({ view, hangElbow: 110 })).hang, "review");
    assert.equal(status(run({ view, uneven: 20 })).uneven, "review");
    assert.equal(status(run({ view, swing: 0.3, kick: 60 })).kick, "review");
    assert.notEqual(status(run({ view, down: 0.5 })).descent, "ok");
    const good = status(run({ view }));
    assert.deepEqual([good.hang, good.uneven, good.swing, good.kick, good.descent], ["ok", "ok", "ok", "ok", "ok"]);
  }
});

test("soltar la barra arriba cuenta la repetición, sin inventar su bajada", () => {
  const r = run({ drop: true });
  assert.equal(r.record.summary.repCount, 4);
  assert.equal(r.record.reps.at(-1).eccentricMs, 0);
  assert.equal(status(r).descent, "ok");
});

test("de lado cuenta, pero no da nota", () => {
  const r = run({ view: "side" });
  assert.equal(r.record.summary.repCount, 4);
  assert.equal(r.review.reason, "view");
});

test("sin nadie colgado no hay repeticiones ni errores", () => {
  const standing = simulate({ reps: 0 }).frames.slice(0, 10);
  assert.equal(analyzePullup(standing, { aspect: ASPECT }).reps.length, 0);
  assert.equal(analyzePullup([], { aspect: ASPECT }).reps.length, 0);
  assert.equal(analyzePullup(simulate().frames.map((f) => ({ ...f, lm: null })), { aspect: ASPECT }).reps.length, 0);
  assert.equal(validVideoAnalysis({ ...run().record, reps: [{ romDeg: 1 }] }), false);
});
