// Prototipo: anima el modelo anatómico con un esqueleto calculado por código.
// Cada ejercicio de EXERCISE_MOTIONS define la pose de los brazos en el tiempo.
// En el curl también hay modo video: el ángulo de cada codo sale de los
// landmarks 3D que MediaPipe detecta en un video del usuario.
import * as THREE from "./vendor/three/three.module.js";
import { GLTFLoader } from "./vendor/three/GLTFLoader.js";
import { OrbitControls } from "./vendor/three/OrbitControls.js";
import {
  RAW_TO_METERS,
  armJoints,
  armSide,
  armWeights,
  girdleWeights,
  legJoints,
  legSide,
  legWeights,
  calfLegWeights,
  calfMuscleOffset,
  BULGARIAN_SUPPORT,
  CALF_FOREFOOT,
  CALF_STEP_HEIGHT,
  HEAD_PIVOT,
  HIP_THRUST_BENCH_EDGE,
  HIP_THRUST_PAD_RADIUS,
  headWeights,
  isGirdleMuscle,
  restUpperDir,
  rowBackMuscle,
  rowBackOffset,
  rowBackWeights,
  rowHasRelief,
  shrugShoulderWeights,
  shrugTrapOffset,
  pullupFingerOffset,
  squatMuscle,
  squatMuscleOffset,
  squatLegWeights,
  squatQuadAttachmentOffset,
  elbowFlexionAxis,
  flexionFromLandmarks,
  EXERCISE_MOTIONS,
} from "./body-rig.js";
import { extractPoseFrames, drawPoseFrame } from "./video-analyzer.js";

const stage = document.getElementById("stage");
const status = document.getElementById("status");
const title = document.getElementById("lab-title");
const angleOut = { right: document.getElementById("angle-right"), left: document.getElementById("angle-left") };
const SIDES = ["right", "left"];
const BENCH_LIFT = 0.53; // altura del cuerpo acostado: banca de ~43 cm

const toMeters = (raw) => new THREE.Vector3(raw[0], raw[1], raw[2]).multiplyScalar(RAW_TO_METERS);
// Eje de la cadera (entre ambas cabezas femorales), pivote de la inclinación.
const HIP_PIVOT = toMeters([0, legJoints("right").hip[1], legJoints("right").hip[2]]);

// El GLB usa posiciones cuantizadas (int16, intercaladas). Para hornear la
// transformación y añadir pesos hace falta una copia en float32.
function floatGeometry(source, matrix) {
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

function buildSkeleton() {
  const root = new THREE.Bone();
  root.name = "torso";
  const bones = [root];
  const add = (bone) => { bones.push(bone); return bones.length - 1; };
  const head = new THREE.Bone();
  head.name = "head";
  head.position.set(...HEAD_PIVOT);
  root.add(head);
  const neck = { head, index: { torso: 0, head: add(head) } };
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
    shoulderMid.position.copy(shoulder);
    upper.position.copy(shoulder);
    fore.position.copy(elbow).sub(shoulder);
    hand.position.copy(wrist).sub(elbow);
    root.add(shoulderMid, scapula, upper);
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
      index: { torso: 0, shoulder: add(shoulderMid), scapula: add(scapula), upper: add(upper), fore: add(fore), hand: add(hand) },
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
      index: { torso: 0, thigh: add(thigh), shin: add(shin), foot: add(foot), patella: add(patella), toes: add(toes) },
    };
  }
  root.updateMatrixWorld(true);
  return { root, skeleton: new THREE.Skeleton(bones), neck, arms, legs };
}

function armFrame(direction, normal) {
  const cross = new THREE.Vector3().crossVectors(direction, normal);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(direction, normal, cross));
}

// Pesos por vértice: weightsFor devuelve { hueso: peso }; se guardan los cuatro
// mayores (límite de three.js) y se normalizan.
function skinAttributes(geometry, limb, weightsFor) {
  const position = geometry.getAttribute("position");
  const indices = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  const point = [0, 0, 0];
  for (let i = 0; i < position.count; i++) {
    point[0] = position.getX(i) / RAW_TO_METERS;
    point[1] = position.getY(i) / RAW_TO_METERS;
    point[2] = position.getZ(i) / RAW_TO_METERS;
    const top = Object.entries(weightsFor(point, limb.joints)).sort((a, b) => b[1] - a[1]).slice(0, 4);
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

function bindSkinAttributes(geometry, attributes) {
  for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute);
}

function addMuscleMorphTargets(geometry, levels, offsetAt) {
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

function addDumbbell(arm) {
  const metal = new THREE.MeshStandardMaterial({ color: 0x3a3f47, roughness: 0.4, metalness: 0.6 });
  const dumbbell = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.15, 16), metal);
  handle.rotation.z = Math.PI / 2;
  dumbbell.add(handle);
  for (const x of [-0.085, 0.085]) {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 24), metal);
    plate.rotation.z = Math.PI / 2;
    plate.position.x = x;
    dumbbell.add(plate);
  }
  // Agarre medido en el modelo: un poco abajo y al frente de la muñeca.
  dumbbell.position.set(arm.joints.wrist[0] < 0 ? -0.006 : 0.006, -0.062, 0.022);
  arm.hand.add(dumbbell);
  arm.dumbbell = dumbbell;
}

function buildBarbell() {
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
    cylinder(0.19, 0.048, side * 0.67, rubber);
    cylinder(0.135, 0.034, side * 0.72, rubber);
    cylinder(0.038, 0.023, side * 0.75, steel);
  }
  return barbell;
}

// Banca plana en coordenadas del cuerpo de pie (antes de acostarlo): el
// respaldo queda detrás de la espalda (-Z) y las patas bajan hasta el piso.
function buildBench() {
  const bench = new THREE.Group();
  const pad = new THREE.MeshStandardMaterial({ color: 0x1f2a3a, roughness: 0.7 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a929c, roughness: 0.35, metalness: 0.7 });
  // Termina antes de las rodillas para que las piernas bajen al piso.
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.95, 0.06), pad);
  top.position.set(0, 1.18, -0.135);
  bench.add(top);
  const legLength = BENCH_LIFT - 0.165;
  for (const y of [0.8, 1.55]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, legLength), steel);
    leg.position.set(0, y, -0.165 - legLength / 2);
    bench.add(leg);
  }
  return bench;
}

function buildSupportBench([x, height, edgeZ], width) {
  const bench = new THREE.Group();
  const depth = 0.36;
  const padThickness = 0.065;
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(width, padThickness, depth),
    new THREE.MeshStandardMaterial({ color: 0x1f2a3a, roughness: 0.7 }),
  );
  pad.position.set(x, height - padThickness / 2, edgeZ - depth / 2);
  bench.add(pad);
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a929c, roughness: 0.35, metalness: 0.7 });
  const legHeight = height - padThickness;
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, legHeight, 0.055), steel);
    leg.position.set(x + side * (width / 2 - 0.09), legHeight / 2, pad.position.z);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.028, 0.33), steel);
    foot.position.set(leg.position.x, 0.014, pad.position.z);
    bench.add(leg, foot);
  }
  return bench;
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

function addSquatKnee(leg) {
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

async function main() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8091ad, 2));
  const light = new THREE.DirectionalLight(0xffffff, 2.3);
  light.position.set(-3, 4, 5);
  scene.add(light);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(1.6, 48),
    new THREE.MeshStandardMaterial({ color: 0xc9d1db, roughness: 1, transparent: true, opacity: 0.55 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const gltf = await new GLTFLoader().loadAsync(new URL("./anatomy/muscles.glb", import.meta.url).href);
  gltf.scene.updateMatrixWorld(true);
  const { root, skeleton, neck, arms, legs } = buildSkeleton();
  const body = new THREE.Group();
  body.add(root);
  const base = new THREE.Color(0xb2b9c2);
  const low = new THREE.Color(0x91bde7);
  const high = new THREE.Color(0xd13340);
  const tinted = []; // { material, name, side, role }
  const backMeshes = [];
  const squatMeshes = [];
  const calfSkins = [];
  const calfMorphs = [];
  const grippingHands = [];
  const sources = [];
  gltf.scene.traverse((object) => { if (object.isMesh) sources.push(object); });
  for (const source of sources) {
    const name = source.userData.name || source.name;
    const geometry = floatGeometry(source.geometry, source.matrixWorld);
    geometry.computeBoundingBox();
    const centerX = (geometry.boundingBox.min.x + geometry.boundingBox.max.x) / 2 / RAW_TO_METERS;
    const meshSide = centerX < 0 ? "right" : "left";
    const backMuscle = rowBackMuscle(name);
    const rowRelief = backMuscle && rowHasRelief(backMuscle);
    const shrugRelief = backMuscle === "trapezius-upper";
    const shrugMuscle = shrugRelief ? backMuscle : /levator scapulae/i.test(name) ? "levator" : null;
    if (rowRelief) {
      addMuscleMorphTargets(geometry, shrugRelief ? [0, 1, 2] : [0, 1], (x, y, z, level) =>
        level === 2 ? shrugTrapOffset(x, y, z) : rowBackOffset(backMuscle, meshSide, x, y, z, level));
    }
    const side = armSide(name, centerX);
    const fingerMorph = side && geometry.boundingBox.min.y < 0.815 && !rowRelief;
    if (fingerMorph) addMuscleMorphTargets(geometry, [1], pullupFingerOffset);
    const leg = side ? null : legSide(name, centerX);
    const squatRegion = leg && squatMuscle(name);
    const quadAttachment = squatRegion === "quad";
    const calfMuscle = squatRegion === "calf";
    const calfTendon = leg && /calcaneal tendon/i.test(name);
    if (squatRegion) {
      const targets = quadAttachment ? [0, 1] : calfMuscle ? [1, 2] : [1];
      addMuscleMorphTargets(geometry, targets, (x, y, z, level) => {
        if (level === 0) return squatQuadAttachmentOffset(legs[leg].joints, x, y, z);
        if (level === 2) return calfMuscleOffset(name, leg, x, y, z);
        return squatMuscleOffset(squatRegion, leg, x, y, z);
      });
    }
    if (calfTendon) addMuscleMorphTargets(geometry, [1], (x, y, z) => calfMuscleOffset(name, leg, x, y, z));
    const material = new THREE.MeshStandardMaterial({ color: base.clone(), roughness: 0.85, side: THREE.DoubleSide });
    const rowWeights = backMuscle && backMuscle !== "lat";
    const neckMesh = !side && !leg && headWeights([0, geometry.boundingBox.max.y / RAW_TO_METERS]).head > 0;
    let defaultSkin;
    let rowSkin;
    let shrugSkin;
    let squatSkin;
    let mesh;
    if (leg || side || rowWeights || shrugMuscle || neckMesh) {
      const limb = leg ? legs[leg] : arms[side || meshSide];
      let weightsFor = leg ? legWeights : side ? armWeights : () => ({ torso: 1 });
      if (side && isGirdleMuscle(name)) weightsFor = (point, joints) => girdleWeights(point, joints, name);
      defaultSkin = neckMesh
        ? skinAttributes(geometry, neck, headWeights)
        : skinAttributes(geometry, limb, weightsFor);
      bindSkinAttributes(geometry, defaultSkin);
      if (rowWeights) rowSkin = skinAttributes(geometry, limb, (point) => rowBackWeights(backMuscle, point));
      if (shrugMuscle) shrugSkin = skinAttributes(geometry, limb, (point) => shrugShoulderWeights(shrugMuscle, point));
      if (squatRegion) squatSkin = skinAttributes(geometry, limb, (point, joints) => squatLegWeights(point, joints, name));
      if (leg && geometry.boundingBox.min.y < 0.15) {
        const calfSkin = skinAttributes(geometry, limb, (point, joints) => calfLegWeights(point, joints, name));
        calfSkins.push({ geometry, defaultSkin, calfSkin });
      }
      mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.bind(skeleton, new THREE.Matrix4());
      mesh.frustumCulled = false;
    } else {
      mesh = new THREE.Mesh(geometry, material);
    }
    if (backMuscle || shrugMuscle) {
      backMeshes.push({ mesh, muscle: backMuscle ?? shrugMuscle, rowRelief, shrugRelief, defaultSkin, rowSkin, shrugSkin });
    }
    if (squatRegion) squatMeshes.push({ mesh, defaultSkin, squatSkin, quadAttachment, muscle: squatRegion, side: leg });
    if (calfMuscle || calfTendon) calfMorphs.push({ mesh, target: calfMuscle ? 1 : 0, calfMuscle });
    if (fingerMorph) grippingHands.push({ mesh, side });
    tinted.push({ material, name, side: side || leg || meshSide, role: null });
    mesh.name = name;
    body.add(mesh);
    source.geometry.dispose();
  }
  for (const side of SIDES) addDumbbell(arms[side]);
  for (const side of SIDES) addSquatKnee(legs[side]);
  const bench = buildBench();
  const hipThrustBench = buildSupportBench(HIP_THRUST_BENCH_EDGE, 0.76);
  const bulgarianBench = buildSupportBench([0, BULGARIAN_SUPPORT.height, BULGARIAN_SUPPORT.frontZ], 0.46);
  bulgarianBench.name = "Apoyo del pie trasero";
  const barbell = buildBarbell();
  const hipThrustPad = new THREE.Mesh(
    new THREE.CylinderGeometry(HIP_THRUST_PAD_RADIUS, HIP_THRUST_PAD_RADIUS, 0.36, 32),
    new THREE.MeshStandardMaterial({ color: 0x243146, roughness: 0.85 }),
  );
  hipThrustPad.rotation.z = Math.PI / 2;
  barbell.add(hipThrustPad);
  const pullupBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 1.35, 32),
    new THREE.MeshStandardMaterial({ color: 0x69798c, roughness: 0.38, metalness: 0.65 }),
  );
  pullupBar.rotation.z = Math.PI / 2;
  const step = new THREE.Mesh(
    new THREE.BoxGeometry(0.40, CALF_STEP_HEIGHT, 0.19),
    new THREE.MeshStandardMaterial({ color: 0x52677e, roughness: 0.9 }),
  );
  step.position.set(0, CALF_STEP_HEIGHT / 2, CALF_FOREFOOT[1] + 0.095 - 0.004);
  scene.add(step, hipThrustBench, bulgarianBench);
  body.add(bench, barbell, pullupBar);
  scene.add(body);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.minDistance = 0.8;
  controls.maxDistance = 10;
  stage.prepend(renderer.domElement);
  status.textContent = "";

  // Encuadre: en pantallas angostas (verticales) la cámara se aleja para que
  // quepan los brazos abiertos. No pisa la vista si el usuario ya la movió.
  const framing = { eye: new THREE.Vector3(), target: new THREE.Vector3(), userMoved: false };
  controls.addEventListener("start", () => { framing.userMoved = true; });
  function frameCamera() {
    const factor = Math.max(1, 1.1 / camera.aspect);
    camera.position.copy(framing.target).addScaledVector(framing.eye.clone().sub(framing.target), factor);
    controls.target.copy(framing.target);
    controls.update();
  }

  const resize = () => {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (!framing.userMoved && framing.eye.lengthSq()) frameCamera();
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  // ---- Ejercicio y fuente del movimiento ----
  let exercise = EXERCISE_MOTIONS.curl;
  let mode = "synthetic";
  let playing = true;
  let clock = 0;
  let last = performance.now();
  let motion = null; // { video, overlay, frames, flex: { right: [], left: [] }, release }
  let videoRequest = 0;
  const swap = document.getElementById("swap-sides");
  const playButton = document.getElementById("toggle-play");
  const videoBox = document.getElementById("video-box");
  const scrub = document.getElementById("scrub");
  const videoInput = document.getElementById("video-file");
  const videoSection = document.getElementById("video-section");
  const rowLayer = document.getElementById("row-layer");
  const showRhomboids = document.getElementById("show-rhomboids");
  const shrugCue = document.getElementById("shrug-cue");
  const calfLayer = document.getElementById("calf-layer");
  const showSoleus = document.getElementById("show-soleus");
  const bulgarianLayer = document.getElementById("bulgarian-layer");
  const leftLegForward = document.getElementById("bulgarian-left");
  const bulgarianLead = () => leftLegForward.checked ? "left" : "right";
  const angleLabels = [...document.querySelectorAll("[data-joint-side]")];
  const exerciseButtons = [...document.querySelectorAll("[data-exercise]")];

  const stopVideo = () => {
    videoRequest += 1;
    if (motion) { motion.release(); motion = null; }
    mode = "synthetic";
    videoBox.hidden = true;
    videoBox.replaceChildren();
    videoInput.value = "";
    status.textContent = "";
  };

  function updateBackLayer() {
    for (const { mesh, muscle } of backMeshes) {
      if (muscle.startsWith("trapezius-")) mesh.visible = rowLayer.hidden || !showRhomboids.checked;
    }
  }

  function updateCalfLayer() {
    for (const { mesh, calfMuscle } of calfMorphs) {
      if (calfMuscle && /gastrocnemius/i.test(mesh.name)) mesh.visible = calfLayer.hidden || !showSoleus.checked;
    }
  }

  function updateHandEquipment() {
    const bulgarian = exercise.posture === "bulgarian";
    const holdingSide = bulgarianLead() === "right" ? "left" : "right";
    for (const side of SIDES) {
      const dumbbell = arms[side].dumbbell;
      dumbbell.visible = bulgarian ? side === holdingSide : !barbell.visible && !pullupBar.visible && !step.visible;
      dumbbell.quaternion.identity();
    }
    for (const { mesh, side } of grippingHands) {
      mesh.morphTargetInfluences[0] = Number(pullupBar.visible || hipThrustBench.visible ||
        exercise.equipment === "dumbbells" || (bulgarian && side === holdingSide));
    }
  }

  function selectExercise(key) {
    exercise = EXERCISE_MOTIONS[key];
    stopVideo();
    clock = 0;
    scrub.value = "0";
    exerciseButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.exercise === key)));
    title.textContent = `Laboratorio: ${exercise.label.toLowerCase()}`;
    videoSection.hidden = !exercise.videoDriven;
    for (const entry of tinted) {
      entry.role = exercise.primary.test(entry.name)
        ? "primary"
        : exercise.secondary?.test(entry.name)
          ? "secondary"
          : exercise.stabilizers?.test(entry.name)
            ? "stabilizer"
          : exercise.relaxed?.test(entry.name)
            ? "relaxed"
            : null;
      if (!entry.role) entry.material.color.copy(base);
    }
    const supine = exercise.posture === "supine";
    const hipThrust = exercise.posture === "hipthrust";
    const bulgarian = exercise.posture === "bulgarian";
    const plantedLegs = exercise.posture === "squat" || hipThrust || bulgarian;
    body.position.set(0, 0, 0);
    neck.head.quaternion.identity();
    if (supine) {
      // Acostado boca arriba: el frente del cuerpo (+Z) pasa a apuntar al techo.
      body.rotation.x = -Math.PI / 2;
      body.position.y = BENCH_LIFT;
    } else if (exercise.posture === "hinge") {
      // Torso inclinado al frente girando el cuerpo sobre la cadera; las
      // piernas se compensan en la pose para quedar verticales.
      body.rotation.x = exercise.lean;
      const pivot = HIP_PIVOT.clone();
      body.position.copy(pivot).sub(pivot.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), exercise.lean));
    } else {
      body.rotation.x = 0;
    }
    bench.visible = supine;
    hipThrustBench.visible = hipThrust;
    bulgarianBench.visible = bulgarian;
    bulgarianLayer.hidden = !bulgarian;
    hipThrustPad.visible = hipThrust;
    barbell.visible = exercise.equipment === "barbell";
    pullupBar.visible = exercise.equipment === "pullup-bar";
    step.visible = key === "calf";
    calfLayer.hidden = !step.visible;
    rowLayer.hidden = key !== "row";
    shrugCue.hidden = key !== "shrug";
    for (const { mesh, defaultSkin, rowSkin, shrugSkin } of backMeshes) {
      if (!rowSkin && !shrugSkin) continue;
      const currentSkin = key === "shrug" ? shrugSkin ?? rowSkin : key === "row" ? rowSkin : undefined;
      bindSkinAttributes(mesh.geometry, currentSkin ?? defaultSkin);
    }
    for (const { geometry, defaultSkin, calfSkin } of calfSkins) {
      bindSkinAttributes(geometry, step.visible ? calfSkin : defaultSkin);
    }
    for (const { mesh, defaultSkin, squatSkin } of squatMeshes) {
      if (!step.visible) bindSkinAttributes(mesh.geometry, plantedLegs ? squatSkin : defaultSkin);
      mesh.morphTargetInfluences.fill(0);
    }
    for (const { mesh, target } of calfMorphs) mesh.morphTargetInfluences[target] = 0;
    updateHandEquipment();
    for (const label of angleLabels) {
      label.textContent = plantedLegs ? label.dataset.knee : key === "calf" ? label.dataset.ankle : label.dataset.elbow;
    }
    updateBackLayer();
    updateCalfLayer();
    for (const side of SIDES) {
      legs[side].toes.quaternion.identity();
    }
    for (const { squatKnee } of Object.values(legs)) {
      squatKnee.tendon.visible = plantedLegs;
    }
    floor.position.z = supine ? -0.9 : 0;
    const views = {
      supine: [new THREE.Vector3(-2.3, 1.75, 0.05), new THREE.Vector3(0, 0.6, -1.05)],
      // De frente y algo de lado para ver el plano escapular.
      hinge: [new THREE.Vector3(-1.5, 1.55, 2.9), new THREE.Vector3(0, 1.15, 0.15)],
      squat: [new THREE.Vector3(-3.05, 1.45, 2.25), new THREE.Vector3(0, 0.82, 0.02)],
      shrug: [new THREE.Vector3(-1.53, 1.38, -2.65), new THREE.Vector3(0, 0.86, 0.0)],
      bulgarian: [new THREE.Vector3(bulgarianLead() === "right" ? 3.05 : -3.05, 1.43, 1.54),
        new THREE.Vector3(0, 0.83, -0.07)],
      hipthrust: [new THREE.Vector3(-2.15, 1.04, -1.36), new THREE.Vector3(0, 0.36, -0.07)],
      calf: [new THREE.Vector3(-1.26, 0.56, -1.11), new THREE.Vector3(0, 0.43, 0.04)],
      hanging: [new THREE.Vector3(-2.75, 1.65, -2.7), new THREE.Vector3(0, 1.14, 0.02)],
      standing: [new THREE.Vector3(-1.55, 1.35, 1.75), new THREE.Vector3(0, 1.15, 0.05)],
    };
    [framing.eye, framing.target] = key === "row"
      ? [new THREE.Vector3(-2.65, 2.05, -1.55), new THREE.Vector3(0, 0.79, 0.24)]
      : views[exercise.posture] || views.standing;
    framing.userMoved = false;
    frameCamera();
    renderer.domElement.setAttribute("aria-label", `Modelo muscular animado: ${exercise.label}`);
  }

  const handQuat = new THREE.Quaternion();
  const twist = new THREE.Quaternion();
  const across = new THREE.Vector3();
  const foreDir = new THREE.Vector3();
  const xAxis = new THREE.Vector3(1, 0, 0);
  const downAxis = new THREE.Vector3(0, -1, 0);
  const handRollQuat = new THREE.Quaternion();
  const upperDir = new THREE.Vector3();
  const shoulderOffset = new THREE.Vector3();
  const rotatedShoulder = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const bendNormal = new THREE.Vector3();
  const foreRotation = new THREE.Quaternion();
  function applyGrippingArm(arm, pose) {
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

  function applyFreeArm(side, arm, pose) {
    if (pose.upperDir) arm.upper.quaternion.setFromUnitVectors(arm.restUpper, new THREE.Vector3(...pose.upperDir));
    else arm.upper.quaternion.identity();
    // Pronación del antebrazo, repartida mitad en el codo y mitad en la
    // muñeca para que el giro no se concentre en un solo punto. En el brazo
    // derecho la pronación es negativa sobre el eje del antebrazo.
    const halfTwist = ((side === "right" ? -1 : 1) * (pose.pronation || 0)) / 2;
    twist.setFromAxisAngle(arm.restFore, halfTwist);
    arm.fore.quaternion.setFromAxisAngle(arm.axis, pose.flexion).multiply(twist);
    arm.hand.quaternion.copy(twist);
    // El mango de la mancuerna apunta en la dirección del agarre del ejercicio
    // (en coordenadas del cuerpo), perpendicular al antebrazo.
    if (exercise.gripAxis) {
      handQuat.copy(arm.upper.quaternion).multiply(arm.fore.quaternion).multiply(arm.hand.quaternion);
      foreDir.copy(arm.restFore).applyQuaternion(handQuat);
      across.set(...exercise.gripAxis);
      across.addScaledVector(foreDir, -across.dot(foreDir)).normalize();
      arm.dumbbell.quaternion.copy(handQuat).invert().multiply(new THREE.Quaternion().setFromUnitVectors(xAxis, across));
    } else {
      arm.dumbbell.quaternion.identity();
    }
  }

  const applyArm = (side, pose, lowerBody, backContraction) => {
    const arm = arms[side];
    arm.scapula.position.set(0, 0, 0);
    arm.scapula.quaternion.identity();
    arm.upper.position.copy(arm.shoulder);
    if (pose.shoulderOffset) {
      arm.scapula.position.copy(shoulderOffset.set(...pose.shoulderOffset));
      arm.upper.position.add(shoulderOffset);
    }
    if (pose.scapulaRotation) {
      // Gira la escápula alrededor del hombro ya elevado y conserva el acromion.
      arm.scapula.quaternion.setFromAxisAngle(zAxis, pose.scapulaRotation);
      rotatedShoulder.copy(arm.shoulder).applyQuaternion(arm.scapula.quaternion);
      arm.scapula.position.add(arm.shoulder).sub(rotatedShoulder);
    }
    arm.shoulderMid.position.copy(arm.shoulder).lerp(arm.upper.position, 0.65);
    if (pose.foreDir) applyGrippingArm(arm, pose);
    else applyFreeArm(side, arm, pose);
    arm.shoulderMid.quaternion.identity().slerp(arm.upper.quaternion, 0.5);
    for (const entry of tinted) {
      if (entry.side !== side || !entry.role) continue;
      const activation = lowerBody?.effort ?? pose.activation;
      const muscleTint = exercise.muscleTint?.(entry.name, pose, backContraction, lowerBody);
      if (muscleTint === null) entry.material.color.copy(base);
      else if (muscleTint !== undefined) entry.material.color.copy(low).lerp(high, muscleTint);
      else if (entry.role === "primary") entry.material.color.copy(low).lerp(high, activation);
      else if (entry.role === "secondary") entry.material.color.copy(low).lerp(high, 0.6 * activation);
      else if (entry.role === "stabilizer") entry.material.color.copy(low).lerp(high, 0.22 + 0.13 * activation);
      else entry.material.color.copy(base).lerp(low, 0.6);
    }
    angleOut[side].textContent = `${Math.round(THREE.MathUtils.radToDeg(lowerBody?.angle ?? pose.flexion))}°`;
  };

  // Pierna: extensión de cadera y flexión de rodilla sobre el eje lateral (+X
  // dobla hacia atrás en ambos lados) y abducción sobre el eje vertical del
  // cuerpo de pie (+Z), hacia afuera de cada lado.
  const xAxisLeg = new THREE.Vector3(1, 0, 0);
  const zAxisLeg = new THREE.Vector3(0, 0, 1);
  const qAbduction = new THREE.Quaternion();
  const applyLeg = (side, pose) => {
    const leg = legs[side];
    if (!pose) {
      leg.thigh.quaternion.identity();
      leg.shin.quaternion.identity();
      leg.foot.quaternion.identity();
      return;
    }
    leg.foot.quaternion.setFromAxisAngle(xAxisLeg, pose.ankle || 0);
    qAbduction.setFromAxisAngle(zAxisLeg, side === "right" ? -pose.abduction : pose.abduction);
    leg.thigh.quaternion.setFromAxisAngle(xAxisLeg, pose.extension).premultiply(qAbduction);
    leg.shin.quaternion.setFromAxisAngle(xAxisLeg, pose.kneeFlexion);
  };

  const inverseBody = new THREE.Quaternion();
  const footYaw = new THREE.Quaternion();
  const footPitch = new THREE.Quaternion();
  const shinWorld = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const targetDir = new THREE.Vector3();
  const restDir = new THREE.Vector3();
  const worldHip = new THREE.Vector3();
  const tendonEnd = new THREE.Vector3();
  const tendonDirection = new THREE.Vector3();
  const tendonNormal = new THREE.Vector3();
  const tendonVertex = new THREE.Vector3();
  function applyTorsoAtHip({ hip, lean }) {
    body.rotation.x = lean;
    body.position.copy(worldHip.set(...hip)).sub(targetDir.copy(HIP_PIVOT).applyQuaternion(body.quaternion));
    inverseBody.copy(body.quaternion).invert();
  }

  function alignLegBone(rotation, rest, target) {
    restDir.copy(rest).applyQuaternion(footYaw);
    targetDir.set(...target).applyQuaternion(inverseBody);
    rotation.setFromUnitVectors(restDir, targetDir).multiply(footYaw);
  }

  function applyPlantedLeg(side, pose) {
    const leg = legs[side];
    // Orienta fémur y tibia hacia la cadena resuelta y conserva el apoyo del pie.
    footYaw.setFromAxisAngle(yAxis, pose.footYaw).premultiply(inverseBody);
    alignLegBone(leg.thigh.quaternion, leg.restThigh, pose.thighDir);
    alignLegBone(shinWorld, leg.restShin, pose.shinDir);
    leg.shin.quaternion.copy(leg.thigh.quaternion).invert().multiply(shinWorld);
    leg.foot.quaternion.copy(shinWorld).invert().multiply(footYaw);
    if (pose.footPitch) leg.foot.quaternion.multiply(footPitch.setFromAxisAngle(xAxisLeg, pose.footPitch));
    leg.patella.quaternion.identity().slerp(leg.shin.quaternion, 0.45);
    applySquatTendon(leg, side);
  }

  function applySquatTendon(leg, side) {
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

  // Flexión del video en el instante t, interpolando entre fotogramas.
  const sampleVideo = (side, t) => {
    const series = motion.flex[side];
    const times = motion.frames;
    const i = times.findIndex((f) => f.t > t);
    if (i <= 0) return series[i === 0 ? 0 : series.length - 1] ?? 0;
    const a = times[i - 1];
    const b = times[i];
    const k = (t - a.t) / (b.t - a.t);
    return series[i - 1] + (series[i] - series[i - 1]) * k;
  };

  const frameAt = (t) => {
    let best = motion.frames[0];
    for (const f of motion.frames) { if (f.t > t) break; best = f; }
    return best;
  };

  function applyBack(height, shrugHeight = 0) {
    for (const { mesh, rowRelief, shrugRelief } of backMeshes) {
      if (!rowRelief) continue;
      mesh.morphTargetInfluences[0] = height === undefined ? 0 : 1 - height;
      mesh.morphTargetInfluences[1] = height ?? 0;
      if (shrugRelief) mesh.morphTargetInfluences[2] = shrugHeight;
    }
  }

  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing) {
      clock += dt;
      scrub.value = String((clock % exercise.cycle) / exercise.cycle);
    }
    if (mode === "video" && motion) {
      applyBack();
      const t = motion.video.currentTime;
      for (const side of SIDES) {
        applyLeg(side, null);
        const source = swap.checked ? (side === "right" ? "left" : "right") : side;
        const flexion = sampleVideo(source, t);
        applyArm(side, { flexion, activation: 0.25 + 0.75 * Math.min(1, flexion / 2.4) });
      }
      drawPoseFrame(motion.overlay.getContext("2d"), frameAt(t)?.lm);
    } else {
      const pose = bulgarianBench.visible ? exercise.pose(clock, bulgarianLead()) : exercise.pose(clock);
      applyBack(pose.backContraction, pose.shoulderElevation);
      if (pose.translation) body.position.set(...pose.translation);
      if (pose.torso) {
        applyTorsoAtHip(pose.torso);
        for (const { mesh, quadAttachment, muscle, side } of squatMeshes) {
          if (quadAttachment) mesh.morphTargetInfluences[0] = 1;
          mesh.morphTargetInfluences[quadAttachment ? 1 : 0] =
            !hipThrustBench.visible || muscle === "glute" ? pose.legs[side].effort ?? pose.legEffort : 0;
        }
      }
      if (pose.headPitch !== undefined) neck.head.quaternion.setFromAxisAngle(xAxis, pose.headPitch);
      if (pose.calf) {
        body.position.set(...pose.calf.translation);
        for (const { mesh, target } of calfMorphs) {
          mesh.morphTargetInfluences[target] = pose.calf.contraction;
        }
      }
      if (pose.bar) barbell.position.set(...pose.bar);
      if (pose.bar && pullupBar.visible) pullupBar.position.set(...pose.bar);
      for (const side of SIDES) {
        const leg = pose.legs?.[side];
        const lowerBody = pose.torso ? { angle: leg.kneeFlexion, effort: leg.effort ?? pose.legEffort, leading: leg.leading }
          : pose.calf ? { angle: leg.ankle, effort: pose.calf.effort } : null;
        applyArm(side, pose[side], lowerBody, pose.backContraction);
        if (pose.torso) applyPlantedLeg(side, leg);
        else applyLeg(side, leg);
        if (pose.calf) legs[side].toes.quaternion.setFromAxisAngle(xAxisLeg, leg.toes);
      }
    }
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  const fromUrl = {
    press: "dbBench", laterales: "lateralRaise", remo: "row", encogimientos: "shrug", dominadas: "pullup",
    dominadasSupinas: "chinup", sentadilla: "squat", bulgara: "bulgarian", hipthrust: "hipthrust", pantorrillas: "calf",
  }[new URLSearchParams(location.search).get("ejercicio")];
  selectExercise(fromUrl || "curl");
  requestAnimationFrame(tick);

  exerciseButtons.forEach((button) => button.addEventListener("click", () => selectExercise(button.dataset.exercise)));
  showRhomboids.addEventListener("change", updateBackLayer);
  showSoleus.addEventListener("change", updateCalfLayer);
  leftLegForward.addEventListener("change", () => {
    updateHandEquipment();
    if (!bulgarianBench.visible || framing.userMoved) return;
    framing.eye.x = Math.abs(framing.eye.x) * (bulgarianLead() === "right" ? 1 : -1);
    frameCamera();
  });

  scrub.addEventListener("input", () => {
    if (mode === "video") return;
    playing = false;
    playButton.textContent = "Reproducir";
    clock = Number(scrub.value) * exercise.cycle;
  });

  playButton.addEventListener("click", () => {
    playing = !playing;
    playButton.textContent = playing ? "Pausar" : "Reproducir";
    if (motion) playing ? motion.video.play() : motion.video.pause();
  });

  videoInput.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const request = ++videoRequest;
    if (motion) { motion.release(); motion = null; }
    videoBox.hidden = false;
    videoBox.replaceChildren();
    status.textContent = "Cargando detector de pose…";
    try {
      const result = await extractPoseFrames(file, {
        shouldCancel: () => request !== videoRequest,
        mount: (video, overlay) => {
          if (request === videoRequest) videoBox.append(video, overlay);
        },
        onProgress: (p) => {
          if (request === videoRequest) status.textContent = `Analizando video… ${Math.round(p * 100)}%`;
        },
      });
      if (request !== videoRequest) {
        result.release();
        return;
      }
      motion = { ...result, flex: flexionSeries(result.frames, arms) };
      if (!motion.frames.some((f) => f.world)) throw new Error("sin pose");
      mode = "video";
      motion.video.loop = true;
      motion.video.currentTime = 0;
      if (playing) await motion.video.play();
      if (request === videoRequest) status.textContent = "";
    } catch (error) {
      if (request !== videoRequest) return;
      console.error(error);
      motion?.release?.();
      motion = null;
      mode = "synthetic";
      videoBox.hidden = true;
      status.textContent = error.message === "long"
        ? "El video dura más de 2 minutos; recórtalo a unas cuantas repeticiones."
        : "No se pudo detectar el cuerpo en ese video.";
    }
  });
}

// Serie de flexión por brazo. MediaPipe: 11/13/15 = brazo izquierdo de la
// persona, 12/14/16 = derecho. Los huecos repiten el último valor y se suaviza
// con un promedio móvil exponencial para quitar el temblor del detector.
function flexionSeries(frames, arms) {
  const chains = { right: [12, 14, 16], left: [11, 13, 15] };
  const out = {};
  for (const side of SIDES) {
    const [s, e, w] = chains[side];
    let prev = 0;
    let smooth = null;
    out[side] = frames.map((f) => {
      const seen = f.lm && [s, e, w].every((i) => (f.lm[i]?.visibility ?? 1) >= 0.5);
      const value = seen && f.world ? flexionFromLandmarks(f.world[s], f.world[e], f.world[w], arms[side].joints) : null;
      if (value !== null) prev = value;
      smooth = smooth === null ? prev : smooth + (prev - smooth) * 0.45;
      return smooth;
    });
  }
  return out;
}

main().catch((error) => {
  console.error("No se pudo cargar el laboratorio", error);
  status.textContent = "No se pudo cargar el modelo.";
});
