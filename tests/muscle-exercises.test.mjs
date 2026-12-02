import test from "node:test";
import assert from "node:assert/strict";
import { exercisesForMuscleRegion } from "../dist/muscle-exercises.js";
import { exerciseMuscles } from "../dist/exercises.js";

test("filtra por región y conserva el rol directo o indirecto del catálogo", () => {
  const chest = exercisesForMuscleRegion("Pecho", "pec-clavicular");
  assert.ok(chest.some(({ exercise, role }) => exercise.id === "bench" && role === "direct"));
  assert.ok(chest.every(({ exercise }) => {
    const roles = exerciseMuscles(exercise);
    return roles.primary.includes("Pecho") || roles.secondary.includes("Pecho");
  }));

  const triceps = exercisesForMuscleRegion("Tríceps", "tri-long");
  assert.ok(triceps.some(({ exercise, role }) => exercise.id === "bench" && role === "indirect"));
  assert.ok(triceps.some(({ exercise, role }) => exercise.id === "triceps" && role === "direct"));
});

test("una región sin ejercicios no hereda ejercicios de otra región", () => {
  assert.deepEqual(exercisesForMuscleRegion("Pecho", "tri-long"), []);
});
