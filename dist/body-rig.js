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

const ROW_LEAN = 1.02;
const ROW_CYCLE = 3.6;
const ROW_GRIP_WIDTH = 0.52;

// En la bajada el hombro se desliza al frente. Al tirar, vuelve hacia la
// columna y atrás sobre la caja torácica. Coordenadas del rig en metros.
export function rowShoulderOffset(side, height) {
  const lateral = lerp(0.006, -0.016, height);
  return [side === "right" ? -lateral : lateral, lerp(0.003, -0.006, height), lerp(0.019, -0.022, height)];
}

export function rowBackMuscle(meshName) {
  if (/latissimus dorsi/i.test(meshName)) return "lat";
  if (/rhomboid/i.test(meshName)) return "rhomboid";
  if (/descending part of .*trapezius/i.test(meshName)) return "trapezius-upper";
  if (/transverse part of .*trapezius/i.test(meshName)) return "trapezius-middle";
  if (/ascending part of .*trapezius/i.test(meshName)) return "trapezius-lower";
  if (/deltoid/i.test(meshName)) return "deltoid";
  if (/teres major/i.test(meshName)) return "teres-major";
  if (/teres minor/i.test(meshName)) return "teres-minor";
  if (/infraspinatus/i.test(meshName)) return "infraspinatus";
  if (/supraspinatus/i.test(meshName)) return "supraspinatus";
  if (/subscapularis/i.test(meshName)) return "subscapularis";
  return null;
}

// Bandas medidas en el GLB, no distancias anatómicas universales.
const ROW_HUMERAL_ATTACHMENT = {
  "teres-major": [0.113, 0.165],
  "teres-minor": [0.143, 0.184],
  infraspinatus: [0.148, 0.184],
  supraspinatus: [0.151, 0.18],
  subscapularis: [0.123, 0.158],
};

export function rowBackWeights(muscle, [rawX, rawY]) {
  const x = Math.abs(rawX * RAW_TO_METERS);
  const y = rawY * RAW_TO_METERS;
  if (muscle === "deltoid") {
    const upper = 1 - smoothstep(1.32, 1.39, y);
    return { scapula: 1 - upper, upper };
  }
  const attachment = ROW_HUMERAL_ATTACHMENT[muscle];
  if (attachment) {
    const upper = smoothstep(...attachment, x);
    return { scapula: 1 - upper, upper };
  }
  // Los extremos laterales del trapecio y los orígenes del deltoides
  // comparten el desplazamiento de la cintura escapular. El abanico
  // conserva el origen vertebral y la porción inferior más medial.
  const scapularBorder = smoothstep(0.008, 0.063, x);
  const shoulder = smoothstep(0.008, 0.105, x);
  let scapula = muscle === "rhomboid" ? scapularBorder : shoulder;
  if (muscle === "trapezius-lower") {
    // Mantiene la capa superficial sobre los romboides en el borde medial.
    // Hacia la espina de la escápula comparte el anclaje del trapecio medio.
    const lower = smoothstep(1.18, 1.266, y);
    const upper = smoothstep(1.36, 1.405, y);
    scapula = lerp(scapularBorder * lower, shoulder, upper);
  }
  return { torso: 1 - scapula, scapula };
}

const ROW_BELLY_RELIEF = {
  rhomboid: 0.004,
  "trapezius-upper": 0.0015,
  "trapezius-middle": 0.005,
  "trapezius-lower": 0.003,
  "teres-major": 0.006,
  "teres-minor": 0.0015,
  infraspinatus: 0.002,
};

// El relieve se aplica entre los anclajes óseos. El desplazamiento de
// las inserciones procede de los huesos del rig, antes de colorear la malla.
export function rowBackOffset(muscle, side, x, y, z, height) {
  const [dx, dy, dz] = rowShoulderOffset(side, height);
  const lateral = Math.abs(x);
  const posterior = 1 - smoothstep(-0.066, -0.036, z);
  if (muscle === "lat") {
    const upper = smoothstep(1.02, 1.32, y) * smoothstep(0.025, 0.14, lateral);
    const belly = smoothstep(1.04, 1.18, y) * (1 - smoothstep(1.20, 1.32, y));
    const outer = smoothstep(0.035, 0.15, lateral);
    return [
      dx * upper * 0.38,
      dy * upper * 0.5 - lerp(-0.012, 0.023, height) * upper,
      dz * upper * 0.24 - (height - 0.25) * 0.010 * belly * outer * posterior,
    ];
  }
  const weights = rowBackWeights(muscle, [x / RAW_TO_METERS, y / RAW_TO_METERS]);
  const attachment = weights.upper ?? weights.scapula;
  const belly = 4 * attachment * (1 - attachment);
  const relief = height * (ROW_BELLY_RELIEF[muscle] ?? 0) * belly * posterior;
  // Al alcanzar al frente, la parte suelta del trapecio inferior desliza
  // sobre el dorsal. Compensa en esa franja el avance de la escápula.
  const overlap = muscle === "trapezius-lower"
    ? smoothstep(0.025, 0.063, lateral) * smoothstep(1.20, 1.248, y) * (1 - smoothstep(1.29, 1.355, y))
    : 0;
  const slide = (1 - height) * overlap * 0.019;
  return [0, 0, -(relief + slide)];
}

export function rowHasRelief(muscle) {
  return muscle === "lat" || muscle in ROW_BELLY_RELIEF;
}

function rowHeightAt(seconds) {
  const t = ((seconds % ROW_CYCLE) + ROW_CYCLE) % ROW_CYCLE;
  if (t < 1.1) return ease(t / 1.1);
  if (t < 1.45) return 1;
  return 1 - ease((t - 1.45) / 1.95);
}

function gripArmPose(side, bar, gripWidth, handPitch, shoulderOffset, pole) {
  const sign = side === "right" ? -1 : 1;
  const joints = armJoints(side);
  const shoulder = joints.shoulder.map((value, i) => value * RAW_TO_METERS + shoulderOffset[i]);
  const upperLength = Math.hypot(...sub(joints.elbow, joints.shoulder)) * RAW_TO_METERS;
  const foreLength = Math.hypot(...sub(joints.wrist, joints.elbow)) * RAW_TO_METERS;
  const grip = [sign * gripWidth / 2, bar[1], bar[2]];
  // La mano conserva el agarre prono. El eje de la barra coincide con X
  // y el centro de la palma queda un poco más allá de la muñeca.
  const c = Math.cos(handPitch), s = Math.sin(handPitch);
  const wrist = sub(grip, [sign * 0.006, -0.062 * c - 0.022 * s, -0.062 * s + 0.022 * c]);

  // Triángulo hombro-codo-muñeca. El codo se abre ligeramente y se dirige
  // hacia la cadera mientras conservamos la longitud de ambos segmentos.
  const reach = sub(wrist, shoulder);
  const distance = Math.hypot(...reach);
  const axis = unit(reach);
  const bend = unit(pole.map((v, i) => v - dot(pole, axis) * axis[i]));
  const projection = (upperLength ** 2 - foreLength ** 2 + distance ** 2) / (2 * distance);
  const offset = Math.sqrt(Math.max(0, upperLength ** 2 - projection ** 2));
  const elbow = shoulder.map((v, i) => v + axis[i] * projection + bend[i] * offset);
  const upperDir = unit(sub(elbow, shoulder));
  const foreDir = unit(sub(wrist, elbow));
  return {
    upperDir,
    foreDir,
    shoulderOffset,
    handPitch,
    flexion: Math.acos(Math.min(1, Math.max(-1, dot(upperDir, foreDir)))),
  };
}

function rowArmPose(side, bar, height) {
  const sign = side === "right" ? -1 : 1;
  const arm = gripArmPose(side, bar, ROW_GRIP_WIDTH, lerp(-0.93, -1.22, height),
    rowShoulderOffset(side, height), [sign * 0.24, -1, -0.55]);
  return { ...arm, activation: 0.3 + 0.7 * height };
}

export function rowMuscleTint(meshName, arm, backContraction) {
  // Valores de visualización. La flexión del codo y la retracción
  // escapular tienen perfiles distintos durante la repetición.
  const elbow = smoothstep(0.2, 1.9, arm.flexion);
  if (/biceps brachii|brachialis/i.test(meshName)) return lerp(0.14, 0.77, elbow);
  if (/brachioradialis/i.test(meshName)) return lerp(0.16, 0.72, elbow);
  if (rowBackMuscle(meshName) === "trapezius-lower") return lerp(0.19, 0.74, backContraction);
  return undefined;
}

const SQUAT_CYCLE = 4.2;
const SQUAT_BAR = [0, 1.444, -0.076];
const SQUAT_GRIP_WIDTH = 0.68;

function squatLegPose(side, depth) {
  const sign = side === "right" ? -1 : 1;
  const joints = legJoints(side);
  const thighLength = Math.hypot(...sub(joints.knee, joints.hip)) * RAW_TO_METERS;
  const shinLength = Math.hypot(...sub(joints.ankle, joints.knee)) * RAW_TO_METERS;
  const ankle = [sign * 0.157, joints.ankle[1] * RAW_TO_METERS, -0.01];
  const kneeOut = lerp(0.003, 0.043, depth);
  const shinPitch = lerp(0.054, 0.52, depth);
  const shinSagittal = Math.sqrt(shinLength ** 2 - kneeOut ** 2);
  const knee = [
    ankle[0] + sign * kneeOut,
    ankle[1] + shinSagittal * Math.cos(shinPitch),
    ankle[2] + shinSagittal * Math.sin(shinPitch),
  ];
  const hipX = joints.hip[0] * RAW_TO_METERS;
  const thighPitch = lerp(0.05, 1.63, depth);
  const thighSagittal = Math.sqrt(thighLength ** 2 - (knee[0] - hipX) ** 2);
  const hip = [hipX, knee[1] + thighSagittal * Math.cos(thighPitch), knee[2] - thighSagittal * Math.sin(thighPitch)];
  const thighDir = unit(sub(knee, hip));
  const shinDir = unit(sub(ankle, knee));
  return {
    hip, knee, ankle, thighDir, shinDir,
    footYaw: sign * 0.20,
    kneeFlexion: Math.acos(Math.min(1, Math.max(-1, dot(thighDir, shinDir)))),
  };
}

export function squatMuscle(meshName) {
  if (/vastus|rectus femoris/i.test(meshName)) return "quad";
  if (/gluteus maximus/i.test(meshName)) return "glute";
  if (/adductor magnus/i.test(meshName)) return "adductor";
  if (/soleus|gastrocnemius/i.test(meshName)) return "calf";
  return null;
}

export function squatLegWeights(point, joints, meshName) {
  const [x, y] = point;
  const muscle = squatMuscle(meshName);
  if (muscle === "quad") {
    // Los vastos nacen en el fémur. El recto femoral también cruza la cadera.
    const torso = /rectus femoris/i.test(meshName) ? smoothstep(8350, 9350, y) : 0;
    const patella = (1 - torso) * (1 - smoothstep(joints.knee[1] - 250, joints.knee[1] + 520, y));
    return { torso, thigh: 1 - torso - patella, patella };
  }
  if (muscle === "adductor") {
    // La inserción distal está en el fémur, incluso en el lado medial.
    const thigh = 1 - smoothstep(7100, 8500, y);
    return { torso: 1 - thigh, thigh };
  }
  if (muscle === "glute") {
    const lateral = smoothstep(300, 1090, Math.abs(x));
    const thigh = 1 - smoothstep(lerp(7700, 8230, lateral), lerp(8700, 9250, lateral), y);
    return { torso: 1 - thigh, thigh };
  }
  if (muscle === "calf") {
    const thigh = /gastrocnemius/i.test(meshName) ? smoothstep(joints.knee[1] - 420, joints.knee[1] + 360, y) : 0;
    return { thigh, shin: 1 - thigh };
  }
  return legWeights(point, joints);
}

// Los extremos distales del GLB se superponen bajo la rótula en reposo.
// En la sentadilla llevamos los cuatro extremos a la huella común,
// dejando la forma y el volumen originales por encima del tendón.
export function squatQuadAttachmentOffset(joints, x, y, z) {
  const [kneeX, kneeY, kneeZ] = joints.knee.map((coordinate) => coordinate * RAW_TO_METERS);
  const relativeY = y - kneeY;
  const attachment = 1 - smoothstep(-0.029, 0.047, relativeY);
  const targetY = kneeY - 0.010 + 0.28 * (relativeY + 0.073);
  const targetZ = kneeZ + 0.046 + 0.25 * (z - kneeZ - 0.034);
  return [
    attachment * (kneeX - x) * 0.60,
    attachment * (targetY - y),
    attachment * (targetZ - z),
  ];
}

// Relieve de los vientres entre inserciones, en metros del GLB.
export function squatMuscleOffset(muscle, side, x, y, z) {
  const sign = side === "right" ? -1 : 1;
  if (muscle === "quad") {
    const belly = smoothstep(0.45, 0.61, y) * (1 - smoothstep(0.69, 0.85, y));
    return [sign * belly * 0.003 * smoothstep(0.095, 0.143, Math.abs(x)), 0,
      belly * 0.008 * smoothstep(0.012, 0.066, z)];
  }
  if (muscle === "glute") {
    const belly = smoothstep(0.77, 0.84, y) * (1 - smoothstep(0.91, 0.99, y));
    return [0, 0, -belly * 0.010 * smoothstep(0.024, 0.08, Math.abs(x)) * (1 - smoothstep(-0.09, -0.025, z))];
  }
  if (muscle === "adductor") {
    const belly = smoothstep(0.49, 0.58, y) * (1 - smoothstep(0.74, 0.84, y));
    return [-sign * 0.004 * belly * (1 - smoothstep(0.035, 0.08, Math.abs(x))), 0, 0];
  }
  const belly = smoothstep(0.20, 0.27, y) * (1 - smoothstep(0.39, 0.48, y));
  return [0, 0, -belly * 0.006 * (1 - smoothstep(-0.066, -0.018, z))];
}

function squatPose(seconds) {
  const t = ((seconds % SQUAT_CYCLE) + SQUAT_CYCLE) % SQUAT_CYCLE;
  const depth = t < 2.2 ? ease((t - 0.2) / 1.75) : 1 - ease((t - 2.2) / 1.65);
  const legs = { right: squatLegPose("right", depth), left: squatLegPose("left", depth) };
  const hip = [0, legs.left.hip[1], legs.left.hip[2]];
  const barFromHip = sub(SQUAT_BAR, [0, RIGHT_LEG.hip[1] * RAW_TO_METERS, RIGHT_LEG.hip[2] * RAW_TO_METERS]);
  // Mantiene la barra cerca del mediopié mientras la cadera baja y retrocede.
  const barZ = lerp(0.015, 0.037, depth);
  const lean = Math.asin((barZ - hip[2]) / Math.hypot(barFromHip[1], barFromHip[2]))
    - Math.atan2(barFromHip[2], barFromHip[1]);
  const arm = (side) => {
    const sign = side === "right" ? -1 : 1;
    return { ...gripArmPose(side, SQUAT_BAR, SQUAT_GRIP_WIDTH, 3.40, [0, 0, 0], [sign * 0.55, -1, -0.45]), activation: 0.28 };
  };
  const legEffort = 0.20 + 0.48 * depth + (t >= 2.2 ? 0.28 * Math.sin(Math.PI * depth) : 0.08 * depth);
  return { right: arm("right"), left: arm("left"), legs, bar: SQUAT_BAR, torso: { hip, lean }, legEffort };
}

const CALF_CYCLE = 4;
export const CALF_STEP_HEIGHT = 0.12;
// Centro del antepié en el GLB, a la altura de los metatarsianos.
export const CALF_FOREFOOT = [0.006, 0.088];

export function calfLegWeights(point, joints, meshName) {
  if (/calcaneal tendon/i.test(meshName)) {
    // Extremo inferior en el calcáneo y extremo superior unido a la pantorrilla.
    const shin = smoothstep(450, 1450, point[1]);
    return { shin, foot: 1 - shin };
  }
  const weights = legWeights(point, joints);
  const toes = weights.foot * smoothstep(650, 1040, point[2]);
  return { ...weights, foot: weights.foot - toes, toes };
}

export function calfMuscleOffset(meshName, side, x, y, z) {
  // El extremo del vientre y la parte alta del Aquiles se desplazan juntos.
  // La deformación se desvanece en el calcáneo y los orígenes proximales.
  const shortening = 0.022 * smoothstep(0.075, 0.215, y) * (1 - smoothstep(0.24, 0.435, y));
  if (/calcaneal tendon/i.test(meshName)) return [0, shortening, 0];
  const soleus = /soleus/i.test(meshName);
  const belly = soleus
    ? smoothstep(0.13, 0.24, y) * (1 - smoothstep(0.29, 0.42, y))
    : smoothstep(0.21, 0.29, y) * (1 - smoothstep(0.38, 0.49, y));
  const posterior = 1 - smoothstep(-0.045, -0.006, z);
  const outward = smoothstep(0.055, 0.12, Math.abs(x));
  return [
    (side === "right" ? -1 : 1) * outward * belly * 0.007,
    shortening,
    -posterior * belly * (soleus ? 0.010 : 0.016),
  ];
}

function calfPose(seconds) {
  const t = ((seconds % CALF_CYCLE) + CALF_CYCLE) % CALF_CYCLE;
  const height = t < 1.55 ? ease((t - 0.42) / 1.00) : 1 - ease((t - 1.55) / 1.90);
  // Ambos extremos permanecen en dorsiflexión para mostrar el tramo bajo.
  const ankle = lerp(-34, -8, height) * Math.PI / 180;
  const [ballY, ballZ] = CALF_FOREFOOT;
  const dy = ballY - RIGHT_LEG.ankle[1] * RAW_TO_METERS;
  const dz = ballZ - RIGHT_LEG.ankle[2] * RAW_TO_METERS;
  // Compensación de la raíz para girar sobre el antepié fijo.
  const translation = [
    0,
    CALF_STEP_HEIGHT - ballY + dy * (1 - Math.cos(ankle)) + dz * Math.sin(ankle),
    dz * (1 - Math.cos(ankle)) - dy * Math.sin(ankle),
  ];
  const leg = { extension: 0, abduction: 0, kneeFlexion: 0, ankle, toes: -0.12 * ankle };
  const arm = { flexion: 0.08, activation: 0 };
  return {
    right: arm, left: arm, legs: { right: leg, left: leg },
    calf: { translation, contraction: lerp(-0.50, 0.24, height), effort: lerp(0.48, 0.65, height) },
  };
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
  row: {
    label: "Remo con barra",
    cycle: ROW_CYCLE,
    posture: "hinge",
    lean: ROW_LEAN,
    equipment: "barbell",
    primary: /latissimus dorsi|teres major|rhomboid|transverse part of (?:left|right) trapezius/i,
    secondary: /biceps brachii|brachialis|brachioradialis|spinal part of (?:left|right) deltoid|ascending part of (?:left|right) trapezius/i,
    stabilizers: /descending part of (?:left|right) trapezius|infraspinatus|teres minor|subscapularis|supraspinatus|erector spinae|longissimus|iliocostalis/i,
    videoDriven: false,
    pose(seconds) {
      const height = rowHeightAt(seconds);
      const bar = [0, lerp(1.11, 1.12, height), lerp(0.50, 0.16, height)];
      const legs = hingeLegPose(ROW_LEAN, 0.15);
      return {
        right: rowArmPose("right", bar, height),
        left: rowArmPose("left", bar, height),
        legs: { right: legs, left: legs },
        bar,
        backContraction: height,
      };
    },
  },
  squat: {
    label: "Sentadilla con barra",
    cycle: SQUAT_CYCLE,
    posture: "squat",
    equipment: "barbell",
    primary: /vastus|rectus femoris|gluteus maximus|adductor magnus/i,
    secondary: /soleus|gastrocnemius|biceps femoris|semitendinosus|semimembranosus/i,
    stabilizers: /gluteus medius|erector spinae|longissimus|iliocostalis|multifidus|trapezius|rectus abdominis|oblique/i,
    videoDriven: false,
    pose: squatPose,
  },
  calf: {
    label: "Elevación de talones de pie",
    cycle: CALF_CYCLE,
    posture: "calf",
    primary: /gastrocnemius/i,
    secondary: /soleus/i,
    videoDriven: false,
    pose: calfPose,
  },
};
