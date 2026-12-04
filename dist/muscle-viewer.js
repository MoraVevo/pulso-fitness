import * as THREE from "./vendor/three/three.module.js";
import { GLTFLoader } from "./vendor/three/GLTFLoader.js";
import { OrbitControls } from "./vendor/three/OrbitControls.js";
import { muscleInfo, weeklyMuscleIntensity } from "./muscle-selection.js";
import { exercisesForMuscleRegion } from "./muscle-exercises.js";
import { exerciseSvg } from "./exercise-visuals.js";
import { exerciseVideos } from "./exercise-videos.js";
import { animatedFirst, animationThumb, animationUrl } from "./exercise-animations.js";

const html = (value) => String(value ?? "").replace(/[&<>\"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[char]);

function showExercises(info, onBack) {
  const matches = animatedFirst(exercisesForMuscleRegion(info.group, info.region));
  const dialog = document.createElement("dialog");
  dialog.className = "muscle-exercise-dialog";
  dialog.setAttribute("aria-labelledby", "muscle-exercise-title");
  const panel = document.createElement("section");
  panel.className = "muscle-exercise-panel";
  const cards = matches.map(({ exercise, role }) => {
    const candidateVideoId = exerciseVideos[exercise.id];
    const videoId = typeof candidateVideoId === "string" && /^[A-Za-z0-9_-]{11}$/.test(candidateVideoId)
      ? candidateVideoId
      : undefined;
    const art = exerciseSvg(exercise);
    const animation = animationUrl(exercise.id);
    if (animation) {
      // En lugar del video: una captura del modelo 3D como portada y, al tocar,
      // la animación en pantalla completa. Se carga bajo demanda porque cada
      // una arma el modelo completo (10 MB y su propio contexto WebGL).
      const media = `<div class="muscle-exercise-media muscle-exercise-animation"><button type="button" class="muscle-animation-play" data-animation-src="${html(animation)}" data-animation-title="${html(exercise.name)}" aria-label="Ver animación 3D de ${html(exercise.name)} en pantalla completa"><img class="muscle-exercise-thumb" src="${html(animationThumb(exercise.id))}" alt="" loading="lazy"><span class="muscle-animation-cue" aria-hidden="true"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5.5v13l10.5-6.5z"/></svg>Ver en 3D</span></button><div class="muscle-exercise-art" hidden>${art}</div></div>`;
      return `<article class="muscle-exercise-card has-animation">${media}<div class="muscle-exercise-copy"><span class="muscle-exercise-role ${role}">${role === "direct" ? "Directo" : "Indirecto"}</span> <span class="muscle-exercise-badge">Animación 3D</span><h3>${html(exercise.name)}</h3><p>${html(exercise.equipment)}</p></div></article>`;
    }
    const media = videoId
      ? `<div class="muscle-exercise-media"><img class="muscle-exercise-thumb" src="https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg" alt="Miniatura del video: ${html(exercise.name)}" loading="lazy"><div class="muscle-exercise-art" hidden>${art}</div></div>`
      : `<div class="muscle-exercise-media"><div class="muscle-exercise-art">${art}</div></div>`;
    const link = videoId
      ? `<a class="btn small muscle-video-link" href="https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}" target="_blank" rel="noopener noreferrer" aria-label="Ver video de ${html(exercise.name)} en YouTube">Ver video en YouTube <span aria-hidden="true">↗</span></a>`
      : `<span class="muscle-video-missing">Video por verificar</span>`;
    return `<article class="muscle-exercise-card">${media}<div class="muscle-exercise-copy"><span class="muscle-exercise-role ${role}">${role === "direct" ? "Directo" : "Indirecto"}</span><h3>${html(exercise.name)}</h3><p>${html(exercise.equipment)}</p>${link}</div></article>`;
  }).join("");
  panel.innerHTML = `<div class="muscle-exercise-header"><button type="button" class="btn small" data-muscle-exercises-back>Volver al modelo</button><h2 id="muscle-exercise-title" tabindex="-1">Ejercicios para ${html(info.label)}</h2></div>${matches.length ? `<div class="muscle-exercise-list">${cards}</div>` : '<div class="muscle-exercise-empty"><strong>Este músculo no tiene ejercicios en el catálogo.</strong><p>Prueba con otra región del modelo.</p></div>'}`;
  dialog.append(panel);
  document.body.append(dialog);
  dialog.showModal();
  const close = () => {
    dialog.remove();
    onBack();
  };
  panel.querySelector("[data-muscle-exercises-back]").addEventListener("click", () => {
    dialog.close();
  });
  dialog.addEventListener("close", close, { once: true });
  panel.querySelectorAll(".muscle-exercise-thumb").forEach((image) => image.addEventListener("error", () => {
    // Sin captura: en las tarjetas animadas el dibujo ocupa su lugar, pero el
    // botón de la animación se conserva (queda invisible sobre el dibujo).
    const animated = image.closest(".muscle-animation-play");
    image.hidden = true;
    (animated ? animated.nextElementSibling : image.nextElementSibling).hidden = false;
  }, { once: true }));
  panel.querySelectorAll(".muscle-animation-play").forEach((button) => button.addEventListener("click", () => {
    // Visor a pantalla completa dentro del diálogo (capa superior). Se arma al
    // abrir y se destruye al volver, para liberar el contexto WebGL.
    const viewer = document.createElement("div");
    viewer.className = "muscle-animation-viewer";
    viewer.setAttribute("role", "group");
    viewer.setAttribute("aria-label", `Animación 3D: ${button.dataset.animationTitle}`);
    const back = document.createElement("button");
    back.type = "button";
    back.className = "muscle-animation-back";
    back.setAttribute("aria-label", "Volver a la lista de ejercicios");
    back.innerHTML = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5m5-5-5 5 5 5"/></svg>';
    const title = document.createElement("span");
    title.className = "muscle-animation-title";
    title.textContent = button.dataset.animationTitle;
    const bar = document.createElement("div");
    bar.className = "muscle-animation-bar";
    bar.append(back, title);
    const frame = document.createElement("iframe");
    frame.className = "muscle-animation-frame";
    frame.src = button.dataset.animationSrc;
    frame.title = `Animación 3D: ${button.dataset.animationTitle}`;
    viewer.append(frame, bar);
    const closeViewer = () => {
      dialog.removeEventListener("cancel", onCancel);
      viewer.remove();
      button.focus();
    };
    // Escape vuelve a la lista en lugar de cerrar todo el diálogo.
    const onCancel = (event) => { event.preventDefault(); closeViewer(); };
    dialog.addEventListener("cancel", onCancel);
    back.addEventListener("click", closeViewer);
    dialog.append(viewer);
    back.focus();
  }));
  panel.querySelector("h2").focus();
}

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
      if (info.shared) {
        const note = document.createElement("small");
        note.textContent = info.shared;
        card.append(note);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn small";
      button.textContent = "Ver ejercicios";
      button.setAttribute("aria-label", `Ver ejercicios para ${info.label}`);
      button.addEventListener("click", () => {
        card.hidden = true;
        showExercises(info, () => { card.hidden = false; button.focus(); });
      });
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
