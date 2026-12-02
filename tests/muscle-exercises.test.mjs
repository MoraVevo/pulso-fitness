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


test("ordena los ejercicios directos antes que los indirectos en diez grupos", () => {
  const cases = [
    ["Pecho", "pec-clavicular"], ["Espalda", "lats"], ["Deltoides", "delt-front"],
    ["Tríceps", "tri-long"], ["Bíceps", "biceps"], ["Cuádriceps", "vastus-lateral"],
    ["Isquiotibiales", "biceps-femoris"], ["Glúteos", "glute-max"],
    ["Pantorrillas", "gastrocnemius"], ["Core", "abs"],
  ];
  for (const [group, region] of cases) {
    const matches = exercisesForMuscleRegion(group, region);
    const firstIndirect = matches.findIndex(({ role }) => role === "indirect");
    assert.ok(firstIndirect === -1 || matches.slice(firstIndirect).every(({ role }) => role === "indirect"), `${group}/${region}`);
    assert.ok(matches.findIndex(({ role }) => role === "direct") < firstIndirect || firstIndirect === -1, `${group}/${region}`);
  }
});

test("mantiene los ejercicios directos arriba en todas las regiones del modelo", async () => {
  const { muscleRegions } = await import("../dist/muscle-regions.js");
  for (const [group, regions] of Object.entries(muscleRegions)) {
    for (const [region] of regions) {
      const matches = exercisesForMuscleRegion(group, region);
      const firstIndirect = matches.findIndex(({ role }) => role === "indirect");
      assert.ok(firstIndirect === -1 || matches.slice(firstIndirect).every(({ role }) => role === "indirect"), `${group}/${region}`);
      if (firstIndirect !== -1) assert.ok(matches.slice(0, firstIndirect).every(({ role }) => role === "direct"), `${group}/${region}`);
    }
  }
});
