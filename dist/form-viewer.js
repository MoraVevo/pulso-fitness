// Visor 3D de la técnica: la repetición de la persona, la de referencia o ambas a la vez,
// en el mismo punto del recorrido. Las posturas salen de form-pose.js.
import * as THREE from "./vendor/three/three.module.js";
import { GLTFLoader } from "./vendor/three/GLTFLoader.js";
import { OrbitControls } from "./vendor/three/OrbitControls.js";
import {
  RAW_TO_METERS, armSide, armWeights, girdleWeights, legSide, headWeights, isGirdleMuscle,
  pullupFingerOffset, squatLegWeights, squatMuscle, squatQuadAttachmentOffset, legJoints,
} from "./body-rig.js";
import {
  SIDES, HIP_PIVOT, floatGeometry, buildSkeleton, skinAttributes, buildBarbell, addSquatKnee,
  applyGrippingArm, applySquatTendon,
} from "./body-model.js";
import { SPINE, TOLERANCE, clipStyle, comparedParts, mainDifference, referenceAngles, scenePoses } from "./form-pose.js";
import { clipAt } from "./motion-clip.js";

const GRAY = new THREE.Color(0xb2b9c2);
const GREEN = new THREE.Color(0xa8e0bd);
const ORANGE = new THREE.Color(0xe8874a);
const PARTS = ["shin", "thigh", "torso", "arm"];
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

// Une todos los músculos de una zona en una sola malla: dos cuerpos completos músculo a
// músculo serían más de mil llamadas de dibujo por fotograma, demasiado en un teléfono.
function merge(list) {
  const total = list.reduce((n, g) => n + g.getAttribute("position").count, 0);
  const out = new THREE.BufferGeometry();
  const arrays = {
    position: new Float32Array(total * 3), normal: new Float32Array(total * 3),
    skinIndex: new Uint16Array(total * 4), skinWeight: new Float32Array(total * 4),
  };
  const index = [];
  let base = 0;
  for (const g of list) {
    for (const [name, array] of Object.entries(arrays)) {
      const attribute = g.getAttribute(name);
      array.set(attribute.array, base * attribute.itemSize);
    }
    const count = g.getAttribute("position").count;
    if (g.index) for (const i of g.index.array) index.push(base + i);
    else for (let i = 0; i < count; i++) index.push(base + i);
    base += count;
    g.dispose();
  }
  for (const [name, array] of Object.entries(arrays))
    out.setAttribute(name, new THREE.BufferAttribute(array, name.startsWith("skin") ? 4 : 3));
  out.setIndex(index);
  return out;
}

// Funde los vértices que caen en la misma celda. El modelo tiene 730 000 triángulos y
// aquí se dibujan dos cuerpos en un visor pequeño: ese detalle no se vería y frenaría un
// teléfono.
const CELL = 0.004;
function simplify(source) {
  const p = source.getAttribute("position");
  const cells = new Map();
  const map = new Uint32Array(p.count);
  const sums = [];
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v / CELL)).join();
    let cell = cells.get(key);
    if (cell === undefined) {
      cell = sums.length;
      cells.set(key, cell);
      sums.push([0, 0, 0, 0]);
    }
    map[i] = cell;
    const sum = sums[cell];
    sum[0] += p.getX(i);
    sum[1] += p.getY(i);
    sum[2] += p.getZ(i);
    sum[3]++;
  }
  const index = [];
  const count = source.index ? source.index.count : p.count;
  const at = (i) => map[source.index ? source.index.array[i] : i];
  for (let i = 0; i < count; i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
    if (a !== b && b !== c && a !== c) index.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(new Float32Array(sums.flatMap(([x, y, z, n]) => [x / n, y / n, z / n])), 3));
  out.setIndex(index);
  out.computeVertexNormals();
  source.dispose();
  return out;
}

// Mueve los vértices de forma permanente y recalcula cómo les da la luz.
function reshape(geometry, offsetAt) {
  const p = geometry.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [dx, dy, dz] = offsetAt(p.getX(i), p.getY(i), p.getZ(i));
    p.setXYZ(i, p.getX(i) + dx, p.getY(i) + dy, p.getZ(i) + dz);
  }
  geometry.computeVertexNormals();
}

function buildParts(scene, gripping) {
  const { neck, arms, legs } = buildSkeleton(SPINE);
  const lists = Object.fromEntries(PARTS.map((p) => [p, []]));
  scene.updateMatrixWorld(true);
  scene.traverse((source) => {
    if (!source.isMesh) return;
    const name = source.userData.name || source.name;
    const geometry = simplify(floatGeometry(source.geometry, source.matrixWorld));
    source.geometry.dispose();
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    const centerX = (min.x + max.x) / 2 / RAW_TO_METERS;
    const side = armSide(name, centerX);
    const leg = side ? null : legSide(name, centerX);
    let weights = headWeights;
    let limb = neck;
    if (leg) {
      limb = legs[leg];
      weights = (point, joints) => squatLegWeights(point, joints, name);
      if (squatMuscle(name) === "quad") reshape(geometry, (x, y, z) => squatQuadAttachmentOffset(limb.joints, x, y, z));
    } else if (side) {
      limb = arms[side];
      weights = isGirdleMuscle(name) ? (point, joints) => girdleWeights(point, joints, name) : armWeights;
      if (gripping && min.y < 0.815) reshape(geometry, pullupFingerOffset);
    }
    for (const [key, attribute] of Object.entries(skinAttributes(geometry, limb, weights))) geometry.setAttribute(key, attribute);
    const middle = (min.y + max.y) / 2;
    const part = side && !isGirdleMuscle(name) ? "arm" : !leg ? "torso" : middle < legJoints(leg).knee[1] * RAW_TO_METERS ? "shin" : middle < 0.9 ? "thigh" : "torso";
    lists[part].push(geometry);
  });
  return Object.fromEntries(PARTS.map((p) => [p, merge(lists[p])]));
}

const pathTube = (points, color, x) => {
  const curve = new THREE.CatmullRomCurve3(points.map(([, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.008, 6), new THREE.MeshBasicMaterial({ color }));
};

class FormBody {
  constructor(parts, color, ring) {
    const rig = buildSkeleton(SPINE);
    Object.assign(this, rig, { group: new THREE.Group(), color, materials: {}, veils: [] });
    this.group.add(rig.root);
    const attach = (geometry, material, order) => {
      const mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.bind(rig.skeleton, new THREE.Matrix4());
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      this.group.add(mesh);
      return mesh;
    };
    // Primera pasada solo de profundidad: el cuerpo translúcido enseña su superficie y
    // no los cientos de músculos que hay detrás.
    const veil = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide });
    for (const part of PARTS) {
      const material = new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide });
      this.materials[part] = material;
      attach(parts[part], material, 2);
      this.veils.push(attach(parts[part], veil, 1));
    }
    for (const side of SIDES) addSquatKnee(rig.legs[side]);
    this.ghost(false);
    this.bar = buildBarbell(0.225);
    // Los discos tapan justo las piernas: queda solo su contorno.
    for (const mesh of [...this.bar.children]) if (Math.abs(mesh.position.x) > 0.6) mesh.removeFromParent();
    const rim = new THREE.MeshBasicMaterial({ color: ring, transparent: true, opacity: 0.75 });
    for (const x of [-0.67, 0.67]) {
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.006, 8, 56), rim);
      mesh.rotation.y = Math.PI / 2;
      mesh.position.x = x;
      this.bar.add(mesh);
    }
  }

  ghost(on) {
    for (const veil of this.veils) veil.visible = on;
    for (const material of Object.values(this.materials))
      Object.assign(material, { transparent: on, opacity: on ? 0.42 : 1, needsUpdate: true });
    for (const side of SIDES) this.legs[side].squatKnee.tendon.visible = !on;
  }

  show(on) {
    this.group.visible = this.bar.visible = on;
  }

  pose({ legs, arms, spine, bar }) {
    const { group } = this;
    group.quaternion.setFromAxisAngle(X, spine.pelvis);
    group.position.set(...spine.hip).sub(HIP_PIVOT.clone().applyQuaternion(group.quaternion));
    this.bones[this.neck.index.lumbar].quaternion.setFromAxisAngle(X, spine.lumbar - spine.pelvis);
    this.bones[this.neck.index.chest].quaternion.setFromAxisAngle(X, spine.tilt - spine.lumbar);
    // El video no mide el cuello: en ambos cuerpos la mirada compensa parte del torso.
    this.neck.head.quaternion.setFromAxisAngle(X, -0.3 * spine.tilt);
    for (const side of SIDES) {
      applyGrippingArm(this.arms[side], arms[side]);
      this.arms[side].shoulderMid.quaternion.identity().slerp(this.arms[side].upper.quaternion, 0.5);
      this.poseLeg(side, legs[side]);
    }
    this.bar.position.set(...bar);
  }

  poseLeg(side, pose) {
    const leg = this.legs[side];
    const inverse = this.group.quaternion.clone().invert();
    const foot = new THREE.Quaternion().setFromAxisAngle(Y, pose.footYaw).premultiply(inverse);
    const align = (rest, target) =>
      new THREE.Quaternion()
        .setFromUnitVectors(rest.clone().applyQuaternion(foot), new THREE.Vector3(...target).applyQuaternion(inverse))
        .multiply(foot);
    leg.thigh.quaternion.copy(align(leg.restThigh, pose.thighDir));
    const shin = align(leg.restShin, pose.shinDir);
    leg.shin.quaternion.copy(leg.thigh.quaternion).invert().multiply(shin);
    leg.foot.quaternion.copy(shin).invert().multiply(foot);
    leg.patella.quaternion.identity().slerp(leg.shin.quaternion, 0.45);
    applySquatTendon(leg, side);
  }
}

const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
const MODES = [["mine", "Yo"], ["ideal", "Ideal"], ["both", "Ambos"]];

function markup(clips, pickup) {
  const chip = (c, i) =>
    `<button type="button" data-clip="${i}" aria-pressed="${i === 0}">${c.type === "pull" ? "Del suelo" : c.rep}</button>`;
  return `<div class="form-stage"><p class="form-status" role="status">Preparando el modelo…</p><p class="form-legend" hidden><span class="mine">Yo</span><span class="ideal">Ideal</span></p></div>
  <div class="form-tabs" role="group" aria-label="Qué ver">${MODES.map(([k, label]) => `<button type="button" data-mode="${k}" aria-pressed="false">${label}</button>`).join("")}</div>
  <p class="form-note" aria-live="polite"></p>
  <div class="form-controls"><button type="button" class="form-toggle" aria-label="Pausar">${PAUSE}</button><input type="range" min="0" max="1" step="0.005" value="0" aria-label="Momento de la repetición"><button type="button" class="form-speed" aria-pressed="false" aria-label="Cámara lenta">½×</button></div>
  ${clips.length > 1 ? `<div class="form-clips" role="group" aria-label="${pickup ? "Levantada y repeticiones" : "Repetición"}">${clips.map(chip).join("")}</div>` : ""}`;
}

// Monta el visor de un registro con clips. Devuelve la función que lo libera.
export function mountFormViewer(container, record) {
  const clips = record.clips;
  container.innerHTML = markup(clips, clips.some((c) => c.type === "pull"));
  const $ = (s) => container.querySelector(s);
  const [stage, status, legend, note, toggle, scrub, speed] =
    [".form-stage", ".form-status", ".form-legend", ".form-note", ".form-toggle", "input", ".form-speed"].map($);
  let disposed = false;
  let release = () => {};

  start().catch((error) => {
    console.error("Pulso: no se pudo mostrar el modelo 3D", error);
    if (!disposed) status.textContent = "No se pudo mostrar el modelo 3D en este navegador.";
  });

  async function start() {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = new THREE.Scene();
    release = () => {
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
    const gltf = await new GLTFLoader().loadAsync(new URL("./anatomy/muscles.glb", import.meta.url).href);
    if (disposed) return release();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8091ad, 2.1));
    const light = new THREE.DirectionalLight(0xffffff, 2.2);
    const from = -record.facing; // se mira desde el mismo lado que la cámara del video
    light.position.set(4 * from, 4, 3);
    scene.add(light);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(1.1, 48),
      new THREE.MeshStandardMaterial({ color: 0x4a5a51, roughness: 1, transparent: true, opacity: 0.6 }),
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const parts = buildParts(gltf.scene, record.kind === "hinge");
    const mine = new FormBody(parts, GRAY, ORANGE);
    const ideal = new FormBody(parts, GREEN, GREEN);
    scene.add(mine.group, mine.bar, ideal.group, ideal.bar);

    const controls = new OrbitControls(camera, renderer.domElement);
    Object.assign(controls, { enablePan: false, minDistance: 1.6, maxDistance: 7 });
    controls.target.set(0, 0.84, -0.02);
    // Un dedo en horizontal gira el modelo; en vertical, desplaza la página.
    renderer.domElement.style.touchAction = "pan-y";
    stage.prepend(renderer.domElement);
    status.remove();

    let mode = "both";
    let clip = clips[0];
    let style = clipStyle(record, clip);
    let u = 0;
    let rest = 0;
    let slow = false;
    let playing = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let paths = [];

    const draw = () => {
      const poses = scenePoses(clip, style, u);
      mine.pose(poses.mine);
      ideal.pose(poses.ideal);
      // Naranja donde la postura se separa de la referencia más que el error de medida.
      const me = clipAt(clip, u);
      const reference = referenceAngles(style, me.depth);
      const compared = comparedParts(style);
      const off = (key) => compared.includes(key)
        ? Math.min(1, Math.max(0, (Math.abs(me[key] - reference[key]) - TOLERANCE + 3) / 12))
        : 0;
      for (const [part, amount] of [["shin", off("shin")], ["thigh", off("thigh")], ["torso", Math.max(off("torso"), off("back"))]])
        mine.materials[part].color.copy(GRAY).lerp(ORANGE, mode === "both" ? amount : 0);
      scrub.value = String(u);
      renderer.render(scene, camera);
    };
    const setMode = (next) => {
      mode = next;
      mine.show(mode !== "ideal");
      ideal.show(mode !== "mine");
      ideal.ghost(mode === "both");
      paths[0].visible = mode !== "ideal";
      paths[1].visible = mode !== "mine";
      legend.hidden = mode !== "both";
      container.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
      const gap = mainDifference(clip, style);
      note.textContent = mode === "both" ? (gap ? `${gap.text} que en la ideal.` : "Muy cerca de la ideal en el punto más bajo.") : "";
      draw();
    };
    const setClip = (i) => {
      clip = clips[i];
      style = clipStyle(record, clip);
      for (const path of paths) {
        scene.remove(path);
        path.geometry.dispose();
        path.material.dispose();
      }
      const steps = Array.from({ length: 25 }, (_, k) => scenePoses(clip, style, k / 24));
      paths = [pathTube(steps.map((p) => p.mine.bar), ORANGE, 0.79 * from), pathTube(steps.map((p) => p.ideal.bar), GREEN, 0.785 * from)];
      scene.add(...paths);
      container.querySelectorAll("[data-clip]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.clip === i)));
      [u, rest] = [0, 0];
      setMode(mode);
    };
    const setPlaying = (on) => {
      playing = on;
      toggle.innerHTML = on ? PAUSE : PLAY;
      toggle.setAttribute("aria-label", on ? "Pausar" : "Reproducir");
    };

    container.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
    container.querySelectorAll("[data-clip]").forEach((b) => b.addEventListener("click", () => setClip(+b.dataset.clip)));
    toggle.addEventListener("click", () => setPlaying(!playing));
    speed.addEventListener("click", () => {
      slow = !slow;
      speed.setAttribute("aria-pressed", String(slow));
    });
    scrub.addEventListener("input", () => {
      setPlaying(false);
      u = +scrub.value;
      draw();
    });

    let moved = false;
    controls.addEventListener("start", () => (moved = true));
    const resize = () => {
      const { width, height } = stage.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (!moved) {
        // Casi de lado, como se grabó, con un poco de frente para dar volumen.
        const distance = 3.7 * Math.max(1, 0.78 / camera.aspect);
        camera.position.set(from * distance * 0.965, 1, distance * 0.26);
      }
      controls.update();
      draw();
    };
    setPlaying(playing);
    setClip(0);
    const observer = new ResizeObserver(resize);
    observer.observe(stage);

    let last = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      raf = requestAnimationFrame(tick);
      const seconds = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (playing) {
        // Una pausa corta al terminar separa una vuelta de la siguiente.
        if (u >= 1) {
          rest += seconds;
          if (rest > 0.7) [u, rest] = [0, 0];
        } else u = Math.min(1, u + (seconds * (slow ? 0.5 : 1) * 1000) / clip.ms);
        draw();
      } else renderer.render(scene, camera);
    });
    const free = release;
    release = () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      controls.dispose();
      free();
    };
  }

  return () => {
    disposed = true;
    release();
    container.replaceChildren();
  };
}
