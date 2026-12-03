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
  isGirdleMuscle,
  restUpperDir,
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
    const upper = new THREE.Bone();
    const fore = new THREE.Bone();
    const hand = new THREE.Bone();
    shoulderMid.name = `${side}-shoulder`;
    upper.name = `${side}-upper-arm`;
    fore.name = `${side}-forearm`;
    hand.name = `${side}-hand`;
    shoulderMid.position.copy(shoulder);
    upper.position.copy(shoulder);
    fore.position.copy(elbow).sub(shoulder);
    hand.position.copy(wrist).sub(elbow);
    root.add(shoulderMid, upper);
    upper.add(fore);
    fore.add(hand);
    arms[side] = {
      joints,
      shoulderMid,
      upper,
      fore,
      hand,
      index: { torso: 0, shoulder: add(shoulderMid), upper: add(upper), fore: add(fore), hand: add(hand) },
      axis: new THREE.Vector3(...elbowFlexionAxis(joints)),
      restUpper: new THREE.Vector3(...restUpperDir(joints)),
      restFore: wrist.clone().sub(elbow).normalize(),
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
    thigh.name = `${side}-thigh`;
    shin.name = `${side}-shin`;
    foot.name = `${side}-foot`;
    thigh.position.copy(hip);
    shin.position.copy(knee).sub(hip);
    foot.position.copy(ankle).sub(knee);
    root.add(thigh);
    thigh.add(shin);
    shin.add(foot);
    legs[side] = { joints, thigh, shin, foot, index: { torso: 0, thigh: add(thigh), shin: add(shin), foot: add(foot) } };
  }
  root.updateMatrixWorld(true);
  return { root, skeleton: new THREE.Skeleton(bones), arms, legs };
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
  geometry.setAttribute("skinIndex", new THREE.BufferAttribute(indices, 4));
  geometry.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4));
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
  const { root, skeleton, arms, legs } = buildSkeleton();
  const body = new THREE.Group();
  body.add(root);
  const base = new THREE.Color(0xb2b9c2);
  const low = new THREE.Color(0x91bde7);
  const high = new THREE.Color(0xd13340);
  const tinted = []; // { material, name, side, role }
  const sources = [];
  gltf.scene.traverse((object) => { if (object.isMesh) sources.push(object); });
  for (const source of sources) {
    const name = source.userData.name || source.name;
    const geometry = floatGeometry(source.geometry, source.matrixWorld);
    geometry.computeBoundingBox();
    const centerX = (geometry.boundingBox.min.x + geometry.boundingBox.max.x) / 2 / RAW_TO_METERS;
    const side = armSide(name, centerX);
    const leg = side ? null : legSide(name, centerX);
    const material = new THREE.MeshStandardMaterial({ color: base.clone(), roughness: 0.85, side: THREE.DoubleSide });
    let mesh;
    if (leg) {
      skinAttributes(geometry, legs[leg], legWeights);
      mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.bind(skeleton, new THREE.Matrix4());
      mesh.frustumCulled = false;
    } else if (side) {
      const weightsFor = isGirdleMuscle(name) ? (point, joints) => girdleWeights(point, joints, name) : armWeights;
      skinAttributes(geometry, arms[side], weightsFor);
      mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.bind(skeleton, new THREE.Matrix4());
      mesh.frustumCulled = false;
    } else {
      mesh = new THREE.Mesh(geometry, material);
    }
    // Todos los músculos pueden encenderse, se muevan o no (p. ej. trapecio).
    tinted.push({ material, name, side: side || leg || (centerX < 0 ? "right" : "left"), role: null });
    mesh.name = name;
    body.add(mesh);
    source.geometry.dispose();
  }
  for (const side of SIDES) addDumbbell(arms[side]);
  const bench = buildBench();
  body.add(bench);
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
  const swap = document.getElementById("swap-sides");
  const playButton = document.getElementById("toggle-play");
  const videoBox = document.getElementById("video-box");
  const scrub = document.getElementById("scrub");
  const videoInput = document.getElementById("video-file");
  const videoSection = document.getElementById("video-section");
  const exerciseButtons = [...document.querySelectorAll("[data-exercise]")];

  const stopVideo = () => {
    if (motion) { motion.release(); motion = null; }
    mode = "synthetic";
    videoBox.hidden = true;
    videoBox.replaceChildren();
    videoInput.value = "";
  };

  function selectExercise(key) {
    exercise = EXERCISE_MOTIONS[key];
    stopVideo();
    clock = 0;
    exerciseButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.exercise === key)));
    title.textContent = `Laboratorio: ${exercise.label.toLowerCase()}`;
    videoSection.hidden = !exercise.videoDriven;
    for (const entry of tinted) {
      entry.role = exercise.primary.test(entry.name)
        ? "primary"
        : exercise.secondary?.test(entry.name)
          ? "secondary"
          : exercise.relaxed?.test(entry.name)
            ? "relaxed"
            : null;
      if (!entry.role) entry.material.color.copy(base);
    }
    const supine = exercise.posture === "supine";
    body.position.set(0, 0, 0);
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
    floor.position.z = supine ? -0.9 : 0;
    const views = {
      supine: [new THREE.Vector3(-2.3, 1.75, 0.05), new THREE.Vector3(0, 0.6, -1.05)],
      // De frente y algo de lado para ver el plano escapular.
      hinge: [new THREE.Vector3(-1.5, 1.55, 2.9), new THREE.Vector3(0, 1.15, 0.15)],
      standing: [new THREE.Vector3(-1.55, 1.35, 1.75), new THREE.Vector3(0, 1.15, 0.05)],
    };
    [framing.eye, framing.target] = views[exercise.posture] || views.standing;
    framing.userMoved = false;
    frameCamera();
    renderer.domElement.setAttribute("aria-label", `Modelo muscular animado: ${exercise.label}`);
  }

  const handQuat = new THREE.Quaternion();
  const twist = new THREE.Quaternion();
  const across = new THREE.Vector3();
  const foreDir = new THREE.Vector3();
  const xAxis = new THREE.Vector3(1, 0, 0);
  const applyArm = (side, pose) => {
    const arm = arms[side];
    if (pose.upperDir) arm.upper.quaternion.setFromUnitVectors(arm.restUpper, new THREE.Vector3(...pose.upperDir));
    else arm.upper.quaternion.identity();
    arm.shoulderMid.quaternion.identity().slerp(arm.upper.quaternion, 0.5);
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
    for (const entry of tinted) {
      if (entry.side !== side || !entry.role) continue;
      if (entry.role === "primary") entry.material.color.copy(low).lerp(high, pose.activation);
      else if (entry.role === "secondary") entry.material.color.copy(low).lerp(high, 0.6 * pose.activation);
      else entry.material.color.copy(base).lerp(low, 0.6);
    }
    angleOut[side].textContent = `${Math.round(THREE.MathUtils.radToDeg(pose.flexion))}°`;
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

  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing) {
      clock += dt;
      scrub.value = String((clock % exercise.cycle) / exercise.cycle);
    }
    if (mode === "video" && motion) {
      const t = motion.video.currentTime;
      for (const side of SIDES) {
        applyLeg(side, null);
        const source = swap.checked ? (side === "right" ? "left" : "right") : side;
        const flexion = sampleVideo(source, t);
        applyArm(side, { flexion, activation: 0.25 + 0.75 * Math.min(1, flexion / 2.4) });
      }
      drawPoseFrame(motion.overlay.getContext("2d"), frameAt(t)?.lm);
    } else {
      const pose = exercise.pose(clock);
      for (const side of SIDES) {
        applyArm(side, pose[side]);
        applyLeg(side, pose.legs?.[side]);
      }
    }
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  const fromUrl = { press: "dbBench", laterales: "lateralRaise" }[new URLSearchParams(location.search).get("ejercicio")];
  selectExercise(fromUrl || "curl");
  requestAnimationFrame(tick);

  exerciseButtons.forEach((button) => button.addEventListener("click", () => selectExercise(button.dataset.exercise)));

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
    if (motion) { motion.release(); motion = null; }
    videoBox.hidden = false;
    videoBox.replaceChildren();
    status.textContent = "Cargando detector de pose…";
    try {
      const result = await extractPoseFrames(file, {
        mount: (video, overlay) => videoBox.append(video, overlay),
        onProgress: (p) => { status.textContent = `Analizando video… ${Math.round(p * 100)}%`; },
      });
      motion = { ...result, flex: flexionSeries(result.frames, arms) };
      if (!motion.frames.some((f) => f.world)) throw new Error("sin pose");
      mode = "video";
      motion.video.loop = true;
      motion.video.currentTime = 0;
      if (playing) await motion.video.play();
      status.textContent = "";
    } catch (error) {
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
