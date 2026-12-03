import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { muscleInfo, weeklyMuscleIntensity } from "../dist/muscle-selection.js";
import { trainingStats } from "../dist/core.js";

const breakdown = {
  Pecho: { regions: { "pec-clavicular": { direct: 3, indirect: 1 } }, unspecified: { total: 0 } },
  Bíceps: {
    regions: { biceps: { direct: 4, indirect: 2 }, brachialis: { direct: 2, indirect: 1 } },
    unspecified: { total: 0 },
  },
  Cuádriceps: { regions: { "vastus-lateral": { direct: 2, indirect: 0 } }, unspecified: { total: 0 } },
};

test("la escala suma series directas e indirectas y se limita a 12", () => {
  const info = muscleInfo("Clavicular part of left pectoralis major", breakdown);
  assert.equal(weeklyMuscleIntensity(info), 4 / 12);
  assert.equal(weeklyMuscleIntensity({ ...info, direct: 20, indirect: 5 }), 1);
  assert.equal(weeklyMuscleIntensity({ ...info, direct: 30, indirect: 8 }), 1);
  assert.equal(weeklyMuscleIntensity({ ...info, direct: 0, indirect: 0 }), 0);
  assert.equal(weeklyMuscleIntensity(muscleInfo("Left pectoralis minor", breakdown)), null);
  assert.equal(weeklyMuscleIntensity({ ...info, dataState: "unspecified" }), null);
});

test("el lunes empieza una semana sin las series del domingo", () => {
  const sessions = [{ date: "2026-11-29", finished: true, exercises: [{ exerciseId: "bench", sets: [{ kg: 50, reps: 8, done: true }] }] }];
  const sunday = trainingStats(sessions, "2026-11-29", "week").muscleBreakdown;
  const monday = trainingStats(sessions, "2026-11-30", "week").muscleBreakdown;
  assert.equal(weeklyMuscleIntensity(muscleInfo("Clavicular part of left pectoralis major", sunday)), 1 / 12);
  assert.equal(weeklyMuscleIntensity(muscleInfo("Clavicular part of left pectoralis major", monday)), 0);
});

test("las regiones explícitas conservan las series directas e indirectas", () => {
  const chest = muscleInfo("Clavicular part of left pectoralis major", breakdown);
  assert.equal(chest.label, "Pectoral mayor · porción clavicular");
  assert.equal(chest.group, "Pecho");
  assert.equal(chest.region, "pec-clavicular");
  assert.equal(chest.direct, 3);
  assert.equal(chest.indirect, 1);
  assert.equal(chest.dataState, "recorded");

  const brachialis = muscleInfo("Left brachialis", breakdown);
  assert.equal(brachialis.label, "Braquial");
  assert.equal(brachialis.direct, 2);
  assert.equal(brachialis.indirect, 1);
  assert.equal(muscleInfo("Left vastus lateralis", breakdown).indirect, 0);
});

test("las cabezas con una sola región declaran que el conteo es compartido", () => {
  for (const name of ["Long head of left biceps brachii", "Short head of right biceps brachii"]) {
    const info = muscleInfo(name, breakdown);
    assert.equal(info.direct, 4);
    assert.equal(info.indirect, 2);
    assert.match(info.shared, /no|conjunto|cabezas/i);
  }
});

test("no sustituye una subregión sin datos por el total del grupo", () => {
  const result = muscleInfo("Left brachialis", {
    Bíceps: { direct: 12, indirect: 7, regions: {}, unspecified: { total: 3 } },
  });
  assert.equal(result.direct, 0);
  assert.equal(result.indirect, 0);
  assert.equal(result.dataState, "unspecified");
  assert.equal(result.region, "brachialis");

  assert.equal(muscleInfo("Left brachialis", {
    Bíceps: { regions: {}, unspecified: { total: 0 } },
  }).dataState, "zero");
  assert.equal(muscleInfo("Left brachialis", {}).dataState, "no-records");
});

test("las piezas sin correspondencia tienen nombre español y no muestran volumen inventado", () => {
  const pectoralisMinor = muscleInfo("Left pectoralis minor", breakdown);
  assert.equal(pectoralisMinor.label, "Pectoral menor");
  assert.equal(pectoralisMinor.region, null);
  assert.equal(pectoralisMinor.dataState, "unmapped");
  assert.equal(pectoralisMinor.direct, 0);

  const tendon = muscleInfo("Left calcaneal tendon", breakdown);
  assert.equal(tendon.label, "Tendón calcáneo");
  assert.equal(tendon.isMuscle, false);
  assert.equal(tendon.dataState, "unmapped");
});

test("las 362 mallas del modelo tienen nombre traducido", () => {
  const binary = readFileSync(new URL("../dist/anatomy/muscles.glb", import.meta.url));
  assert.equal(binary.toString("ascii", 0, 4), "glTF");
  const jsonLength = binary.readUInt32LE(12);
  const gltf = JSON.parse(binary.subarray(20, 20 + jsonLength).toString());
  const meshNames = gltf.nodes
    .filter((node) => node.mesh !== undefined)
    .map((node) => node.extras?.name || node.name)
    .filter(Boolean);
  assert.equal(meshNames.length, 362);
  for (const name of meshNames) {
    const info = muscleInfo(name, {});
    assert.ok(info.label && !info.label.includes("sin nombre traducido"), name);
    assert.ok(!/\b(left|right)\b/i.test(info.label), name);
  }
});

test("el trapecio ascendente corresponde a la región inferior y conserva el aviso de series sin detalle", () => {
  const breakdown = { Trapecios: { regions: { "trap-lower": { direct: 2, indirect: 1 } }, unspecified: { total: 3 } } };
  const lower = muscleInfo("Ascending part of left trapezius", breakdown);
  assert.equal(lower.region, "trap-lower");
  assert.equal(lower.direct, 2);
  assert.equal(lower.unspecified, 3);
  assert.equal(muscleInfo("Descending part of right trapezius", breakdown).region, "trap-upper");
});


test("las nuevas mallas usan el detalle anatómico correspondiente", () => {
  const data = {
    Cuello: { regions: { sternocleidomastoid: { direct: 2, indirect: 0 } } },
    Espalda: { regions: { infraspinatus: { direct: 0, indirect: 3 } } },
    Core: { regions: { obliques: { direct: 0, indirect: 2 } } },
    Antebrazos: { regions: { "finger-flexors": { direct: 0, indirect: 4 }, "finger-extensors": { direct: 1, indirect: 0 }, "forearm-flexors": { direct: 2, indirect: 0 } } },
  };
  for (const [name, region, direct, indirect] of [
    ["Left sternocleidomastoid", "sternocleidomastoid", 2, 0],
    ["Left infraspinatus muscle", "infraspinatus", 0, 3],
    ["Right external oblique", "obliques", 0, 2],
    ["Left internal oblique", "obliques", 0, 2],
    ["Left flexor digitorum profundus", "finger-flexors", 0, 4],
    ["Right extensor digitorum", "finger-extensors", 1, 0],
    ["Left flexor carpi radialis", "forearm-flexors", 2, 0],
  ]) {
    const info = muscleInfo(name, data);
    assert.equal(info.region, region);
    assert.equal(info.direct, direct);
    assert.equal(info.indirect, indirect);
  }
});


test("el modelo conecta serrato, tibial anterior y erectores lumbares", () => {
  for (const [name, group, region] of [["Left serratus anterior", "Serrato", "serratus-anterior"], ["Right tibialis anterior", "Tibiales", "tibialis-anterior"], ["Left iliocostalis lumborum", "Espalda", "erectors"]]) {
    const info = muscleInfo(name, { [group]: { regions: { [region]: { direct: 2, indirect: 0 } } } });
    assert.equal(info.region, region);
    assert.equal(info.direct, 2);
  }
});

test("las mallas de redondo mayor y menor se asignan a regiones separadas de Espalda", () => {
  const data = { Espalda: { regions: {
    "teres-major": { direct: 2, indirect: 0 },
    "teres-minor": { direct: 0, indirect: 2 },
  } } };
  for (const [name, region, direct, indirect] of [
    ["Left teres major", "teres-major", 2, 0],
    ["Right teres minor", "teres-minor", 0, 2],
  ]) {
    const info = muscleInfo(name, data);
    assert.equal(info.group, "Espalda");
    assert.equal(info.region, region);
    assert.equal(info.direct, direct);
    assert.equal(info.indirect, indirect);
  }
});
