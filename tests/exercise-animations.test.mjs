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
  assert.equal(animationUrl("pullup"), "animation-lab.html?ejercicio=dominadas&embed=1");
  assert.equal(animationUrl("chinup"), "animation-lab.html?ejercicio=dominadasSupinas&embed=1");
  assert.equal(animationUrl("lateral"), "animation-lab.html?ejercicio=laterales&embed=1");
  assert.equal(animationUrl("squat"), "animation-lab.html?ejercicio=sentadilla&embed=1");
  assert.equal(animationUrl("cable-lateral"), null);
});

test("dominadas aparece en el laboratorio y en la guía de dorsales", () => {
  const html = fs.readFileSync(new URL("../dist/animation-lab.html", import.meta.url), "utf8");
  assert.match(html, /data-exercise="pullup"/);
  assert.match(html, /data-exercise="chinup"/);
  for (const id of ["pullup", "chinup"]) {
    const entry = exercisesForMuscleRegion("Espalda", "lats").find(({ exercise }) => exercise.id === id);
    assert.ok(entry);
    assert.equal(entry.role, "direct");
  }
});

test("el hip thrust con barra aparece como directo en el glúteo mayor", () => {
  const html = fs.readFileSync(new URL("../dist/animation-lab.html", import.meta.url), "utf8");
  assert.match(html, /data-exercise="hipthrust"/);
  assert.equal(animationUrl("hipthrust"), "animation-lab.html?ejercicio=hipthrust&embed=1");
  assert.equal(animationUrl("machine-hipthrust"), null);
  const glutes = animatedFirst(exercisesForMuscleRegion("Glúteos", "glute-max"));
  assert.equal(glutes.find(({ exercise }) => exercise.id === "hipthrust").role, "direct");
  const { group, region } = muscleInfo("Right semimembranosus", {});
  const hamstrings = animatedFirst(exercisesForMuscleRegion(group, region));
  assert.equal(hamstrings[0].role, "direct");
  assert.equal(hamstrings.find(({ exercise }) => exercise.id === "hipthrust").role, "indirect");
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

test("los encogimientos abren su animación desde el trapecio superior", () => {
  const html = fs.readFileSync(new URL("../dist/animation-lab.html", import.meta.url), "utf8");
  assert.match(html, /data-exercise="shrug"/);
  assert.equal(animationUrl("shrug"), "animation-lab.html?ejercicio=encogimientos&embed=1");
  const entry = exercisesForMuscleRegion("Trapecios", "trap-upper").find(({ exercise }) => exercise.id === "shrug");
  assert.equal(entry?.role, "direct");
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

test("la búlgara abre su animación desde cuádriceps y glúteo mayor", () => {
  const html = fs.readFileSync(new URL("../dist/animation-lab.html", import.meta.url), "utf8");
  assert.match(html, /data-exercise="bulgarian"/);
  assert.equal(animationUrl("bulgarian"), "animation-lab.html?ejercicio=bulgara&embed=1");
  for (const [group, region] of [["Cuádriceps", "vastus-lateral"], ["Glúteos", "glute-max"]]) {
    const entry = exercisesForMuscleRegion(group, region).find(({ exercise }) => exercise.id === "bulgarian");
    assert.equal(entry?.role, "direct");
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

test("cada ejercicio con animación tiene su captura del modelo 3D", async () => {
  const { animationThumb } = await import("../dist/exercise-animations.js");
  for (const id of Object.keys(exerciseAnimations)) {
    const thumb = animationThumb(id);
    assert.equal(thumb, `exercise-thumbs/${id}.webp`);
    assert.ok(fs.existsSync(new URL(`../dist/${thumb}`, import.meta.url)), `falta ${thumb}`);
  }
  assert.equal(animationThumb("cable-lateral"), null);
});
