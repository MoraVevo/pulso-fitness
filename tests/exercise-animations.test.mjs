import test from "node:test";
import assert from "node:assert/strict";
import { exercises } from "../dist/exercises.js";
import { exercisesForMuscleRegion } from "../dist/muscle-exercises.js";
import { exerciseAnimations, animationUrl, animatedFirst } from "../dist/exercise-animations.js";
import { EXERCISE_MOTIONS } from "../dist/body-rig.js";
import { muscleInfo } from "../dist/muscle-selection.js";
import fs from "node:fs";

test("cada animación apunta a un ejercicio del catálogo y a un ejercicio del laboratorio", () => {
  const ids = new Set(exercises.map((e) => e.id));
  const lab = fs.readFileSync(new URL("../dist/animation-lab.js", import.meta.url), "utf8");
  for (const [id, key] of Object.entries(exerciseAnimations)) {
    assert.ok(ids.has(id), `${id} no está en el catálogo`);
    // "curl" es el ejercicio por omisión del laboratorio; el resto se abre por ?ejercicio=.
    assert.ok(key === "curl" || lab.includes(`${key}: "`), `${key} no está en el laboratorio`);
  }
  assert.ok(Object.keys(EXERCISE_MOTIONS).length >= Object.keys(exerciseAnimations).length);
});

test("animationUrl abre el laboratorio incrustado o devuelve null", () => {
  assert.equal(animationUrl("lateral"), "animation-lab.html?ejercicio=laterales&embed=1");
  assert.equal(animationUrl("squat"), "animation-lab.html?ejercicio=sentadilla&embed=1");
  assert.equal(animationUrl("cable-lateral"), null);
});

test("animatedFirst pone primero los animados y conserva el orden dentro de cada grupo", () => {
  const m = (id, role) => ({ exercise: { id }, role });
  const sorted = animatedFirst([m("a", "direct"), m("lateral", "direct"), m("b", "indirect"), m("curl", "indirect")]);
  assert.deepEqual(sorted.map((x) => x.exercise.id), ["lateral", "curl", "a", "b"]);
});

test("en el deltoides lateral, las elevaciones laterales encabezan la lista", () => {
  const sample = exercises.find((e) => e.id === "lateral");
  assert.ok(sample);
  const list = animatedFirst(exercisesForMuscleRegion("Deltoides", "delt-side"));
  assert.equal(list[0].exercise.id, "lateral");
  const animated = list.filter((x) => animationUrl(x.exercise.id)).length;
  assert.ok(list.slice(0, animated).every((x) => animationUrl(x.exercise.id)));
});

test("en la espalda, el remo con barra encabeza la lista", () => {
  assert.equal(animationUrl("row"), "animation-lab.html?ejercicio=remo&embed=1");
  for (const region of ["lats", "rhomboids", "teres-major"]) {
    const list = animatedFirst(exercisesForMuscleRegion("Espalda", region));
    assert.equal(list[0].exercise.id, "row", region);
  }
});

test("la sentadilla abre la lista al seleccionar cada músculo que trabaja directamente", () => {
  for (const mesh of ["Left rectus femoris", "Left vastus lateralis", "Left vastus medialis",
    "Left vastus intermedius", "Left gluteus maximus", "Left adductor magnus"]) {
    const { group, region } = muscleInfo(mesh, {});
    const [first] = animatedFirst(exercisesForMuscleRegion(group, region));
    assert.equal(first.exercise.id, "squat", mesh);
    assert.equal(first.role, "direct", mesh);
  }
  const matches = [{ exercise: { id: "lateral" }, role: "direct" }, { exercise: { id: "squat" }, role: "direct" }];
  assert.equal(animatedFirst(matches)[0].exercise.id, "squat");
});

test("la sentadilla conserva su lugar como indirecta en sóleo y lumbares", () => {
  for (const [group, region] of [["Pantorrillas", "soleus"], ["Espalda", "erectors"]]) {
    const list = animatedFirst(exercisesForMuscleRegion(group, region));
    const squatIndex = list.findIndex(({ exercise }) => exercise.id === "squat");
    assert.ok(squatIndex > 0);
    assert.equal(list[squatIndex].role, "indirect");
    assert.ok(list.slice(0, squatIndex).some(({ role }) => role === "direct"));
  }
});

test("la elevación de talones abre la guía de los gemelos y aparece también en el sóleo", () => {
  assert.equal(animationUrl("calf"), "animation-lab.html?ejercicio=pantorrillas&embed=1");
  for (const mesh of ["Medial head of right gastrocnemius", "Lateral head of left gastrocnemius"]) {
    const { group, region } = muscleInfo(mesh, {});
    const [first] = animatedFirst(exercisesForMuscleRegion(group, region));
    assert.equal(first.exercise.id, "calf", mesh);
    assert.equal(first.role, "direct", mesh);
  }
  const list = animatedFirst(exercisesForMuscleRegion("Pantorrillas", "soleus"));
  assert.equal(list[0].exercise.id, "seated-calf");
  assert.equal(list.find(({ exercise }) => exercise.id === "calf").role, "indirect");
});
