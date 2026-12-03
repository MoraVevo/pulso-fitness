// Rig de brazos y piernas calculado por código, sin Blender. El modelo
// anatómico no trae esqueleto: aquí se definen las articulaciones y, para cada
// vértice, cuánto lo mueve cada hueso (pesos de skinning). Funciones puras,
// sin three.js, para poder probarlas con node --test.
//
// Coordenadas en unidades crudas del GLB (el nodo raíz las escala por 0.0001,
// así que 10000 unidades = 1 m). +Y arriba, +Z al frente, el lado derecho del
// cuerpo está en X negativa. Las articulaciones se midieron con cortes
// horizontales de los músculos del lado derecho; el izquierdo es el espejo.
export const RAW_TO_METERS = 0.0001;

const RIGHT_ARM = {
  shoulder: [-1680, 13650, -80],
  elbow: [-2170, 11150, -100],
  wrist: [-2520, 8800, 380],
};

// Cadera: centro de la cabeza del fémur, justo arriba del cuadrado femoral.
// Rodilla: línea articular, a media altura del poplíteo. Tobillo: a la altura
// de los maléolos, donde la pierna es más delgada.
const RIGHT_LEG = {
  hip: [-880, 8850, 50],
  knee: [-750, 4650, -40],
  ankle: [-780, 750, -150],
};

const mirrorJoints = (joints, side) => {
  const flip = side === "left" ? -1 : 1;
  return Object.fromEntries(Object.entries(joints).map(([k, [x, y, z]]) => [k, [x * flip, y, z]]));
};

export function armJoints(side) {
  return mirrorJoints(RIGHT_ARM, side);
}

export function legJoints(side) {
  return mirrorJoints(RIGHT_LEG, side);
}

// Músculos que viajan con el brazo. Los que cruzan el hombro (deltoides,
// coracobraquial) se mezclan con el tronco cerca de la articulación.
// "extensor digitorum longus/brevis" son de la pierna y el pie.
const ARM_MUSCLE = /(deltoid|coracobrachialis|biceps brachii|triceps brachii|brachialis|brachioradialis|anconeus|pronator|supinator|carpi|digitorum superficialis|digitorum profundus|palmaris|pollicis|extensor digitorum(?! (longus|brevis))|extensor digiti minimi|extensor indicis|of (left|right) hand|(left|right) wrist)/i;

// Músculos del tronco que se insertan en el húmero: su parte cercana al brazo
// lo sigue y la del esternón o la espalda se queda fija, así se estiran.
const GIRDLE_MUSCLE = /(pectoralis major|latissimus dorsi|teres major)/i;

// Músculos de cadera, muslo, pierna y pie. Los que nacen en la pelvis o la
// columna (glúteos, psoas, ilíaco) se mezclan con el tronco arriba de la cadera.
const LEG_MUSCLE = /(glute|piriformis|gemellus|obturator|quadratus femoris|quadratus plantae|iliacus|psoas|pectineus|tensor fasciae|iliotibial|vastus|rectus femoris|sartorius|gracilis|adductor (longus|brevis|magnus|minimus)|semitendinosus|semimembranosus|biceps femoris|gastrocnemius|soleus|tibialis|fibularis|popliteus|plantaris|extensor digitorum (longus|brevis)|hallucis|flexor digitorum (longus|brevis)|calcaneal|of (left|right) foot)/i;

export function isGirdleMuscle(meshName) {
  return GIRDLE_MUSCLE.test(String(meshName ?? ""));
}

// Lado por la posición (centerX, unidades crudas) cuando se conoce: en el
// modelo, "flexor pollicis brevis" trae los nombres izquierdo/derecho cruzados.
function sideOf(name, centerX) {
  if (Number.isFinite(centerX) && centerX !== 0) return centerX < 0 ? "right" : "left";
  if (/\bright\b/i.test(name)) return "right";
  if (/\bleft\b/i.test(name)) return "left";
  return null;
}

// Lado del brazo al que pertenece la malla, o null si no es del brazo.
export function armSide(meshName, centerX) {
  const name = String(meshName ?? "");
  if (!ARM_MUSCLE.test(name) && !GIRDLE_MUSCLE.test(name)) return null;
  // "biceps femoris" no es del brazo aunque comparta palabra.
  if (/femoris|foot|hallucis/i.test(name)) return null;
  return sideOf(name, centerX);
}

// Lado de la pierna al que pertenece la malla, o null si no es de la pierna.
export function legSide(meshName, centerX) {
  const name = String(meshName ?? "");
  if (!LEG_MUSCLE.test(name)) return null;
  return sideOf(name, centerX);
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => {
  const n = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
const smoothstep = (edge0, edge1, x) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

// Reparte un peso 0..1 entre tronco, hueso intermedio del hombro y brazo con
// una curva de Bernstein: el hueso intermedio gira la mitad que el brazo, así
// el doblez del hombro se reparte en dos puntos y no se pellizca.
const spread = (a) => [(1 - a) * (1 - a), 2 * a * (1 - a), a * a];

// Ancho de la transición entre huesos, en unidades crudas (300 ≈ 3 cm). Más
// ancho suaviza el doblez; más angosto conserva el volumen del músculo.
const SHOULDER_BAND = 600;
const ELBOW_BAND = 300;
const WRIST_BAND = 250;

// Pesos por hueso { torso, shoulder, upper, fore, hand } para un vértice del
// brazo. Cada articulación tiene un plano perpendicular al eje del brazo; la
// distancia con signo a ese plano decide hacia qué hueso se inclina el vértice.
export function armWeights(point, joints) {
  const upperDir = unit(sub(joints.elbow, joints.shoulder));
  const foreDir = unit(sub(joints.wrist, joints.elbow));
  const elbowNormal = unit([upperDir[0] + foreDir[0], upperDir[1] + foreDir[1], upperDir[2] + foreDir[2]]);
  const atShoulder = dot(sub(point, joints.shoulder), upperDir);
  const atElbow = dot(sub(point, joints.elbow), elbowNormal);
  const atWrist = dot(sub(point, joints.wrist), foreDir);
  const [torso, shoulder, arm] = spread(smoothstep(-SHOULDER_BAND, SHOULDER_BAND, atShoulder));
  const e = smoothstep(-ELBOW_BAND, ELBOW_BAND, atElbow);
  const w = smoothstep(-WRIST_BAND, WRIST_BAND, atWrist);
  return { torso, shoulder, upper: arm * (1 - e), fore: arm * e * (1 - w), hand: arm * e * w };
}

// Pesos { torso, shoulder, upper } para pectoral, dorsal y redondo mayor. La
// parte lateral (cerca de la inserción en el húmero) y próxima al hombro sigue
// al brazo; la parte medial (esternón, columna) o lejana se queda en el tronco.
// El dorsal y el redondo mayor solo siguen al brazo cerca de la axila: su
// pared lateral baja pertenece al tronco y, si se moviera, se abriría de más y
// atravesaría los oblicuos al separar el brazo. Además, su inserción sigue al
// brazo con soltura (follow < 1): queda repartida entre el hueso intermedio
// del hombro y el húmero, con una transición larga, para que las fibras altas
// no giren rígidas con el brazo y abran la espalda al elevarlo.
const GIRDLE_ZONES = {
  pectoral: { medial: 1000, lateral: 1750, near: 1400, far: 2400, follow: 1 },
  back: { medial: 1250, lateral: 1850, near: 450, far: 1400, follow: 0.6 },
};

export function girdleWeights(point, joints, meshName = "") {
  const zone = /pectoralis/i.test(meshName) ? GIRDLE_ZONES.pectoral : GIRDLE_ZONES.back;
  const lateral = smoothstep(zone.medial, zone.lateral, Math.abs(point[0]));
  const d = sub(point, joints.shoulder);
  const near = 1 - smoothstep(zone.near, zone.far, Math.hypot(d[0], d[1], d[2]));
  const [torso, shoulder, upper] = spread(lateral * near * zone.follow);
  return { torso, shoulder, upper };
}

const HIP_BAND = 450;
const KNEE_BAND = 350;
const ANKLE_BAND = 250;

// Pesos { torso, thigh, shin, foot } para un vértice de la pierna, con la misma
// regla de planos que el brazo.
export function legWeights(point, joints) {
  const thighDir = unit(sub(joints.knee, joints.hip));
  const shinDir = unit(sub(joints.ankle, joints.knee));
  const kneeNormal = unit([thighDir[0] + shinDir[0], thighDir[1] + shinDir[1], thighDir[2] + shinDir[2]]);
  const h = smoothstep(-HIP_BAND, HIP_BAND, dot(sub(point, joints.hip), thighDir));
  const k = smoothstep(-KNEE_BAND, KNEE_BAND, dot(sub(point, joints.knee), kneeNormal));
  const a = smoothstep(-ANKLE_BAND, ANKLE_BAND, dot(sub(point, joints.ankle), shinDir));
  return { torso: 1 - h, thigh: h * (1 - k), shin: h * k * (1 - a), foot: h * k * a };
}

// Dirección del brazo en reposo (hombro → codo), para orientar el húmero.
export function restUpperDir(joints) {
  return unit(sub(joints.elbow, joints.shoulder));
}

// Eje de flexión del codo: perpendicular al brazo y al frente, de modo que una
// rotación positiva lleva el antebrazo hacia adelante y arriba.
export function elbowFlexionAxis(joints) {
  const upperDir = unit(sub(joints.elbow, joints.shoulder));
  const forward = [0, 0, 1];
  return unit([
    upperDir[1] * forward[2] - upperDir[2] * forward[1],
    upperDir[2] * forward[0] - upperDir[0] * forward[2],
    upperDir[0] * forward[1] - upperDir[1] * forward[0],
  ]);
}

// Flexión ya presente en el modelo en reposo (ángulo entre brazo y antebrazo).
export function restElbowFlexion(joints) {
  const upperDir = unit(sub(joints.elbow, joints.shoulder));
  const foreDir = unit(sub(joints.wrist, joints.elbow));
  return Math.acos(Math.min(1, Math.max(-1, dot(upperDir, foreDir))));
}

export const MAX_ELBOW_FLEXION = 2.4; // ≈ 137°, tope de un curl completo

// Flexión del codo a partir de landmarks 3D de MediaPipe (hombro, codo,
// muñeca). Devuelve radianes de flexión listos para el rig, o null.
export function flexionFromLandmarks(shoulder, elbow, wrist, joints) {
  if (!shoulder || !elbow || !wrist) return null;
  const u = sub([elbow.x, elbow.y, elbow.z], [shoulder.x, shoulder.y, shoulder.z]);
  const f = sub([wrist.x, wrist.y, wrist.z], [elbow.x, elbow.y, elbow.z]);
  const flexion = Math.acos(Math.min(1, Math.max(-1, dot(unit(u), unit(f)))));
  return Math.min(MAX_ELBOW_FLEXION, Math.max(0, flexion - restElbowFlexion(joints)));
}

// Curl sintético: subida de 1.2 s, pausa arriba, bajada controlada de 1.8 s.
export function curlFlexionAt(seconds) {
  const cycle = 3.6;
  const t = ((seconds % cycle) + cycle) % cycle;
  const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * x);
  if (t < 1.2) return MAX_ELBOW_FLEXION * ease(t / 1.2);
  if (t < 1.6) return MAX_ELBOW_FLEXION;
  if (t < 3.4) return MAX_ELBOW_FLEXION * (1 - ease((t - 1.6) / 1.8));
  return 0;
}

// ---- Movimientos por ejercicio ----
// Cada pose devuelve, por brazo, la flexión del codo (radianes), opcionalmente
// la dirección del húmero en coordenadas del cuerpo de pie (upperDir) y la
// activación 0..1 de los músculos que trabajan.

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));
const mirrorX = (v, side) => (side === "left" ? [-v[0], v[1], v[2]] : v);

// Press de banca: profundidad 0 = brazos extendidos arriba, 1 = mancuernas a
// los lados del pecho. Bajada controlada de 1.6 s, pausa, subida de 1 s.
export function benchDepthAt(seconds) {
  const cycle = 3.6;
  const t = ((seconds % cycle) + cycle) % cycle;
  if (t < 0.5) return 0;
  if (t < 2.1) return ease((t - 0.5) / 1.6);
  if (t < 2.5) return 1;
  return 1 - ease((t - 2.5) / 1.1);
}

// Direcciones del húmero del brazo derecho (el izquierdo es el espejo), con el
// cuerpo de pie: +Z es el frente, que acostado en la banca apunta al techo.
// Arriba: brazo hacia el techo, un poco hacia dentro. Abajo: abierto ~70° del
// tronco, codo un poco por debajo del plano de la banca.
const BENCH_UPPER_TOP = unit([0.12, -0.05, 1]);
const BENCH_UPPER_BOTTOM = unit([-0.85, -0.38, -0.28]);
export const BENCH_ELBOW_BOTTOM = 1.62; // ≈ 93°: antebrazo vertical abajo

export function benchArmPose(side, depth) {
  const top = mirrorX(BENCH_UPPER_TOP, side);
  const bottom = mirrorX(BENCH_UPPER_BOTTOM, side);
  return {
    upperDir: unit([lerp(top[0], bottom[0], depth), lerp(top[1], bottom[1], depth), lerp(top[2], bottom[2], depth)]),
    flexion: BENCH_ELBOW_BOTTOM * depth,
    activation: 0.35 + 0.65 * depth,
  };
}

// Piernas en la banca: pies apoyados en el piso, a los lados de la banca.
// La cadera se extiende ~10° (el muslo baja desde la banca de 43 cm) y la
// rodilla dobla lo que falta para que la pierna quede vertical (90° en total),
// así el pie queda plano sin mover el tobillo. La abducción separa los pies.
export const BENCH_LEGS = { extension: 0.17, abduction: 0.38 };

export function benchLegPose() {
  return {
    extension: BENCH_LEGS.extension,
    abduction: BENCH_LEGS.abduction,
    kneeFlexion: Math.PI / 2 - BENCH_LEGS.extension,
  };
}

// Elevaciones laterales, versión recomendada:
// - Plano escapular: el brazo sube ~25° por delante del costado, no en cruz.
// - Torso inclinado ~12° desde la cadera, rodillas suaves.
// - Codo doblado ~17° y fijo; el antebrazo en pronación (palmas al cuerpo
//   abajo, al piso arriba), sin rotar el húmero hacia dentro.
// - Hasta ~85° de abducción: por encima de 90° aumenta el riesgo de pinzamiento.
// - Subida de 1.1 s, pausa breve, bajada controlada de 2 s.
export const LATERAL_RAISE = {
  lean: 0.21, // ≈ 12°
  planeAngle: 0.44, // ≈ 25° por delante del plano frontal
  topElevation: 1.48, // ≈ 85° desde el costado
  bottomElevation: 0.26, // ≈ 15°: las mancuernas no tocan el muslo, hay tensión
  elbowFlexion: 0.3, // ≈ 17°
  pronation: Math.PI / 2,
};

export function lateralRaiseHeightAt(seconds) {
  const cycle = 3.6;
  const t = ((seconds % cycle) + cycle) % cycle;
  if (t < 0.2) return 0;
  if (t < 1.3) return ease((t - 0.2) / 1.1);
  if (t < 1.6) return 1;
  return 1 - ease((t - 1.6) / 2.0);
}

// Dirección del húmero (cuerpo de pie, antes de inclinarlo) para una
// elevación dada en el plano escapular.
export function scapularPlaneDir(side, elevation, planeAngle = LATERAL_RAISE.planeAngle) {
  const out = Math.sin(elevation);
  return mirrorX([-out * Math.cos(planeAngle), -Math.cos(elevation), out * Math.sin(planeAngle)], side);
}

export function lateralRaiseArmPose(side, height) {
  const r = LATERAL_RAISE;
  return {
    upperDir: scapularPlaneDir(side, lerp(r.bottomElevation, r.topElevation, height)),
    flexion: r.elbowFlexion,
    pronation: r.pronation,
    activation: 0.3 + 0.7 * height,
  };
}

// Piernas con la cadera flexionada lo mismo que se inclina el torso (quedan
// verticales), rodillas suaves y el tobillo compensa para apoyar el pie plano.
export function hingeLegPose(lean, softKnee = 0.08) {
  return { extension: -(lean + softKnee), abduction: 0.05, kneeFlexion: 2 * softKnee, ankle: -softKnee };
}

export const EXERCISE_MOTIONS = {
  curl: {
    label: "Curl de bíceps",
    cycle: 3.6,
    posture: "standing",
    primary: /(biceps brachii|brachialis|brachioradialis)/i,
    secondary: null,
    relaxed: /triceps brachii|anconeus/i,
    gripAxis: null,
    videoDriven: true,
    pose(seconds) {
      const arm = (t) => {
        const flexion = curlFlexionAt(t);
        return { flexion, activation: 0.25 + 0.75 * (flexion / MAX_ELBOW_FLEXION) };
      };
      return { right: arm(seconds), left: arm(seconds + 1.8) };
    },
  },
  dbBench: {
    label: "Press de banca con mancuernas",
    cycle: 3.6,
    posture: "supine",
    primary: /pectoralis major/i,
    // Deltoides anterior y tríceps ayudan; se encienden a 60 %.
    secondary: /(clavicular part of (left|right) deltoid|triceps brachii)/i,
    relaxed: null,
    gripAxis: [1, 0, 0], // agarre prono: mango de lado a lado del cuerpo
    videoDriven: false,
    pose(seconds) {
      const depth = benchDepthAt(seconds);
      return {
        right: benchArmPose("right", depth),
        left: benchArmPose("left", depth),
        legs: { right: benchLegPose(), left: benchLegPose() },
      };
    },
  },
  lateralRaise: {
    label: "Elevaciones laterales",
    cycle: 3.6,
    posture: "hinge",
    lean: LATERAL_RAISE.lean,
    primary: /acromial part of (left|right) deltoid/i,
    // Deltoides anterior, supraespinoso y trapecio superior ayudan.
    secondary: /(clavicular part of (left|right) deltoid|supraspinatus|descending part of (left|right) trapezius)/i,
    relaxed: null,
    gripAxis: [0, 0, 1], // mango de adelante hacia atrás, en línea con el antebrazo pronado
    videoDriven: false,
    pose(seconds) {
      const height = lateralRaiseHeightAt(seconds);
      const legs = hingeLegPose(LATERAL_RAISE.lean);
      return {
        right: lateralRaiseArmPose("right", height),
        left: lateralRaiseArmPose("left", height),
        legs: { right: legs, left: legs },
      };
    },
  },
};
