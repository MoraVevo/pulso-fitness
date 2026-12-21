import { exercises, exerciseMuscles } from "./exercises.js";

// Registration categories, not measurements of activation or equivalent stimulus.
// Reference: ACE exercise library; shoulder portions and back muscles are kept separate.
export const muscleRegions = {
  Pecho: [["pec-clavicular", "Pectoral · porción clavicular"], ["pec-sternal", "Pectoral · porción esternocostal"]],
  Espalda: [["lats", "Dorsales"], ["rhomboids", "Romboides"], ["teres-major", "Redondo mayor"], ["erectors", "Erectores espinales · zona lumbar"], ["infraspinatus", "Infraespinoso"], ["teres-minor", "Redondo menor"]],
  Deltoides: [["delt-front", "Deltoides anterior"], ["delt-side", "Deltoides lateral"], ["delt-rear", "Deltoides posterior"]],
  Tríceps: [["tri-long", "Cabeza larga"], ["tri-lateral", "Cabeza lateral"], ["tri-medial", "Cabeza medial"]],
  Bíceps: [["biceps", "Bíceps braquial"], ["brachialis", "Braquial"]],
  Cuádriceps: [["rectus-femoris", "Recto femoral"], ["vastus-lateral", "Vasto lateral"], ["vastus-medial", "Vasto medial"], ["vastus-intermediate", "Vasto intermedio"]],
  Isquiotibiales: [["biceps-femoris", "Bíceps femoral"], ["semitendinosus", "Semitendinoso"], ["semimembranosus", "Semimembranoso"]],
  Glúteos: [["glute-max", "Glúteo mayor"], ["glute-med", "Glúteo medio"], ["glute-min", "Glúteo menor"]],
  Pantorrillas: [["gastrocnemius", "Gastrocnemio · gemelos"], ["soleus", "Sóleo"]],
  Core: [["abs", "Recto abdominal"], ["obliques", "Oblicuos"], ["transverse", "Transverso abdominal"]],
  Trapecios: [["trap-upper", "Trapecio superior"], ["trap-middle", "Trapecio medio"], ["trap-lower", "Trapecio inferior"]],
  Antebrazos: [["forearm-flexors", "Flexores de muñeca"], ["forearm-extensors", "Extensores de muñeca"], ["brachioradialis", "Braquiorradial"], ["finger-flexors", "Flexores de los dedos"], ["finger-extensors", "Extensores de los dedos"]],
  Aductores: [["adductor-magnus", "Aductor mayor"], ["adductor-longus", "Aductor largo"], ["adductor-brevis", "Aductor corto"]],
  Cuello: [["sternocleidomastoid", "Esternocleidomastoideo"]],
  Serrato: [["serratus-anterior", "Serrato anterior"]],
  Tibiales: [["tibialis-anterior", "Tibial anterior"]],
};

const ids = (group) => muscleRegions[group].map(([id]) => id);
const definitions = new Map(exercises.map((ex) => [ex.id, ex]));
const assignments = new Map();
function assign(exerciseIds, group, direct, indirect = []) {
  for (const id of exerciseIds.split(" ")) {
    const entry = assignments.get(id) || {};
    entry[group] = { direct, indirect };
    assignments.set(id, entry);
  }
}

assign("bench machine-press dumbbell-press incline incline-barbell incline-machine smith-press decline-press pushup incline-pushup fly pec-deck cable-fly dips close-grip-press", "Deltoides", ["delt-front"]);
assign("bench dumbbell-press smith-press", "Deltoides", ["delt-front", "delt-side"]);
assign("ohp dumbbell-ohp machine-ohp", "Deltoides", ["delt-front", "delt-side"]);
assign("lateral cable-lateral", "Deltoides", ["delt-side", "delt-front"], ["delt-rear"]);
assign("rear-delt reverse-pec-deck facepull row cable-row machine-row dumbbell-row chest-supported-row", "Deltoides", ["delt-rear"]);
assign("pulldown neutral-pulldown pullup chinup pullover", "Espalda", ["lats"]);
const rowIds = "row cable-row machine-row dumbbell-row chest-supported-row";
const rowMovers = ["lats", "rhomboids", "teres-major"];
const rowCuff = ["infraspinatus", "teres-minor"];
assign(rowIds, "Espalda", rowMovers, rowCuff);
assign("row dumbbell-row", "Espalda", rowMovers, ["erectors", ...rowCuff]);
assign(rowIds, "Trapecios", ["trap-middle"], ["trap-upper", "trap-lower"]);
assign(rowIds, "Antebrazos", [], ["brachioradialis", "finger-flexors"]);
assign("rear-delt reverse-pec-deck facepull", "Espalda", ["rhomboids"], ["infraspinatus"]);
assign("deadlift", "Espalda", ["erectors"]);
assign("rdl dumbbell-rdl", "Espalda", [], ["erectors"]);
assign("shrug", "Trapecios", ["trap-upper"]);
assign("abduction", "Glúteos", ["glute-med", "glute-min"]);
assign("calf", "Pantorrillas", ["gastrocnemius"], ["soleus"]);
assign("seated-calf", "Pantorrillas", ["soleus"]);
assign("hammer", "Antebrazos", ["brachioradialis"], ["finger-flexors"]);
assign("wrist-curl", "Antebrazos", ["forearm-flexors"], ["finger-flexors"]);
assign("extension", "Cuádriceps", ids("Cuádriceps"));
// sEMG registra el recto femoral en prensa y zancadas; la clasificación
// de la serie es una convención de registro, no una medida de estímulo.
assign("squat front-squat goblet-squat hack-squat legpress lunge bulgarian step-up", "Cuádriceps", ids("Cuádriceps"));
assign("squat", "Aductores", ["adductor-magnus"]);
assign("squat", "Espalda", [], ["erectors"]);
assign("squat", "Pantorrillas", [], ["soleus"]);
assign("reverse-crunch bicycle-crunch sit-up machine-crunch", "Core", ["abs"], ["obliques"]);
assign("dead-bug pallof-press", "Core", ["abs", "obliques"], ["transverse"]);
assign("back-extension", "Espalda", ["erectors"]);
assign("back-extension", "Glúteos", ["glute-max"]);
assign("back-extension", "Isquiotibiales", ids("Isquiotibiales"));
assign("tibialis-raise", "Tibiales", ["tibialis-anterior"]);
assign("scapular-pushup", "Serrato", ["serratus-anterior"]);
assign("neck-flexion neck-crunch", "Cuello", ["sternocleidomastoid"]);
assign("external-rotation", "Espalda", ["infraspinatus"]);
assign("finger-flexion", "Antebrazos", ["finger-flexors"]);
assign("finger-extension", "Antebrazos", ["finger-extensors"]);
assign("wrist-extension", "Antebrazos", ["forearm-extensors"], ["finger-extensors"]);
assign("cable-woodchop", "Core", ["obliques"], ["abs", "transverse"]);
assign("ab-wheel", "Core", ["abs"], ["obliques", "transverse"]);
assign("crunch cablecrunch leg-raise", "Core", ["abs"], ["obliques"]);

const general = {
  Pecho: ids("Pecho"), Tríceps: ids("Tríceps"), Bíceps: ids("Bíceps"),
  Cuádriceps: ids("Cuádriceps").filter((id) => id !== "rectus-femoris"),
  Isquiotibiales: ids("Isquiotibiales"), Glúteos: ["glute-max"],
  Pantorrillas: ids("Pantorrillas"), Core: ["abs"], Aductores: ids("Aductores"),
};

const sameMembers = (a, b) => a?.length === b.length && b.every((item) => a.includes(item));

// Las sesiones anteriores guardaban una copia de los valores del catálogo.
// Solo se actualizan las copias que coinciden con una distribución anterior completa.
export function withCurrentRowMuscles(exercise) {
  const id = exercise.exerciseId || exercise.id;
  if (!rowIds.split(" ").includes(id)) return exercise;
  const roles = exerciseMuscles(exercise);
  if (!sameMembers(roles.secondary, ["Bíceps", "Deltoides"])) return exercise;
  const recentBarbell = id === "row" && sameMembers(roles.primary, ["Espalda", "Trapecios"]);
  if (!recentBarbell && !sameMembers(roles.primary, ["Espalda"])) return exercise;
  const previous = {
    Espalda: {
      direct: recentBarbell ? rowMovers : ["lats", "rhomboids"],
      indirect: recentBarbell ? ["erectors", ...rowCuff] : id === "row" ? ["erectors"] : [],
    },
    Bíceps: { direct: [], indirect: ids("Bíceps") },
    Deltoides: { direct: [], indirect: ["delt-rear"] },
  };
  if (recentBarbell) previous.Trapecios = { direct: ["trap-middle"], indirect: ["trap-upper", "trap-lower"] };
  const saved = exercise.muscleRegions;
  if (saved && (!sameMembers(Object.keys(saved), Object.keys(previous)) ||
    !Object.entries(previous).every(([group, { direct, indirect }]) =>
      sameMembers(saved[group]?.direct, direct) && sameMembers(saved[group]?.indirect, indirect)))) return exercise;
  const { primaryMuscles, secondaryMuscles } = definitions.get(id);
  return { ...exercise, primaryMuscles, secondaryMuscles, muscleRegions: undefined };
}

export function exerciseRegions(exercise) {
  exercise = withCurrentRowMuscles(exercise);
  const roles = exerciseMuscles(exercise);
  const id = exercise.exerciseId || exercise.id;
  const definition = definitions.get(id);
  const original = definition && exerciseMuscles(definition);
  const result = {};
  for (const group of [...roles.primary, ...roles.secondary]) {
    if (!Object.hasOwn(muscleRegions, group)) continue;
    const allowed = new Set(ids(group));
    const saved = exercise.muscleRegions;
    const override = saved && Object.hasOwn(saved, group);
    const catalogRole = original?.primary.includes(group) ? "direct"
      : original?.secondary.includes(group) ? "indirect" : null;
    const fallback = catalogRole && (assignments.get(id)?.[group]
      || { direct: general[group] || [], indirect: [] });
    const source = override ? saved[group] : fallback;
    let direct = [...new Set((source?.direct || []).filter((r) => allowed.has(r)))];
    let indirect = [...new Set((source?.indirect || []).filter((r) => allowed.has(r)))].filter((r) => !direct.includes(r));
    if (!override) {
      if (roles.secondary.includes(group)) { indirect = [...direct, ...indirect]; direct = []; }
      else if (catalogRole === "indirect") { direct = [...direct, ...indirect]; indirect = []; }
    }
    result[group] = { direct, indirect };
  }
  return result;
}

// Optional field: old backups remain valid. An explicit empty entry means unspecified.
export function validMuscleRegions(value, activeGroups) {
  if (value === undefined) return true;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.entries(value).every(([group, entry]) => {
    if (!Object.hasOwn(muscleRegions, group) || !activeGroups.includes(group)
      || !entry || typeof entry !== "object" || Array.isArray(entry)) return false;
    const allowed = ids(group);
    return ["direct", "indirect"].every((role) => Array.isArray(entry[role])
      && entry[role].length <= allowed.length
      && entry[role].every((id) => allowed.includes(id))
      && new Set(entry[role]).size === entry[role].length)
      && !entry.direct.some((id) => entry.indirect.includes(id))
      && Object.keys(entry).every((key) => ["direct", "indirect"].includes(key));
  });
}
