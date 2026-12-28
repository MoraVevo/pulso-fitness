import test from "node:test";
import assert from "node:assert/strict";
import { CLIP_SAMPLES, clipAt, makeClip, validClips } from "../dist/motion-clip.js";
import { bodyPose, clipStyle, legFront, mainDifference, referenceAngles, scenePoses, FLOOR_BAR_Y } from "../dist/form-pose.js";
import { reviewTechnique } from "../dist/technique-review.js";

const poseOf = (style, depth) => {
  const a = referenceAngles(style, depth);
  return { a, p: bodyPose(a, style === "squat" ? "squat" : "hinge", { barY: a.barY ?? null }) };
};
const thighLength = (leg) => Math.hypot(...leg.hip.map((v, i) => v - leg.knee[i]));
const rep = { romDeg: 60, minDeg: 5, maxDeg: 175, eccentricMs: 1500, concentricMs: 900, pauseMs: 0 };

// La referencia tiene que aprobar la misma revisión que se aplica a la persona.
test("la técnica ideal saca un 10 con los criterios de la app", () => {
  const top = poseOf("floor", 0).p.legs.left;
  const floor = poseOf("floor", 100);
  const hipStartPct = (100 * (floor.p.legs.left.hip[1] - floor.p.legs.left.knee[1])) / thighLength(top);
  const pull = reviewTechnique({
    kind: "hinge", variant: "floor",
    reps: [{ ...rep, hinge: { hipStartPct, hipsFirstPct: 0, rollCm: 0, pathCm: 0, lockoutDeg: Math.max(0, poseOf("floor", 0).a.torso), backDeg: 0 } }],
  });
  assert.equal(pull.score, 10, JSON.stringify(pull.checks.map((c) => [c.id, c.status])));
  assert.equal(pull.shinRisk, "low");

  const low = poseOf("rdl", 100);
  const hipDropPct = (100 * (top.hip[1] - low.p.legs.left.hip[1])) / thighLength(top);
  const hinge = { torsoDeg: low.a.torso, hipDropPct, barForwardCm: 0, lockoutDeg: 0, backDeg: 0 };
  const rdl = reviewTechnique({ kind: "hinge", variant: "rdl", reps: [{ ...rep, hinge }, { ...rep, hinge }] });
  assert.equal(rdl.score, 10, JSON.stringify(rdl.checks.map((c) => [c.id, c.status, c.value])));

  const { a } = poseOf("squat", 100);
  const rise = Math.max(...[90, 80, 70, 60, 50].map((d) => poseOf("squat", d).a.torso)) - a.torso;
  const posture = { thighDeg: 90 - a.thigh, torsoDeg: a.torso, shinDeg: a.shin, torsoRiseDeg: rise, heelLiftPct: 0, barShiftPct: 5 };
  const squat = reviewTechnique({ kind: "squat", reps: [{ ...rep, posture }, { ...rep, posture }] });
  assert.equal(squat.score, 10, JSON.stringify(squat.checks.map((c) => [c.id, c.status, c.value])));
});

test("en la referencia la barra sube recta, sin atravesar la pierna, y cadera y hombro suben a la vez", () => {
  for (const style of ["floor", "rdl"])
    for (let depth = 100; depth >= 0; depth -= 5) {
      const { p } = poseOf(style, depth);
      assert.ok(Math.abs(p.bar[2] - 0.1) < 0.005, `${style} ${depth}: ${p.bar[2]}`);
      assert.ok(p.bar[2] >= legFront(p.legs.left, p.bar[1]) - 0.001);
    }
  const [start, next] = [poseOf("floor", 100), poseOf("floor", 85)];
  assert.ok(Math.abs(start.p.bar[1] - FLOOR_BAR_Y) < 1e-6);
  assert.ok(next.a.torso <= start.a.torso && start.a.torso - next.a.torso < 6);
});

test("el movimiento es continuo y todas las posturas son finitas", () => {
  for (const style of ["squat", "rdl", "floor"]) {
    let last = null;
    for (let depth = 0; depth <= 100; depth++) {
      const { a, p } = poseOf(style, depth);
      const values = [a.shin, a.thigh, a.torso, ...p.bar, ...p.spine.hip, ...p.arms.left.upperDir, ...p.arms.right.foreDir];
      assert.ok(values.every(Number.isFinite), `${style} ${depth}`);
      if (last && depth > 3) assert.ok(Math.abs(a.torso - last.torso) < 5 && Math.abs(a.thigh - last.thigh) < 6, `${style} ${depth}`);
      last = a;
    }
  }
});

test("redondear la espalda conserva la inclinación entre cadera y hombro", () => {
  const angles = { shin: 5, thigh: 50, torso: 60, back: 0, bar: 0, depth: 100 };
  const tilt = ({ spine }) => Math.atan2(spine.shoulder[1] - spine.hip[2], spine.shoulder[0] - spine.hip[1]) * (180 / Math.PI);
  const [flat, round] = [0, 50].map((back) => bodyPose({ ...angles, back }, "hinge"));
  assert.ok(Math.abs(tilt(flat) - 60) < 0.01 && Math.abs(tilt(round) - 60) < 0.01);
  assert.ok(Math.abs((round.spine.tilt - round.spine.pelvis) * (180 / Math.PI) - 50) < 0.01);
});

const times = Array.from({ length: 40 }, (_, i) => i / 15);
const wave = (peak) => times.map((_, i) => peak * Math.sin((Math.PI * i) / 39));
const series = (change = {}) => ({ shin: wave(19), thigh: wave(89), torso: wave(45), back: null, bar: null, depth: wave(100), ...change });
const clip = (change) => makeClip({ type: "pull", rep: 1, times, from: 0, to: 39, series: series(change) });

test("un clip conserva el movimiento y rellena huecos cortos", () => {
  const torso = wave(45);
  torso[20] = null;
  const c = clip({ torso });
  assert.equal(c.s.length, CLIP_SAMPLES);
  assert.equal(validClips([c]), true);
  assert.ok(Math.abs(clipAt(c, 0.5).torso - 45) <= 1);
  assert.equal(clip({ thigh: wave(89).map((v, i) => (i % 3 ? null : v)) }), null);
});

test("rechaza clips dañados", () => {
  const c = clip();
  assert.equal(validClips([{ ...c, s: c.s.slice(1) }]), false);
  assert.equal(validClips([{ ...c, s: [[0, 0, 0, 0, 0, "x"], ...c.s.slice(1)] }]), false);
  assert.equal(validClips([{ ...c, type: "otro" }]), false);
  assert.equal(validClips(Array(14).fill(c)), false);
});

test("nombra la mayor diferencia y calla las que caben en el error", () => {
  assert.equal(clipStyle({ kind: "hinge", variant: "rdl" }, clip()), "floor");
  assert.match(mainDifference(clip(), "floor").text, /torso .*más erguido/);
  assert.match(mainDifference(clip({ torso: wave(68), thigh: wave(70), back: wave(50) }), "floor").text, /espalda .*más redondeada/);
  assert.equal(mainDifference(clip({ torso: wave(68), thigh: wave(75) }), "floor"), null);
  // En el rumano el disco tapa la cadera: las piernas no se juzgan.
  assert.equal(mainDifference(clip({ torso: wave(66), thigh: wave(10), shin: wave(0) }), "rdl"), null);
  const { mine, ideal } = scenePoses(clip(), "floor", 0.5);
  assert.ok(mine.spine.hip[1] < ideal.spine.hip[1], "su cadera empieza más baja");
});
