// Revisión de técnica de una serie grabada, de lado salvo en dominadas: sentadilla, peso muerto rumano,
// peso muerto desde el suelo y dominadas. Parte de las medidas por repetición de
// kinematics.js, deadlift.js y pullup.js. Funciones puras: sin DOM.
//
// En sentadilla, profundidad y torso siguen el Back Squat Assessment (Myer et al., 2014): cadera al
// menos a la altura de la rodilla y torso paralelo a la espinilla. En peso muerto,
// los criterios del arranque siguen la posición inicial que describe Starting Strength
// (barra quieta sobre el medio pie, cadera que no se mueve antes que la barra). Los
// límites numéricos son criterios prácticos de Pulso. La pose estimada puede desviarse entre 5° y 15°,
// por eso existe una franja intermedia ("límite") en vez de un corte único.

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const r0 = (n) => Math.round(n);
const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;

// Por encima de este valor la cámara no está de lado y los ángulos quedan falseados.
export const MAX_SHOULDER_SPREAD = 0.45;
// Con el muslo más vertical que esto en el fondo, la cadera casi no bajó: es otro
// ejercicio (un remo, por ejemplo) o la pose se detectó mal.
export const MAX_SQUAT_THIGH = 60;

// good y bad son los límites de la franja intermedia. Si good < bad, menos es mejor.
// weight: cuánto pesa en la nota (1 si no se indica).
const SQUAT = [
  {
    id: "depth",
    weight: 2,
    label: "Profundidad",
    good: 10,
    bad: 20,
    pick: (r) => r.posture?.thighDeg,
    value: (v) =>
      v > 10
        ? `Muslo a ${r0(v)}° de la horizontal, con la cadera sobre la rodilla`
        : v < -5
          ? `Cadera por debajo de la rodilla (${r0(-v)}°)`
          : `Muslo casi paralelo al suelo (${r0(Math.abs(v))}°)`,
    why: "Llevar la cadera a la altura de la rodilla trabaja más glúteos y cuádriceps.",
    tip: "Baja un poco más si mantienes los talones apoyados y el torso firme; si no, usa menos carga.",
  },
  {
    id: "torso",
    weight: 2,
    label: "Inclinación del torso",
    good: 15,
    bad: 25,
    pick: (r) =>
      r.posture?.torsoDeg == null || r.posture?.shinDeg == null
        ? null
        : r.posture.torsoDeg - r.posture.shinDeg,
    value: (v, reps) => {
      const mid = (k) => r0(median(reps.map((r) => r.posture?.[k]).filter((x) => x != null)));
      return `Torso a ${mid("torsoDeg")}° y espinilla a ${mid("shinDeg")}° de la vertical`;
    },
    why: "Inclinarse es normal; si el torso cae mucho más que la espinilla, la espalda baja trabaja de más.",
    tip: "Deja que las rodillas avancen un poco más y mantén el pecho firme. Con barra baja, algo más de inclinación es normal.",
  },
  {
    id: "rise",
    weight: 2,
    label: "Cadera y pecho al subir",
    good: 8,
    bad: 15,
    pick: (r) => r.posture?.torsoRiseDeg,
    value: (v) =>
      v < 3 ? "El torso mantiene su ángulo al subir" : `El torso se inclina ${r0(v)}° más al empezar a subir`,
    why: "Si la cadera sube antes que el pecho, el torso cae hacia delante.",
    tip: "Empuja el suelo y sube el pecho y la cadera a la vez.",
  },
  {
    id: "bar",
    label: "Recorrido de la carga",
    good: 20,
    bad: 35,
    pick: (r) => r.posture?.barShiftPct,
    value: (v) => `Se desvía un ${r0(v)}% de lo que sube y baja`,
    why: "Un recorrido casi vertical mantiene el peso sobre el medio pie.",
    tip: "Reparte el peso en todo el pie y procura que la barra baje y suba por la misma línea.",
  },
  {
    id: "heels",
    label: "Talones",
    good: 15,
    bad: 30,
    pick: (r) => r.posture?.heelLiftPct,
    value: (v) => (v <= 15 ? "Sin un levantamiento evidente" : "Parecen levantarse en el fondo"),
    why: "Los talones apoyados dan estabilidad; el video solo ve levantamientos evidentes.",
    tip: "Si se levantan, separa algo más los pies, trabaja la movilidad del tobillo o usa calzado con tacón.",
  },
  {
    id: "descent",
    label: "Control al bajar",
    good: 1000,
    bad: 700,
    pick: (r) => r.eccentricMs,
    value: (v) => `Bajas en ${seconds(v)}`,
    why: "Una bajada controlada ayuda a llegar al fondo igual cada vez.",
    tip: "Frena la bajada: cuenta al menos un segundo hasta el fondo.",
  },
  {
    id: "lockout",
    label: "Extensión arriba",
    good: 160,
    bad: 150,
    pick: (r) => r.maxDeg,
    value: (v) => `Rodilla a ${r0(v)}° al terminar arriba`,
    why: "Terminar de pie hace comparables las repeticiones.",
    tip: "Termina de ponerte de pie antes de la siguiente repetición, sin bloquear la rodilla con brusquedad.",
  },
  {
    id: "consistency",
    label: "Misma profundidad en la serie",
    good: 8,
    bad: 15,
    // Solo cuenta quedarse más arriba que el resto: bajar más no es un fallo.
    relative: 1,
    pick: (r) => r.posture?.thighDeg,
    value: (v) =>
      v <= 8 ? "Ninguna repetición se quedó corta respecto al resto" : `Una repetición quedó ${r0(v)}° más arriba que el resto`,
    why: "Perder profundidad durante la serie suele indicar fatiga o demasiada carga.",
    tip: "Termina la serie cuando ya no llegues a la misma profundidad, o baja un poco la carga.",
  },
];

const DESCENT = {
  ...SQUAT.find((c) => c.id === "descent"),
  why: "Una bajada controlada mantiene la barra pegada a las piernas.",
};

const LOCKOUT = {
  id: "lockout",
  label: "Extensión arriba",
  good: 12,
  bad: 20,
  pick: (r) => r.hinge?.lockoutDeg,
  value: (v) => (v <= 12 ? "Terminas erguido" : `Terminas con el torso a ${r0(v)}° de la vertical`),
  why: "Terminar con la cadera extendida completa el trabajo de los glúteos.",
  tip: "Aprieta los glúteos arriba hasta quedar recto, sin echarte hacia atrás.",
};

// El margen entre ambos límites cubre el error de la medida, de unos 10°.
const BACK = {
  id: "back",
  label: "Espalda",
  weight: 2,
  good: 20,
  bad: 40,
  pick: (r) => r.hinge?.backDeg,
  value: (v) => (v <= 20 ? "Se mantiene casi recta" : `Se redondea unos ${r0(v)}°`),
  why: "Si se redondea con peso, la zona baja soporta más carga.",
  tip: "Baja la carga, saca el pecho y tensa el abdomen antes de tirar. Confírmalo en el video.",
};

const RDL = [
  {
    id: "hinge",
    label: "Recorrido de la bisagra",
    weight: 2,
    good: 55,
    bad: 40,
    pick: (r) => r.hinge?.torsoDeg,
    value: (v) => `El torso baja hasta ${r0(v)}° de la vertical`,
    why: "Inclinarte desde la cadera estira los isquiotibiales; el tope depende de tu flexibilidad.",
    tip: "Lleva la cadera más atrás hasta notar el estiramiento detrás del muslo, sin redondear la espalda.",
  },
  {
    id: "hipback",
    label: "Cadera hacia atrás",
    weight: 2,
    good: 25,
    bad: 45,
    pick: (r) => r.hinge?.hipDropPct,
    value: (v) => (v <= 25 ? "La cadera va atrás sin apenas bajar" : "La cadera baja como en una sentadilla"),
    why: "Si la cadera baja en vez de ir atrás, el trabajo pasa a los cuádriceps.",
    tip: "Mantén las rodillas algo flexionadas y empuja la cadera hacia atrás.",
  },
  {
    id: "close",
    label: "Barra cerca de las piernas",
    weight: 2,
    good: 2,
    bad: 6,
    pick: (r) => r.hinge?.barForwardCm,
    value: (v) => (v <= 2 ? "La barra no se aleja al bajar" : `La barra se va unos ${r0(v)} cm hacia delante`),
    why: "Cuanto más lejos está la barra, más esfuerzo recae en la espalda baja.",
    tip: "Desliza la barra por los muslos y aprieta las axilas.",
  },
  BACK,
  DESCENT,
  LOCKOUT,
  {
    id: "consistency",
    label: "Mismo recorrido en la serie",
    good: 8,
    bad: 15,
    relative: -1,
    pick: (r) => r.hinge?.torsoDeg,
    value: (v) =>
      v <= 8 ? "Ninguna repetición se quedó corta respecto al resto" : `Una repetición bajó ${r0(v)}° menos que el resto`,
    why: "Acortar el recorrido durante la serie suele indicar fatiga o demasiada carga.",
    tip: "Termina la serie cuando ya no llegues al mismo punto, o baja un poco la carga.",
  },
];

// Arranque desde el suelo. Los cuatro primeros explican por qué la barra golpea la
// espinilla: el contacto no se ve, porque el disco lo tapa, pero sus causas sí.
const FLOOR = [
  {
    id: "hipstart",
    label: "Altura de la cadera al empezar",
    weight: 2,
    good: 25,
    bad: 10,
    pick: (r) => r.hinge?.hipStartPct,
    value: (v) =>
      v >= 25
        ? "Cadera claramente por encima de la rodilla"
        : v >= 10
          ? "Cadera solo un poco por encima de la rodilla"
          : "Cadera a la altura de la rodilla, como en una sentadilla",
    why: "Con la cadera muy baja, la espinilla queda en el camino de la barra.",
    tip: "Empieza con la cadera más alta, entre la rodilla y el hombro, y la espinilla casi vertical.",
  },
  {
    id: "hipsfirst",
    label: "Cadera y barra a la vez",
    weight: 2,
    good: 10,
    bad: 25,
    pick: (r) => r.hinge?.hipsFirstPct,
    value: (v) => (v <= 10 ? "La cadera no se adelanta a la barra" : "La cadera sube antes de que la barra despegue"),
    why: "Si la cadera sube primero, empezaste demasiado bajo.",
    tip: "Antes de tirar, saca pecho y tensa los brazos. La cadera no debe moverse.",
  },
  {
    id: "roll",
    label: "Barra quieta antes de tirar",
    weight: 2,
    good: 1.5,
    bad: 4,
    pick: (r) => r.hinge?.rollCm,
    value: (v) => (v <= 1.5 ? "La barra no rueda" : `La barra rueda unos ${r0(v)} cm hacia ti antes de despegar`),
    why: "Si la barra rueda, llega a la espinilla con impulso y despega en otro punto cada vez.",
    tip: "Pon la barra sobre el medio pie y acerca tú la espinilla hasta rozarla, sin mover la barra.",
  },
  {
    id: "path",
    label: "Subida vertical",
    weight: 2,
    good: 3,
    bad: 6,
    pick: (r) => r.hinge?.pathCm,
    value: (v) =>
      v <= 3 ? "La barra sube casi en vertical" : `La barra despega unos ${r0(v)} cm por delante de donde termina`,
    why: "Una barra adelantada retrocede al subir, y en ese camino están tu espinilla y tu rodilla.",
    tip: "Empieza con la barra sobre el medio pie (los cordones) y empuja el suelo para que suba recta.",
  },
  BACK,
  LOCKOUT,
];

// Dominadas de frente o de espalda. La barbilla lleva una franja amplia porque su altura
// se calcula tras nivelar la imagen, con unos 6 cm de margen.
const PULLUP = [
  {
    id: "chin",
    label: "Barbilla sobre la barra",
    weight: 2,
    good: -6,
    bad: -12,
    pick: (r) => r.pull?.chinCm,
    value: (v) =>
      v >= 6 ? "La barbilla pasa la barra" : v >= -6 ? "La barbilla llega a la altura de la barra" : `Le faltan unos ${r0(-v)} cm a la barbilla`,
    why: "Subir hasta el final completa el trabajo de la espalda.",
    tip: "Lleva los codos hacia las costillas, sin estirar el cuello. Si no llegas, usa una banda o haz menos repeticiones.",
  },
  {
    id: "hang",
    label: "Brazos estirados abajo",
    weight: 2,
    good: 145,
    bad: 125,
    pick: (r) => r.pull?.hangDeg,
    value: (v) => (v >= 145 ? "Empiezas con los brazos casi estirados" : `Empiezas con el codo a ${r0(v)}°`),
    why: "Empezar cada repetición desde abajo usa todo el recorrido.",
    tip: "Baja hasta casi estirar los brazos, con los hombros activos, antes de volver a subir.",
  },
  {
    id: "uneven",
    label: "Los dos brazos a la vez",
    weight: 2,
    good: 8,
    bad: 14,
    pick: (r) => r.pull?.unevenDeg,
    value: (v) => (v <= 8 ? "Los hombros suben a la par" : `Un hombro sube más que el otro (${r0(v)}°)`),
    why: "Si un lado sube más, ese brazo carga de más.",
    tip: "Centra las manos en la barra y tira con los dos codos hacia abajo a la vez.",
  },
  {
    id: "swing",
    label: "Cuerpo centrado",
    good: 12,
    bad: 25,
    pick: (r) => r.pull?.swingCm,
    value: (v) => (v <= 12 ? "La cadera apenas se mueve hacia los lados" : `La cadera se mueve unos ${r0(v)} cm hacia los lados`),
    why: "El impulso le quita trabajo a la espalda y hace difícil comparar tus series.",
    tip: "Aprieta abdomen y glúteos, y espera a quedar quieto antes de la siguiente.",
  },
  {
    id: "kick",
    label: "Piernas quietas",
    good: 30,
    bad: 50,
    pick: (r) => r.pull?.kickDeg,
    value: (v) => (v <= 30 ? "Las piernas no ayudan" : `Los muslos se mueven unos ${r0(v)}° durante la repetición`),
    why: "Patear suma impulso y resta esfuerzo a los brazos y la espalda.",
    tip: "Cruza los tobillos o deja las piernas un poco adelante, y mantenlas ahí.",
  },
  {
    ...DESCENT,
    // Sin tiempo de bajada: se soltó la barra arriba.
    pick: (r) => r.eccentricMs || null,
    why: "Bajar despacio también fortalece la espalda y cuida los hombros.",
    tip: "Frena la bajada: cuenta al menos un segundo hasta colgarte.",
  },
  {
    id: "consistency",
    label: "Misma altura en la serie",
    good: 5,
    bad: 10,
    relative: -1,
    pick: (r) => r.pull?.chinCm,
    value: (v) =>
      v <= 5 ? "Ninguna repetición se quedó corta respecto al resto" : `Una repetición quedó ${r0(v)} cm más abajo que el resto`,
    why: "Perder altura durante la serie suele indicar fatiga.",
    tip: "Termina la serie cuando ya no llegues a la misma altura.",
  },
];

function grade(v, { good, bad }) {
  const sign = good < bad ? 1 : -1;
  if (v * sign <= good * sign) return "ok";
  return v * sign <= bad * sign ? "limit" : "review";
}

// De 1 (en rango) a 0: baja a 0.5 en el límite malo y a 0 al alejarse otro tanto.
const quality = (v, { good, bad }) => Math.min(1, Math.max(0, 1 - (0.5 * (v - good)) / (bad - good)));

function evaluate(criteria, reps) {
  return criteria.map((c) => {
    const base = { id: c.id, label: c.label, why: c.why, tip: c.tip, weight: c.weight ?? 1 };
    let measured = reps
      .map((r, i) => ({ rep: i + 1, v: c.pick(r) }))
      .filter((m) => typeof m.v === "number" && Number.isFinite(m.v));
    // Con menos de la mitad de las repeticiones medidas no se concluye nada.
    if (!measured.length || measured.length < reps.length / 2 || (c.relative && measured.length < 2))
      return { ...base, status: "unknown", value: "No se pudo medir", reps: [], quality: null };
    if (c.relative) {
      const mid = median(measured.map((m) => m.v));
      measured = measured.map((m) => ({ ...m, v: (m.v - mid) * c.relative }));
    }
    const typical = c.relative ? Math.max(...measured.map((m) => m.v)) : median(measured.map((m) => m.v));
    let status = grade(typical, c);
    let value = c.value(typical, reps);
    const off = measured.filter((m) => grade(m.v, c) !== "ok");
    // Lo habitual está bien, pero alguna repetición se sale con claridad.
    if (status === "ok" && off.some((m) => grade(m.v, c) === "review")) {
      status = "limit";
      value += " en la mayoría";
    }
    return {
      ...base,
      status,
      value,
      reps: status === "ok" || reps.length === 1 ? [] : off.map((m) => m.rep),
      quality: c.relative
        ? quality(typical, c)
        : measured.reduce((n, m) => n + quality(m.v, c), 0) / measured.length,
    };
  });
}

// Nota del 1 al 10: media ponderada de los criterios medidos. Un criterio en el límite
// impide el 10 y uno por revisar impide pasar de 7, para que la nota no contradiga
// lo que se lee debajo.
function scoreOf(checks) {
  const measured = checks.filter((c) => c.quality !== null);
  const total = measured.reduce((n, c) => n + c.weight, 0);
  const share = measured.reduce((n, c) => n + c.weight * c.quality, 0) / total;
  const cap = measured.some((c) => c.status === "review") ? 7 : measured.some((c) => c.status === "limit") ? 9 : 10;
  return Math.min(cap, Math.max(1, Math.round(1 + 9 * share)));
}

function summarize(checks, essential, minimum) {
  const count = (s) => checks.filter((c) => c.status === s).length;
  const measured = checks.length - count("unknown");
  if (measured < minimum || checks.find((c) => c.id === essential).status === "unknown")
    return { verdict: "unknown", reason: "visibility", score: null, checks };
  return {
    verdict: count("review") ? "review" : count("limit") ? "limit" : "ok",
    score: scoreOf(checks),
    checks,
    okCount: count("ok"),
    measured,
  };
}

// Riesgo de que la barra golpee la espinilla: "high" | "some" | "low" | null.
function shinRisk(checks) {
  const causes = checks.filter((c) => ["hipstart", "hipsfirst", "roll", "path"].includes(c.id) && c.quality !== null);
  if (causes.length < 3) return null;
  const off = causes.filter((c) => c.status !== "ok");
  if (off.length >= 2 && off.some((c) => c.status === "review")) return "high";
  return off.length ? "some" : "low";
}

const unknown = (reason) => ({ verdict: "unknown", reason, score: null, checks: [] });
// En dominadas la cámara va de frente o de espalda: ahí los hombros se ven anchos.
const MIN_PULL_SPREAD = 0.38;
const notLateral = (record) => record.shoulderSpread != null && record.shoulderSpread > MAX_SHOULDER_SPREAD;

function reviewSquat(record) {
  if (!record.reps.some((r) => r.posture)) return null;
  if (notLateral(record)) return unknown("view");
  const thighs = record.reps.map((r) => r.posture?.thighDeg).filter((v) => v != null);
  if (thighs.length && median(thighs) > MAX_SQUAT_THIGH) return unknown("movement");
  return summarize(evaluate(SQUAT, record.reps), "depth", 5);
}

const reviewFloor = (reps) => {
  const review = summarize(evaluate(FLOOR, reps), "hipstart", 3);
  if (review.verdict === "unknown") return { ...review, shinRisk: null };
  const risk = shinRisk(review.checks);
  // Un arranque que probablemente golpea la espinilla no aprueba con holgura.
  return { ...review, shinRisk: risk, score: risk === "high" ? Math.min(5, review.score) : review.score };
};

function reviewDeadlift(record) {
  if (notLateral(record)) return unknown("view");
  return record.variant === "floor"
    ? reviewFloor(record.reps)
    : summarize(evaluate(RDL, record.reps), "hinge", 4);
}

// Revisión de la serie. Devuelve null si el registro no tiene medidas de técnica
// (press o registros anteriores). verdict: "ok" | "limit" | "review" | "unknown".
export function reviewTechnique(record) {
  if (!record?.reps?.length || record.kind === "bench") return null;
  if (record.kind === "pull")
    return record.shoulderSpread == null || record.shoulderSpread < MIN_PULL_SPREAD
      ? unknown("view")
      : summarize(evaluate(PULLUP, record.reps), "chin", 4);
  return record.kind === "hinge" ? reviewDeadlift(record) : reviewSquat(record);
}

// Revisión aparte de cuando se levantó la barra del suelo antes de un rumano.
export function reviewPickup(record) {
  if (record?.kind !== "hinge" || !record.pulls?.length || notLateral(record)) return null;
  return reviewFloor(record.pulls.map((hinge) => ({ hinge })));
}
