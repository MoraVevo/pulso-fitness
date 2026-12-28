import { exerciseMuscles, muscleNames, exercises } from "./exercises.js";
import { exerciseRegions, validMuscleRegions, withCurrentRowMuscles } from "./muscle-regions.js";
import { validCardioRecord, cardioActivity } from "./cardio.js";
import { validVideoAnalysis } from "./kinematics.js";

const r1 = (n) => Math.round(n * 10) / 10;

// Resumen compacto del diario para entregarlo a un modelo de lenguaje junto con
// instrucciones de interpretación. No incluye el catálogo de alimentos: cada
// entrada lleva sus valores según los gramos registrados. Los días sin registro
// se omiten: para el modelo, ausencia significa "no registrado", nunca cero.
export function llmDigest(state, { days = 90, now = localDate() } = {}) {
  const desde = days ? shiftDate(now, -(days - 1)) : "0000-01-01";
  const inRange = (d) => d >= desde && d <= now;
  const exerciseNames = new Map(exercises.map((ex) => [ex[0], ex[1]]));

  const entryDays = new Map();
  for (const e of state.entries) {
    if (!inRange(e.date)) continue;
    if (!entryDays.has(e.date)) entryDays.set(e.date, []);
    entryDays.get(e.date).push(e);
  }
  const alimentacion = [...entryDays.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([fecha, list]) => {
      const t = mealTotals(list);
      return {
        fecha,
        totales: {
          kcal: Math.round(t.kcal),
          proteina_g: r1(t.protein),
          carbohidratos_g: r1(t.carbs),
          grasa_g: r1(t.fat),
        },
        comidas: list.map((e) => ({
          momento: e.meal,
          nombre: e.food.name,
          gramos: e.grams,
          kcal: Math.round((Number(e.food.kcal) * e.grams) / 100),
          proteina_g: r1((Number(e.food.protein) * e.grams) / 100),
          carbohidratos_g: r1((Number(e.food.carbs) * e.grams) / 100),
          grasa_g: r1((Number(e.food.fat) * e.grams) / 100),
        })),
      };
    });

  const entrenamiento = state.sessions
    .filter((s) => inRange(s.date))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => ({
      fecha: s.date,
      sesion: s.name,
      finalizada: s.finished,
      ejercicios: s.exercises
        .map((ex) => ({
          ejercicio: ex.name,
          series: ex.sets
            .filter((t) => t.done)
            .map((t) => ({ kg: t.kg, reps: t.reps, rir: t.rir === "" || t.rir == null ? null : t.rir })),
        }))
        .filter((ex) => ex.series.length),
    }))
    .filter((s) => s.ejercicios.length);

  const cardio = (state.cardio || [])
    .filter((r) => inRange(r.date))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => ({
      fecha: r.date,
      actividad: cardioActivity(r.activityId)?.label || r.activityId,
      minutos: r.minutes,
      kcal_activas: r.kcal,
    }));

  const analisisVideo = (state.videoAnalyses || [])
    .filter((r) => inRange(r.date))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => ({
      fecha: r.date,
      ejercicio: exerciseNames.get(r.exerciseId) || r.exerciseId,
      tipo: r.kind === "bench" ? "press (codo)" : r.kind === "pull" ? "dominada (codo)" : r.kind === "hinge" ? "peso muerto (torso)" : "sentadilla (rodilla)",
      repeticiones: r.summary.repCount,
      rom_medio_grados: r.summary.avgRomDeg,
      bajar_s: r1(r.summary.avgEccentricMs / 1000),
      subir_s: r1(r.summary.avgConcentricMs / 1000),
      velocidad_subida:
        r.summary.meanConcentricVel == null
          ? null
          : { valor: r.summary.meanConcentricVel, unidad: r.velocityUnit === "cm" ? "cm/s" : "u/s" },
    }));

  const peso = state.weights
    .filter((w) => inRange(w.date))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((w) => ({ fecha: w.date, kg: w.kg }));

  const goals = state.goals || {};
  const profile = state.profile || null;
  const seriesTotal = sum(entrenamiento, (s) => sum(s.ejercicios, (ex) => ex.series.length));
  const volumenTotal = sum(entrenamiento, (s) =>
    sum(s.ejercicios, (ex) => sum(ex.series, (t) => t.kg * t.reps)),
  );
  const modos = { lose: "perder peso", maintain: "mantener peso", gain: "ganar peso" };

  return {
    generado_el: now,
    periodo: days ? `últimos ${days} días hasta ${now}` : `todo el historial hasta ${now}`,
    perfil: profile
      ? { edad: profile.age, sexo: profile.sex, estatura_cm: profile.height, peso_kg: profile.weight }
      : null,
    objetivos: {
      kcal_diarias: goals.kcal,
      mantenimiento_kcal: goals.maintenance,
      proteina_g: goals.protein,
      carbohidratos_g: goals.carbs,
      grasa_g: goals.fat,
      objetivo_peso_kg: goals.weight,
      sesiones_por_semana: goals.sessions,
      modo: modos[goals.mode] || goals.mode,
    },
    resumen: {
      dias_con_alimentacion: alimentacion.length,
      kcal_media_dias_registrados: alimentacion.length
        ? Math.round(sum(alimentacion, (d) => d.totales.kcal) / alimentacion.length)
        : null,
      sesiones: entrenamiento.length,
      series_completadas: seriesTotal,
      volumen_total_kg: Math.round(volumenTotal),
      pesajes: peso.length,
      registros_cardio: cardio.length,
      analisis_video: analisisVideo.length,
    },
    alimentacion,
    entrenamiento,
    cardio,
    analisisVideo,
    peso,
  };
}

export const sum = (items, fn) => items.reduce((n, item) => n + fn(item), 0);
export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function shiftDate(date, days) {
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + days);
  return localDate(d);
}
export function weekDays(date) {
  const d = new Date(date + "T12:00:00");
  const monday = shiftDate(date, -((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => shiftDate(monday, i));
}
export function mealTotals(entries) {
  return Object.fromEntries(
    ["kcal", "protein", "carbs", "fat"].map((key) => [
      key,
      sum(entries, (e) => (Number(e.food[key]) * Number(e.grams)) / 100),
    ]),
  );
}
export function completedSets(session) {
  return (session?.exercises || []).flatMap((record) => {
    const e = withCurrentRowMuscles(record);
    const { primary, secondary } = exerciseMuscles(e);
    const regions = exerciseRegions(e);
    return e.sets
      .filter((s) => s.done)
      .map((s) => ({
        ...s,
        exerciseId: e.exerciseId,
        name: e.name || e.exerciseId,
        muscle: primary[0],
        primaryMuscles: primary,
        secondaryMuscles: secondary,
        muscleRegions: regions,
      }));
  });
}
export function sessionVolume(session) {
  return sum(completedSets(session), (s) => s.kg * s.reps);
}
const LB_PER_KG = 2.2046226218487757;
export const kgToLb = (kg) => kg * LB_PER_KG;
export const lbToKg = (lb) => lb / LB_PER_KG;

const starterLoadsKg = {
  bench: 20, "machine-press": 10, "dumbbell-press": 8,
  incline: 6, "incline-barbell": 20, "incline-machine": 10,
  "smith-press": 20, "decline-press": 20, pushup: 0, "incline-pushup": 0,
  fly: 5, "pec-deck": 10, "cable-fly": 7, dips: 0,
  pulldown: 15, "neutral-pulldown": 15, row: 20, "cable-row": 12,
  "machine-row": 12, "dumbbell-row": 10, "chest-supported-row": 8,
  pullup: 0, chinup: 0, pullover: 10,
  squat: 20, "front-squat": 20, "goblet-squat": 8, "hack-squat": 15,
  legpress: 20, extension: 10, lunge: 8, bulgarian: 8, "step-up": 8,
  rdl: 20, "dumbbell-rdl": 10, legcurl: 10, "seated-legcurl": 10,
  deadlift: 20, hipthrust: 20, "machine-hipthrust": 15, kickback: 5,
  abduction: 10, adduction: 10,
  ohp: 15, "dumbbell-ohp": 6, "machine-ohp": 10, lateral: 4,
  "cable-lateral": 3, "rear-delt": 4, "reverse-pec-deck": 8,
  facepull: 7, shrug: 10, curl: 5, "barbell-curl": 10, hammer: 5,
  "preacher-curl": 8, "cable-curl": 7, triceps: 7, overhead: 5,
  skullcrusher: 8, "close-grip-press": 15, crunch: 0, cablecrunch: 10,
  "leg-raise": 0, "ab-wheel": 0, calf: 10, "seated-calf": 10,
  "wrist-curl": 3, "neck-flexion": 0, "neck-crunch": 0, "external-rotation": 1,
  "finger-flexion": 0, "finger-extension": 0, "wrist-extension": 2, "cable-woodchop": 3,
  "reverse-crunch": 0, "bicycle-crunch": 0, "sit-up": 0, "machine-crunch": 5,
  "dead-bug": 0, "pallof-press": 3, "back-extension": 0, "tibialis-raise": 0, "scapular-pushup": 0,
};

export function exerciseLoadSuggestion(sessions, exerciseId, date, equipment = "") {
  const firstDay = shiftDate(date, -13);
  const recentLoads = sessions
    .filter((session) => session.date >= firstDay && session.date <= date)
    .flatMap((session) => session.exercises || [])
    .filter((exercise) => exercise.exerciseId === exerciseId)
    .flatMap((exercise) => exercise.sets || [])
    .filter((set) => set.done && Number.isFinite(set.kg));
  if (recentLoads.length) {
    const mean = sum(recentLoads, (set) => set.kg) / recentLoads.length;
    return { kg: Math.round(mean * 2) / 2, source: "history" };
  }
  if (Object.hasOwn(starterLoadsKg, exerciseId))
    return { kg: starterLoadsKg[exerciseId], source: "starter" };
  if (/peso corporal|sin equipo|rueda/i.test(equipment))
    return { kg: 0, source: "starter" };
  if (/barra ez|barra z/i.test(equipment))
    return { kg: 8, source: "starter" };
  if (/barra/i.test(equipment)) return { kg: 15, source: "starter" };
  if (/mancuerna/i.test(equipment)) return { kg: 5, source: "starter" };
  if (/polea/i.test(equipment)) return { kg: 7, source: "starter" };
  if (/máquina|maquina/i.test(equipment)) return { kg: 10, source: "starter" };
  return { kg: 0, source: "starter" };
}

export function pendingSet({ recordedAt, ...set }) {
  return { ...set, done: false };
}
export function routinePlan(exercises) {
  // Las notas y la sensación son del día registrado; no viajan a rutinas ni repeticiones.
  return structuredClone(exercises).map(({ note, feeling, ...ex }) => ({
    ...ex,
    sets: (ex.sets.length ? ex.sets : [{ kg: 0, reps: "", rir: "" }]).map(
      pendingSet,
    ),
  }));
}

const timestamp = (value) => Number.isSafeInteger(value) && value > 0 && value <= 8640000000000000;

// Persist an instant, not interval ticks: suspended pages recover elapsed time.
export function recordSetReps(state, sessionId, exerciseIndex, setIndex, reps, now = Date.now()) {
  const session = state.sessions.find((item) => item.id === sessionId);
  const set = session?.exercises[exerciseIndex]?.sets[setIndex];
  if (!set || (reps !== null && (!Number.isInteger(reps) || reps < 1 || reps > 200))) return false;
  const wasDone = set.done;
  set.reps = reps ?? "";
  set.done = reps !== null;
  if (!set.done && state.restTimer?.sessionId === sessionId && state.restTimer.startedAt === set.recordedAt) {
    state.restTimer = null;
  }
  if (!wasDone && set.done && !set.recordedAt && !session.finished && timestamp(now)) {
    set.recordedAt = now;
    state.restTimer = { sessionId, startedAt: now };
    return true;
  }
  return false;
}

export function currentRestTimer(state, now = Date.now()) {
  const timer = state?.restTimer;
  if (!timer || !timestamp(timer.startedAt)) return null;
  const session = state.sessions.find((item) => item.id === timer.sessionId);
  if (!session || session.finished) return null;
  for (const [exerciseIndex, exercise] of session.exercises.entries()) {
    const setIndex = exercise.sets.findIndex((set) => set.done && set.recordedAt === timer.startedAt);
    if (setIndex >= 0) return {
      ...timer, session, exercise, exerciseIndex, setIndex,
      elapsedMs: Math.max(0, now - timer.startedAt),
    };
  }
  return null;
}

export function elapsedTimeLabel(milliseconds) {
  const seconds = Math.floor(Math.max(0, milliseconds) / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const pad = (value) => String(value).padStart(2, "0");
  return `${hours ? `${hours}:` : ""}${pad(minutes)}:${pad(seconds % 60)}`;
}

// La sesión vive en su día de entrenamiento: al reabrir Pulso en otra fecha,
// las sesiones sin terminar de días anteriores se cierran y su descanso se detiene.
// Se revisa solo al cargar la app, así una sesión en pantalla cruza la medianoche sin cerrarse.
export function closePastSessions(state, today = localDate()) {
  const sessions = Array.isArray(state?.sessions) ? state.sessions : [];
  let closed = 0;
  for (const session of sessions) {
    if (
      session &&
      session.finished === false &&
      typeof session.date === "string" &&
      session.date < today
    ) {
      session.finished = true;
      closed++;
    }
  }
  if (closed && state.restTimer) {
    const timerSession = sessions.find((item) => item?.id === state.restTimer.sessionId);
    if (!timerSession || timerSession.finished) state.restTimer = null;
  }
  return closed;
}
export function trainingDays(date, mode = "rolling") {
  return mode === "week"
    ? weekDays(date)
    : Array.from({ length: 7 }, (_, i) => shiftDate(date, i - 6));
}
const contribution = () => ({ direct: 0, indirect: 0, total: 0, exercises: [] });
function addContribution(row, set, role) {
  row[role]++;
  row.total++;
  let ex = row.exercises.find((e) => e.exerciseId === set.exerciseId && e.name === set.name);
  if (!ex) {
    ex = { exerciseId: set.exerciseId, name: set.name, direct: 0, indirect: 0, total: 0 };
    row.exercises.push(ex);
  }
  ex[role]++;
  ex.total++;
}
export function trainingStats(sessions, date, mode = "rolling") {
  const days = trainingDays(date, mode);
  const period = sessions.filter(
    (s) => days.includes(s.date) && s.date <= date,
  );
  const sets = period.flatMap(completedSets),
    muscles = Object.create(null),
    muscleBreakdown = Object.create(null);
  for (const set of sets) {
    for (const [role, names] of [
      ["direct", set.primaryMuscles],
      ["indirect", set.secondaryMuscles],
    ]) {
      for (const muscle of names) {
        const row = (muscleBreakdown[muscle] ||= {
          ...contribution(), regions: Object.create(null), unspecified: contribution(),
        });
        addContribution(row, set, role);
        const details = Object.hasOwn(set.muscleRegions, muscle) ? set.muscleRegions[muscle] : null;
        if (!details || (!details.direct.length && !details.indirect.length)) {
          addContribution(row.unspecified, set, role);
        } else {
          for (const detailRole of ["direct", "indirect"]) {
            for (const region of details[detailRole]) {
              addContribution(row.regions[region] ||= contribution(), set, detailRole);
            }
          }
        }
        if (role === "direct") muscles[muscle] = (muscles[muscle] || 0) + 1;
      }
    }
  }
  return {
    sessions: period.filter((s) => s.finished).length,
    sets: sets.length,
    volume: sum(sets, (s) => s.kg * s.reps),
    rir: sets.length
      ? sum(sets, (s) => Number(s.rir === "" || s.rir == null ? 0 : s.rir)) /
        sets.length
      : null,
    muscles,
    muscleBreakdown,
    start: days[0],
    end: date,
    mode,
  };
}
export const weeklyStats = (sessions, date) =>
  trainingStats(sessions, date, "week");
export function weightStats(weights, date) {
  const entries = weights
    .filter((w) => w.date <= date)
    .sort((a, b) => a.date.localeCompare(b.date));
  const recent = entries.filter((w) => w.date >= shiftDate(date, -6));
  const previous = entries.filter(
    (w) => w.date >= shiftDate(date, -13) && w.date < shiftDate(date, -6),
  );
  const avg = (a) => (a.length ? sum(a, (w) => w.kg) / a.length : null);
  return {
    latest: entries.at(-1)?.kg ?? null,
    average: avg(recent),
    change:
      recent.length && previous.length ? avg(recent) - avg(previous) : null,
  };
}

// Navy circumference equations use inches. Inputs are stored in centimetres.
export function navyBodyFat({ sex, height, neck, waist, hip }) {
  if (![height, neck, waist].every((n) => Number.isFinite(n) && n > 0) ||
      !["male", "female"].includes(sex) ||
      (sex === "female" && !(Number.isFinite(hip) && hip > 0))) return null;
  const circumference = waist + (sex === "female" ? hip : 0) - neck;
  if (circumference <= 0) return null;
  const value = sex === "male"
    ? 86.010 * Math.log10(circumference / 2.54) - 70.041 * Math.log10(height / 2.54) + 36.76
    : 163.205 * Math.log10(circumference / 2.54) - 97.684 * Math.log10(height / 2.54) - 78.387;
  return Number.isFinite(value) && value > 0 && value < 100 ? Math.round(value * 10) / 10 : null;
}

// Epley con las repeticiones válidas. Sin RIR se descarta la última,
// siguiendo la convención de Pulso para una repetición sin recorrido completo.
export const e1RM = (kg, reps, rir) => {
  const toFailure = reps + (Number.isFinite(rir) ? rir : -1);
  return Number.isFinite(kg) && kg > 0 && Number.isSafeInteger(reps) && reps > 0 &&
    toFailure >= 1 && toFailure <= 12
    ? kg * (1 + toFailure / 30)
    : null;
};

export function bestEstimatedSet(sets) {
  let best = null;
  for (const set of sets) {
    if (!set.done) continue;
    const estimate = e1RM(set.kg, set.reps, set.rir);
    if (estimate != null && (best == null || estimate > best.estimate)) {
      best = { set, estimate };
    }
  }
  return best;
}

// PR teórico: mejor 1RM estimado (Epley con RIR) de las sesiones anteriores.
export function theoreticalPR(priorSessions, exerciseId) {
  const sets = priorSessions.flatMap((session) =>
    (session.exercises || [])
      .filter((exercise) => exercise.exerciseId === exerciseId)
      .flatMap((exercise) => exercise.sets || []));
  return bestEstimatedSet(sets);
}

// Promedio del último mes: media del mejor 1RM estimado de cada sesión dentro de los 30 días hasta date.
// Cada sesión cuenta una vez, así que una sesión con más series no pesa más.
export function monthlyAverageEstimate(priorSessions, exerciseId, date) {
  const from = shiftDate(date, -30);
  const bests = priorSessions
    .filter((session) => session.date >= from && session.date <= date)
    .map((session) => bestEstimatedSet(
      (session.exercises || [])
        .filter((exercise) => exercise.exerciseId === exerciseId)
        .flatMap((exercise) => exercise.sets || []),
    ))
    .filter(Boolean)
    .map((best) => best.estimate);
  return bests.length ? sum(bests, (value) => value) / bests.length : null;
}

// Serie efectiva: hecha y con RIR ≤ 3 (el RIR vacío ya entra como 0).
export const isEffectiveSet = (set) =>
  Boolean(set?.done) && Number(set.rir ?? 0) <= 3;

// Lectura plana de un cambio porcentual: sin datos comparables devuelve null.
export const trendWord = (deltaPct) =>
  deltaPct == null
    ? null
    : deltaPct > 5
      ? "subió"
      : deltaPct < -5
        ? "bajó"
        : "estable";

// Ocho cubetas de 7 días terminando en endDate, con series, series efectivas,
// volumen (fuerza) o minutos/kcal (cardio) por semana, comparación de bloques
// (últimas 4 semanas vs 4 previas) y mejor e1RM por ejercicio. Solo lectura:
// no muta los registros. Las semanas sin registros quedan con hasData=false
// (no cuentan como cero). La clasificación usa el campo movement del ejercicio.
export function patternProgress(sessions, cardioRecords = [], endDate, pattern) {
  const isStrength = pattern !== "cardio";
  const buckets = [];
  for (let i = 7; i >= 0; i--) {
    const end = shiftDate(endDate, -7 * i);
    buckets.push({
      start: shiftDate(end, -6),
      end,
      sessions: 0,
      sets: 0,
      effectiveSets: 0,
      volume: 0,
      minutes: 0,
      kcal: 0,
      hasData: false,
    });
  }
  const weekIndex = (date) =>
    7 - Math.floor(
      (Date.parse(endDate + "T12:00:00") - Date.parse(date + "T12:00:00")) /
        604800000,
    );
  const horizon = shiftDate(endDate, -55);
  const sessionSets = buckets.map(() => new Set());
  const byExercise = new Map();
  if (isStrength) {
    for (const session of sessions) {
      if (session.date > endDate || session.date < horizon) continue;
      for (const ex of session.exercises) {
        if (ex.movement !== pattern) continue;
        const done = ex.sets.filter((set) => set.done);
        if (!done.length) continue;
        const index = weekIndex(session.date);
        const bucket = buckets[index];
        bucket.hasData = true;
        sessionSets[index].add(session.id);
        const agg = byExercise.get(ex.exerciseId) || {
          exerciseId: ex.exerciseId,
          name: ex.name,
          sessionIds: new Set(),
          sets: 0,
          volume: 0,
          best: null,
          bestDate: null,
          prevBest: null,
        };
        byExercise.set(ex.exerciseId, agg);
        agg.sessionIds.add(session.id);
        for (const set of done) {
          bucket.sets += 1;
          if (isEffectiveSet(set)) bucket.effectiveSets += 1;
          bucket.volume += (set.kg || 0) * (set.reps || 0);
          agg.sets += 1;
          agg.volume += (set.kg || 0) * (set.reps || 0);
          const est = e1RM(set.kg, set.reps, set.rir);
          if (est == null) continue;
          if (index >= 4) {
            if (agg.best == null || est > agg.best) {
              agg.best = est;
              agg.bestDate = session.date;
            }
          } else if (agg.prevBest == null || est > agg.prevBest) {
            agg.prevBest = est;
          }
        }
      }
    }
  } else {
    for (const record of cardioRecords) {
      if (record.date > endDate || record.date < horizon) continue;
      const bucket = buckets[weekIndex(record.date)];
      bucket.minutes += record.minutes;
      bucket.kcal += record.kcal;
      bucket.hasData = true;
    }
  }
  const delta = (last, prev) =>
    prev > 0 ? Math.round(((last - prev) / prev) * 1000) / 10 : null;
  buckets.forEach((b, i) => {
    b.sessions = sessionSets[i].size;
  });
  const blocks = (key) => {
    const total = (from, to) =>
      buckets.slice(from, to).reduce((n, b) => n + b[key], 0);
    const last4 = total(4, 8);
    const prev4 = total(0, 4);
    return { last4, prev4, deltaPct: delta(last4, prev4) };
  };
  return {
    pattern,
    weeks: buckets,
    summary: {
      sets: blocks("sets"),
      effectiveSets: blocks("effectiveSets"),
      volume: blocks("volume"),
      minutes: blocks("minutes"),
      kcal: blocks("kcal"),
    },
    exercises: isStrength
      ? [...byExercise.values()]
          .map(({ sessionIds, ...ex }) => ({
            ...ex,
            sessions: sessionIds.size,
            e1RM: {
              best: ex.best,
              bestDate: ex.bestDate,
              prevBest: ex.prevBest,
              deltaPct:
                ex.best != null && ex.prevBest > 0
                  ? Math.round(((ex.best - ex.prevBest) / ex.prevBest) * 1000) /
                    10
                  : null,
              isPR:
                ex.best != null &&
                weekIndex(ex.bestDate) === 7 &&
                (ex.prevBest == null || ex.best > ex.prevBest),
            },
          }))
          .sort((a, b) => b.volume - a.volume)
      : [],
  };
}
export function validState(s) {
  const num = (v, min, max) =>
    typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
  const date = (v) =>
    typeof v === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    localDate(new Date(v + "T12:00:00")) === v;
  const text = (v, max = 150) => typeof v === "string" && v.length <= max;
  const id = (v) => typeof v === "string" && /^[a-zA-Z0-9_-]{1,150}$/.test(v);
  const food = (f) =>
    f &&
    id(f.id) &&
    text(f.name) &&
    ["kcal", "protein", "carbs", "fat"].every((k) =>
      num(f[k], 0, k === "kcal" ? 1000 : 100),
    ) &&
    (f.portion === undefined || num(f.portion, 0.1, 10000)) &&
    ["detail", "emoji", "source", "sourceId", "portionLabel"].every(
      (k) => f[k] === undefined || text(f[k]),
    );
  const array = (a, check, max = 100000) =>
    Array.isArray(a) && a.length <= max && a.every(check);
  const goals = s?.goals;
  const profile = s?.profile;
  const roles = (list, primary = false) =>
    list === undefined ||
    (array(
      list,
      (m) => muscleNames.includes(m) || m === "Hombros",
      muscleNames.length,
    ) &&
      (!primary || list.length > 0));
  const exerciseRecord = (e) =>
    e &&
    id(e.exerciseId) &&
    text(e.name) &&
    text(e.muscle) &&
    (e.equipment === undefined || text(e.equipment)) &&
    (e.movement === undefined ||
      ["push", "pull", "legs", "core"].includes(e.movement)) &&
    roles(e.primaryMuscles, true) &&
    roles(e.secondaryMuscles) &&
    validMuscleRegions(e.muscleRegions, [...exerciseMuscles(e).primary, ...exerciseMuscles(e).secondary]) &&
    array(
      e.sets,
      (t) =>
        t &&
        num(t.kg, 0, 1000) &&
        (t.reps === "" ||
          (num(t.reps, 1, 200) && Number.isInteger(t.reps))) &&
        (t.rir === "" || t.rir == null || num(t.rir, 0, 10)) &&
        (t.unit === undefined || ["kg", "lb"].includes(t.unit)) &&
        (t.recordedAt === undefined || timestamp(t.recordedAt)) &&
        typeof t.done === "boolean",
      200,
    );
  return Boolean(
    s?.version === 1 &&
      (s.restTimer === undefined || s.restTimer === null ||
        (typeof s.restTimer === "object" && !Array.isArray(s.restTimer) &&
          id(s.restTimer.sessionId) && timestamp(s.restTimer.startedAt))) &&
      (s.onboardingComplete === undefined ||
        typeof s.onboardingComplete === "boolean") &&
      (profile === undefined ||
        profile === null ||
        (profile &&
          num(profile.age, 18, 100) &&
          Number.isInteger(profile.age) &&
          num(profile.height, 120, 230) &&
          num(profile.weight, 30, 300) &&
          (profile.goalWeight === undefined ||
            num(profile.goalWeight, 1, 500)) &&
          ["female", "male"].includes(profile.sex) &&
          ["sedentary", "light", "moderate", "high"].includes(
            profile.activity,
          ) &&
          ["lose", "maintain", "gain"].includes(profile.mode))) &&
      (s.trainingWindow === undefined ||
        ["rolling", "week"].includes(s.trainingWindow)) &&
      goals &&
      text(goals.name, 40) &&
      num(goals.kcal, 1, 10000) &&
      num(goals.maintenance, 1, 10000) &&
      ["protein", "carbs", "fat"].every((k) => num(goals[k], 0, 1000)) &&
      num(goals.weight, 1, 500) &&
      num(goals.sessions, 1, 14) &&
      Number.isInteger(goals.sessions) &&
      ["lose", "maintain", "gain"].includes(goals.mode) &&
      array(
        s.entries,
        (e) =>
          e &&
          id(e.id) &&
          date(e.date) &&
          ["Desayuno", "Almuerzo", "Cena", "Snacks"].includes(e.meal) &&
          num(e.grams, 0.1, 10000) &&
          food(e.food),
      ) &&
      (s.weightUnit === undefined || ["kg", "lb"].includes(s.weightUnit)) &&
      array(s.weights, (w) => w && date(w.date) && num(w.kg, 1, 500) &&
        (w.bodyFat === undefined || (w.bodyFat && ["male", "female"].includes(w.bodyFat.sex) &&
          num(w.bodyFat.height, 120, 230) && num(w.bodyFat.neck, 1, 300) &&
          num(w.bodyFat.waist, 1, 300) && (w.bodyFat.sex !== "female" || num(w.bodyFat.hip, 1, 300)) &&
          navyBodyFat(w.bodyFat) !== null))) &&
      (s.cardio === undefined ||
        (array(s.cardio, (r) => r && id(r.id) && date(r.date) && validCardioRecord(r), 10000) &&
          new Set(s.cardio.map((r) => r.id)).size === s.cardio.length)) &&
      (s.videoAnalyses === undefined ||
        (array(s.videoAnalyses, (r) => r && id(r.id) && date(r.date) && validVideoAnalysis(r), 1000) &&
          new Set(s.videoAnalyses.map((r) => r.id)).size === s.videoAnalyses.length)) &&
      array(
        s.sessions,
        (w) =>
          w &&
          id(w.id) &&
          date(w.date) &&
          text(w.name) &&
          typeof w.finished === "boolean" &&
          text(w.notes || "", 2000) &&
          num(w.feeling, 1, 5) &&
          array(w.exercises, exerciseRecord, 100),
        10000,
      ) &&
      (s.routines === undefined ||
        array(
          s.routines,
          (r) =>
            r &&
            id(r.id) &&
            text(r.name, 100) &&
            text(r.note || "", 2000) &&
            array(r.exercises, exerciseRecord, 100) &&
            r.exercises.length > 0 &&
            r.exercises.every((ex) => ex.sets.length > 0),
          500,
        )) &&
      array(s.customFoods, food, 10000) &&
      array(s.favorites, id, 10000),
  );
}
