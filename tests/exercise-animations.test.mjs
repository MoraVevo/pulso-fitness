import test from "node:test";
import assert from "node:assert/strict";
import { exercises } from "../dist/exercises.js";
import { exercisesForMuscleRegion } from "../dist/muscle-exercises.js";
import { exerciseAnimations, animationUrl, animatedFirst } from "../dist/exercise-animations.js";
import { EXERCISE_MOTIONS } from "../dist/body-rig.js";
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
