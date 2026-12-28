// Piezas del modelo anatómico animado que comparten el laboratorio (animation-lab.js) y el
// visor de técnica (form-viewer.js): esqueleto, pesos, barra, rodilla y agarre.
import * as THREE from "./vendor/three/three.module.js";
import { RAW_TO_METERS, armJoints, legJoints, HEAD_PIVOT, restUpperDir, elbowFlexionAxis, CALF_FOREFOOT } from "./body-rig.js";

export const SIDES = ["right", "left"];
export const toMeters = (raw) => new THREE.Vector3(raw[0], raw[1], raw[2]).multiplyScalar(RAW_TO_METERS);
// Eje de la cadera (entre ambas cabezas femorales), pivote de la inclinación.
export const HIP_PIVOT = toMeters([0, legJoints("right").hip[1], legJoints("right").hip[2]]);

// El GLB usa posiciones cuantizadas (int16, intercaladas). Para hornear la
// transformación y añadir pesos hace falta una copia en float32.
export function floatGeometry(source, matrix) {
  const geometry = new THREE.BufferGeometry();
  for (const name of ["position", "normal"]) {
    const attr = source.getAttribute(name);
    if (!attr) continue;
    const array = new Float32Array(attr.count * 3);
    for (let i = 0; i < attr.count; i++) {
      array[i * 3] = attr.getX(i);
      array[i * 3 + 1] = attr.getY(i);
      array[i * 3 + 2] = attr.getZ(i);
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(array, 3));
  }
  if (source.index) geometry.setIndex(Array.from(source.index.array));
  geometry.applyMatrix4(matrix);
  if (!geometry.getAttribute("normal")) geometry.computeVertexNormals();
  return geometry;
}

// Con spine = { lumbar, chest } la columna se dobla en esos dos puntos y la cabeza y los
// brazos cuelgan del tórax; sin ella, el tronco es un solo hueso.
export function buildSkeleton(spine = null) {
  const root = new THREE.Bone();
  root.name = "torso";
  const bones = [root];
  const add = (bone) => { bones.push(bone); return bones.length - 1; };
  let upperBody = root;
  let origin = new THREE.Vector3();
  const trunk = {};
  if (spine) {
    for (const name of ["lumbar", "chest"]) {
      const bone = new THREE.Bone();
      const pivot = new THREE.Vector3(...spine[name]);
      bone.name = name;
      bone.position.copy(pivot).sub(origin);
      upperBody.add(bone);
      trunk[name] = add(bone);
      [upperBody, origin] = [bone, pivot];
    }
  }
  const spineIndex = { torso: 0, ...trunk };
  const head = new THREE.Bone();
  head.name = "head";
  head.position.set(...HEAD_PIVOT).sub(origin);
  upperBody.add(head);
  const neck = { head, index: { ...spineIndex, head: add(head) } };
  const arms = {};
  const legs = {};
  for (const side of SIDES) {
    const joints = armJoints(side);
    const shoulder = toMeters(joints.shoulder);
    const elbow = toMeters(joints.elbow);
    const wrist = toMeters(joints.wrist);
    // Hueso intermedio del hombro: gira la mitad que el húmero para repartir
    // el doblez. Es hermano del húmero, no su padre.
    const shoulderMid = new THREE.Bone();
    const scapula = new THREE.Bone();
    const upper = new THREE.Bone();
    const fore = new THREE.Bone();
    const hand = new THREE.Bone();
    shoulderMid.name = `${side}-shoulder`;
    scapula.name = `${side}-scapula`;
    upper.name = `${side}-upper-arm`;
    fore.name = `${side}-forearm`;
    hand.name = `${side}-hand`;
    shoulderMid.position.copy(shoulder).sub(origin);
    upper.position.copy(shoulder).sub(origin);
    fore.position.copy(elbow).sub(shoulder);
    hand.position.copy(wrist).sub(elbow);
    upperBody.add(shoulderMid, scapula, upper);
    upper.add(fore);
    fore.add(hand);
    const restUpper = new THREE.Vector3(...restUpperDir(joints));
    const restFore = wrist.clone().sub(elbow).normalize();
    const restNormal = new THREE.Vector3().crossVectors(restUpper, restFore).normalize();
    arms[side] = {
      joints,
      shoulder,
      shoulderMid,
      scapula,
      upper,
      fore,
      hand,
      index: { ...spineIndex, shoulder: add(shoulderMid), scapula: add(scapula), upper: add(upper), fore: add(fore), hand: add(hand) },
      axis: new THREE.Vector3(...elbowFlexionAxis(joints)),
      restUpper,
      restFore,
      restUpperFrame: armFrame(restUpper, restNormal).invert(),
      restForeFrame: armFrame(restFore, restNormal).invert(),
    };
  }
  for (const side of SIDES) {
    const joints = legJoints(side);
    const hip = toMeters(joints.hip);
    const knee = toMeters(joints.knee);
    const ankle = toMeters(joints.ankle);
    const thigh = new THREE.Bone();
    const shin = new THREE.Bone();
    const foot = new THREE.Bone();
    const toes = new THREE.Bone();
    const patella = new THREE.Bone();
    thigh.name = `${side}-thigh`;
    shin.name = `${side}-shin`;
    foot.name = `${side}-foot`;
    toes.name = `${side}-toes`;
    patella.name = `${side}-patella`;
    thigh.position.copy(hip);
    shin.position.copy(knee).sub(hip);
    patella.position.copy(shin.position);
    foot.position.copy(ankle).sub(knee);
    toes.position.set(0, CALF_FOREFOOT[0] - ankle.y, CALF_FOREFOOT[1] - ankle.z);
    root.add(thigh);
    thigh.add(shin, patella);
    shin.add(foot);
    foot.add(toes);
    legs[side] = {
      joints, thigh, shin, foot, toes, patella,
      restThigh: shin.position.clone().normalize(),
      restShin: foot.position.clone().normalize(),
      index: { ...spineIndex, thigh: add(thigh), shin: add(shin), foot: add(foot), patella: add(patella), toes: add(toes) },
    };
  }
  root.updateMatrixWorld(true);
  return { root, bones, skeleton: new THREE.Skeleton(bones), neck, arms, legs };
}

export function armFrame(direction, normal) {
  const cross = new THREE.Vector3().crossVectors(direction, normal);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(direction, normal, cross));
}

// Con la columna articulada, lo que iba al tronco se reparte por altura entre pelvis,
// zona lumbar y tórax, con transiciones anchas para que la espalda se doble sin quiebres.
function bendTrunk(weights, y) {
  const { torso = 0, ...rest } = weights;
  if (!torso) return weights;
  const step = (a, b) => {
    const t = Math.min(1, Math.max(0, (y - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const chest = step(1.1, 1.29);
  const lumbar = step(0.95, 1.11) * (1 - chest);
  return { ...rest, torso: torso * (1 - chest - lumbar), lumbar: torso * lumbar, chest: torso * chest };
}

// Pesos por vértice: weightsFor devuelve { hueso: peso }; se guardan los cuatro
// mayores (límite de three.js) y se normalizan.
export function skinAttributes(geometry, limb, weightsFor) {
  const position = geometry.getAttribute("position");
  const indices = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  const point = [0, 0, 0];
  for (let i = 0; i < position.count; i++) {
    point[0] = position.getX(i) / RAW_TO_METERS;
    point[1] = position.getY(i) / RAW_TO_METERS;
    point[2] = position.getZ(i) / RAW_TO_METERS;
    const raw = weightsFor(point, limb.joints);
    const top = Object.entries(limb.index.chest === undefined ? raw : bendTrunk(raw, position.getY(i))).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = top.reduce((n, [, w]) => n + w, 0) || 1;
    top.forEach(([bone, w], k) => {
      indices[i * 4 + k] = limb.index[bone];
      weights[i * 4 + k] = w / total;
    });
  }
  return {
    skinIndex: new THREE.BufferAttribute(indices, 4),
    skinWeight: new THREE.BufferAttribute(weights, 4),
  };
}

export function bindSkinAttributes(geometry, attributes) {
  for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute);
}

export function addMuscleMorphTargets(geometry, levels, offsetAt) {
  const rest = geometry.getAttribute("position");
  const surface = new THREE.BufferGeometry();
  surface.setIndex(geometry.index);
  surface.setAttribute("position", rest);
  surface.computeVertexNormals();
  const restNormal = surface.getAttribute("normal").array.slice();
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [];
  geometry.morphAttributes.normal = [];

  // Three.js combina la forma y las normales en la GPU antes del rig.
  for (const level of levels) {
    const deltas = new Float32Array(rest.count * 3);
    const deformed = rest.clone();
    for (let i = 0; i < rest.count; i++) {
      const x = rest.getX(i), y = rest.getY(i), z = rest.getZ(i);
      const offset = offsetAt(x, y, z, level);
      deltas.set(offset, i * 3);
      deformed.setXYZ(i, x + offset[0], y + offset[1], z + offset[2]);
    }
    surface.setAttribute("position", deformed);
    surface.computeVertexNormals();
    const normals = surface.getAttribute("normal").array;
    const normalDeltas = normals.map((normal, i) => normal - restNormal[i]);
    geometry.morphAttributes.position.push(new THREE.BufferAttribute(deltas, 3));
    geometry.morphAttributes.normal.push(new THREE.BufferAttribute(normalDeltas, 3));
  }
}

export function buildBarbell(plateRadius = 0.19) {
  const barbell = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x909baa, roughness: 0.32, metalness: 0.55 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x586371, roughness: 0.56, metalness: 0.25 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x273246, roughness: 0.82 });
  function cylinder(radius, width, x, material) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 32), material);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.x = x;
    barbell.add(mesh);
  }
  cylinder(0.014, 1.65, 0, steel);
  for (const side of [-1, 1]) {
    cylinder(0.0155, 0.18, side * 0.26, grip);
    cylinder(0.025, 0.24, side * 0.705, steel);
    cylinder(plateRadius, 0.048, side * 0.67, rubber);
    cylinder(plateRadius * 0.71, 0.034, side * 0.72, rubber);
    cylinder(0.038, 0.023, side * 0.75, steel);
  }
  return barbell;
}

// Perfil continuo desde la huella del cuádriceps, por delante de la rótula,
// hasta la tuberosidad tibial. Cada sección sigue su anclaje durante la flexión.
const PATELLAR_PROFILE = [
  { point: [0, 0.019, 0.046], tibiaWeight: 0, width: 0.002, thickness: 0.001 },
  { point: [0, 0.004, 0.047], tibiaWeight: 0, width: 0.013, thickness: 0.004 },
  { point: [0, -0.013, 0.048], tibiaWeight: 0, width: 0.013, thickness: 0.004 },
  { point: [0.004, -0.037, 0.044], tibiaWeight: 0.62, width: 0.010, thickness: 0.0035 },
  { point: [0.009, -0.058, 0.033], tibiaWeight: 1, width: 0.009, thickness: 0.003 },
  { point: [0.018, -0.072, 0.021], tibiaWeight: 1, width: 0.001, thickness: 0.001 },
];
const TENDON_RING = 10;

export function addSquatKnee(leg) {
  const tissue = new THREE.MeshStandardMaterial({ color: 0xa9b0bb, roughness: 0.82, side: THREE.DoubleSide });
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(PATELLAR_PROFILE.length * TENDON_RING * 3), 3);
  position.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", position);
  const indices = [];
  for (let ring = 0; ring < PATELLAR_PROFILE.length - 1; ring++) {
    for (let step = 0; step < TENDON_RING; step++) {
      const a = ring * TENDON_RING + step;
      const b = ring * TENDON_RING + (step + 1) % TENDON_RING;
      indices.push(a, b, a + TENDON_RING, b, b + TENDON_RING, a + TENDON_RING);
    }
  }
  geometry.setIndex(indices);
  const tendon = new THREE.Mesh(geometry, tissue);
  tendon.frustumCulled = false;
  leg.thigh.add(tendon);
  leg.squatKnee = { tendon, centers: PATELLAR_PROFILE.map(() => new THREE.Vector3()) };
}

const xAxis = new THREE.Vector3(1, 0, 0);
const yAxis = new THREE.Vector3(0, 1, 0);
const downAxis = new THREE.Vector3(0, -1, 0);
const upperDir = new THREE.Vector3();
const foreDir = new THREE.Vector3();
const bendNormal = new THREE.Vector3();
const twist = new THREE.Quaternion();
const foreRotation = new THREE.Quaternion();
const handQuat = new THREE.Quaternion();
const handRollQuat = new THREE.Quaternion();
const tendonEnd = new THREE.Vector3();
const tendonDirection = new THREE.Vector3();
const tendonNormal = new THREE.Vector3();
const tendonVertex = new THREE.Vector3();

export function applyGrippingArm(arm, pose) {
  upperDir.set(...pose.upperDir);
  foreDir.set(...pose.foreDir);
  bendNormal.crossVectors(upperDir, foreDir).normalize();
  arm.upper.quaternion.copy(armFrame(upperDir, bendNormal)).multiply(arm.restUpperFrame);
  foreRotation.copy(armFrame(foreDir, bendNormal)).multiply(arm.restForeFrame);
  // Reparte el giro longitudinal entre antebrazo y muñeca. El eje local
  // Y de la mano apunta en sentido opuesto al antebrazo en esta pose.
  twist.setFromAxisAngle(foreDir, -(pose.handRoll || 0) / 2);
  foreRotation.premultiply(twist);
  arm.fore.quaternion.copy(arm.upper.quaternion).invert().multiply(foreRotation);
  handQuat.setFromAxisAngle(xAxis, pose.handPitch);
  handRollQuat.setFromAxisAngle(yAxis, pose.handRoll || 0);
  handQuat.multiply(handRollQuat);
  if (pose.alignHandWithForearm) handQuat.premultiply(twist.setFromUnitVectors(downAxis, foreDir));
  arm.hand.quaternion.copy(foreRotation).invert().multiply(handQuat);
}

export function applySquatTendon(leg, side) {
  const { tendon, centers } = leg.squatKnee;
  const sign = side === "right" ? -1 : 1;
  const position = tendon.geometry.getAttribute("position");
  for (const [i, { point: [x, y, z], tibiaWeight }] of PATELLAR_PROFILE.entries()) {
    const center = centers[i].set(sign * x, y, z);
    tendonEnd.copy(center).applyQuaternion(leg.shin.quaternion).add(leg.shin.position);
    center.applyQuaternion(leg.patella.quaternion).add(leg.patella.position).lerp(tendonEnd, tibiaWeight);
  }
  for (const [i, { width, thickness }] of PATELLAR_PROFILE.entries()) {
    tendonDirection.subVectors(centers[Math.min(i + 1, centers.length - 1)], centers[Math.max(i - 1, 0)]).normalize();
    tendonNormal.crossVectors(tendonDirection, xAxis).normalize();
    for (let step = 0; step < TENDON_RING; step++) {
      const angle = 2 * Math.PI * step / TENDON_RING;
      tendonVertex.copy(centers[i]).addScaledVector(xAxis, width * Math.cos(angle))
        .addScaledVector(tendonNormal, thickness * Math.sin(angle));
      position.setXYZ(i * TENDON_RING + step, tendonVertex.x, tendonVertex.y, tendonVertex.z);
    }
  }
  position.needsUpdate = true;
  tendon.geometry.computeVertexNormals();
}

