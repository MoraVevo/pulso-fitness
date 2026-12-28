// Postura del modelo 3D vista de lado: la que hizo la persona, a partir de un clip de
// motion-clip.js, y la de referencia para el mismo punto del recorrido. Funciones puras,
// sin three.js. Metros, con +Y arriba y +Z al frente.
//
// La referencia no es una técnica universal: es una ejecución que cumple los criterios
// de technique-review.js con las proporciones del modelo, igual para todo el mundo.
import { RAW_TO_METERS, armJoints, legJoints, gripArmPose, plantedLegPose } from "./body-rig.js";
import { clipAt } from "./motion-clip.js";

const meters = (p) => p.map((v) => v * RAW_TO_METERS);
const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = (k) => k * k * (3 - 2 * k);
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
// Giro alrededor del eje lateral en el plano [y, z]; positivo inclina hacia delante.
const turn = ([y, z], a) => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];

const ARM = Object.fromEntries(Object.entries(armJoints("left")).map(([k, p]) => [k, meters(p)]));
const LEG = Object.fromEntries(Object.entries(legJoints("left")).map(([k, p]) => [k, meters(p)]));
const THIGH = length(LEG.hip, LEG.knee);
const SHIN = length(LEG.knee, LEG.ankle);
const HIP = LEG.hip.slice(1);
const SHOULDER = ARM.shoulder.slice(1);
const TRUNK = Math.hypot(...sub(SHOULDER, HIP));
// Dos puntos donde se dobla la columna: zona lumbar y mitad de la dorsal.
export const SPINE = { lumbar: [0, 1.03, -0.045], chest: [0, 1.19, -0.06] };

// Barra apoyada en el suelo con discos de 45 cm.
export const FLOOR_BAR_Y = 0.225;
const HAND = [0.062, 0.022]; // del agarre a la muñeca: hacia arriba y hacia atrás
const BACK_BAR = [1.444, -0.076]; // barra de la sentadilla, con el modelo erguido
const STANCE = {
  squat: { ankle: 0.157, z: -0.01, yaw: 0.2, out: [0.003, 0.043], grip: 0.68 },
  hinge: { ankle: 0.115, z: -0.015, yaw: 0.1, out: [0, 0.012], grip: 0.56 },
};
const ARM_LENGTH = (length(ARM.shoulder, ARM.elbow) + length(ARM.elbow, ARM.wrist)) * 0.997;
// Línea vertical por la que sube la barra: delante del muslo, sobre el medio pie.
const BAR_Z = 0.1;

function leg(side, { shin, thigh }, depth, stance) {
  const sign = side === "right" ? -1 : 1;
  const out = lerp(...stance.out, clamp(depth / 100, 0, 1));
  const ankle = [sign * stance.ankle, LEG.ankle[1], stance.z];
  const low = Math.sqrt(SHIN ** 2 - out ** 2);
  const knee = [ankle[0] + sign * out, ankle[1] + low * Math.cos(rad(shin)), ankle[2] + low * Math.sin(rad(shin))];
  const hipX = sign * Math.abs(LEG.hip[0]);
  const high = Math.sqrt(THIGH ** 2 - (knee[0] - hipX) ** 2);
  const hip = [hipX, knee[1] + high * Math.cos(rad(thigh)), knee[2] - high * Math.sin(rad(thigh))];
  return plantedLegPose(hip, knee, ankle, sign * stance.yaw);
}

// Orientación de pelvis, zona lumbar y tórax para que la línea cadera-hombro tenga la
// inclinación pedida y la espalda gire back grados entre un extremo y otro.
function trunk(hip, torso, back) {
  const half = rad(back) / 2;
  const [lumbar, chest] = [SPINE.lumbar.slice(1), SPINE.chest.slice(1)];
  const reach = (a) => {
    const p1 = add(hip, turn(sub(lumbar, HIP), a - half));
    const p2 = add(p1, turn(sub(chest, lumbar), a));
    return { chest: p2, shoulder: add(p2, turn(sub(SHOULDER, chest), a + half)) };
  };
  const straight = sub(reach(0).shoulder, hip);
  const lean = rad(torso) - Math.atan2(straight[1], straight[0]);
  return { hip: [0, ...hip], pelvis: lean - half, lumbar: lean, tilt: lean + half, ...reach(lean) };
}

// Dónde queda el centro de la barra al tocar la parte delantera de la pierna a una altura.
const SKIN = { ankle: 0.05, knee: 0.062, hip: 0.1 };
export function legFront({ hip, knee, ankle }, y) {
  const [a, b, from, to] = y < knee[1] ? [ankle, knee, SKIN.ankle, SKIN.knee] : [knee, hip, SKIN.knee, SKIN.hip];
  const k = clamp((y - a[1]) / Math.max(0.01, b[1] - a[1]), 0, 1);
  return lerp(a[2], b[2], k) + lerp(from, to, k);
}

// Convierte ángulos en la postura completa del modelo. angles: { shin, thigh, torso,
// back, bar, depth }, en las unidades de motion-clip.js. barY fija la altura de la barra;
// sin ella, cuelga de los brazos estirados.
export function bodyPose(angles, kind, { barY = null, onFloor = false } = {}) {
  const stance = STANCE[kind];
  const legs = Object.fromEntries(["right", "left"].map((s) => [s, leg(s, angles, angles.depth, stance)]));
  const hip = legs.left.hip.slice(1);
  let body = trunk(hip, angles.torso, angles.back);
  let bar;
  const across = stance.grip / 2 - 0.006 - ARM.shoulder[0];
  const hang = (b, z) => {
    const dz = z - HAND[1] - b.shoulder[1];
    return b.shoulder[0] - Math.sqrt(Math.max(0, ARM_LENGTH ** 2 - across ** 2 - dz ** 2)) - HAND[0];
  };
  if (kind === "hinge") {
    const wanted = BAR_Z + angles.bar / 100;
    let z = wanted;
    // Con la barra en el suelo, los brazos tienen que llegar: el torso cede unos grados.
    for (let extra = 1; onFloor && extra <= 14 && hang(body, z) > FLOOR_BAR_Y; extra++)
      body = trunk(hip, angles.torso + extra, angles.back);
    const height = () => barY ?? (onFloor ? FLOOR_BAR_Y : Math.max(FLOOR_BAR_Y, hang(body, z)));
    // La barra no puede atravesar la pierna: si la medida la pone detrás, queda en contacto.
    for (let i = 0; i < 3; i++) z = Math.max(wanted, legFront(legs.left, height()));
    bar = [height(), z];
  } else bar = add(body.chest, turn(sub(BACK_BAR, SPINE.chest.slice(1)), body.tilt));

  // Los brazos se resuelven en el espacio del tórax, como si el modelo estuviera de pie.
  const local = add(turn(sub(bar, body.chest), -body.tilt), SPINE.chest.slice(1));
  const arms = Object.fromEntries(
    ["right", "left"].map((side) => {
      const sign = side === "right" ? -1 : 1;
      return [
        side,
        kind === "squat"
          ? gripArmPose(side, [0, ...local], stance.grip, 3.4, [0, 0, 0], [sign * 0.55, -1, -0.45])
          : gripArmPose(side, [0, ...local], stance.grip, -body.tilt, [0, 0, 0], [sign * 0.3, 0, -1]),
      ];
    }),
  );
  return { legs, arms, spine: body, bar: [0, ...bar], angles };
}

// ---- Referencia ----

const STANDING_SHOULDER = LEG.ankle[1] + SHIN + THIGH + TRUNK;
const TOP_BAR_Y = (() => {
  const across = STANCE.hinge.grip / 2 - 0.006 - ARM.shoulder[0];
  const dz = BAR_Z - HAND[1] - (STANCE.hinge.z + SHOULDER[1] - HIP[1]);
  return STANDING_SHOULDER - Math.sqrt(ARM_LENGTH ** 2 - across ** 2 - dz ** 2) - HAND[0];
})();

// Peso muerto con la barra a una altura dada, subiendo en línea recta: la espinilla se
// retira para dejarla pasar, el hombro queda sobre ella y la cadera cierra la figura.
function hingeAt(barY, bottomShin, shoulderAhead) {
  const { z: ankleZ } = STANCE.hinge;
  const up = clamp((TOP_BAR_Y - barY) / (TOP_BAR_Y - FLOOR_BAR_Y), 0, 1);
  const height = Math.max(0.04, Math.min(barY, LEG.knee[1] + 0.02) - LEG.ankle[1]);
  const room = deg(Math.atan2(BAR_Z - 0.058 - ankleZ, height));
  const shin = Math.min(bottomShin * Math.min(1, up * 5), room);
  const knee = [LEG.ankle[1] + SHIN * Math.cos(rad(shin)), ankleZ + SHIN * Math.sin(rad(shin))];
  const across = STANCE.hinge.grip / 2 - 0.006 - ARM.shoulder[0];
  const shoulderZ = lerp(ankleZ + SHOULDER[1] - HIP[1], BAR_Z + shoulderAhead, ease(Math.min(1, up * 2.2)));
  const dz = BAR_Z - HAND[1] - shoulderZ;
  const shoulder = [barY + HAND[0] + Math.sqrt(ARM_LENGTH ** 2 - across ** 2 - dz ** 2), shoulderZ];
  const gap = sub(shoulder, knee);
  const d = Math.min(Math.hypot(...gap), (THIGH + TRUNK) * 0.99999);
  // Cadera: intersección de muslo y tronco, por detrás de la línea rodilla-hombro.
  const bend = Math.acos(clamp((THIGH ** 2 + d ** 2 - TRUNK ** 2) / (2 * THIGH * d), -1, 1));
  const a = Math.atan2(gap[1], gap[0]) - bend;
  const hip = add(knee, [THIGH * Math.cos(a), THIGH * Math.sin(a)]);
  return { shin, thigh: -deg(a), torso: deg(Math.atan2(shoulder[1] - hip[1], shoulder[0] - hip[0])), back: 0, bar: 0 };
}

const RDL_BOTTOM_Y = 0.44; // justo por debajo de la rodilla

function squatAt(k) {
  const shin = lerp(3, 30, k);
  const thigh = lerp(3, 93, k);
  const hip = [
    LEG.ankle[1] + SHIN * Math.cos(rad(shin)) + THIGH * Math.cos(rad(thigh)),
    STANCE.squat.z + SHIN * Math.sin(rad(shin)) - THIGH * Math.sin(rad(thigh)),
  ];
  // La barra queda sobre el medio pie en todo el recorrido.
  const arm = sub(BACK_BAR, HIP);
  const lean = Math.asin(clamp((lerp(0.015, 0.037, k) - hip[1]) / Math.hypot(...arm), -1, 1)) - Math.atan2(arm[1], arm[0]);
  return { shin, thigh, torso: deg(lean + Math.atan2(SHOULDER[1] - HIP[1], SHOULDER[0] - HIP[0])), back: 0, bar: 0 };
}

// style: "squat", "rdl" o "floor". depth: 0 de pie, 100 abajo.
export function referenceAngles(style, depth) {
  const k = clamp(depth / 100, 0, 1);
  if (style === "squat") return { ...squatAt(k), depth };
  const bottom = style === "floor" ? FLOOR_BAR_Y : RDL_BOTTOM_Y;
  const y = lerp(TOP_BAR_Y, bottom, k);
  return { ...(style === "floor" ? hingeAt(y, 17, 0.045) : hingeAt(y, 0, 0.06)), depth, barY: y };
}

// ---- Escenas ----

export function clipStyle(record, clip) {
  if (record.kind !== "hinge") return "squat";
  return clip.type === "pull" || record.variant === "floor" ? "floor" : "rdl";
}

// Las dos posturas en un instante de 0 a 1 del clip, en el mismo punto del recorrido.
export function scenePoses(clip, style, u) {
  const mine = clipAt(clip, u);
  const ideal = referenceAngles(style, mine.depth);
  const kind = style === "squat" ? "squat" : "hinge";
  return {
    mine: bodyPose(mine, kind, { onFloor: style === "floor" && mine.depth > 97 }),
    ideal: bodyPose(ideal, kind, { barY: ideal.barY ?? null }),
  };
}

const PARTS = [
  ["back", "la espalda", ["más redondeada", "más arqueada"]],
  ["shin", "la espinilla", ["más inclinada", "más vertical"]],
  ["thigh", "el muslo", ["más horizontal", "más vertical"]],
  ["torso", "el torso", ["más inclinado", "más erguido"]],
];

// Por debajo de estos grados, una diferencia puede ser solo error de la medida.
export const TOLERANCE = 15;

// Partes que se comparan. En el rumano el disco tapa la cadera al bajar: las piernas del
// modelo son una reconstrucción y no se juzgan.
export const comparedParts = (style) => (style === "rdl" ? ["torso", "back"] : ["shin", "thigh", "torso", "back"]);

// Mayor diferencia con la referencia en el punto más bajo: { part, by, text }, o null si
// ninguna supera el margen de la medida.
export function mainDifference(clip, style) {
  const lowest = clip.s.reduce((best, row, i) => (row[5] > clip.s[best][5] ? i : best), 0);
  const mine = clipAt(clip, lowest / (clip.s.length - 1));
  const ideal = referenceAngles(style, mine.depth);
  const parts = comparedParts(style);
  const [part, name, words] = PARTS.filter(([p]) => parts.includes(p)).sort(
    (a, b) => Math.abs(mine[b[0]] - ideal[b[0]]) - Math.abs(mine[a[0]] - ideal[a[0]]),
  )[0];
  const by = mine[part] - ideal[part];
  return Math.abs(by) < TOLERANCE ? null : { part, by, text: `Abajo, ${name} queda unos ${Math.round(Math.abs(by))}° ${words[by > 0 ? 0 : 1]}` };
}
