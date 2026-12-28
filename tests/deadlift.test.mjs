import test from "node:test";
import assert from "node:assert/strict";
import { analyzeDeadlift } from "../dist/deadlift.js";
import { toVideoAnalysis, validVideoAnalysis } from "../dist/kinematics.js";
import { reviewTechnique, reviewPickup } from "../dist/technique-review.js";

const FPS = 15;
const R = 0.11; // radio aparente del disco: 22.5 cm
const cm = (n) => (n * R) / 22.5;
const FLOOR = 0.62;
const TOP = 0.36;
const HANG = 0.48;
const mix = (a, b, k) => a + (b - a) * k;

// Persona de lado, mirando a la derecha. Cadera de pie en 0.42, rodilla en 0.54.
function body(torso, hipY) {
  const lm = Array.from({ length: 33 }, () => null);
  const set = (i, x, y) => {
    lm[i] = { x: x - 0.01, y, z: 0, visibility: 1 };
    lm[i + 1] = { x: x + 0.01, y, z: 0, visibility: 1 };
  };
  const rad = (torso * Math.PI) / 180;
  // Al bajar, la cadera también va hacia atrás.
  const hipX = 0.48 - 0.85 * Math.max(0, hipY - 0.42);
  set(11, hipX + 0.18 * Math.sin(rad), hipY - 0.18 * Math.cos(rad));
  set(23, hipX, hipY);
  set(25, 0.49, 0.54);
  set(27, 0.48, 0.66);
  set(29, 0.46, 0.68);
  set(31, 0.56, 0.69);
  return lm;
}

// Contorno de una espalda curvada los grados indicados.
const contour = (degrees) =>
  Array.from({ length: 18 }, (_, k) => {
    const s = (k + 1) * 0.05;
    return { s, h: 0.3 + (Math.tan((degrees * Math.PI) / 720) / 2) * 4 * s * (1 - s), x: 0.1, y: 0.1 };
  });

function recorder(back = 0) {
  const frames = [];
  const plates = [];
  const phase = (seconds, fn) => {
    const n = Math.round(seconds * FPS);
    for (let i = 0; i < n; i++) {
      const { torso, hip, x, y } = fn(i / n);
      frames.push({ t: frames.length / FPS, lm: body(torso, hip), back: contour(back) });
      plates.push({ x, y, r: R });
    }
  };
  return { frames, plates, phase };
}

const X = 0.53;
const GOOD = { hipStart: 0.49, early: 0, roll: 0, forward: 0 };
// Como en la grabación que motivó esta revisión: cadera baja, barra que rueda.
const BAD = { hipStart: 0.545, early: 0.03, roll: 5, forward: 7 };

// Barra en el suelo, colocación, tirón y bloqueo.
function pull(rec, { hipStart, early, roll, forward }) {
  const x0 = X + cm(forward);
  rec.phase(1, () => ({ torso: 55, hip: hipStart, x: x0 + cm(roll), y: FLOOR }));
  rec.phase(0.6, (p) => ({ torso: 55, hip: hipStart, x: x0 + cm(roll) * (1 - p), y: FLOOR }));
  rec.phase(0.8, () => ({ torso: 55, hip: hipStart, x: x0, y: FLOOR }));
  if (early) rec.phase(0.25, (p) => ({ torso: 55 + 11 * p, hip: hipStart - early * p, x: x0, y: FLOOR }));
  rec.phase(1.1, (p) => ({
    torso: mix(early ? 66 : 55, 2, p),
    hip: mix(hipStart - early, 0.42, p),
    x: mix(x0, X, p),
    y: mix(FLOOR, TOP, p),
  }));
  rec.phase(1, () => ({ torso: 2, hip: 0.42, x: X, y: TOP }));
}

const lower = (rec) =>
  rec.phase(1.2, (p) => ({ torso: mix(2, 55, p), hip: mix(0.42, 0.49, p), x: X, y: mix(TOP, FLOOR, p) }));

function hinge(rec, { torso = 62, drop = 0.01, away = 0, down = 1.5 } = {}) {
  const at = (k) => ({ torso: mix(2, torso, k), hip: 0.42 + drop * k, x: X + cm(away) * k, y: mix(TOP, HANG, k) });
  rec.phase(down, (p) => at(p));
  rec.phase(0.2, () => at(1));
  rec.phase(0.9, (p) => at(1 - p));
  rec.phase(0.8, () => at(0));
}

const analyze = ({ frames, plates }, withPlates = true) => {
  const record = toVideoAnalysis(analyzeDeadlift(frames, withPlates ? plates : null), {
    id: "vid-1", date: "2026-12-22", exerciseId: "deadlift", createdAt: 1,
  });
  assert.equal(validVideoAnalysis(record), true);
  return record;
};
const statusOf = (r) => Object.fromEntries(r.checks.map((c) => [c.id, c.status]));

function rdlSet(options, start = GOOD) {
  const rec = recorder();
  pull(rec, start);
  for (let i = 0; i < 4; i++) hinge(rec, options);
  lower(rec);
  // Deja la barra y se levanta sin ella.
  rec.phase(0.5, () => ({ torso: 55, hip: 0.49, x: X, y: FLOOR }));
  rec.phase(1, (p) => ({ torso: mix(55, 2, p), hip: mix(0.49, 0.42, p), x: X, y: FLOOR }));
  rec.phase(1, () => ({ torso: 2, hip: 0.42, x: X, y: FLOOR }));
  return analyze(rec);
}

function floorSet(start, reps = 3, back = 0) {
  const rec = recorder(back);
  for (let i = 0; i < reps; i++) {
    pull(rec, start);
    if (i < reps - 1) lower(rec);
  }
  return analyze(rec);
}

test("rumano: cuenta las repeticiones sin incluir levantar y dejar la barra", () => {
  const record = rdlSet();
  assert.equal(record.variant, "rdl");
  assert.equal(record.reps.length, 4);
  assert.equal(record.pulls.length, 1);
  const r = reviewTechnique(record);
  assert.equal(r.verdict, "ok", JSON.stringify(statusOf(r)));
  assert.equal(r.score, 10);
  assert.equal(reviewPickup(record).shinRisk, "low");
});

test("desde el suelo: cuenta cada tirón, incluido el primero", () => {
  const record = floorSet(GOOD);
  assert.equal(record.variant, "floor");
  assert.equal(record.reps.length, 3);
  const r = reviewTechnique(record);
  assert.equal(r.verdict, "ok", JSON.stringify(r.checks.map((c) => [c.id, c.status, c.value])));
  assert.equal(r.score, 10);
  assert.equal(r.shinRisk, "low");
  assert.equal(reviewPickup(record), null);
});

test("detecta el arranque que lleva la barra contra la espinilla", () => {
  const r = reviewTechnique(floorSet(BAD));
  const status = statusOf(r);
  assert.equal(status.hipstart, "review");
  assert.equal(status.roll, "review");
  assert.equal(status.path, "review");
  assert.notEqual(status.hipsfirst, "ok");
  assert.equal(r.shinRisk, "high");
  assert.ok(r.score <= 5, `nota ${r.score}`);
});

test("el mal arranque de un rumano se valora aparte de la serie", () => {
  const record = rdlSet({}, BAD);
  assert.equal(reviewTechnique(record).score, 10);
  assert.equal(reviewPickup(record).shinRisk, "high");
  assert.ok(reviewPickup(record).score <= 5);
});

for (const [id, name, change] of [
  ["hinge", "poca inclinación", { torso: 35 }],
  ["hipback", "cadera que baja como en sentadilla", { drop: 0.08 }],
  ["close", "barra que se aleja", { away: 9 }],
  ["descent", "bajada sin control", { down: 0.6 }],
])
  test(`rumano: detecta ${name}`, () => {
    const r = reviewTechnique(rdlSet(change));
    assert.equal(statusOf(r)[id], "review", JSON.stringify(r.checks.map((c) => [c.id, c.status, c.value])));
    assert.ok(r.score <= 7);
  });

test("tapar la cámara al final no borra repeticiones", () => {
  const rec = recorder();
  pull(rec, GOOD);
  for (const torso of [52, 66, 66, 66]) hinge(rec, { torso });
  rec.phase(2, () => ({ torso: 89, hip: 0.42, x: X, y: TOP }));
  rec.plates.fill(null, rec.plates.length - 2 * FPS);
  assert.equal(analyze(rec).reps.length, 4);
});

test("detecta la espalda redondeada y no la confunde con una recta", () => {
  const checkOf = (back) => reviewTechnique(floorSet(GOOD, 3, back)).checks.find((c) => c.id === "back").status;
  assert.equal(checkOf(8), "ok");
  assert.equal(checkOf(30), "limit");
  assert.equal(checkOf(50), "review");
});

test("guarda el movimiento de la levantada y de cada repetición para verlo en 3D", () => {
  const record = rdlSet({}, BAD);
  assert.deepEqual(record.clips.map((c) => `${c.type}${c.rep}`), ["pull1", "rep1", "rep2", "rep3", "rep4"]);
  assert.equal(record.facing, 1);
  // Al arrancar mal, el muslo empieza casi horizontal y la barra rueda hacia la persona.
  const [first] = record.clips[0].s;
  assert.ok(first[1] > 80, `muslo ${first[1]}`);
  assert.ok(first[4] >= 8, `barra ${first[4]}`);
  assert.ok(record.clips[1].s.every((row) => row[0] >= 0), "la espinilla no se inclina hacia atrás");
  assert.equal(validVideoAnalysis({ ...record, clips: [{ type: "rep" }] }), false);
  assert.equal(validVideoAnalysis({ ...record, facing: 2 }), false);
});

test("sin disco no opina sobre la barra ni sobre la espinilla", () => {
  const rec = recorder();
  for (let i = 0; i < 3; i++) hinge(rec);
  const record = analyze(rec, false);
  assert.equal(record.plateSeen, false);
  assert.equal(record.reps.length, 3);
  assert.equal(statusOf(reviewTechnique(record)).close, "unknown");
  assert.equal(reviewPickup(record), null);
});

test("un registro con medidas de peso muerto dañadas se rechaza", () => {
  const record = rdlSet();
  assert.equal(validVideoAnalysis({ ...record, variant: "sumo" }), false);
  assert.equal(validVideoAnalysis({ ...record, pulls: [{ atS: -1 }] }), false);
  assert.equal(validVideoAnalysis({ ...record, reps: [{ ...record.reps[0], hinge: { torsoDeg: "x" } }] }), false);
});
