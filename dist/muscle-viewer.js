import * as THREE from "./vendor/three/three.module.js";
import { GLTFLoader } from "./vendor/three/GLTFLoader.js";
import { OrbitControls } from "./vendor/three/OrbitControls.js";
import { muscleInfo, weeklyMuscleIntensity } from "./muscle-selection.js";

export async function showMuscleModel(container, breakdown) {
  const status = container.querySelector(".muscle-model-status");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
    camera.position.set(0, 1, 3.7);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8091ad, 2));
    const light = new THREE.DirectionalLight(0xffffff, 2.3);
    light.position.set(3, 4, 5);
    scene.add(light);
    const model = await new GLTFLoader().loadAsync(new URL("./anatomy/muscles.glb", import.meta.url).href);
    if (!container.isConnected) { renderer.dispose(); return; }
    const low = new THREE.Color(0x91bde7);
    const high = new THREE.Color(0xd13340);
    model.scene.traverse((object) => {
      if (!object.isMesh) return;
      const info = muscleInfo(object.userData.name || object.name, breakdown);
      const intensity = weeklyMuscleIntensity(info);
      const color = intensity === null ? new THREE.Color(0xb2b9c2) : low.clone().lerp(high, intensity);
      object.material.dispose();
      object.material = new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide });
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(object.geometry, 50),
        new THREE.LineBasicMaterial({ color: 0x314c69, transparent: true, opacity: 0.35 }),
      );
      object.add(edges);
    });
    scene.add(model.scene);
    const box = new THREE.Box3().setFromObject(model.scene);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    camera.position.set(center.x, center.y, center.z + Math.max(size.y, size.x) * 1.9);
    camera.lookAt(center);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(center);
    controls.enablePan = false;
    controls.minDistance = size.y * 0.8;
    controls.maxDistance = size.y * 4;
    controls.update();
    container.replaceChildren(renderer.domElement);
    renderer.domElement.setAttribute("aria-label", "Modelo muscular 3D interactivo");
    const draw = () => renderer.render(scene, camera);
    controls.addEventListener("change", draw);
    const card = document.createElement("div");
    card.className = "muscle-popover";
    card.hidden = true;
    card.setAttribute("role", "status");
    container.append(card);
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let start = null;
    let selected = null;
    renderer.domElement.addEventListener("pointerdown", (event) => {
      start = { x: event.clientX, y: event.clientY };
    });
    renderer.domElement.addEventListener("pointerup", (event) => {
      if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) { start = null; return; }
      start = null;
      const bounds = renderer.domElement.getBoundingClientRect();
      pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObject(model.scene, true).find((entry) => entry.object.isMesh);
      if (selected) selected.material.emissive.setHex(0);
      selected = null;
      card.hidden = true;
      const info = hit && muscleInfo(hit.object.userData.name || hit.object.name, breakdown);
      if (!info) { draw(); return; }
      selected = hit.object;
      selected.material.emissive.setHex(0x244bb8);
      card.replaceChildren();
      const heading = document.createElement("strong");
      heading.textContent = info.label;
      const count = document.createElement("p");
      if (!info.isMuscle) {
        count.textContent = "Esta estructura no es un músculo; Pulso no le asigna series.";
      } else if (info.dataState === "recorded" || info.dataState === "zero") {
        count.textContent = `${info.direct} series directas · ${info.indirect} indirectas esta semana`;
      } else if (info.dataState === "no-records") {
        count.textContent = "Sin series registradas esta semana.";
      } else if (info.dataState === "unspecified") {
        count.textContent = `Hay series de ${info.group}, pero no tienen detalle anatómico para calcular este músculo.`;
      } else {
        count.textContent = "Pulso no tiene datos específicos para este músculo.";
      }
      card.append(heading, count);
      if (info.dataState === "recorded" && info.unspecified > 0) {
        const note = document.createElement("small");
        note.textContent = `Hay ${info.unspecified} series de ${info.group} sin detalle anatómico; no se incluyen en este conteo.`;
        card.append(note);
      }
      if (info.region) {
        const note = document.createElement("small");
        note.textContent = "Conteo bilateral: Pulso reúne ambos lados.";
        card.append(note);
      }
      if (info.shared) {
        const note = document.createElement("small");
        note.textContent = info.shared;
        card.append(note);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn small";
      button.textContent = "Ver ejercicios";
      button.disabled = true;
      button.title = "Próximamente";
      card.append(button);
      card.hidden = false;
      draw();
    });
    renderer.domElement.addEventListener("pointercancel", () => { start = null; });
    const resize = new ResizeObserver(() => {
      const { width, height } = container.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      draw();
    });
    resize.observe(container);
    const observer = new MutationObserver(() => {
      if (container.isConnected) return;
      observer.disconnect();
      resize.disconnect();
      controls.dispose();
      model.scene.traverse((object) => {
        if (object.isMesh || object.isLineSegments) { object.geometry.dispose(); object.material.dispose(); }
      });
      renderer.dispose();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  } catch (error) {
    renderer?.dispose();
    if (status && container.isConnected) status.textContent = "No se pudo cargar el modelo muscular.";
    console.error("No se pudo cargar el modelo muscular", error);
  }
}
