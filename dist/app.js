import {
  sum,
  localDate,
  shiftDate,
  weekDays,
  mealTotals,
  completedSets,
  sessionVolume,
  exerciseLoadSuggestion,
  kgToLb,
  lbToKg,
  routinePlan,
  pendingSet,
  recordSetReps,
  currentRestTimer,
  elapsedTimeLabel,
  closePastSessions,
  trainingStats,
  trainingDays,
  weightStats,
  navyBodyFat,
  bestEstimatedSet,
  theoreticalPR,
  monthlyAverageEstimate,
  patternProgress,
  trendWord,
  validState,
  llmDigest,
} from "./core.js";
import {
  exercises,
  muscleNames,
  exerciseMuscles,
  canonicalMuscle,
} from "./exercises.js";
import { muscleRegions, exerciseRegions, withCurrentRowMuscles } from "./muscle-regions.js";
import { cardioActivities, cardioActivity, estimateCardioKcal, cardioWeightForDate, cardioTotals, dailyEnergy, validCardioRecord } from "./cardio.js";
import { analyzeVideoFile, loadVideoAnalyzer, drawPoseFrame } from "./video-analyzer.js";
import { toVideoAnalysis } from "./kinematics.js";
import { mountVideoTrim } from "./video-trim.js";
import { reviewTechnique, reviewPickup } from "./technique-review.js";

import {
  movementGroups,
  exerciseMovement,
  exerciseSvg,
} from "./exercise-visuals.js";

const $ = (s) => document.querySelector(s);
const fmt = (n, decimals = 0) =>
  Number(n).toLocaleString("es-GT", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const uid = () => crypto.randomUUID();
const normalize = (s) =>
  String(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const today = () => localDate();
const meals = ["Desayuno", "Almuerzo", "Cena", "Snacks"];
const mealEmoji = { Desayuno: "🍳", Almuerzo: "🥗", Cena: "🍲", Snacks: "🍎" };
const mealTime = {
  Desayuno: "Tu primera energía del día",
  Almuerzo: "Una pausa para recargar",
  Cena: "Cierra tu día a tu manera",
  Snacks: "Pequeños momentos, también cuentan",
};
const routines = [
  {
    name: "Torso · Empuje",
    note: "Pecho, hombros y tríceps",
    ids: ["bench", "incline", "ohp", "lateral", "triceps"],
  },
  {
    name: "Torso · Tirón",
    note: "Espalda y bíceps",
    ids: ["pulldown", "row", "cable-row", "curl", "hammer"],
  },
  {
    name: "Pierna",
    note: "Cuádriceps, glúteos e isquiotibiales",
    ids: ["squat", "rdl", "legpress", "legcurl", "calf"],
  },
  {
    name: "Cuerpo completo",
    note: "Una sesión para todo el cuerpo",
    ids: ["squat", "bench", "row", "rdl", "lateral"],
  },
];
const paths = {
  home: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  food: '<path d="M5 3v7a3 3 0 0 0 6 0V3M8 3v18M19 21V3c-4 2-5 7-4 10h4"/>',
  dumbbell:
    '<path d="m6.5 6.5 11 11M3 8l5-5M16 21l5-5M2 5l3-3M19 22l3-3M5 10l5-5M14 19l5-5"/>',
  chart: '<path d="M4 3v17h17M8 14l4-4 4 2 5-7"/>',
  book: '<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1v15"/>',
  target:
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  leaf: '<path d="M20 3c-1 5 2 11-4 15-5 3-10-1-9-6 1-6 7-6 13-9ZM4 21l10-10"/>',
  fire: '<path d="M14 3c1 5-5 6-3 10 2-1 4-2 5-5 4 4 6 8 2 12-4 4-12 1-13-3-2-5 3-8 5-11 0 3 1 3 2 4 0-3 1-5 2-7Z"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18M7 15h2m6 0h2"/>',
  scale:
    '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M7 8c3-2 7-2 10 0l-3 4h-4ZM12 7v3"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  edit: '<path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14v6Z"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-11v1"/>',
  settings:
    '<path d="m9 3-1 3-3 1-2 5 2 5 3 1 1 3h6l1-3 3-1 2-5-2-5-3-1-1-3Z"/><circle cx="12" cy="12" r="3"/>',
  spark:
    '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  heart:
    '<path d="M12 21S2 15 2 8c0-5 7-7 10-2 3-5 10-3 10 2 0 7-10 13-10 13Z"/>',
};
const icon = (name, extra = "") =>
  `<svg class="icon ${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.spark}</svg>`;
const button = (label, action, ico = "plus", cls = "primary", attrs = "") =>
  `<button class="btn ${cls}" data-action="${action}" ${attrs}>${ico ? icon(ico) : ""}<span>${label}</span></button>`;
const iconButton = (ico, action, label, attrs = "", extra = "") =>
  `<button class="icon-btn ${extra}" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${attrs}>${icon(ico)}</button>`;
let foods = [];
let state;
let view = "home";
let selectedDate = today();
let tab = "session";
let progressTab = "weight";
let bodyChart = "weight";
let progressPattern = "pull";
let progressExercise = null;
let currentSessionId = null;
let foodFilter = "Todos";
let libraryQuery = "";
let toastTimer;
let modalCleanup = () => {};
let onboardingActive = false;
let storageFailed = false;
const STORAGE = "pulso-fitness-v1";
const defaults = () => ({
  version: 1,
  demo: false,
  onboardingComplete: false,
  profile: null,
  goals: {
    name: "",
    kcal: 2000,
    maintenance: 2000,
    protein: 0,
    carbs: 0,
    fat: 0,
    weight: 1,
    sessions: 4,
    mode: "lose",
  },
  entries: [],
  sessions: [],
  cardio: [],
  videoAnalyses: [],
  weights: [],
  favorites: [],
  customFoods: [],
  routines: [],
});
const allFoods = () => [...state.customFoods, ...foods];
const trainingMode = () =>
  state.trainingWindow === "week" ? "week" : "rolling";
const periodLabel = () =>
  trainingMode() === "week" ? "Semana calendario" : "Últimos 7 días";
const currentTrainingStats = () =>
  trainingStats(state.sessions, selectedDate, trainingMode());
const exerciseCatalog = () => [
  ...exercises,
  ...[
    ...new Map(
      [...state.sessions, ...(state.routines || [])]
        .flatMap((s) => s.exercises)
        .filter((e) => !exercises.some((x) => x.id === e.exerciseId))
        .map((e) => [
          e.exerciseId,
          {
            id: e.exerciseId,
            name: e.name,
            muscle: e.muscle,
            primaryMuscles: exerciseMuscles(e).primary,
            secondaryMuscles: exerciseMuscles(e).secondary,
            muscleRegions: e.muscleRegions,
            equipment: e.equipment || "Personalizado",
            movement: e.movement,
          },
        ]),
    ).values(),
  ],
];
const findFood = (id) => allFoods().find((f) => f.id === id);
const datedEntries = (d = selectedDate) =>
  state.entries.filter((e) => e.date === d);
const dateLabel = (d, opts = { day: "numeric", month: "short" }) =>
  new Date(d + "T12:00:00").toLocaleDateString("es-GT", opts);
const pageNames = {
  home: "Resumen",
  nutrition: "Alimentación",
  training: "Entrenamiento",
  progress: "Mi progreso",
  library: "Biblioteca",
  goals: "Mis objetivos",
};
function seedDemo() {
  const s = defaults();
  s.demo = true;
  s.onboardingComplete = true;
  s.goals.name = "Alex";
  const add = (d, meal, id, grams) =>
    s.entries.push({
      id: uid(),
      date: d,
      meal,
      food: structuredClone(foods.find((f) => f.id === id)),
      grams,
    });
  for (let i = 20; i >= 0; i--) {
    const d = shiftDate(today(), -i);
    s.weights.push({
      date: d,
      kg: +(76.9 - i * -0.055 + Math.sin(i * 1.8) * 0.22).toFixed(1),
    });
    if (i === 0) {
      add(d, "Desayuno", "usda-08120", 60);
      add(d, "Desayuno", "usda-09040", 118);
      add(d, "Desayuno", "usda-01256", 170);
      add(d, "Almuerzo", "usda-05064", 180);
      add(d, "Almuerzo", "usda-20045", 200);
      add(d, "Almuerzo", "usda-11091", 100);
      add(d, "Almuerzo", "usda-04053", 10);
      add(d, "Snacks", "usda-09003", 182);
      add(d, "Snacks", "usda-12061", 28);
    } else {
      add(d, "Desayuno", "usda-08120", 80);
      add(d, "Desayuno", "usda-01077", 244);
      add(d, "Almuerzo", "usda-05064", 200);
      add(d, "Almuerzo", "usda-20045", 300 - (i % 4) * 20);
      add(d, "Cena", "usda-15237", 200);
      add(d, "Cena", "usda-20137", 185);
      add(d, "Snacks", "usda-09040", 118);
      add(d, "Snacks", "usda-12061", 50);
      add(d, "Cena", "usda-04053", 13.5);
    }
  }
  const days = weekDays(today());
  for (let i = 20; i >= 0; i--) {
    const d = shiftDate(today(), -i);
    const dow = new Date(d + "T12:00:00").getDay();
    if ([1, 2, 4, 6].includes(dow)) {
      const r = routines[i % 3];
      const session = {
        id: uid(),
        date: d,
        name: r.name,
        finished: true,
        feeling: 4,
        notes: "Sesión de ejemplo",
        exercises: r.ids.slice(0, 4).map((id, idx) => {
          const ex = exercises.find((e) => e.id === id);
          return {
            exerciseId: id,
            name: ex.name,
            muscle: ex.muscle,
            sets: Array.from({ length: 3 }, (_, n) => ({
              kg:
                idx === 0
                  ? 60 + Math.floor((20 - i) / 7) * 2.5
                  : idx === 1
                    ? 40
                    : 15,
              reps: 10 - n,
              rir: 2,
              done: true,
            })),
          };
        }),
      };
      s.sessions.push(session);
    }
  }
  s.favorites = [
    "usda-05064",
    "usda-08120",
    "usda-01129",
    "usda-20045",
    "usda-09040",
    "usda-01256",
  ];
  return s;
}
function toast(message) {
  clearTimeout(toastTimer);
  $("#toast").textContent = message;
  $("#toast").classList.add("show");
  toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 3500);
}
function persist() {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(state));
    storageFailed = false;
    return true;
  } catch {
    storageFailed = true;
    toast("No se pudo guardar. Exporta una copia de tus datos.");
    return false;
  }
}
function save(message) {
  if (state.restTimer && !currentRestTimer(state)) state.restTimer = null;
  const ok = persist();
  render();
  if (message && ok) toast(message);
}
function empty(title, body, action = "", label = "", ico = "leaf") {
  return `<div class="empty">${icon(ico)}<h3>${title}</h3>${body ? `<p>${body}</p>` : ""}${action ? button(label, action, "plus", "small") : ""}</div>`;
}
function heading(
  title,
  subtitle,
  actions = "",
  eyebrow = "TU ESPACIO, TU RITMO",
) {
  return `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1>${subtitle ? `<p class="subtitle">${subtitle}</p>` : ""}</div><div class="heading-actions">${actions}</div></div>`;
}
function getSession() {
  return (
    state.sessions.find((s) => s.id === currentSessionId) ||
    state.sessions.find((s) => s.date === selectedDate && !s.finished) ||
    state.sessions.filter((s) => s.date === selectedDate).at(-1)
  );
}
function render() {
  const nav = [
    ["home", "home", "Resumen"],
    ["training", "dumbbell", "Entrenamiento"],
    ["progress", "chart", "Mi progreso"],
  ];
  const navItem = ([id, ico, label]) =>
    `<button class="nav-btn ${view === id ? "active" : ""}" data-nav="${id}">${icon(ico)}${label}${view === id ? '<i class="dot"></i>' : ""}</button>`;
  $("#app").innerHTML =
    `<aside class="sidebar"><div class="brand"><img src="icon.svg" alt="">pulso<span class="brand-dot">.</span></div><p class="brand-sub">PEQUEÑOS PASOS. GRAN CAMBIO.</p><div class="nav-label">MI DÍA A DÍA</div><nav aria-label="Navegación principal">${nav.map(navItem).join("")}<div class="nav-label second">A MI MEDIDA</div>${[
      ["goals", "target", "Mis objetivos"],
    ]
      .map(navItem)
      .join(
        "",
      )}</nav><div class="sidebar-bottom"><div class="side-note">${icon("leaf")}<strong>El progreso está en lo simple.</strong><p>Un registro a la vez. Construye hábitos que se queden contigo.</p><button class="text-btn" data-action="export">Guardar una copia ${icon("download")}</button></div><div class="profile"><div class="avatar">${esc((state.goals.name || "Tú").slice(0, 2).toUpperCase())}</div><div><strong>${esc(state.goals.name || "Tu espacio")}</strong><small>${state.demo ? "Vista de ejemplo" : "Mi diario personal"}</small></div>${iconButton("settings", "settings", "Configurar objetivos")}</div></div></aside><main class="main"><header class="topbar"><div class="mobile-brand"><img src="icon.svg" alt="">pulso.</div><div class="breadcrumb">Mi espacio <span>/</span> <strong>${pageNames[view]}</strong></div><div class="top-actions"><span class="status-chip"><i></i>${storageFailed ? "Guardado no disponible" : "Guardado en este dispositivo"}</span><div class="date-control">${icon("calendar")}<input id="selected-date" type="date" value="${selectedDate}" max="${today()}" aria-label="Fecha del diario"></div>${iconButton("download", "export", "Exportar copia de seguridad")}</div></header>${state.demo ? `<div class="demo-banner"><span>${icon("spark")} Estás explorando con datos de ejemplo.</span><button class="text-btn" data-action="start">Empezar mis registros ${icon("arrow")}</button></div>` : ""}${storageFailed ? '<div class="info-box">El almacenamiento no está disponible. Exporta una copia antes de cerrar.</div>' : ""}<div id="page">${{ home: homePage, nutrition: nutritionPage, training: trainingPage, progress: progressPage, library: libraryPage, goals: goalsPage }[view]()}</div></main><nav class="mobile-nav" aria-label="Navegación móvil"><span class="nav-pill" aria-hidden="true"></span>${[
        ["home", "home", "Hoy"],
        ["training", "dumbbell", "Entreno"],
        ["progress", "chart", "Progreso"],
          ["goals", "target", "Objetivos"],
      ]
        .map(
          ([id, ico, label]) =>
            `<button class="${view === id ? "active" : ""}" data-nav="${id}" aria-label="${label}"${view === id ? ' aria-current="page"' : ""}>${icon(ico)}<span class="nav-txt">${label}</span></button>`,
        )
        .join("")}</nav>`;
  bindPage();
  $("#app").insertAdjacentHTML("beforeend", '<div id="rest-timer-slot"></div>');
  syncRestTimer();
  positionMobileNavPill();
}

// La píldora activa viaja entre pestañas aunque el nav se regenere en cada render.
let lastPillPos = null;
let lastPillEl = null;
function positionMobileNavPill() {
  const nav = document.querySelector(".mobile-nav");
  const active = nav && nav.querySelector("button.active");
  const pill = nav && nav.querySelector(".nav-pill");
  if (!nav || !active || !pill || !nav.offsetWidth) return;
  const nb = nav.getBoundingClientRect();
  const ab = active.getBoundingClientRect();
  // La píldora es absoluta respecto al padding box del nav (dentro del borde).
  const next = { x: ab.left - nb.left - nav.clientLeft, w: ab.width };
  const moved = lastPillPos && (lastPillPos.x !== next.x || lastPillPos.w !== next.w);
  const travel = lastPillPos && Math.abs(lastPillPos.x - next.x) > 12;
  const fresh = pill !== lastPillEl;
  lastPillEl = pill;
  if (moved) {
    // Viaja desde la posición anterior de la pestaña previa.
    pill.style.transition = "none";
    pill.style.transform = `translateX(${lastPillPos.x}px)`;
    pill.style.width = `${lastPillPos.w}px`;
    pill.getBoundingClientRect();
    pill.style.transition = "";
    const txt = travel && active.querySelector(".nav-txt");
    if (txt) {
      // La etiqueta nueva nace visible tras el render; reiniciarla para que
      // aparezca en fundido mientras la píldora llega.
      txt.style.transition = "none";
      txt.style.opacity = "0";
      txt.style.transform = "translateX(-5px)";
      txt.getBoundingClientRect();
      txt.style.transition = "";
      txt.style.opacity = "";
      txt.style.transform = "";
    }
  } else if (fresh) {
    // Nodo nuevo en la misma posición: colocar sin animar (la medición de arriba
    // compromete el transform inicial 0 y animaría un deslizamiento fantasma).
    pill.style.transition = "none";
    pill.style.transform = `translateX(${next.x}px)`;
    pill.style.width = `${next.w}px`;
    pill.getBoundingClientRect();
    pill.style.transition = "";
  }
  pill.style.transform = `translateX(${next.x}px)`;
  pill.style.width = `${next.w}px`;
  lastPillPos = next;
}
window.addEventListener("resize", positionMobileNavPill);
// El ancho de las pestañas cambia al cargar DM Sans; se vuelve a medir la píldora.
document.fonts?.ready.then(positionMobileNavPill);

let restTimerTick = null;
function syncRestTimer() {
  clearTimeout(restTimerTick);
  restTimerTick = null;
  const slot = $("#rest-timer-slot");
  const timer = currentRestTimer(state);
  document.body.classList.toggle("has-rest-timer", Boolean(timer));
  if (!slot) return;
  if (!timer) {
    slot.replaceChildren();
    delete slot.dataset.timerKey;
    return;
  }
  const key = JSON.stringify([timer.sessionId, timer.startedAt, timer.exercise.name, timer.setIndex]);
  if (slot.dataset.timerKey !== key) {
    slot.innerHTML = `<aside class="rest-timer" aria-label="Cronómetro de descanso"><button class="rest-timer-context" type="button" data-action="open-rest-session" aria-label="Volver a la serie ${timer.setIndex + 1} de ${esc(timer.exercise.name)}"><span class="rest-timer-caption">${icon("clock")}Desde la última serie</span><strong>${esc(timer.exercise.name)} · Serie ${timer.setIndex + 1}</strong></button><output class="rest-timer-elapsed" role="timer" aria-live="off" aria-label="Tiempo transcurrido"></output><button class="rest-timer-stop" type="button" data-action="stop-rest-timer" aria-label="Detener cronómetro">${icon("x")}</button></aside>`;
    slot.dataset.timerKey = key;
  }
  slot.querySelector(".rest-timer-elapsed").textContent = elapsedTimeLabel(timer.elapsedMs);
  if (!document.hidden) restTimerTick = setTimeout(syncRestTimer, 1000);
}
document.addEventListener("visibilitychange", syncRestTimer);
window.addEventListener("pageshow", syncRestTimer);
window.addEventListener("focus", syncRestTimer);
window.addEventListener("pagehide", () => { clearTimeout(restTimerTick); restTimerTick = null; });
function calorieCard() {
  const t = mealTotals(datedEntries()),
    energy = dailyEnergy(state, selectedDate),
    remaining = energy.target - t.kcal;
  return `<article class="card"><div class="card-title"><h2 class="label-icon">${icon("fire")} Energía del día</h2><span class="tag">kcal</span></div><div class="calorie-body"><div class="ring" style="--value:${Math.min(100, (t.kcal / energy.target) * 100)}"><div class="ring-inner"><strong>${fmt(t.kcal)}</strong><small>kcal consumidas</small></div></div><div class="calorie-side"><div><div class="micro-label">Objetivo de hoy</div><strong>${fmt(energy.target)}<small>kcal</small></strong></div><div><div class="micro-label">${remaining >= 0 ? "Te quedan" : "Sobre el objetivo"}</div><strong>${fmt(Math.abs(remaining))}<small>kcal</small></strong></div></div></div><div class="energy-breakdown"><span>Base <b>${fmt(energy.base)}</b></span><span>+ Cardio <b>${fmt(energy.cardio)}</b></span><button type="button" class="energy-cardio-add" data-action="new-cardio" aria-label="Registrar cardio">${icon("plus")} Cardio</button></div><div class="card-foot"><span>${icon("target")} ${state.goals.mode === "lose" ? "Déficit" : state.goals.mode === "gain" ? "Superávit" : "Mantenimiento"} del plan base</span><span>${fmt(Math.abs(state.goals.maintenance - state.goals.kcal))} kcal</span></div></article>`;
}
function macrosCard() {
  const t = mealTotals(datedEntries());
  return `<article class="card"><div class="card-title"><h2 class="label-icon">${icon("leaf")} Tus macronutrientes</h2><span class="tag">Hoy</span></div><div class="macros">${[
    ["protein", "Proteínas", "#6d8b51"],
    ["carbs", "Carbohidratos", "#dea17c"],
    ["fat", "Grasas", "#98adbd"],
  ]
    .map(
      ([key, label, color]) =>
        `<div class="macro"><div class="macro-top"><span><i class="bullet" style="background:${color}"></i>${label}</span><b>${fmt(t[key])} <small>/ ${fmt(state.goals[key])} g</small></b></div><div class="track"><i style="width:${state.goals[key] ? Math.min(100, (t[key] / state.goals[key]) * 100) : 0}%;background:${color}"></i></div></div>`,
    )
    .join("")}</div></article>`;
}
function trainingCard() {
  const stats = currentTrainingStats();
  return `<article class="card"><div class="card-title"><h2 class="label-icon">${icon("dumbbell")} Entrenamiento</h2><span class="tag green">${periodLabel()}</span></div><div class="training-number"><strong class="big-number">${stats.sessions}<span class="muted" style="font-size:19px;font-weight:400"> / ${state.goals.sessions}</span></strong><small>sesiones</small></div><div class="week-dots">${trainingDays(
    selectedDate,
    trainingMode(),
  )
    .map((d, i) => {
      const done = state.sessions.some((s) => s.date === d && s.finished);
      return `<div class="week-day"><span>${dateLabel(d, { weekday: "narrow" })}</span><div class="day-dot ${done ? "done" : ""} ${d === selectedDate ? "today" : ""}" title="${dateLabel(d)}${done ? " · Entrenamiento completado" : ""}">${done ? icon("check") : d.slice(-2).replace(/^0/, "")}</div></div>`;
    })
    .join(
      "",
    )}</div><div class="card-foot"><span>${icon("chart")} ${fmt(stats.sets)} series completadas</span><span>¡Sigue sumando!</span></div></article>`;
}
function weekChart() {
  const days = weekDays(selectedDate),
    values = days.map((d) => mealTotals(datedEntries(d)).kcal),
    max = Math.max(state.goals.kcal, ...values, 1000),
    top = Math.ceil(max / 1000) * 1000;
  return `<div class="chart-container"><div class="chart-lines">${[top, (top / 3) * 2, top / 3, 0].map((n) => `<div class="chart-line"><span>${fmt(n / 1000, n % 1000 ? 1 : 0)}k</span></div>`).join("")}</div><div class="bar-chart">${days.map((d, i) => `<div class="chart-column"><span class="chart-tooltip">${dateLabel(d)} · ${fmt(values[i])} kcal</span><div class="bar ${d === selectedDate ? "active" : ""}" style="height:${(values[i] / top) * 100}%" title="${dateLabel(d)}: ${fmt(values[i])} kcal"></div><span class="bar-label">${["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"][i]}</span></div>`).join("")}</div></div>`;
}
function homePage() {
  const w = weightStats(state.weights, selectedDate);
  const greeting = selectedDate === today() ? "Cada día cuenta." : `Tu día, ${dateLabel(selectedDate)}.`;
  return `${heading(greeting, "Tu entrenamiento y tu progreso, en un solo lugar.", button("Registrar peso", "weight", "scale", "") + button("Nueva sesión", "new-session", "plus"))}<div class="grid-2">${trainingCard()}<article class="card weight-card"><div><div class="weight-label">Tu peso más reciente</div><div class="weight-content"><div><span class="big-number">${w.latest !== null ? fmt(w.latest, 1) : "—"}</span><span class="unit">kg</span></div>${w.change !== null ? `<span class="delta">${w.change > 0 ? "+" : ""}${fmt(w.change, 1)} kg entre medias</span>` : ""}</div></div>${miniWeightChart()}${iconButton("plus", "weight", "Registrar peso")}</article></div><article class="card goal-card spacer-top"><div class="goal-icon">${icon("target")}</div><div><h3>Tu objetivo, a tu medida</h3><p>${state.goals.mode === "lose" ? "Perder peso" : state.goals.mode === "gain" ? "Ganar peso" : "Mantener peso"} · ${fmt(state.goals.weight, 1)} kg de objetivo<br>${state.goals.sessions} entrenamientos por semana</p></div>${iconButton("arrow", "settings", "Editar objetivos")}</article>`;
}
function miniWeightChart() {
  const ws = state.weights
    .filter((w) => w.date <= selectedDate)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14);
  if (ws.length < 2) return "";
  const min = Math.min(...ws.map((w) => w.kg)) - 0.1,
    max = Math.max(...ws.map((w) => w.kg)) + 0.1;
  const points = ws
    .map(
      (w, i) =>
        `${(i / (ws.length - 1)) * 140 + 5},${50 - ((w.kg - min) / (max - min)) * 38}`,
    )
    .join(" ");
  return `<svg class="mini-chart" viewBox="0 0 150 58" aria-label="Tendencia del peso" role="img"><polyline points="${points}" fill="none" stroke="#4566a9" stroke-width="2" stroke-linejoin="round"/></svg>`;
}
function nutritionPage() {
  return `${heading("Alimenta tu progreso.", "Busca, elige tu porción y sigue con tu día.", button("Repetir día anterior", "copy-day", "copy", "") + button("Registrar alimento", "add-food"), "ALIMENTACIÓN")}<section class="nutrition-summary">${calorieCard()}${macrosCard()}</section>${meals
    .map((meal) => {
      const es = datedEntries().filter((e) => e.meal === meal),
        t = mealTotals(es);
      return `<article class="card meal-card"><div class="meal-card-head"><div><div class="food-emoji">${mealEmoji[meal]}</div><div><h2>${meal}</h2><p class="subtitle" style="margin-top:4px;font-size:10px">${es.length ? `${fmt(t.kcal)} kcal · P ${fmt(t.protein)} g · C ${fmt(t.carbs)} g · G ${fmt(t.fat)} g` : mealTime[meal]}</p></div></div>${button("Añadir", "add-food", "plus", "small", `data-meal="${meal}"`)}</div>${es.length ? es.map((e) => `<div class="meal-entry"><div class="food-emoji">${esc(e.food.emoji || "🍽️")}</div><div><h4>${esc(e.food.name)}</h4><p>${fmt(e.grams)} g · ${esc(e.food.detail || "Personalizado")} · P ${fmt((e.food.protein * e.grams) / 100)} g · C ${fmt((e.food.carbs * e.grams) / 100)} g · G ${fmt((e.food.fat * e.grams) / 100)} g</p></div><div class="entry-actions"><strong>${fmt((e.food.kcal * e.grams) / 100)} kcal</strong>${iconButton("edit", "edit-entry", "Editar porción", `data-id="${e.id}"`)}${iconButton("copy", "duplicate-entry", "Repetir alimento", `data-id="${e.id}"`)}${iconButton("trash", "delete-entry", "Eliminar alimento", `data-id="${e.id}"`)}</div></div>`).join("") : '<p class="empty" style="padding:12px">Todavía no hay alimentos. Añade el primero con un toque.</p>'}</article>`;
    })
    .join(
      "",
    )}<p class="source-note">Los valores de la biblioteca provienen de USDA SR28. Las porciones domésticas son orientativas; usa gramos para mayor precisión. Revisa si el alimento está crudo o cocido. <a href="https://www.ars.usda.gov/ARSUserFiles/80400525/Data/SR/SR28/dnload/sr28abbr.zip" target="_blank" rel="noopener">Consultar base de origen</a>.</p>`;
}
function metrics() {
  const s = currentTrainingStats();
  return `<div class="metrics-4">${[
    [s.sessions, "Sesiones del periodo", "sesiones completadas"],
    [s.sets, "Series realizadas", "series"],
    [fmt(s.volume), "Volumen con carga", "kg × reps"],
    [s.rir === null ? "—" : fmt(s.rir, 1), "RIR medio", "reps en reserva"],
  ]
    .map(
      ([value, label, unit]) =>
        `<article class="card metric"><h3>${label}</h3><strong class="big-number">${value}</strong><p>${unit}</p></article>`,
    )
    .join("")}</div>`;
}
function periodControl() {
  const stats = currentTrainingStats();
  return `<section class="period-control" aria-label="Periodo de entrenamiento"><div><strong>Tu volumen, con perspectiva</strong><p>${dateLabel(stats.start, { day: "numeric", month: "short", year: "numeric" })} — ${dateLabel(stats.end, { day: "numeric", month: "short", year: "numeric" })} · hasta la fecha del diario</p></div><div class="tabs no-margin" role="group" aria-label="Elegir periodo"><button class="tab ${trainingMode() === "rolling" ? "active" : ""}" data-training-window="rolling" aria-pressed="${trainingMode() === "rolling"}">Últimos 7 días</button><button class="tab ${trainingMode() === "week" ? "active" : ""}" data-training-window="week" aria-pressed="${trainingMode() === "week"}">Semana calendario</button></div></section>`;
}
function muscleOverview() {
  return `<div class="grid-2 muscle-overview">${muscleVolumeCard()}<div><article class="card"><div class="section-heading"><div><h2>Distintos ejercicios. El mismo músculo.</h2><p>Un registro que conecta toda tu semana.</p></div>${icon("target")}</div><div class="example-timeline"><div><span>LUN</span><strong>Press de banca</strong><small>3 series de ejemplo</small></div><div><span>MIÉ</span><strong>Press de pecho en máquina</strong><small>3 series de ejemplo</small></div><div><span>DOM</span><strong>Flexiones (push ups)</strong><small>3 series de ejemplo</small></div></div><div class="info-box no-margin">En este ejemplo: <strong>pecho, 9 directas</strong>; <strong>deltoides y tríceps, 9 indirectas cada uno</strong>. El conteo se actualiza al completar tus series.</div><p class="help-text spacer-top">Los últimos 7 días incluyen la fecha elegida y los 6 días anteriores. Al avanzar la fecha, las series más antiguas salen automáticamente del periodo.</p></article><article class="card spacer-top"><h3>${exercises.length} ejercicios, muchas formas de entrenar</h3><p class="help-text spacer-top">Barra, mancuernas, poleas, máquinas y peso corporal. Los ejercicios personalizados también participan en el conteo.</p><p class="help-text spacer-top">Las series directas e indirectas se registran por separado. El total de participación cuenta una serie por cada músculo asignado; no expresa una equivalencia de estímulo entre ejercicios.</p><p class="source-note">Puedes adaptar los músculos de cada ejercicio a su variante con el botón ${icon("target").replace('class="icon', 'style="display:inline;width:12px;height:12px" class="icon')} de la sesión. <a href="https://www.acefitness.org/resources/everyone/exercise-library/" target="_blank" rel="noopener">Biblioteca de referencia de movimientos: ACE</a>.</p>${button("Crear sesión", "new-session", "plus", "full spacer-top")}</article></div></div>`;
}
function trainingPage() {
  const session = getSession();
  const liveToday = state.sessions.some((s) => s.date === selectedDate && !s.finished);
  return `${heading("Fuerza y cardio.", "", button("Nueva sesión", "new-session", "plus"), "ENTRENAMIENTO")}<div class="tabs" role="tablist" aria-label="Entrenamiento">${[
    ["session", "Sesión del día"],
    ["volume", "Volumen por músculo"],
    ["routines", "Rutinas"],
    ["history", "Historial"],
  ]
    .map(
      ([id, label]) =>
        `<button class="tab ${tab === id ? "active" : ""}" data-training-tab="${id}" role="tab" aria-selected="${tab === id}">${label}${id === "session" && liveToday ? '<span class="tab-live" aria-hidden="true"></span>' : ""}</button>`,
    )
    .join("")}</div>${tab === "session" ? "" : periodControl()}${tab === "session" ? "" : metrics()}${
    tab === "volume"
      ? patternOverview() + muscleOverview()
      : tab === "session"
        ? `<div class="grid-2 workout-grid"><article class="card">${selectedDate !== today() ? button("Volver a hoy", "session-today", "calendar", "small") : ""}${session ? sessionEditor(session) : empty("Tu próxima sesión empieza aquí.", "", "new-session", "Crear sesión", "dumbbell")}${dayCardioSection()}${dayVideoSection()}</article><div>${muscleModelCard()}</div></div>`
        : tab === "routines"
          ? routinesPage()
          : historyPage()
  }`;
}
function patternOverview() {
  const dates = trainingDays(selectedDate, trainingMode()).filter((d) => d <= selectedDate);
  const totals = {
    push: { sets: 0, volume: 0 },
    pull: { sets: 0, volume: 0 },
    legs: { sets: 0, volume: 0 },
    core: { sets: 0, volume: 0 },
  };
  for (const s of state.sessions)
    if (dates.includes(s.date))
      for (const ex of s.exercises) {
        const bucket = totals[exerciseMovement(ex).group];
        if (!bucket) continue;
        for (const set of ex.sets)
          if (set.done) {
            bucket.sets += 1;
            bucket.volume += (set.kg || 0) * (set.reps || 0);
          }
      }
  const cardio = cardioTotals(state.cardio, dates);
  const cells = [
    ["Empuje", totals.push, "series", "kg de volumen"],
    ["Jale", totals.pull, "series", "kg de volumen"],
    ["Pierna", totals.legs, "series", "kg de volumen"],
    ["Core", totals.core, "series", "kg de volumen"],
    ["Cardio", { sets: fmt(cardio.minutes, cardio.minutes % 1 ? 1 : 0), volume: cardio.kcal }, "minutos", "kcal activas"],
  ];
  return `<section class="card pattern-overview"><div class="section-heading"><div><h2>Por patrón de movimiento</h2><p>${periodLabel()} · hasta la fecha del diario</p></div>${icon("target")}</div><div class="pattern-grid">${cells
    .map(
      ([label, t, unit, sub]) =>
        `<div class="pattern-cell"><h3>${label}</h3><strong class="big-number">${t.sets}</strong><span>${unit}</span><small>${label === "Cardio" ? `${fmt(t.volume)} kcal activas` : `${fmt(t.volume)} ${sub}`}</small></div>`,
    )
    .join("")}</div><p class="help-text">Cada serie cuenta una vez en el patrón de su ejercicio, con la misma ventana del desglose por músculo. El cardio se registra por tiempo y sus kcal activas son aproximadas.</p></section>`;
}
function dayCardioSection() {
  const dates = trainingDays(selectedDate, trainingMode()).filter((d) => d <= selectedDate);
  const records = (state.cardio || []).filter((r) => dates.includes(r.date))
    .sort((a, b) => b.date.localeCompare(a.date));
  const day = records.filter((r) => r.date === selectedDate);
  const minutes = day.reduce((n, r) => n + r.minutes, 0);
  const rows = (list) => list.map((r) => {
    const activity = cardioActivity(r.activityId);
    return `<article class="cardio-entry"><div class="cardio-entry-icon">${icon("clock")}</div><div class="cardio-entry-info"><h3>${esc(activity.name)}</h3><p>${esc(activity.label)}</p><span>${fmt(r.minutes, r.minutes % 1 ? 1 : 0)} min · ${r.source === "estimate" ? `Estimación · ${fmt(r.weightKg, 1)} kg` : "Kcal activas introducidas"}</span>${r.notes ? `<p>${esc(r.notes)}</p>` : ""}</div><div class="cardio-entry-energy"><strong>${fmt(r.kcal)}</strong><small>kcal activas</small><div>${iconButton("edit", "edit-cardio", "Editar " + activity.name, `data-id="${r.id}"`)}${iconButton("trash", "delete-cardio", "Eliminar " + activity.name, `data-id="${r.id}"`)}</div></div></article>`;
  }).join("");
  const earlier = [...new Set(records.filter((r) => r.date !== selectedDate).map((r) => r.date))];
  return `<div class="exercise-card day-cardio"><div class="exercise-top"><div class="cardio-badge">${icon("clock")}</div><div><h3>Cardio</h3><p>${dateLabel(selectedDate, { day: "numeric", month: "long" })} · ${day.length ? `${fmt(minutes, minutes % 1 ? 1 : 0)} min · ${fmt(cardioTotals(state.cardio, [selectedDate]).kcal)} kcal activas` : "se registra por tiempo"}</p></div>${iconButton("plus", "new-cardio", "Registrar cardio")}</div>${day.length ? rows(day) : ``}${earlier.length ? `<details class="cardio-history"><summary>Otros días del periodo</summary>${earlier.map((d) => `<h3 class="cardio-date">${dateLabel(d, { weekday: "long", day: "numeric", month: "short" })}</h3>${rows(records.filter((r) => r.date === d))}`).join("")}</details>` : ""}<details class="cardio-method"><summary>Cómo se estiman las kcal</summary><p>Se usan la actividad, el tiempo y el peso que confirmas al registrar. Se descuenta el gasto en reposo de ese tiempo: son kcal activas aproximadas, no una medición individual.</p><p>Referencia para adultos de 19 a 59 años. Para otras actividades, intensidades o edades, introduce las kcal activas de tu dispositivo.</p><a href="https://pacompendium.com/" target="_blank" rel="noopener">Compendio de Actividades Físicas 2024</a></details></div>`;
}

function cardioModal(entry) {
  const activity = cardioActivity(entry?.activityId || "walk-moderate");
  const date = entry?.date || selectedDate;
  const canEstimate = state.profile?.age >= 19 && state.profile.age <= 59;
  const weight = entry?.weightKg ?? cardioWeightForDate(state, date);
  openModal(entry ? "Editar cardio" : "Registrar cardio", "Tus minutos también forman parte del diario.", `<form id="cardio-form" class="cardio-modal"><div class="form-grid"><div class="field wide"><label for="cardio-activity">Actividad</label><select id="cardio-activity">${cardioActivities.map((a) => `<option value="${a.id}" ${a.id === activity.groupId ? "selected" : ""}>${a.name}</option>`).join("")}</select></div><div class="field wide"><label for="cardio-effort">Ritmo o intensidad</label><select id="cardio-effort" name="activityId"></select></div><div class="field"><label for="cardio-date">Fecha</label><input id="cardio-date" name="date" type="date" required max="${today()}" value="${date}"></div><div class="field"><label for="cardio-minutes">Duración · min</label><input id="cardio-minutes" name="minutes" type="number" inputmode="decimal" required min="0.1" max="1440" step="0.1" value="${entry?.minutes ?? 30}"></div><div class="field wide"><label for="cardio-source">Calorías activas</label><select id="cardio-source" name="source"><option value="estimate" ${!canEstimate ? "disabled" : ""}>Estimar con duración y peso</option><option value="manual">Introducir kcal de reloj o máquina</option></select></div><div id="cardio-weight-field" class="field wide"><label for="cardio-weight">Peso para este registro · kg</label><input id="cardio-weight" name="weightKg" type="number" inputmode="decimal" required min="30" max="300" step="0.1" value="${weight == null ? "" : Math.round(weight * 10) / 10}"><small>Confirma tu peso en esa fecha. Se conserva con el registro.</small></div><div id="cardio-kcal-field" class="field wide"><label for="cardio-kcal">Kcal activas del dispositivo</label><input id="cardio-kcal" name="kcal" type="number" inputmode="numeric" required min="0" max="20000" step="1" value="${entry?.kcal ?? ""}"><small>Usa calorías activas, sin incluir las calorías en reposo.</small></div><div class="field wide"><label for="cardio-notes">Nota · opcional</label><input id="cardio-notes" name="notes" maxlength="1000" placeholder="Ruta, distancia, sensaciones…" value="${esc(entry?.notes || "")}"></div></div><div class="cardio-preview" aria-live="polite" aria-atomic="true"><output id="cardio-preview"></output><small>Las kcal activas son una referencia del esfuerzo registrado.</small></div><button type="submit" class="btn primary full">${icon("check")}Guardar cardio</button><p id="cardio-estimate-note" class="source-note">Estimación orientativa de kcal activas para adultos de 19 a 59 años. <a href="https://pacompendium.com/" target="_blank" rel="noopener">Compendio 2024</a>. No usar durante embarazo o lactancia.</p>${!canEstimate ? '<p class="help-text spacer-top">La estimación requiere un perfil de 19 a 59 años. Puedes registrar las kcal activas de tu dispositivo.</p>' : ""}</form>`);
  const form = $("#cardio-form");
  const source = $("#cardio-source");
  const effort = $("#cardio-effort");
  source.value = canEstimate ? (entry?.source || "estimate") : "manual";
  function options(id) {
    const group = cardioActivities.find((a) => a.id === $("#cardio-activity").value);
    effort.innerHTML = group.options.map((o) => `<option value="${o.id}">${esc(o.label)}</option>`).join("");
    if (id) effort.value = id;
    source.options[0].disabled = !canEstimate || group.id === "other";
    if (source.options[0].disabled) source.value = "manual";
  }
  function preview() {
    const estimated = source.value === "estimate";
    $("#cardio-weight-field").hidden = !estimated;
    $("#cardio-weight").disabled = !estimated;
    $("#cardio-kcal-field").hidden = estimated;
    $("#cardio-kcal").disabled = estimated;
    $("#cardio-estimate-note").hidden = !estimated;
    const kcal = estimated ? estimateCardioKcal(effort.value, +$("#cardio-minutes").value, +$("#cardio-weight").value) : ($("#cardio-kcal").value === "" ? null : +$("#cardio-kcal").value);
    $("#cardio-preview").textContent = kcal == null || !Number.isFinite(kcal) || kcal < 0 || kcal > 20000 ? "Completa los datos para ver las kcal" : `+ ${fmt(kcal)} kcal activas${estimated ? " estimadas" : ""}`;
  }
  options(activity.id);
  preview();
  $("#cardio-activity").addEventListener("change", () => { options(); preview(); });
  $("#cardio-date").addEventListener("change", () => {
    const datedWeight = cardioWeightForDate(state, $("#cardio-date").value);
    $("#cardio-weight").value = datedWeight == null ? "" : Math.round(datedWeight * 10) / 10;
    preview();
  });
  form.addEventListener("input", preview);
  form.addEventListener("change", preview);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form));
    const record = { id: entry?.id || uid(), date: data.date, activityId: data.activityId, minutes: +data.minutes,
      source: data.source, weightKg: data.source === "estimate" ? +data.weightKg : null,
      kcal: data.source === "estimate" ? estimateCardioKcal(data.activityId, +data.minutes, +data.weightKg) : +data.kcal,
      notes: data.notes.trim() };
    if (!validCardioRecord(record) || record.date > today()) { toast("Revisa los datos del cardio."); return; }
    state.cardio ||= [];
    if (entry) state.cardio[state.cardio.findIndex((r) => r.id === entry.id)] = record;
    else state.cardio.push(record);
    selectedDate = record.date;
    currentSessionId = null;
    closeModal();
    save("Cardio guardado.");
  });
}

// ===== Análisis por video =====

let videoCancel = false;
// Video y fotogramas del último análisis, para volver a verlo con el mapeo.
// Vive solo en memoria de la sesión: lo persistido siguen siendo las medidas.
let videoReplay = null;
let videoReplayLoop = null;
let videoReplayActive = false;

function stopVideoReplayLoop() {
  videoReplayActive = false;
  if (videoReplayLoop?.raf) cancelAnimationFrame(videoReplayLoop.raf);
  videoReplayLoop = null;
  if (videoReplay) videoReplay.video.pause();
}

function mountVideoStage(video, canvas) {
  const stage = $("#video-stage");
  if (!stage) return;
  video.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000";
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  canvas.id = "video-canvas";
  stage.replaceChildren(video, canvas);
  const size = () => {
    if (!video.videoWidth) return;
    stage.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  };
  if (video.videoWidth) size();
  else video.addEventListener("loadedmetadata", size, { once: true });
}

function nearestFrameIndex(frames, t) {
  let idx = 0;
  let lo = 0;
  let hi = frames.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= t) {
      idx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return idx;
}

function drawVideoReplay() {
  const canvas = $("#video-canvas");
  if (!canvas || !videoReplay) return;
  const frame = videoReplay.frames[nearestFrameIndex(videoReplay.frames, videoReplay.video.currentTime)];
  drawPoseFrame(
    canvas.getContext("2d"),
    frame?.lm || null,
    videoReplay.trail.slice(0, frame?.barCount || 0),
    videoReplay.kind,
    frame?.bar,
  );
}

function setReplayLabel(text) {
  const label = $("#video-replay-label");
  if (label) label.textContent = text;
}

function startVideoReplay() {
  if (!videoReplay) return;
  const stage = $("#video-stage");
  const canvas = $("#video-canvas");
  if (!stage || !canvas) return;
  const { video, overlay, frames } = videoReplay;
  video.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000";
  overlay.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  overlay.width = video.videoWidth;
  overlay.height = video.videoHeight;
  stage.replaceChildren(video, overlay);
  stopVideoReplayLoop();
  videoReplayActive = true;
  const loop = () => {
    if (!videoReplayActive) return;
    drawVideoReplay();
    // Con un recorte, la repetición termina donde terminó el análisis.
    if (video.currentTime > (frames.at(-1)?.t ?? Infinity) + 0.1) {
      video.onended();
      return;
    }
    videoReplayLoop = { raf: requestAnimationFrame(loop) };
  };
  videoReplayLoop = { raf: requestAnimationFrame(loop) };
  video.onended = () => {
    stopVideoReplayLoop();
    drawVideoReplay();
    setReplayLabel("Ver de nuevo");
  };
  video.currentTime = frames[0]?.t ?? 0;
  video.play().catch(() => {});
  setReplayLabel("Pausar");
}

function videoStageMarkup() {
  if (!videoReplay) return "";
  return `<div class="video-stage" id="video-stage"><canvas id="video-canvas"></canvas></div><button class="btn primary full spacer-top" data-action="replay-video">${icon("arrow")}<span id="video-replay-label">Ver el video con el mapeo</span></button><p class="help-text">Esqueleto detectado y recorrido de la carga (${videoReplay.frames.some((f) => f.bar) ? "disco" : videoReplay.kind === "squat" ? "hombros" : "muñecas"}) dibujados sobre tu video. El video no se guarda: esta vista vive solo durante la sesión.</p>`;
}

const velLabel = (r) =>
  r.summary.meanConcentricVel == null
    ? ""
    : ` · ${fmt(r.summary.meanConcentricVel, 1)} ${r.velocityUnit === "cm" ? "cm/s" : "u/s"} de subida media`;

// Grupos de ejercicios que el análisis por video soporta, con su tipo de medición.
const VIDEO_LIFT_GROUPS = [
  ["Sentadilla · vista lateral", "squat", ["squat"]],
  ["Peso muerto · vista lateral", "hinge", ["hinge"]],
  ["Press de banca e inclinado · vista lateral", "bench", ["press", "incline"]],
];

function scoreLabel(r) {
  const score = reviewTechnique(r)?.score, pickup = reviewPickup(r)?.score;
  const parts = [score && `Técnica ${score}/10`, pickup && `Arranque ${pickup}/10`].filter(Boolean);
  return parts.length ? `<p><b>${parts.join(" · ")}</b></p>` : "";
}

function videoExerciseOptions() {
  return VIDEO_LIFT_GROUPS.map(([label, kind, patterns]) => {
    const opts = exerciseCatalog().filter((e) =>
      patterns.includes(exerciseMovement({ ...e, exerciseId: e.id }).pattern),
    );
    if (!opts.length) return "";
    return `<optgroup label="${label}">${opts
      .map((e) => `<option value="${e.id}" data-kind="${kind}">${esc(e.name)}</option>`)
      .join("")}</optgroup>`;
  }).join("");
}

// Desde el suelo no hay bajada que medir antes de tirar.
const phaseLabel = (ms) => (ms ? `${fmt(ms / 1000, 1)} s` : "—");

function dayVideoSection() {
  const records = (state.videoAnalyses || [])
    .filter((r) => r.date === selectedDate)
    .sort((a, b) => b.createdAt - a.createdAt);
  const rows = records
    .map((r) => {
      const ex = exerciseCatalog().find((e) => e.id === r.exerciseId);
      return `<article class="cardio-entry"><div class="cardio-entry-icon">${icon("spark")}</div><div class="cardio-entry-info"><h3>${esc(ex ? ex.name : r.exerciseId)}</h3>${scoreLabel(r)}<p>ROM media ${fmt(r.summary.avgRomDeg)}° · ${phaseLabel(r.summary.avgEccentricMs)} bajar · ${phaseLabel(r.summary.avgConcentricMs)} subir</p><span>${velLabel(r)}</span></div><div class="cardio-entry-energy"><strong>${r.summary.repCount}</strong><small>reps</small><div>${iconButton("search", "view-video", "Ver análisis", `data-id="${r.id}"`)}${iconButton("trash", "delete-video", "Eliminar análisis", `data-id="${r.id}"`)}</div></div></article>`;
    })
    .join("");
  return `<div class="exercise-card day-cardio"><div class="exercise-top"><div class="cardio-badge">${icon("spark")}</div><div><h3>Análisis por video</h3><p>${dateLabel(selectedDate, { day: "numeric", month: "long" })} · ${records.length ? `${records.length} ${records.length === 1 ? "serie analizada" : "series analizadas"}` : "una serie por video, de lado"}</p></div>${iconButton("plus", "new-video-analysis", "Analizar un video")}</div>${records.length ? rows : `<p class="help-text">Carga un video de una serie para contar repeticiones, medir el recorrido y los tiempos de cada fase, y revisar tu técnica en sentadilla y peso muerto. El video se procesa en tu navegador y no se guarda.</p>`}<details class="cardio-method"><summary>Cómo interpretar el análisis</summary><p>Las medidas salen de la posición estimada del cuerpo en el video. En sentadilla y peso muerto se comparan con criterios de técnica y dan una nota del 1 al 10; en press solo se registran. No son un diagnóstico.</p><p>Para un conteo estable: cámara fija de lado, cuerpo completo visible y una sola serie. Recorta los momentos en que te acomodas antes de analizar.</p><p>La velocidad usa tu estatura para aproximarse a cm/s; sin estatura registrada se muestran unidades relativas del video.</p></details></div>`;
}

function videoBarPathSvg(points) {
  if (!points || points.length < 2) return "";
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const w = Math.max(x1 - x0, 0.001);
  const h = Math.max(y1 - y0, 0.001);
  const scale = Math.min(84 / w, 114 / h);
  const px = (x) => 8 + (x - x0) * scale + (84 - w * scale) / 2;
  const py = (y) => 8 + (y - y0) * scale + (114 - h * scale) / 2;
  const path = points.map((p, i) => `${i ? "L" : "M"}${px(p[0]).toFixed(1)} ${py(p[1]).toFixed(1)}`).join(" ");
  const first = points[0];
  const last = points[points.length - 1];
  return `<svg class="video-path" viewBox="0 0 100 130" role="img" aria-label="Recorrido de la barra"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity="0.55"/><circle cx="${px(first[0]).toFixed(1)}" cy="${py(first[1]).toFixed(1)}" r="3.2" fill="var(--accent)"/><circle cx="${px(last[0]).toFixed(1)}" cy="${py(last[1]).toFixed(1)}" r="3.2" fill="var(--orange)"/></svg>`;
}

const REVIEW_STATUS = {
  ok: ["check", "Bien"],
  limit: ["info", "En el límite"],
  review: ["info", "A revisar"],
  unknown: ["x", "Sin medir"],
};

const repList = (reps) =>
  reps.length === 1
    ? `Repetición ${reps[0]}`
    : `Repeticiones ${reps.slice(0, -1).join(", ")} y ${reps.at(-1)}`;

const REVIEW_TEXT = {
  squat: {
    name: "sentadilla",
    limits:
      'El video de lado no muestra si las rodillas se van hacia dentro ni si la espalda baja se redondea: revísalos tú o pide a alguien que te mire. Profundidad y torso siguen el <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4262933" target="_blank" rel="noopener">Back Squat Assessment</a>; los demás límites son criterios prácticos de Pulso.',
  },
  rdl: {
    name: "peso muerto rumano",
    limits:
      "La espalda se mide por su contorno, con la ropa incluida: detecta un redondeo claro, no uno leve. Los límites son criterios prácticos de Pulso.",
  },
  floor: {
    name: "peso muerto",
    limits:
      'El disco tapa la espinilla, así que el golpe no se ve: se deduce de cómo se mueven la barra y la cadera. La espalda se mide por su contorno, con la ropa incluida: detecta un redondeo claro, no uno leve. Los centímetros suponen discos de 45 cm. Criterios basados en la <a href="https://startingstrength.com/training/common-deadlift-error-hips-too-low-and-the-bar-forward" target="_blank" rel="noopener">posición inicial de Starting Strength</a>, con límites prácticos de Pulso.',
  },
};

const REVIEW_ORDER = { review: 0, limit: 1, ok: 2, unknown: 3 };

function reviewItems(checks) {
  return [...checks]
    .sort((a, b) => REVIEW_ORDER[a.status] - REVIEW_ORDER[b.status])
    .map((c) => {
      const [ico, label] = REVIEW_STATUS[c.status];
      const attention = c.status === "review" || c.status === "limit";
      return `<details class="review-item ${c.status}"${c.status === "review" ? " open" : ""}><summary><span class="review-mark">${icon(ico)}</span><span class="review-main"><strong>${c.label}</strong><small>${c.value}${c.reps.length ? ` · ${repList(c.reps)}` : ""}</small></span><span class="review-status">${label}</span></summary><p>${c.why}</p>${attention ? `<p><b>Qué probar:</b> ${c.tip}</p>` : ""}</details>`;
    })
    .join("");
}

const shinMarkup = (risk) =>
  risk === "high"
    ? '<p class="info-box"><strong>Es probable que la barra golpee tu espinilla.</strong> Los puntos de abajo son las causas: corrígelos en ese orden y con poco peso.</p>'
    : risk === "some"
      ? '<p class="info-box"><strong>La barra podría rozar tu espinilla.</strong> Hay un detalle del arranque por ajustar.</p>'
      : "";

function reviewSection(review, title, text) {
  const pending = review.checks
    .filter((c) => c.status === "review" || c.status === "limit")
    .sort((a, b) => REVIEW_ORDER[a.status] - REVIEW_ORDER[b.status]);
  const next = pending.length ? `Empieza por: ${pending[0].label.toLowerCase()}.` : "Mantén esta misma forma cuando subas la carga.";
  return `<section class="video-review"><div class="review-head"><div class="review-score ${review.verdict}" role="img" aria-label="Nota de técnica: ${review.score} de 10"><strong>${review.score}</strong><span>/10</span></div><div><h3>${title}</h3><p>${review.okCount} de ${review.measured} criterios en rango. ${next}</p></div></div>${shinMarkup(review.shinRisk)}${reviewItems(review.checks)}<p class="help-text">La nota solo cuenta lo que se puede medir de lado, con ángulos que pueden desviarse entre 5° y 15°. ${text.limits}</p></section>`;
}

function videoReviewMarkup(r) {
  const review = reviewTechnique(r);
  if (!review) return "";
  const text = REVIEW_TEXT[r.kind === "hinge" ? r.variant : "squat"];
  if (review.reason === "movement")
    return `<section class="video-review"><h3>Esto no parece una sentadilla</h3><p>La cadera casi no baja en las repeticiones detectadas, así que no se revisó la técnica. Si elegiste otro ejercicio por error, elimina este análisis.</p></section>`;
  const title = {
    ok: `Tu ${text.name} se ve bien`,
    limit: `Tu ${text.name} se ve bien, con detalles por cuidar`,
    review: `Hay puntos por corregir en tu ${text.name}`,
  };
  let main;
  if (review.verdict === "unknown") {
    const why =
      review.reason === "view"
        ? "La cámara no parece estar de lado, y en diagonal los ángulos quedan falseados."
        : "No se vieron bien las articulaciones o el disco en suficientes repeticiones.";
    main = `<section class="video-review"><h3>No se pudo revisar tu técnica</h3><p>${why} Las repeticiones y los tiempos sí se guardaron. Para la próxima, coloca la cámara de lado, a la altura de la cadera, con el cuerpo completo en cuadro.</p></section>`;
  } else main = reviewSection(review, title[review.verdict], text);
  const noPlate =
    r.kind === "hinge" && !r.plateSeen
      ? '<p class="info-box">No se encontró el disco de la barra. Las repeticiones pueden incluir el momento en que la levantas o la dejas, y no se midió su recorrido.</p>'
      : "";
  const pickup = reviewPickup(r);
  const extra =
    pickup && pickup.verdict !== "unknown"
      ? reviewSection(
          pickup,
          pickup.verdict === "ok" ? "Levantas bien la barra del suelo" : "Al levantar la barra del suelo",
          REVIEW_TEXT.floor,
        )
      : "";
  // Primero lo que puede hacer daño: el arranque, si es donde está el problema.
  return noPlate + (pickup?.verdict === "review" ? extra + main : main + extra);
}

// El modelo 3D pesa 10 MB: se carga solo cuando se pide.
let closeForm3d = () => {};

const form3dMarkup = (r) =>
  r.clips?.length
    ? `<section class="form-3d" id="form-3d"><button type="button" class="form-open" data-action="open-form-3d" data-id="${r.id}"><span class="form-open-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg></span><span><strong>Verte en 3D</strong><small>Compárate con la técnica ideal</small></span></button></section>`
    : "";

async function openForm3d(id) {
  const record = (state.videoAnalyses || []).find((x) => x.id === id);
  const box = $("#form-3d");
  if (!record || !box) return;
  try {
    const { mountFormViewer } = await import("./form-viewer.js");
    if (!box.isConnected) return;
    closeForm3d();
    closeForm3d = mountFormViewer(box, record);
  } catch (error) {
    console.error("Pulso: no se pudo cargar el visor 3D", error);
    toast("No se pudo cargar el modelo 3D. Revisa tu conexión.");
  }
}

function videoResultsMarkup(r) {
  const rows = r.reps
    .map(
      (rep, i) =>
        `<tr><td>${i + 1}</td><td>${fmt(rep.romDeg)}°</td><td>${phaseLabel(rep.eccentricMs)}</td><td>${fmt(rep.concentricMs / 1000, 1)} s</td><td>${rep.pauseMs > 150 ? `${fmt(rep.pauseMs / 1000, 1)} s` : "—"}</td></tr>`,
    )
    .join("");
  const session = state.sessions.find((s) => s.date === selectedDate && !s.finished);
  const register =
    session && session.exercises.length
      ? button(`Registrar serie de ${r.summary.repCount} reps`, "record-video-set", "check", "full spacer-top", `data-id="${r.id}"`)
      : `<p class="help-text spacer-top">Para registrar esta serie como ejercicio, crea una sesión del día.</p>`;
  const barSource = !r.method || r.kind === "bench" ? "" : r.kind === "squat" ? ", medido en los hombros" : r.plateSeen ? ", medido en el disco" : "";
  const reviewed = videoReviewMarkup(r);
  return `<div class="video-results">${r.method ? "" : `<p class="info-box">Este análisis usa el método anterior, que no corregía la proporción del video. Sus grados y velocidades no son comparables con los nuevos.</p>`}${form3dMarkup(r)}${reviewed}<div class="video-stats"><div><strong>${r.summary.repCount}</strong><span>reps</span></div><div><strong>${fmt(r.summary.avgRomDeg)}°</strong><span>ROM media</span></div><div><strong>${phaseLabel(r.summary.avgEccentricMs)}</strong><span>bajar</span></div><div><strong>${fmt(r.summary.avgConcentricMs / 1000, 1)} s</strong><span>subir</span></div><div><strong>${fmt(r.summary.tutMs / 1000)}</strong><span>s bajo tensión</span></div><div><strong>${r.summary.meanConcentricVel != null ? fmt(r.summary.meanConcentricVel, 1) : "—"}</strong><span>${r.velocityUnit === "cm" ? "cm/s al subir" : "u/s al subir"}</span></div></div>${videoReplay?.recordId === r.id ? videoStageMarkup() : ""}<div class="video-path-wrap">${videoBarPathSvg(r.barPath.points)}<p class="help-text">Recorrido de la carga durante la serie${barSource}${r.summary.barDriftPct != null ? ` · deriva horizontal ${fmt(r.summary.barDriftPct)}% del recorrido vertical` : ""}. Azul: inicio · naranja: fin.</p></div><table class="video-table"><thead><tr><th>#</th><th>ROM</th><th>Bajar</th><th>Subir</th><th>Pausa</th></tr></thead><tbody>${rows}</tbody></table>${r.summary.romConsistencyPct != null ? `<p class="help-text">Consistencia del ROM entre repeticiones: ${fmt(r.summary.romConsistencyPct)}%.</p>` : ""}${register}<p class="help-text">Visibilidad del cuerpo: ${fmt(r.quality.visibilityPct)}% · ${r.quality.framesTracked} de ${r.quality.framesAnalyzed} fotogramas con la pose detectada.</p><p class="help-text">Medidas estimadas desde la posición del cuerpo: orientan, pero no sustituyen la guía de un profesional.</p></div>`;
}

function openVideoResults(id) {
  const r = (state.videoAnalyses || []).find((x) => x.id === id);
  if (!r) return;
  const ex = exerciseCatalog().find((e) => e.id === r.exerciseId);
  openModal(
    `${r.summary.repCount} repeticiones detectadas`,
    `${esc(ex ? ex.name : r.exerciseId)} · ${dateLabel(r.date, { day: "numeric", month: "long" })}`,
    videoResultsMarkup(r),
  );
  modalCleanup = () => {
    stopVideoReplayLoop();
    closeForm3d();
    closeForm3d = () => {};
  };
  if (videoReplay?.recordId === r.id) {
    mountVideoStage(videoReplay.video, videoReplay.overlay);
    videoReplay.video.currentTime = videoReplay.frames[0]?.t ?? 0;
    videoReplay.video.addEventListener("seeked", () => drawVideoReplay(), { once: true });
  }
}

function videoChooseMarkup() {
  return `<div class="video-choose"><div class="field wide"><label for="video-exercise">Ejercicio</label><select id="video-exercise">${videoExerciseOptions()}</select></div><label class="video-file" id="video-pick" for="video-file">${icon("upload")}<span>Elegir video</span><small>De lado y de cuerpo completo</small></label><input id="video-file" type="file" accept="video/mp4,video/webm,video/*" class="hide"><div class="video-trim" id="video-trim" hidden></div><p class="trim-tip" id="trim-tip" hidden>${icon("info")}<span></span></p><button class="btn primary full" id="video-start" data-action="start-video" disabled>${icon("spark")}Analizar</button><p id="video-model-status" class="help-text video-private">Tu video no sale de este dispositivo.</p></div>`;
}

// Tramo elegido para analizar, en segundos, o null si se analiza el video completo.
let videoClip = null;

function bindVideoChoose() {
  loadVideoAnalyzer().catch(() => {
    const status = $("#video-model-status");
    if (status) status.textContent = "No se pudo cargar el modelo en este navegador.";
  });
  const input = $("#video-file"), pick = $("#video-pick"), tip = $("#trim-tip"), exercise = $("#video-exercise");
  let release = () => {};
  videoClip = null;
  modalCleanup = () => release();
  const advise = () => {
    tip.hidden = !input.files[0];
    tip.lastElementChild.textContent = exercise.selectedOptions[0]?.dataset.kind === "hinge"
      ? "Deja 3 s antes de levantar la barra."
      : "Empieza justo antes de la primera repetición.";
  };
  input.addEventListener("change", () => {
    const file = input.files[0];
    release();
    release = () => {};
    videoClip = null;
    $("#video-trim").hidden = true;
    $("#video-start").disabled = !file;
    pick.classList.toggle("chosen", Boolean(file));
    pick.querySelector("span").textContent = file ? "Cambiar video" : "Elegir video";
    advise();
    if (file) release = mountVideoTrim($("#video-trim"), file, (clip) => (videoClip = clip));
  });
  exercise.addEventListener("change", advise);
}

function videoModal() {
  openModal(
    "Analizar un video",
    "",
    videoChooseMarkup(),
  );
  bindVideoChoose();
}

async function runVideoAnalysis(file, exerciseId, kind = "squat", clip = null) {
  videoCancel = false;
  stopVideoReplayLoop();
  videoReplay?.release();
  videoReplay = null;
  openModal(
    "Analizando el video",
    "Los fotogramas se procesan en tu dispositivo.",
    `<div class="video-processing"><div class="video-stage" id="video-stage"><canvas id="video-canvas"></canvas></div><div class="video-progress" role="progressbar" aria-label="Progreso del análisis"><i id="video-progress-bar"></i></div><p class="help-text">Mira cómo se dibuja el mapeo del cuerpo y el recorrido de la barra. Puede tardar hasta un minuto.</p>${button("Cancelar", "cancel-video", "x", "full")}</div>`,
    { dismissible: false },
  );
  modalCleanup = () => {
    videoCancel = true;
  };
  try {
    const { analysis, replay } = await analyzeVideoFile(file, {
      onProgress: (p) => {
        const bar = $("#video-progress-bar");
        if (bar) bar.style.width = `${Math.round(p * 100)}%`;
      },
      onFrame: (lm, trail, bar) => {
        const canvas = $("#video-canvas");
        if (canvas) drawPoseFrame(canvas.getContext("2d"), lm, trail, kind, bar);
      },
      shouldCancel: () => videoCancel,
      estaturaCm: state.profile?.height ?? null,
      kind,
      clip,
      mount: (video, canvas) => mountVideoStage(video, canvas),
    });
    videoReplay = { ...replay, kind };
    if (!analysis.summary.repCount) {
      modalCleanup = () => stopVideoReplayLoop();
      const seen = analysis.quality.framesTracked > 0;
      openModal(
        seen ? "Sin repeticiones claras" : "No se vio a nadie en el video",
        seen
          ? "No se detectaron repeticiones completas, así que no se guardó el análisis."
          : "No se detectó un cuerpo en ningún fotograma, así que no se guardó el análisis.",
        `${videoStageMarkup()}<p class="help-text">Visibilidad del cuerpo: ${fmt(analysis.quality.visibilityPct)}%. Revisa el mapeo: si el cuerpo se ve completo y de lado, el conteo mejora. Prueba cámara fija, una serie completa y ropa que no oculte las piernas.</p>${button("Elegir otro video", "new-video-analysis", "upload", "full spacer-top")}`,
      );
      if (videoReplay) {
        mountVideoStage(videoReplay.video, videoReplay.overlay);
        videoReplay.video.currentTime = videoReplay.frames[0]?.t ?? 0;
        videoReplay.video.addEventListener("seeked", () => drawVideoReplay(), { once: true });
      }
      return;
    }
    const record = toVideoAnalysis(analysis, {
      id: uid(),
      date: selectedDate,
      exerciseId,
      createdAt: Date.now(),
    });
    videoReplay.recordId = record.id;
    state.videoAnalyses = [...(state.videoAnalyses || []), record];
    save();
    openVideoResults(record.id);
    toast("Análisis guardado.");
  } catch (err) {
    videoReplay?.release();
    videoReplay = null;
    if (err && err.message === "cancel") {
      closeModal();
      return;
    }
    modalCleanup = () => {};
    const long = err && err.message === "long";
    const motivo = err?.message === "pose"
      ? "El modelo de pose falló al leer los fotogramas. Vuelve a intentarlo: se cargará de nuevo."
      : long || (err && (err.message === "video" || err.message === "duration"))
        ? long
          ? "Recórtalo a una sola serie: con menos de 2 minutos basta."
          : "Prueba con un video MP4 o WebM guardado en el dispositivo."
        : `Motivo técnico: ${err?.message || "desconocido"}. Revisa tu conexión la primera vez: el modelo se descarga desde la propia app.`;
    openModal(
      long ? "El video es muy largo" : "No se pudo analizar el video",
      motivo,
      videoChooseMarkup(),
    );
    bindVideoChoose();
  }
}

function videoSetModal(record) {
  stopVideoReplayLoop();
  const session = state.sessions.find((s) => s.date === selectedDate && !s.finished);
  if (!session || !session.exercises.length) return;
  const kindPatterns = VIDEO_LIFT_GROUPS.find(([, kind]) => kind === (record.kind || "squat"))[2];
  let matchIdx = session.exercises.findIndex((ex) => ex.exerciseId === record.exerciseId);
  if (matchIdx < 0)
    matchIdx = session.exercises.findIndex((ex) =>
      kindPatterns.includes(exerciseMovement(ex).pattern),
    );
  const defaultIdx = Math.max(0, matchIdx);
  openModal(
    "Registrar la serie detectada",
    `${record.summary.repCount} repeticiones se registrarán como una serie hecha.`,
    `<form id="video-set-form"><div class="form-grid"><div class="field wide"><label for="video-set-exercise">Ejercicio de la sesión</label><select id="video-set-exercise">${session.exercises
      .map(
        (ex, i) =>
          `<option value="${i}" ${i === defaultIdx ? "selected" : ""}>${esc(ex.name)} · ${ex.sets.filter((st) => st.done).length} series hechas</option>`,
      )
      .join("")}</select></div><div class="field wide"><label for="video-set-load">Carga · kg</label><input id="video-set-load" name="kg" type="number" inputmode="decimal" min="0" max="1000" step="0.5"><small>Puedes ajustarla después tocando Carga en la serie.</small></div></div><button type="submit" class="btn primary full">${icon("check")}Registrar serie</button></form>`,
  );
  const select = $("#video-set-exercise");
  const loadInput = $("#video-set-load");
  function suggest() {
    const ex = session.exercises[+select.value];
    const s = exerciseLoadSuggestion(state.sessions, ex.exerciseId, selectedDate, ex.equipment);
    loadInput.value = s.kg ? s.kg : "";
    loadInput.placeholder = s.kg ? `Sugerido: ${s.kg} kg` : "0 = peso corporal";
  }
  suggest();
  select.addEventListener("change", suggest);
  $("#video-set-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const ei = +select.value;
    const ex = session.exercises[ei];
    const kg = loadInput.value === "" ? 0 : +loadInput.value;
    ex.sets.push(pendingSet({ kg, unit: ex.sets.at(-1)?.unit || "kg", reps: "", rir: "" }));
    recordSetReps(state, session.id, ei, ex.sets.length - 1, record.summary.repCount);
    closeModal();
    save(`Serie registrada: ${record.summary.repCount} reps de ${ex.name}.`);
  });
}

// Sesiones anteriores a la actual; en el mismo día cuentan las que están antes en la lista.
function sessionsBefore(currentSession) {
  const currentIndex = state.sessions.findIndex((session) => session.id === currentSession.id);
  return state.sessions.filter((session, index) => session.date < currentSession.date ||
    (session.date === currentSession.date && index < currentIndex));
}
function previousExercise(exerciseId, currentSession) {
  const sessions = sessionsBefore(currentSession)
    .slice().reverse().sort((a, b) => b.date.localeCompare(a.date));
  for (const session of sessions) {
    const matches = session.exercises.filter((exercise) => exercise.exerciseId === exerciseId);
    const sets = matches.flatMap((exercise) => exercise.sets.filter((set) => set.done));
    if (sets.length) return { date: session.date, sets };
  }
  return null;
}
function previousExerciseMarkup(previous) {
  if (!previous) return '<p>Sin sesiones anteriores.</p>';
  return `<strong>Última vez · ${dateLabel(previous.date)}</strong><span>${previous.sets.length} ${previous.sets.length === 1 ? "serie" : "series"}</span><div class="previous-sets">${previous.sets.map((set, index) => {
    const unit = set.unit === "lb" ? "lb" : "kg";
    const weight = unit === "lb" ? kgToLb(set.kg) : set.kg;
    const formatted = Number.isFinite(weight) ? fmt(weight, Number.isInteger(weight) ? 0 : 1) : "—";
    const rir = Number.isFinite(set.rir) ? set.rir : "—";
    return `<span>Serie ${index + 1} · ${set.reps} reps · ${formatted} ${unit} · RIR ${rir}</span>`;
  }).join("")}</div>`;
}

function estimatedLoad(kg, unit) {
  return `${fmt(unit === "lb" ? kgToLb(kg) : kg, 1)} ${unit}`;
}

function workoutEstimate(sets, monthAverage, pr, unit) {
  const current = bestEstimatedSet(sets);
  if (!current && monthAverage == null) return "";
  const change = current && monthAverage != null ? (current.estimate / monthAverage - 1) * 100 : null;
  return `<div class="workout-estimate"><strong>1RM estimado</strong>
    ${current ? `<b>${estimatedLoad(current.estimate, unit)}</b>` : ""}
    ${monthAverage != null ? `<span>Promedio último mes · ${estimatedLoad(monthAverage, unit)}</span>${trendBadge(change)}` : ""}
    ${current && pr ? `<span>PR teórico · ${estimatedLoad(pr.estimate, unit)}</span>` : ""}
  </div>`;
}
let exerciseSwipe = null;
document.addEventListener("touchstart", (event) => {
  const card = event.target.closest(".exercise-swipe");
  if (!card || event.touches.length !== 1 || event.target.closest("input, textarea, select")) return;
  const touch = event.touches[0];
  exerciseSwipe = { card, id: touch.identifier, x: touch.clientX, y: touch.clientY, horizontal: false, rejected: false };
}, { passive: true });
document.addEventListener("touchmove", (event) => {
  if (!exerciseSwipe) return;
  const touch = [...event.touches].find((item) => item.identifier === exerciseSwipe.id);
  if (!touch) return;
  const dx = touch.clientX - exerciseSwipe.x;
  const dy = touch.clientY - exerciseSwipe.y;
  if (!exerciseSwipe.horizontal && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) exerciseSwipe.rejected = true;
  if (exerciseSwipe.rejected) return;
  if (!exerciseSwipe.horizontal && dx > 12 && Math.abs(dx) > Math.abs(dy) * 1.2) exerciseSwipe.horizontal = true;
  if (!exerciseSwipe.horizontal) return;
  event.preventDefault();
  const distance = Math.min(Math.max(dx, 0), exerciseSwipe.card.clientWidth * 0.82);
  exerciseSwipe.card.style.setProperty("--swipe-distance", `${distance}px`);
  exerciseSwipe.card.classList.add("swiping");
}, { passive: false });
function endExerciseSwipe(event) {
  if (!exerciseSwipe || ![...event.changedTouches].some((touch) => touch.identifier === exerciseSwipe.id)) return;
  const card = exerciseSwipe.card;
  exerciseSwipe = null;
  card.classList.remove("swiping");
  card.style.removeProperty("--swipe-distance");
}
document.addEventListener("touchend", endExerciseSwipe);
document.addEventListener("touchcancel", endExerciseSwipe);
function sessionEditor(s) {
  return `<div class="workout-header">
    <div>
      <h2>${esc(s.name)}</h2>
      <p class="subtitle" style="font-size:10px;margin-top:5px">${dateLabel(s.date, { weekday: "long", day: "numeric", month: "long" })} · ${s.finished ? "Sesión completada" : "En curso"} · ${fmt(sessionVolume(s))} kg de volumen</p>
    </div>
    <div>
      ${iconButton("edit", "rename-session", "Cambiar nombre de sesión", `data-id="${s.id}"`)}
      ${iconButton("trash", "delete-session", "Eliminar sesión", `data-id="${s.id}"`)}
    </div>
  </div>
  ${s.exercises.map((ex, ei) => {
    const previous = previousExercise(ex.exerciseId, s);
    const prior = sessionsBefore(s);
    return `
    <div class="exercise-card exercise-swipe">
      <div class="previous-exercise" aria-hidden="true">${previousExerciseMarkup(previous)}</div><div class="exercise-swipe-content">
      <div class="exercise-top">
        ${exerciseSvg(ex)}
        <div>
          <h3>${esc(ex.name)}</h3>
          <p>${esc(exerciseMuscles(ex).primary.join(" + "))} · ${lastPerformance(ex.exerciseId, s)}</p>
        </div>
        ${iconButton("target", "edit-exercise-muscles", "Editar músculos de " + ex.name, `data-session="${s.id}" data-ei="${ei}"`)}
        ${iconButton("x", "remove-exercise", "Quitar ejercicio", `data-session="${s.id}" data-ei="${ei}"`)}
      </div>
      ${workoutEstimate(ex.sets, monthlyAverageEstimate(prior, ex.exerciseId, s.date), theoreticalPR(prior, ex.exerciseId), recentExerciseUnit(ex.exerciseId, s.date))}
      <div class="set-list">
        ${ex.sets.map((set, si) => `
          <div class="set-entry ${set.done ? "completed" : ""}" data-set-row="${ei}-${si}">
            <span class="set-number">
              <span>${si + 1}</span>
              <small data-set-status aria-label="${set.done ? "Serie hecha" : ""}">${set.done ? "✓" : ""}</small>
            </span>
            ${setControl(s, ex, ei, si, set, "kg")}
            ${setControl(s, ex, ei, si, set, "reps")}
            ${setControl(s, ex, ei, si, set, "rir")}
            <button class="remove-set" data-action="remove-set" data-session="${s.id}" data-ei="${ei}" data-si="${si}" aria-label="Eliminar serie ${si + 1}">${icon("x")}</button>
          </div>`).join("")}
      </div>
      <button class="set-add" data-action="add-set" data-session="${s.id}" data-ei="${ei}">+ Añadir serie</button>
      <div class="exercise-foot">
        <div class="feeling mini" role="group" aria-label="Sensación de ${esc(ex.name)}">${["😣", "😕", "😐", "🙂", "🤩"].map((emoji, i) => `<button type="button" class="${ex.feeling === i + 1 ? "selected" : ""}" data-action="exercise-feeling" data-session="${s.id}" data-ei="${ei}" data-value="${i + 1}" aria-label="Sensación ${i + 1} de 5 en ${esc(ex.name)}" aria-pressed="${ex.feeling === i + 1}">${emoji}</button>`).join("")}</div>
        <input class="exercise-note" type="text" data-session="${s.id}" data-ei="${ei}" maxlength="280" placeholder="Nota: agarre, molestias, progresos…" value="${esc(ex.note || "")}">
      </div>
      </div>
    </div>`;
  }).join("")}
  ${button("Añadir ejercicio", "add-exercise", "plus", "full", `data-id="${s.id}"`)}
  ${s.exercises.length ? button("Guardar como rutina", "save-session-routine", "book", "full spacer-top", `data-id="${s.id}"`) : ""}
  <div class="field spacer-top">
    <label for="session-notes">Notas de la sesión</label>
    <textarea id="session-notes" data-session="${s.id}" placeholder="¿Cómo te fue hoy? Sueño, energía, molestias…" maxlength="2000">${esc(s.notes || "")}</textarea>
  </div>
  <div class="workout-bottom">
    <div>
      <p class="micro-label">¿Cómo te sentiste?</p>
      <div class="feeling">${["😣", "😕", "😐", "🙂", "🤩"].map((emoji, i) => `<button class="${s.feeling === i + 1 ? "selected" : ""}" data-action="feeling" data-id="${s.id}" data-value="${i + 1}" aria-label="Sensación ${i + 1} de 5" aria-pressed="${s.feeling === i + 1}">${emoji}</button>`).join("")}</div>
    </div>
    ${button(s.finished ? "Reabrir sesión" : "Finalizar sesión", "finish-session", s.finished ? "edit" : "check", s.finished ? "" : "primary", `data-id="${s.id}"`)}
  </div>`;
}
function setControl(session, exercise, exerciseIndex, setIndex, set, field) {
  const unit = set.unit === "lb" ? "lb" : "kg";
  const load = field === "kg";
  const value = load
    ? unit === "lb" ? Math.round(kgToLb(set.kg)) : Math.round(set.kg * 2) / 2
    : set[field];
  const emptyValue = value === "" || value == null;
  const label = load ? "Carga" : field === "reps" ? "Reps" : "RIR";
  const shown = emptyValue ? "—" : `${fmt(value, load && unit === "kg" && !Number.isInteger(value) ? 1 : 0)}${load ? ` ${unit}` : ""}`;
  return `<button class="set-picker-trigger" type="button" data-set-picker="${field}" data-session="${session.id}" data-ei="${exerciseIndex}" data-si="${setIndex}" aria-haspopup="dialog" aria-label="Seleccionar ${label.toLowerCase()}, serie ${setIndex + 1} de ${esc(exercise.name)}. Actual: ${emptyValue ? "sin registrar" : shown}">
    <span class="measure-label">${label}</span>
    <span class="set-picker-value">${shown}</span>
  </button>`;
}
const SET_PICKER_ROW_HEIGHT = 44;
let activeSetPicker = null;
function setPickerValues(picker) {
  if (picker.field === "kg") {
    const max = picker.unit === "lb" ? 2200 : 1000;
    const step = picker.unit === "lb" ? 1 : 0.5;
    return Array.from({ length: Math.round(max / step) + 1 }, (_, index) => index * step);
  }
  const max = picker.field === "reps" ? 200 : 10;
  return [null, ...Array.from({ length: max - (picker.field === "reps" ? 0 : -1) }, (_, index) => index + (picker.field === "reps" ? 1 : 0))];
}
function setPickerValue(picker) {
  if (picker.field === "kg") {
    return picker.unit === "lb" ? Math.round(kgToLb(picker.kg)) : Math.round(picker.kg * 2) / 2;
  }
  return picker.value;
}
function setPickerIndex(values, value) {
  if (value == null || value === "") return values[0] === null ? 0 : -1;
  const index = values.findIndex((item) => item !== null && Math.abs(item - Number(value)) < 0.001);
  return index < 0 ? 0 : index;
}
function showSetPickerValue(picker, value) {
  if (value == null) return "—";
  if (picker.field === "kg") {
    return fmt(value, picker.unit === "kg" && !Number.isInteger(value) ? 1 : 0);
  }
  return fmt(value);
}
function setPickerOptionMarkup(picker, values, centerIndex) {
  const start = Math.max(0, centerIndex - 3);
  const end = Math.min(values.length - 1, centerIndex + 3);
  return Array.from({ length: end - start + 1 }, (_, offset) => {
    const index = start + offset;
    return `<div class="picker-option ${index === centerIndex ? "selected" : ""}" data-picker-option data-index="${index}" style="top:${88 + index * SET_PICKER_ROW_HEIGHT}px">${showSetPickerValue(picker, values[index])}</div>`;
  }).join("");
}
function renderSetPickerWheel() {
  const picker = activeSetPicker;
  const content = $("#set-picker-content");
  if (!picker || !content) return;
  if (picker.settleTimer) clearTimeout(picker.settleTimer);
  const generation = picker.renderGeneration = (picker.renderGeneration || 0) + 1;
  const values = setPickerValues(picker);
  const current = setPickerValue(picker);
  const selectedIndex = Math.max(0, setPickerIndex(values, current));
  const label = picker.field === "kg" ? "carga" : picker.field === "reps" ? "repeticiones" : "RIR";
  const minimum = picker.field === "kg" ? 0 : picker.field === "reps" ? 1 : 0;
  const maximum = picker.field === "kg" ? picker.unit === "lb" ? 2200 : 1000 : picker.field === "reps" ? 200 : 10;
  const measure = picker.field === "kg" ? picker.unit === "lb" ? "libras" : "kilogramos" : picker.field === "reps" ? "repeticiones" : "RIR";
  const activeText = current == null ? "Sin registrar" : `${showSetPickerValue(picker, current)} ${measure}`;
  content.innerHTML = `${picker.field === "kg" ? `<div class="unit-switch picker-unit-switch" role="group" aria-label="Unidad de carga"><button type="button" data-picker-unit="kg" aria-pressed="${picker.unit === "kg"}">kg</button><button type="button" data-picker-unit="lb" aria-pressed="${picker.unit === "lb"}">lb</button></div>` : ""}
    <div class="picker-window">
      <div class="picker-highlight" aria-hidden="true"></div>
      <div class="picker-wheel" data-set-picker-wheel data-selected-index="${selectedIndex}" role="spinbutton" tabindex="0" aria-label="Elige ${label}" aria-valuemin="${minimum}" aria-valuemax="${maximum}" ${current == null ? "" : `aria-valuenow="${current}"`} aria-valuetext="${activeText}">
        <div class="picker-track" aria-hidden="true" style="height:${values.length * SET_PICKER_ROW_HEIGHT + 176}px">${setPickerOptionMarkup(picker, values, selectedIndex)}</div>
      </div>
    </div>
    <p class="picker-hint">Desliza para elegir · el valor central queda seleccionado</p>`;
  const wheel = $(`[data-set-picker-wheel]`, content);
  wheel.scrollTop = selectedIndex * SET_PICKER_ROW_HEIGHT;
  const syncSelection = () => {
    if (activeSetPicker !== picker || picker.renderGeneration !== generation) return;
    const nextIndex = Math.max(0, Math.min(values.length - 1, Math.round(wheel.scrollTop / SET_PICKER_ROW_HEIGHT)));
    const previousIndex = Number(wheel.dataset.selectedIndex);
    if (nextIndex === previousIndex) return;
    wheel.querySelector(".picker-track").innerHTML = setPickerOptionMarkup(picker, values, nextIndex);
    wheel.dataset.selectedIndex = String(nextIndex);
    const value = values[nextIndex];
    picker.dirtyValue = true;
    if (picker.field === "kg") picker.kg = picker.unit === "lb" ? lbToKg(value) : value;
    else picker.value = value;
    if (value == null) wheel.removeAttribute("aria-valuenow");
    else wheel.setAttribute("aria-valuenow", value);
    const measure = picker.field === "kg" ? picker.unit === "lb" ? "libras" : "kilogramos" : picker.field === "reps" ? "repeticiones" : "RIR";
    wheel.setAttribute("aria-valuetext", value == null ? "Sin registrar" : `${showSetPickerValue(picker, value)} ${measure}`);
  };
  const centerSelection = () => {
    syncSelection();
    wheel.scrollTop = Number(wheel.dataset.selectedIndex) * SET_PICKER_ROW_HEIGHT;
  };
  wheel.addEventListener("scroll", () => {
    syncSelection();
    clearTimeout(picker.settleTimer);
    picker.settleTimer = setTimeout(centerSelection, 120);
  }, { passive: true });
  wheel.addEventListener("scrollend", centerSelection);
  wheel.addEventListener("click", (event) => {
    const option = event.target.closest("[data-picker-option]");
    if (!option) return;
    wheel.scrollTo({ top: Number(option.dataset.index) * SET_PICKER_ROW_HEIGHT, behavior: "smooth" });
  });
  requestAnimationFrame(() => { wheel.scrollTop = selectedIndex * SET_PICKER_ROW_HEIGHT; });
}
function openSetPicker(sessionId, exerciseIndex, setIndex, field) {
  const session = state.sessions.find((item) => item.id === sessionId);
  const exercise = session?.exercises[exerciseIndex];
  const set = exercise?.sets[setIndex];
  if (!session || !exercise || !set) return;
  const load = field === "kg";
  const label = load ? "Carga" : field === "reps" ? "Repeticiones" : "RIR";
  activeSetPicker = {
    sessionId,
    exerciseIndex,
    setIndex,
    field,
    unit: set.unit === "lb" ? "lb" : "kg",
    kg: set.kg,
    value: set[field] === "" || set[field] == null ? null : Number(set[field]),
    originalKg: set.kg,
    dirtyValue: false,
  };
  openModal(`${label} · serie ${setIndex + 1}`, esc(exercise.name), `<div class="set-picker-modal"><div id="set-picker-content"></div><div class="modal-footer"><button class="btn" type="button" data-set-picker-cancel>Cancelar</button><button class="btn primary" type="button" data-set-picker-save>Listo</button></div></div>`);
  renderSetPickerWheel();
}
function commitSetPicker() {
  const picker = activeSetPicker;
  if (!picker) return;
  const set = state.sessions.find((session) => session.id === picker.sessionId)
    ?.exercises[picker.exerciseIndex]?.sets[picker.setIndex];
  if (!set) return closeModal();
  if (picker.field === "kg") {
    set.unit = picker.unit;
    // The wheel already normalizes its selection to kg, including lb input.
    set.kg = picker.dirtyValue ? picker.kg : picker.originalKg;
  } else {
    if (picker.field === "reps") {
      recordSetReps(state, picker.sessionId, picker.exerciseIndex, picker.setIndex, picker.value);
    } else set[picker.field] = picker.value == null ? "" : picker.value;
  }
  activeSetPicker = null;
  closeModal();
  save();
}
function lastPerformance(id, current) {
  const item = exerciseCatalog().find((exercise) => exercise.id === id);
  const suggestion = exerciseLoadSuggestion(state.sessions, id, current.date, item?.equipment || "");
  const unit = recentExerciseUnit(id, current.date);
  const value = unit === "lb" ? kgToLb(suggestion.kg) : suggestion.kg;
  const formatted = fmt(value, unit === "kg" && !Number.isInteger(value) ? 1 : 0);
  return suggestion.source === "history"
    ? `Media últimos 14 días: ${formatted} ${unit}`
    : `Carga inicial orientativa: ${formatted} ${unit}`;
}
function recentExerciseUnit(id, date) {
  const sessions = state.sessions.filter((session) => session.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date));
  for (const session of sessions) {
    const exercise = session.exercises.find((item) => item.exerciseId === id);
    const set = exercise?.sets.slice().reverse()
      .find((item) => item.done && ["kg", "lb"].includes(item.unit));
    if (set) return set.unit;
  }
  return "kg";
}
function muscleModelCard() {
  return `<article class="card muscle-model-card"><div class="section-heading"><div><h2>Modelo muscular</h2><p>Arrastra para girar · pellizca para acercar · <a href="./anatomy/ATTRIBUTION.md" target="_blank" rel="noopener">Créditos</a></p></div></div><div class="muscle-model" id="muscle-model"><p class="muscle-model-status" role="status">Cargando modelo…</p></div><div class="muscle-scale" aria-label="Escala semanal: azul 0 series, rojo 12 o más"><span>0 series</span><span class="muscle-scale-bar" aria-hidden="true"></span><span>12 o más</span></div></article>`;
}
function muscleVolumeCard() {
  const stats = currentTrainingStats();
  const max = Math.max(
    1,
    ...Object.values(stats.muscleBreakdown).map((m) => m.total),
  );
  const names = [
    ...new Set([...muscleNames, ...Object.keys(stats.muscleBreakdown)]),
  ];
  return `<article class="card muscle-volume"><div class="section-heading"><div><h2>Series por músculo</h2><p>${periodLabel()} · ${dateLabel(stats.start)} — ${dateLabel(stats.end)}</p></div>${icon("chart")}</div><div class="chart-legend"><span><i class="bullet"></i> Directas</span><span><i class="bullet" style="background:#bdd19f"></i> Indirectas</span></div><p class="muscle-detail-hint">Abre un grupo para ver el detalle de sus músculos.</p><table class="muscle-table"><caption class="sr-only">Series completadas por grupo en ${periodLabel().toLowerCase()}</caption><thead><tr><th>Grupo</th><th>Directas</th><th>Indirectas</th><th>Total</th></tr></thead><tbody>${names
    .map((m, index) => {
      const row = stats.muscleBreakdown[m] || {
        direct: 0,
        indirect: 0,
        total: 0,
        exercises: [],
      };
      const label = `${esc(m)}<div class="muscle-track" aria-hidden="true"><i style="width:${(row.direct / max) * 100}%"></i><i class="secondary" style="width:${(row.indirect / max) * 100}%"></i></div>`;
      const open = expandedMuscles.has(m);
      const detailId = `muscle-detail-${index}`;
      return `<tr class="${row.total ? "has-volume" : ""}" data-muscle="${esc(m)}"><td><button type="button" class="muscle-group-toggle" data-action="toggle-muscle" data-group="${esc(m)}" aria-label="Detalle de ${esc(m)}" aria-expanded="${open}" aria-controls="${detailId}">${label}</button></td><td data-count="direct">${row.direct}</td><td data-count="indirect">${row.indirect}</td><td data-count="total"><strong>${row.total}</strong></td></tr><tr class="muscle-detail-row" id="${detailId}" ${open ? "" : "hidden"}><td colspan="4">${muscleDetailMarkup(m, row)}</td></tr>`;
    })
    .join(
      "",
    )}</tbody></table><p class="source-note">${stats.sets} series realizadas. El total reúne participaciones directas e indirectas; no mide el mismo estímulo ni indica exceso de entrenamiento. Una serie cuenta una sola vez por grupo aunque trabaje varios de sus músculos.</p></article>`;
}
const expandedMuscles = new Set();
function muscleContributions(row) {
  return `<div class="muscle-contributions">${row.exercises.map((ex) => `<div><strong>${esc(ex.name)}</strong><span>${ex.direct ? `${ex.direct} directas` : ""}${ex.direct && ex.indirect ? " · " : ""}${ex.indirect ? `${ex.indirect} indirectas` : ""}</span></div>`).join("")}</div>`;
}
function muscleDetailMarkup(group, row) {
  const regions = Object.hasOwn(muscleRegions, group) ? muscleRegions[group] : [];
  const empty = { direct: 0, indirect: 0, total: 0, exercises: [] };
  const entries = regions.map(([id, name]) => [id, name, row.regions?.[id] || empty]);
  if (row.unspecified?.total) entries.push(["unspecified", "Sin especificar", row.unspecified]);
  return `<div class="muscle-detail-panel"><table class="muscle-region-table"><caption>Detalle de ${esc(group)}</caption><thead><tr><th>Músculo / porción</th><th>Directas</th><th>Indirectas</th></tr></thead><tbody>${entries.map(([id, name, counts]) => `<tr data-region="${id}" class="${counts.total ? "has-volume" : ""}"><td>${counts.total ? `<details><summary>${esc(name)}</summary>${muscleContributions(counts)}</details>` : esc(name)}</td><td data-count="direct">${counts.direct}</td><td data-count="indirect">${counts.indirect}</td></tr>`).join("")}</tbody></table>${row.unspecified?.total ? `<p class="muscle-detail-note">Hay series sin detalle muscular. Puedes asignarlo desde el botón de músculos del ejercicio en su sesión.</p>` : ""}<p class="muscle-detail-note">Una serie puede participar en varias filas. La asignación del catálogo es orientativa y puedes editarla.</p>${row.total ? `<details class="muscle-group-exercises"><summary>Ejercicios del grupo</summary>${muscleContributions(row)}</details>` : ""}</div>`;
}
function historyPage() {
  const sessions = state.sessions
    .filter((s) => s.date <= selectedDate)
    .sort((a, b) => b.date.localeCompare(a.date));
  return `<article class="card"><div class="section-heading"><div><h2>Tu historial de entrenamiento</h2><p>Hasta el ${dateLabel(selectedDate)} · ${sessions.length} sesiones</p></div></div>${sessions.length ? sessions.map((s) => `<div class="history-row"><div class="food-emoji">${s.finished ? "🏋️" : "⏳"}</div><div><h4>${esc(s.name)} <span class="tag ${s.finished ? "green" : "orange"}">${s.finished ? "Completada" : "En curso"}</span></h4><p>${dateLabel(s.date)} · ${completedSets(s).length} series · ${fmt(sessionVolume(s))} kg · Sensación ${s.feeling}/5</p></div><div style="margin-left:auto;display:flex;gap:7px">${iconButton("copy", "repeat-session", "Repetir esta sesión hoy", `data-id="${s.id}"`)}${iconButton("arrow", "open-session", "Ver sesión", `data-id="${s.id}"`)}${iconButton("trash", "delete-session", "Eliminar sesión", `data-id="${s.id}"`)}</div></div>`).join("") : empty("Cada sesión tendrá su lugar.", "Tus entrenamientos aparecerán aquí cuando crees el primero.", "new-session", "Crear sesión", "dumbbell")}</article>`;
}
function progressPage() {
  const w = weightStats(state.weights, selectedDate),
    weights = state.weights
      .filter((w) => w.date <= selectedDate)
      .sort((a, b) => a.date.localeCompare(b.date));
  return `${heading("El cambio se ve con perspectiva.", "Mira tus tendencias. Celebra la constancia.", button("Registrar peso", "weight", "plus"), "MI PROGRESO")}<div class="tabs" role="tablist" aria-label="Estadísticas">${[
    ["weight", "Peso corporal"],
    ["strength", "Fuerza y volumen"],
  ]
    .map(
      ([id, label]) =>
        `<button class="tab ${progressTab === id ? "active" : ""}" data-progress-tab="${id}" role="tab" aria-selected="${progressTab === id}">${label}</button>`,
    )
    .join("")}</div>${
    progressTab === "weight"
      ? `<div class="metrics-4">${[
          [
            w.latest === null ? "—" : fmt(w.latest, 1),
            "Peso más reciente",
            "kg",
          ],
          [
            w.average === null ? "—" : fmt(w.average, 1),
            "Media últimos 7 días",
            "kg",
          ],
          [
            w.change === null
              ? "—"
              : (w.change > 0 ? "+" : "") + fmt(w.change, 2),
            "Cambio entre medias",
            "kg · frente a 7 días anteriores",
          ],
          [fmt(state.goals.weight, 1), "Tu objetivo", "kg"],
        ]
          .map(
            ([value, label, unit]) =>
              `<article class="card metric"><h3>${label}</h3><strong class="big-number">${value}</strong><p>${unit}</p></article>`,
          )
          .join(
            "",
          )}</div><div class="grid-2"><article class="card progress-card"><div class="section-heading"><div><h2>Tu evolución corporal</h2><p>Últimos 30 registros · toca un punto para ver el detalle.</p></div></div><div class="pattern-chips" role="tablist" aria-label="Elegir gráfica corporal">${[["weight", "Peso y grasa"], ["composition", "Grasa y magra"], ["waist", "Cintura"]].map(([id, label]) => `<button type="button" role="tab" class="${bodyChart === id ? "active" : ""}" data-action="body-chart" data-value="${id}" aria-selected="${bodyChart === id}">${label}</button>`).join("")}</div>${bodyChart === "waist" ? waistPlot(weights.slice(-30)) : bodyChart === "composition" ? compositionPlot(weights.slice(-30)) : weightPlot(weights.slice(-30))}${compositionEstimate(weights)}</article><article class="card"><div class="section-heading"><div><h2>Registro de peso</h2><p>Un registro por día. Puedes editarlo.</p></div>${button("Añadir", "weight", "plus", "small")}</div><div class="weight-log">${
          weights.length
            ? weights
                .slice()
                .reverse()
                .map(
                  (w) =>
                    `<div class="history-row"><div><h4>${dateLabel(w.date, { day: "numeric", month: "long" })}</h4><p>${dateLabel(w.date, { weekday: "long", year: "numeric" })}</p></div><b>${fmt(w.kg, 1)} kg${w.bodyFat ? `<br><small>${fmt(navyBodyFat(w.bodyFat), 1)} % grasa estimada</small>` : ""}</b>${iconButton("edit", "weight", "Editar peso", `data-date="${w.date}"`)}${iconButton("trash", "delete-weight", "Eliminar registro de peso", `data-date="${w.date}"`)}</div>`,
                )
                .join("")
            : empty(
                "Empieza por tu punto de partida.",
                "Registra tu peso para ver cómo evoluciona.",
                "weight",
                "Registrar peso",
                "scale",
              )
        }</div></article></div>`
      : progressTab === "strength"
        ? `${periodControl()}${metrics()}${patternExplorer()}${
            progressPattern === "cardio"
              ? muscleVolumeCard()
              : `<div class="grid-2">${muscleVolumeCard()}${exerciseProgressCard()}</div>`
          }`
        : ""
  }`;
}
function bodyPlot(rows, series, aria) {
  const first = Date.parse(rows[0].date + "T12:00:00"), last = Date.parse(rows.at(-1).date + "T12:00:00");
  const x = (w) => 45 + ((Date.parse(w.date + "T12:00:00") - first) / (last - first)) * 425;
  const range = (values) => [Math.floor(Math.min(...values) * 2) / 2 - 0.5, Math.ceil(Math.max(...values) * 2) / 2 + 0.5];
  const scaled = series.filter((sr) => sr.rows.length).map((sr) => ({ ...sr, range: range(sr.rows.map(sr.value)) }));
  const y = (v, [lo, hi]) => 195 - ((v - lo) / (hi - lo)) * 170;
  const detail = (w) => [dateLabel(w.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }), ...scaled.filter((sr) => sr.rows.includes(w)).map((sr) => `${sr.label}: ${fmt(sr.value(w), 1)} ${sr.unit}`), ...(w.bodyFat && navyBodyFat(w.bodyFat) !== null ? [`Masa grasa: ${fmt((w.kg * navyBodyFat(w.bodyFat)) / 100, 1)} kg`, `Masa magra: ${fmt(w.kg * (1 - navyBodyFat(w.bodyFat) / 100), 1)} kg`] : [])];
  const uniq = (arr) => [...new Set(arr)];
  const lines = scaled.map((sr) => `<polyline points="${sr.rows.map((w) => `${x(w)},${y(sr.value(w), sr.range)}`).join(" ")}" fill="none" stroke="${sr.color}" stroke-width="2.5" stroke-linejoin="round"/>${sr.rows.map((w) => `<circle cx="${x(w)}" cy="${y(sr.value(w), sr.range)}" r="3.5" fill="${sr.color}"/><circle class="plot-hit" cx="${x(w)}" cy="${y(sr.value(w), sr.range)}" r="11" fill="transparent" tabindex="0" role="button" aria-label="${esc(detail(w).join(". "))}" data-plot-point="${esc(JSON.stringify(uniq(detail(w))))}" data-px="${x(w) / 520}" data-py="${y(sr.value(w), sr.range) / 220}"/>`).join("")}`).join("");
  const grid = [0, 1, 2, 3, 4].map((i) => `<line x1="45" y1="${25 + i * 42.5}" x2="470" y2="${25 + i * 42.5}" stroke="#e7ecdf" stroke-dasharray="4 4"/>${scaled.map((sr, k) => `<text x="${k ? 478 : 0}" y="${29 + i * 42.5}" fill="${sr.color}" font-size="10">${fmt(sr.range[1] - ((sr.range[1] - sr.range[0]) * i) / 4, 1)}</text>`).join("")}`).join("");
  return `<div class="plot-wrap"><svg class="weight-plot" viewBox="0 0 520 220" role="img" aria-label="${aria}">${grid}${lines}</svg><div class="plot-tip" hidden></div></div><div class="plot-labels"><span>${dateLabel(rows[0].date)}</span><span>${dateLabel(rows.at(-1).date)}</span></div>`;
}
function weightPlot(weights) {
  if (weights.length < 2) return empty("Tu tendencia necesita dos puntos.", "Registra tu peso en al menos dos días distintos.", "weight", "Registrar peso", "scale");
  const fat = weights.filter((w) => w.bodyFat && navyBodyFat(w.bodyFat) !== null);
  return `<div class="chart-legend"><span style="color:#65894c">● Peso · kg (izquierda)</span>${fat.length ? '<span style="color:#537a9b">● Grasa estimada · % (derecha)</span>' : "<span>Agrega medidas para ver la grasa estimada.</span>"}</div>${bodyPlot(weights, [
    { rows: weights, value: (w) => w.kg, color: "#65894c", unit: "kg", label: "Peso" },
    { rows: fat, value: (w) => navyBodyFat(w.bodyFat), color: "#537a9b", unit: "%", label: "Grasa estimada" },
  ], "Evolución de peso en kilogramos y grasa corporal estimada en porcentaje")}`;
}
function waistPlot(weights) {
  const rows = weights.filter((w) => w.bodyFat?.waist > 0);
  if (rows.length < 2) return empty("La cintura necesita dos medidas.", "Al registrar tu peso, activa las medidas corporales en al menos dos días.", "weight", "Registrar medidas", "scale");
  return `<div class="chart-legend"><span style="color:#b07a3c">● Cintura · cm</span></div>${bodyPlot(rows, [
    { rows, value: (w) => w.bodyFat.waist, color: "#b07a3c", unit: "cm", label: "Cintura" },
  ], "Evolución de la circunferencia de cintura en centímetros")}`;
}
function compositionPlot(weights) {
  const rows = weights.filter((w) => w.bodyFat && navyBodyFat(w.bodyFat) !== null);
  if (rows.length < 2) return empty("La composición necesita dos medidas.", "Al registrar tu peso, activa las medidas corporales en al menos dos días.", "weight", "Registrar medidas", "scale");
  const fatKg = (w) => (w.kg * navyBodyFat(w.bodyFat)) / 100;
  return `<div class="chart-legend"><span style="color:#c0613f">● Masa grasa · kg (izquierda)</span><span style="color:#537a9b">● Masa magra · kg (derecha)</span></div>${bodyPlot(rows, [
    { rows, value: fatKg, color: "#c0613f", unit: "kg", label: "Masa grasa" },
    { rows, value: (w) => w.kg - fatKg(w), color: "#537a9b", unit: "kg", label: "Masa magra" },
  ], "Evolución de masa grasa y masa magra estimadas en kilogramos")}`;
}
// Masa grasa = peso × % grasa (Navy); masa magra = el resto (músculo, agua, glucógeno, hueso).
function compositionEstimate(weights) {
  const rows = weights.filter((w) => w.bodyFat && navyBodyFat(w.bodyFat) !== null);
  if (rows.length < 2) return "";
  const a = rows[0], b = rows.at(-1);
  const fatA = (a.kg * navyBodyFat(a.bodyFat)) / 100, fatB = (b.kg * navyBodyFat(b.bodyFat)) / 100;
  const sign = (v, u) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmt(Math.abs(v), 1)} ${u}`;
  const cells = [
    ["Peso", sign(b.kg - a.kg, "kg")],
    ["Masa grasa", sign(fatB - fatA, "kg")],
    ["Masa magra", sign(b.kg - fatB - (a.kg - fatA), "kg")],
    ["Cintura", sign(b.bodyFat.waist - a.bodyFat.waist, "cm")],
  ];
  return `<div class="composition"><h3>Cambio estimado · ${dateLabel(a.date)} → ${dateLabel(b.date)}</h3><div class="composition-grid">${cells.map(([l, v]) => `<div><small>${l}</small><strong>${v}</strong></div>`).join("")}</div><p class="source-note">Aproximado: la fórmula Navy tiene un margen de ±3 %. La masa magra incluye músculo, agua y glucógeno.</p></div>`;
}
function exerciseProgressCard() {
  const list = exerciseCatalog().filter(
    (e) => exerciseMovement(e).group === progressPattern,
  );
  const current = list.some((e) => e.id === progressExercise)
    ? progressExercise
    : list[0]?.id;
  return `<article class="card"><div class="section-heading"><div><h2>Progreso por ejercicio</h2><p>Compara el 1RM estimado entre sesiones.</p></div></div><div class="field"><label for="progress-exercise">Ejercicio</label><select id="progress-exercise">${list
    .map(
      (e) =>
        `<option value="${e.id}" ${e.id === current ? "selected" : ""}>${esc(e.name)}</option>`,
    )
    .join("")}</select></div><div id="exercise-progress" class="spacer-top">${current ? exerciseProgress(current) : empty("Sin ejercicios de este patrón.", "Crea o elige otro patrón para ver su progreso por ejercicio.")}</div></article>`;
}
function exerciseVideoSummary(id) {
  const records = (state.videoAnalyses || []).filter((r) => r.exerciseId === id);
  if (!records.length) return "";
  const last = [...records].sort((a, b) => b.createdAt - a.createdAt)[0];
  const count = records.length;
  return `<div class="info-box"><strong>Último análisis por video</strong> (${dateLabel(last.date, { day: "numeric", month: "short" })} · ${count} ${count === 1 ? "análisis registrado" : "análisis registrados"}): ${last.summary.repCount} reps · ROM media ${fmt(last.summary.avgRomDeg)}° · ${fmt(last.summary.avgEccentricMs / 1000, 1)} s bajar / ${fmt(last.summary.avgConcentricMs / 1000, 1)} s subir${velLabel(last)}. Son medidas estimadas.</div>`;
}

function exerciseProgress(id) {
  const rows = state.sessions
    .filter((s) => s.finished && s.date <= selectedDate)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => {
      const sets = s.exercises
        .filter((e) => e.exerciseId === id)
        .flatMap((e) => e.sets.filter((t) => t.done));
      const best = bestEstimatedSet(sets);
      return { date: s.date, sets, best, e1: best?.estimate ?? null };
    })
    .filter((r) => r.sets.length);
  if (!rows.length) {
    const video = exerciseVideoSummary(id);
    if (video) return video + empty("Todavía no hay series para comparar.", "Completa una sesión con este ejercicio.");
    return empty(
      "Todavía no hay series para comparar.",
      "Completa una sesión con este ejercicio.",
    );
  }
  let running = null;
  for (const r of rows) {
    r.delta = r.e1 != null && running != null ? (r.e1 / running.previous - 1) * 100 : null;
    r.pr = r.e1 != null && running != null && r.e1 > running.best;
    if (r.e1 != null) running = { previous: r.e1, best: Math.max(r.e1, running?.best ?? r.e1) };
  }
  const recent = rows.filter(
    (r) => r.date > shiftDate(selectedDate, -56) && r.e1 != null,
  );
  const prior = rows.filter(
    (r) =>
      r.date > shiftDate(selectedDate, -112) &&
      r.date <= shiftDate(selectedDate, -56) &&
      r.e1 != null,
  );
  const best8 = recent.length ? Math.max(...recent.map((r) => r.e1)) : null;
  const prev8 = prior.length ? Math.max(...prior.map((r) => r.e1)) : null;
  const delta8 = best8 != null && prev8 ? ((best8 - prev8) / prev8) * 100 : null;
  const unit = recentExerciseUnit(id, selectedDate);
  return `${exerciseVideoSummary(id)}<p class="help-text">Mejor 1RM estimado en 8 semanas · <b>${best8 != null ? estimatedLoad(best8, unit) : "—"}</b> ${trendBadge(delta8)}</p><div class="weight-log">${rows
    .map((r) => {
      const series = r.best?.set;
      const source = series ? `${estimatedLoad(series.kg, unit)} × ${series.reps} reps · RIR ${Number.isFinite(series.rir) ? series.rir : "—"}` : "";
      const total = `${r.sets.length} ${r.sets.length === 1 ? "serie" : "series"} · ${fmt(sum(r.sets, (t) => t.kg * t.reps))} kg de volumen`;
      return `<div class="history-row"><div><h4>${dateLabel(r.date)}${r.pr ? ' <span class="tag green">PR</span>' : ""}</h4>${source ? `<p>${source}</p>` : ""}<p>${total}</p></div><div class="e1rm-cell"><b>${r.best ? estimatedLoad(r.e1, unit) : "Sin estimación"}</b>${trendBadge(r.delta)}</div></div>`;
    })
    .reverse()
    .join("")}</div><p class="source-note">El porcentaje compara cada sesión con la anterior que tenga estimación. Para el 1RM, RIR 0 usa todas las repeticiones registradas, RIR positivo suma las que te quedaban y RIR vacío descarta la última. Epley admite hasta 12 repeticiones después del ajuste.</p>`;
}
const PATTERN_CHIPS = [
  ["push", "Empuje"],
  ["pull", "Jale"],
  ["legs", "Pierna"],
  ["core", "Core"],
  ["cardio", "Cardio"],
];
function trendBadge(deltaPct) {
  const word = trendWord(deltaPct);
  if (word == null) return "";
  const cls = word === "subió" ? "up" : word === "bajó" ? "down" : "flat";
  const arrow = word === "subió" ? "▲" : word === "bajó" ? "▼" : "→";
  return `<span class="trend-badge ${cls}">${arrow} ${deltaPct > 0 ? "+" : ""}${fmt(deltaPct, 1)}%</span>`;
}
function patternCell(label, value, unit, deltaPct) {
  return `<div class="cell"><h3>${label}</h3><strong class="big-number">${value}</strong><span>${unit}</span>${trendBadge(deltaPct)}</div>`;
}
function patternChart(weeks, key, unit, reference) {
  const slots = weeks.map((w, i) => ({
    i,
    x: 45 + (i * 460) / 7,
    v: w[key],
    has: w.hasData,
  }));
  const values = slots.filter((s) => s.has).map((s) => s.v);
  if (!values.length)
    return '<p class="help-text">Sin registros en estas ocho semanas.</p>';
  const max = Math.ceil(Math.max(...values, reference || 0) / 10) * 10 || 10;
  const y = (v) => 195 - (v / max) * 170;
  const runs = [];
  let run = [];
  for (const s of slots) {
    if (s.has) run.push(s);
    else if (run.length) {
      runs.push(run);
      run = [];
    }
  }
  if (run.length) runs.push(run);
  const series = runs
    .map((r) =>
      `${r.length > 1 ? `<polygon points="${r[0].x},195 ${r.map((s) => `${s.x},${y(s.v)}`).join(" ")} ${r.at(-1).x},195" fill="#eff4e7"/>` : ""}<polyline points="${r.map((s) => `${s.x},${y(s.v)}`).join(" ")}" fill="none" stroke="#65894c" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${r
        .map(
          (s) =>
            `<circle cx="${s.x}" cy="${y(s.v)}" r="3.4" fill="#65894c"><title>${dateLabel(weeks[s.i].start, { day: "numeric", month: "short" })}: ${fmt(s.v, s.v % 1 ? 1 : 0)} ${unit}</title></circle>`,
        )
        .join("")}`,
    )
    .join("");
  const grid = [0, 1, 2, 3, 4]
    .map((i) => {
      const v = (max * (4 - i)) / 4;
      return `<line x1="45" y1="${25 + i * 42.5}" x2="505" y2="${25 + i * 42.5}" stroke="#e7ecdf" stroke-dasharray="4 4"/><text x="0" y="${29 + i * 42.5}" fill="#96a18b" font-size="10">${fmt(v, v % 1 ? 1 : 0)}</text>`;
    })
    .join("");
  const ref = reference
    ? `<line x1="45" x2="505" y1="${y(reference)}" y2="${y(reference)}" stroke="#8da5b8" stroke-width="1.6" stroke-dasharray="6 5"/><text x="394" y="${y(reference) - 6}" fill="#5f7c96" font-size="10">${reference} ${unit} · OMS</text>`
    : "";
  return `<svg class="pattern-plot" viewBox="0 0 520 220" role="img" aria-label="Semanal de ${unit} por patrón">${grid}${series}${ref}</svg><div class="plot-labels"><span>${dateLabel(weeks[0].start, { day: "numeric", month: "short" })}</span><span>${dateLabel(weeks.at(-1).end, { day: "numeric", month: "short" })}</span></div>`;
}
function patternExplorer() {
  const data = patternProgress(
    state.sessions,
    state.cardio || [],
    selectedDate,
    progressPattern,
  );
  const chips = `<div class="pattern-chips" role="group" aria-label="Elegir patrón de movimiento">${PATTERN_CHIPS.map(
    ([id, label]) =>
      `<button type="button" class="${progressPattern === id ? "active" : ""}" data-action="progress-pattern" data-value="${id}" aria-pressed="${progressPattern === id}">${label}</button>`,
  ).join("")}</div>`;
  const methodNote = `<p class="source-note">${
    progressPattern === "cardio"
      ? 'Referencia de la OMS (2020) para adultos: 150–300 min semanales de actividad moderada. Las kcal activas se estiman con el Compendio de Actividades Físicas 2024. Las semanas sin registros no cuentan como cero. <a href="https://www.who.int/publications/i/item/9789240015128" target="_blank" rel="noopener">Directrices de la OMS</a> · <a href="https://pacompendium.com/" target="_blank" rel="noopener">Compendio 2024</a>.'
      : 'Las series efectivas son las hechas con RIR ≤ 3. Para ese conteo, un RIR vacío cuenta como 0. Para el 1RM estimado, un RIR vacío descarta la última repetición. Epley admite hasta 12 repeticiones después del ajuste. Las semanas sin registros no cuentan como cero. <a href="https://pubmed.ncbi.nlm.nih.gov/28755134/" target="_blank" rel="noopener">Dosis semanal de series (Schoenfeld et al., 2017)</a> · <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC10933212/" target="_blank" rel="noopener">Repeticiones y %1RM (Nuzzo et al., 2023)</a>.'
  }</p>`;
  if (progressPattern === "cardio") {
    const perWeek = data.summary.minutes.last4 / 4;
    return `<section class="card pattern-explorer"><div class="section-heading"><div><h2>Explora por patrón</h2><p>Ocho semanas terminando en ${dateLabel(selectedDate)}</p></div>${icon("chart")}</div>${chips}<div class="pattern-metrics">${patternCell("Minutos por semana", fmt(perWeek, perWeek % 1 ? 1 : 0), "min activos", data.summary.minutes.deltaPct)}${patternCell("Kcal activas (4 sem)", fmt(data.summary.kcal.last4), "kcal", data.summary.kcal.deltaPct)}</div>${patternChart(data.weeks, "minutes", "min", 150)}${methodNote}</section>`;
  }
  const eff = data.summary.effectiveSets;
  const vol = data.summary.volume;
  const perWeek = eff.last4 / 4;
  const bestE = data.exercises
    .filter((e) => e.e1RM.best != null)
    .sort((a, b) => b.e1RM.best - a.e1RM.best)[0];
  const list = data.exercises.length
    ? `<h3 class="pattern-sub">Ejercicios del patrón</h3><div class="weight-log pattern-exercises">${data.exercises
        .map(
          (ex) =>
            `<div class="history-row"><div><h4>${esc(ex.name)}${ex.e1RM.isPR ? ' <span class="tag green">PR</span>' : ""}</h4><p>${ex.sessions} ${ex.sessions === 1 ? "sesión" : "sesiones"} · ${ex.sets} series · ${fmt(ex.volume)} kg</p></div><div class="e1rm-cell">${ex.e1RM.best != null ? `<b>${fmt(ex.e1RM.best, 1)} kg</b>${trendBadge(ex.e1RM.deltaPct)}` : "<b>—</b>"}</div></div>`,
        )
        .join("")}</div>${patternChart(data.weeks, "volume", "kg", 0)}`
    : empty(
        "Sin series de este patrón todavía.",
        "Registra una sesión con ejercicios de este patrón y aquí verás tu volumen, tus series efectivas y tu mejor e1RM.",
        "new-session",
        "Crear sesión",
        "dumbbell",
      );
  return `<section class="card pattern-explorer"><div class="section-heading"><div><h2>Explora por patrón</h2><p>Ocho semanas terminando en ${dateLabel(selectedDate)}</p></div>${icon("chart")}</div>${chips}<div class="pattern-metrics">${patternCell("Series efectivas / semana", fmt(perWeek, perWeek % 1 ? 1 : 0), "RIR ≤ 3", eff.deltaPct)}${patternCell("Volumen / semana", fmt(vol.last4 / 4), "kg", vol.deltaPct)}${patternCell("Sesiones (8 sem)", fmt(data.weeks.reduce((n, w) => n + w.sessions, 0)), "con este patrón", null)}${patternCell("Mejor e1RM", bestE ? fmt(bestE.e1RM.best, 1) : "—", bestE ? `kg · ${esc(bestE.name)}` : "kg", null)}</div>${list}${methodNote}</section>`;
}
function nutritionStats() {
  const dates = Array.from({ length: 7 }, (_, i) =>
      shiftDate(selectedDate, i - 6),
    ),
    tracked = dates.filter((d) => datedEntries(d).length),
    totals = tracked.map((d) => mealTotals(datedEntries(d))),
    avg = (key) =>
      totals.length ? sum(totals, (t) => t[key]) / totals.length : null;
  return `<div class="metrics-4">${[
    ["kcal", "Calorías medias", "kcal por día registrado"],
    ["protein", "Proteína media", "g por día registrado"],
    ["carbs", "Carbohidratos medios", "g por día registrado"],
    ["fat", "Grasas medias", "g por día registrado"],
  ]
    .map(
      ([key, label, unit]) =>
        `<article class="card metric"><h3>${label}</h3><strong class="big-number">${avg(key) === null ? "—" : fmt(avg(key))}</strong><p>${unit}</p></article>`,
    )
    .join(
      "",
    )}</div><article class="card chart-big"><div class="section-heading"><div><h2>Tu energía de esta semana</h2><p>Medias calculadas con ${tracked.length} días registrados de los últimos 7. Pueden incluir días incompletos.</p></div></div>${weekChart()}<p class="source-note">Objetivo diario configurado: ${fmt(state.goals.kcal)} kcal. La diferencia entre consumo y mantenimiento es una estimación basada en el mantenimiento que tú configuras; no mide el gasto real.</p></article>`;
}
function libraryPage() {
  return `${heading("Tus favoritos, siempre a mano.", `${foods.length} alimentos de base + los que tú crees. Menos buscar, más vivir.`, button("Crear alimento", "custom-food", "plus"), "BIBLIOTECA")}<div class="label-row"><div class="search">${icon("search")}<input id="library-search" placeholder="Buscar alimento, por ejemplo: arroz, pollo…" value="${esc(libraryQuery)}" aria-label="Buscar en la biblioteca"></div><span class="tag">Valores por 100 g</span></div><div class="filter-row" aria-label="Filtrar alimentos">${["Todos", "Favoritos", "Mis alimentos", "Proteínas", "Cereales", "Frutas", "Vegetales", "Lácteos", "Legumbres", "Grasas y semillas", "Otros"].map((f) => `<button class="filter ${f === foodFilter ? "active" : ""}" data-food-filter="${f}">${f === "Favoritos" ? "☆ " : ""}${f}</button>`).join("")}</div><div class="food-grid" id="food-grid">${foodTiles()}</div><p class="source-note">Base: <a href="https://www.ars.usda.gov/ARSUserFiles/80400525/Data/SR/SR28/dnload/sr28abbr.zip" target="_blank" rel="noopener">USDA National Nutrient Database, Standard Reference, Release 28 (2016)</a>. Los valores se extraen del archivo oficial; los nombres se presentan en español. No incluye búsqueda de marcas ni código de barras. Los alimentos personalizados usan los valores que tú introduzcas.</p>`;
}
function foodTiles() {
  const items = allFoods().filter(
    (f) =>
      (foodFilter === "Todos" ||
        (foodFilter === "Favoritos" && state.favorites.includes(f.id)) ||
        (foodFilter === "Mis alimentos" && f.id.startsWith("custom-")) ||
        f.category === foodFilter) &&
      normalize(f.name + " " + f.detail).includes(normalize(libraryQuery)),
  );
  return items.length
    ? items
        .map(
          (f) =>
            `<article class="card food-tile"><div class="food-tile-top"><div class="food-emoji">${esc(f.emoji || "🍽️")}</div><div><h3>${esc(f.name)}</h3><p>${esc(f.detail || "Personalizado")}</p></div>${iconButton("star", "favorite", state.favorites.includes(f.id) ? "Quitar favorito" : "Guardar favorito", `data-id="${esc(f.id)}" aria-pressed="${state.favorites.includes(f.id)}"`, `favorite ${state.favorites.includes(f.id) ? "active" : ""}`)}</div><div class="food-tile-bottom"><span>${fmt(f.kcal)} <small>kcal · P ${fmt(f.protein)} · C ${fmt(f.carbs)} · G ${fmt(f.fat)}</small></span>${iconButton("plus", "pick-direct", "Registrar alimento", `data-id="${esc(f.id)}"`)}</div>${f.id.startsWith("custom-") ? `<button class="text-btn" data-action="edit-custom" data-id="${esc(f.id)}">Editar valores ${icon("edit")}</button>` : `<small class="muted" style="font-size:8px">USDA SR28 · NDB ${f.sourceId}</small>`}</article>`,
        )
        .join("")
    : empty(
        "No encontramos ese alimento.",
        "Prueba otra búsqueda o crea uno personalizado.",
        "custom-food",
        "Crear alimento",
        "search",
      );
}
function goalsForm() {
  const g = state.goals;
  return `<form id="goals-form"><div class="form-grid"><div class="field"><label for="goal-name">¿Cómo te llamas?</label><input id="goal-name" name="name" value="${esc(g.name)}" maxlength="40" placeholder="Tu nombre"></div><div class="field"><label for="goal-mode">Mi objetivo es</label><select id="goal-mode" name="mode">${[["lose", "Perder peso"], ["maintain", "Mantener peso"], ["gain", "Ganar peso"]].map(([id, label]) => `<option value="${id}" ${g.mode === id ? "selected" : ""}>${label}</option>`).join("")}</select></div><div class="field"><label for="goal-weight">Peso objetivo · kg</label><input id="goal-weight" name="weight" type="number" min="1" max="500" step="any" required value="${g.weight}"></div><div class="field"><label for="goal-sessions">Entrenamientos por semana</label><input id="goal-sessions" name="sessions" type="number" min="1" max="14" step="1" required value="${g.sessions}"></div></div><div class="settings-actions"><button type="submit" class="btn primary">${icon("check")}Guardar objetivos</button></div></form>`;
}
function onboardingForm() {
  return `<form id="onboarding-form">
    <div class="info-box">Estos datos permiten personalizar tu diario y las estimaciones opcionales de cardio y medidas corporales.</div>
    <div class="form-grid">
      <div class="field"><label for="profile-age">Edad · años</label><input id="profile-age" name="age" type="number" inputmode="numeric" min="18" max="100" required placeholder="Ej. 28"></div>
      <div class="field"><label for="profile-sex">Sexo para la estimación corporal</label><select id="profile-sex" name="sex" required><option value="" disabled selected>Seleccionar</option><option value="female">Mujer</option><option value="male">Hombre</option></select></div>
      <div class="field"><label for="profile-height">Estatura · cm</label><input id="profile-height" name="height" type="number" inputmode="decimal" min="120" max="230" step="0.1" required placeholder="Ej. 170"></div>
      <div class="field"><label for="profile-weight">Peso actual · kg</label><input id="profile-weight" name="weight" type="number" inputmode="decimal" min="30" max="300" step="0.1" required placeholder="Ej. 70"></div>
      <input name="activity" type="hidden" value="moderate">
      <div class="field"><label for="profile-mode">Mi objetivo</label><select id="profile-mode" name="mode"><option value="lose">Perder peso</option><option value="maintain" selected>Mantener peso</option><option value="gain">Ganar peso</option></select></div>
      <div class="field"><label for="profile-goal-weight">Peso objetivo · kg (opcional)</label><input id="profile-goal-weight" name="goalWeight" type="number" inputmode="decimal" min="1" max="500" step="0.1" placeholder="Por defecto, tu peso actual"></div>
    </div>
    <div class="settings-actions"><button type="submit" class="btn primary">${icon("check")}Crear mi diario</button></div>
    <p class="help-text spacer-top">Tus registros comienzan vacíos. Las estimaciones de cardio no aplican durante embarazo o lactancia.</p>
  </form>`;
}
function initialGoals(profile) {
  return { ...defaults().goals, mode: profile.mode, weight: profile.goalWeight || profile.weight };
}
function goalBalance(g) {
  const delta = g.kcal - g.maintenance;
  return `<strong>${delta < 0 ? "Déficit" : delta > 0 ? "Superávit" : "Mantenimiento"}: ${fmt(Math.abs(delta))} kcal/día</strong>`;
}
function goalsPage() {
  return `${heading("Un plan que se adapta a ti.", "Define tus metas y ajústalas cuando lo necesites.", "", "MIS OBJETIVOS")}<article class="card settings-panel">${goalsForm()}</article><article class="card settings-panel spacer-top"><div class="section-heading"><div><h2>Tus datos, contigo</h2><p>Se guardan en este navegador. Exporta una copia para moverlos a otro dispositivo.</p></div>${icon("lock")}</div><div class="settings-actions">${button("Exportar copia", "export", "download", "")}${button("Importar copia", "import", "upload", "")}${!state.demo ? button("Explorar demo", "load-demo", "spark", "") : ""}</div><p class="source-note">La copia incluye tus objetivos y todos los registros. Importar sustituye los datos actuales después de mostrarte el resumen.</p><input id="import-file" type="file" accept="application/json,.json" class="hide"></article><article class="card settings-panel spacer-top"><div class="section-heading"><div><h2>Consulta tus datos con una IA</h2><p>Un texto con tus registros y un preset de instrucciones, listo para pegar en ChatGPT, Claude o Gemini.</p></div>${icon("spark")}</div><div class="settings-actions">${button("Generar texto para una IA", "llm-export", "spark", "")}</div><p class="source-note">Los datos salen del dispositivo solo al pegarlos en el chat que elijas. No se envía nada automáticamente.</p></article>`;
}
function bindPage() {
  const modelContainer = $("#muscle-model");
  if (modelContainer) {
    import("./muscle-viewer.js").then(({ showMuscleModel }) => {
      if (modelContainer.isConnected) showMuscleModel(modelContainer, trainingStats(state.sessions, selectedDate, "week").muscleBreakdown);
    }).catch(() => {
      if (modelContainer.isConnected) modelContainer.textContent = "No se pudo cargar el visor muscular.";
    });
  }

  $("#selected-date")?.addEventListener("change", (e) => {
    if (!e.target.value || e.target.value > today()) return;
    selectedDate = e.target.value;
    currentSessionId = null;
    render();
  });
  $("#library-search")?.addEventListener("input", (e) => {
    libraryQuery = e.target.value;
    $("#food-grid").innerHTML = foodTiles();
  });
  $("#progress-exercise")?.addEventListener(
    "change",
    (e) => {
      progressExercise = e.target.value;
      $("#exercise-progress").innerHTML = exerciseProgress(e.target.value);
    },
  );
  $("#session-notes")?.addEventListener("input", (e) => {
    const s = state.sessions.find((s) => s.id === e.target.dataset.session);
    s.notes = e.target.value;
    persist();
  });
  bindGoals();
  $("#import-file")?.addEventListener("change", importFile);
}
function bindGoals() {
  const form = $("#goals-form");
  if (!form) return;
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form));
    state.goals = { ...state.goals, name: data.name.trim(), mode: data.mode, weight: Number(data.weight), sessions: Number(data.sessions) };
    save("Objetivos guardados.");
  });
}
function bindOnboarding() {
  const form = $("#onboarding-form");
  if (!form) return;
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form));
    const profile = {
      age: Number(data.age),
      height: Number(data.height),
      weight: Number(data.weight),
      goalWeight: data.goalWeight
        ? Number(data.goalWeight)
        : Number(data.weight),
      sex: data.sex,
      activity: data.activity,
      mode: data.mode,
    };
    if (state.demo) state = defaults();
    state.demo = false;
    state.profile = profile;
    state.onboardingComplete = true;
    const previousName = state.goals.name;
    state.goals = initialGoals(profile);
    state.goals.name = previousName;
    view = "home";
    selectedDate = today();
    currentSessionId = null;
    onboardingActive = false;
    closeModal();
    save("Tu diario está listo. Empieza con tu primer registro.");
  });
}
function openModal(title, subtitle, body, { dismissible = true } = {}) {
  modalCleanup();
  modalCleanup = () => {};
  const modal = $("#modal");
  modal.innerHTML = `<div class="modal-header"><div><h2 id="modal-title">${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ""}</div>${dismissible ? iconButton("x", "close", "Cerrar ventana") : ""}</div>${body}`;
  if (!modal.open) modal.showModal();
  return modal;
}
function closeModal() {
  modalCleanup();
  modalCleanup = () => {};
  if (activeSetPicker?.settleTimer) clearTimeout(activeSetPicker.settleTimer);
  activeSetPicker = null;
  $("#modal").close();
  $("#modal").innerHTML = "";
}
function showFoodPicker(meal = "Desayuno") {
  openModal(
    "¿Qué comiste?",
    "Busca un alimento y elige cuánto. Así de simple.",
    `<div class="search">${icon("search")}<input id="food-search" placeholder="Buscar arroz, huevo, pollo…" aria-label="Buscar alimento" autofocus></div><div class="filter-row"><button class="filter active" data-picker-filter="all">Todos</button><button class="filter" data-picker-filter="favorites">☆ Favoritos</button><button class="filter" data-picker-filter="recent">Recientes</button></div><div id="picker-list" class="modal-food-list"></div><div class="modal-footer">${button("Crear alimento", "custom-food", "plus", "small", `data-meal="${meal}"`)}</div>`,
  );
  let filter = "all";
  function draw() {
    const query = normalize($("#food-search").value);
    let list = allFoods();
    if (filter === "favorites")
      list = list.filter((f) => state.favorites.includes(f.id));
    if (filter === "recent") {
      const ids = [
        ...new Set(
          state.entries
            .slice()
            .reverse()
            .map((e) => e.food.id),
        ),
      ].slice(0, 15);
      list = ids
        .map(
          (id) =>
            allFoods().find((f) => f.id === id) ||
            state.entries.find((e) => e.food.id === id)?.food,
        )
        .filter(Boolean);
    }
    list = list.filter((f) =>
      normalize(f.name + " " + f.detail).includes(query),
    );
    $("#picker-list").innerHTML = list.length
      ? list
          .map(
            (f) =>
              `<button class="food-pick" data-action="select-food" data-id="${esc(f.id)}" data-meal="${meal}"><span class="food-emoji">${esc(f.emoji || "🍽️")}</span><div><h3>${esc(f.name)}</h3><p>${esc(f.detail || "Personalizado")} · 100 g</p></div><strong>${fmt(f.kcal)} <small>kcal</small></strong>${icon("chevron")}</button>`,
          )
          .join("")
      : empty(
          "Sin resultados.",
          "Prueba otro nombre o crea tu propio alimento.",
        );
  }
  $("#food-search").addEventListener("input", draw);
  document.querySelectorAll("[data-picker-filter]").forEach((b) =>
    b.addEventListener("click", () => {
      filter = b.dataset.pickerFilter;
      document
        .querySelectorAll("[data-picker-filter]")
        .forEach((c) => c.classList.toggle("active", c === b));
      draw();
    }),
  );
  draw();
}
function portionModal(food, meal = "Desayuno", entry = null) {
  openModal(
    esc(food.name),
    `${esc(food.detail || "Personalizado")} · ${esc(food.source || "Valores personalizados")} · por 100 g`,
    `<form id="portion-form"><div class="form-grid"><div class="field"><label for="food-grams">Cantidad en gramos</label><input id="food-grams" name="grams" type="number" min="0.1" max="10000" step="0.1" value="${entry?.grams || food.portion || 100}" required autofocus></div><div class="field"><label for="food-meal">Comida</label><select id="food-meal" name="meal">${meals.map((m) => `<option ${m === meal ? "selected" : ""}>${m}</option>`).join("")}</select></div></div><div class="portion-pills"><button type="button" data-grams="100">100 g</button><button type="button" data-grams="${food.portion || 100}">${esc(food.portionLabel || "Porción")} (${fmt(food.portion || 100)} g)</button><button type="button" data-grams="${(food.portion || 100) * 2}">2 porciones</button></div><div id="portion-preview" class="portion-preview"></div><p class="source-note">${food.sourceId ? `USDA SR28 · NDB ${food.sourceId}. ` : ""}La medida doméstica es orientativa. Ajusta el peso real en gramos.</p><div class="modal-footer"><button type="button" class="btn" data-action="${entry ? "close" : "add-food"}" data-meal="${meal}">${entry ? "Cancelar" : "Volver"}</button><button class="btn primary" type="submit">${icon("check")}${entry ? "Guardar cambios" : "Añadir a mi diario"}</button></div></form>`,
  );
  const preview = () => {
    const grams = +$("#food-grams").value;
    $("#portion-preview").innerHTML = [
      ["kcal", "kcal"],
      ["protein", "Proteínas · g"],
      ["carbs", "Carbos · g"],
      ["fat", "Grasas · g"],
    ]
      .map(
        ([key, label]) =>
          `<div><strong>${fmt((food[key] * grams) / 100, key === "kcal" ? 0 : 1)}</strong><small>${label}</small></div>`,
      )
      .join("");
  };
  $("#food-grams").addEventListener("input", preview);
  document.querySelectorAll("[data-grams]").forEach((b) =>
    b.addEventListener("click", () => {
      $("#food-grams").value = b.dataset.grams;
      preview();
    }),
  );
  preview();
  $("#portion-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    if (entry) {
      entry.grams = +d.get("grams");
      entry.meal = d.get("meal");
    } else
      state.entries.push({
        id: uid(),
        date: selectedDate,
        meal: d.get("meal"),
        grams: +d.get("grams"),
        food: structuredClone(food),
      });
    closeModal();
    save(
      entry
        ? "Porción actualizada."
        : `${food.name} añadido a ${d.get("meal").toLowerCase()}.`,
    );
  });
}
function customFoodModal(food = null, meal = "Desayuno") {
  openModal(
    food ? "Editar alimento" : "Tu alimento, a tu manera.",
    "Copia los valores de la etiqueta nutricional.",
    `<form id="custom-form"><div class="form-grid"><div class="field wide"><label for="custom-name">Nombre del alimento</label><input id="custom-name" name="name" required maxlength="100" value="${esc(food?.name || "")}" placeholder="Ej. Mi yogur de vainilla"></div><div class="field wide"><label for="custom-base">La etiqueta indica valores por…</label><input id="custom-base" name="base" type="number" min="0.1" max="10000" step="0.1" value="100" required><small>Gramos de la porción descrita en la etiqueta. Convertimos los valores a 100 g.</small></div>${[
      ["kcal", "Calorías · kcal"],
      ["protein", "Proteínas · g"],
      ["carbs", "Carbohidratos · g"],
      ["fat", "Grasas · g"],
    ]
      .map(
        ([key, label]) =>
          `<div class="field"><label for="custom-${key}">${label}</label><input id="custom-${key}" name="${key}" type="number" min="0" max="10000" step="0.01" required value="${food?.[key] ?? ""}"></div>`,
      )
      .join(
        "",
      )}</div><div class="modal-footer"><button class="btn" type="button" data-action="close">Cancelar</button><button class="btn primary" type="submit">${food ? "Guardar alimento" : "Crear y registrar"}</button></div></form>`,
  );
  $("#custom-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target)),
      factor = 100 / +d.base;
    const f = {
      id: food?.id || "custom-" + uid(),
      name: d.name.trim(),
      detail: "Personalizado · valores de etiqueta",
      category: "Mis alimentos",
      emoji: "🍽️",
      portion: +d.base,
      portionLabel: "Porción",
      source: "Etiqueta introducida por ti",
      ...Object.fromEntries(
        ["kcal", "protein", "carbs", "fat"].map((k) => [
          k,
          +(+d[k] * factor).toFixed(3),
        ]),
      ),
    };
    if (
      !f.name ||
      f.kcal > 1000 ||
      ["protein", "carbs", "fat"].some((k) => f[k] > 100)
    ) {
      toast("Revisa los gramos de la porción y los valores de la etiqueta.");
      return;
    }
    if (food)
      state.customFoods[state.customFoods.findIndex((x) => x.id === food.id)] =
        f;
    else state.customFoods.push(f);
    save("Alimento guardado en tu biblioteca.");
    if (food) closeModal();
    else portionModal(f, meal);
  });
}
function weightModal(date = selectedDate) {
  const prior = state.weights.find((w) => w.date === date), bf = prior?.bodyFat;
  const profile = state.profile || {};
  const initialUnit = state.weightUnit === "lb" ? "lb" : "kg";
  const initialWeight = prior ? (initialUnit === "lb" ? Math.round(kgToLb(prior.kg) * 100) / 100 : prior.kg) : "";
  openModal(prior ? "Actualizar peso" : "Un nuevo punto en tu camino.", "Las tendencias cuentan más que un solo día.",
    `<form id="weight-form"><div class="form-grid"><div class="field wide"><label for="weight-date">Fecha</label><input id="weight-date" name="date" type="date" max="${today()}" required value="${date}"></div><div class="field"><label for="weight-value">Peso</label><input id="weight-value" name="weight" type="number" inputmode="decimal" min="1" max="500" step="any" required value="${initialWeight}" autofocus></div><div class="field"><label for="weight-unit">Unidad · kg o lb</label><select id="weight-unit"><option value="kg" ${initialUnit === "kg" ? "selected" : ""}>kg</option><option value="lb" ${initialUnit === "lb" ? "selected" : ""}>lb</option></select></div></div><p class="source-note">Un registro por día; si ya existe, se actualiza.</p><p><label><input type="checkbox" id="fat-enabled" ${bf ? "checked" : ""}> Estimar grasa corporal con cinta métrica</label></p><div id="fat-fields" ${bf ? "" : "hidden"}><div class="form-grid"><div class="field"><label for="fat-sex">Ecuación</label><select id="fat-sex"><option value="male" ${(bf?.sex || profile.sex) === "male" ? "selected" : ""}>Hombre</option><option value="female" ${(bf?.sex || profile.sex) === "female" ? "selected" : ""}>Mujer</option></select></div><div class="field"><label for="fat-height">Estatura · cm</label><input id="fat-height" type="number" inputmode="decimal" min="120" max="230" step="any" value="${bf?.height ?? profile.height ?? ""}"></div><div class="field"><label for="fat-neck">Cuello · cm</label><input id="fat-neck" type="number" inputmode="decimal" min="1" max="300" step="any" value="${bf?.neck ?? ""}"></div><div class="field"><label for="fat-waist">Cintura · cm</label><input id="fat-waist" type="number" inputmode="decimal" min="1" max="300" step="any" value="${bf?.waist ?? ""}"></div><div class="field" id="fat-hip-field"><label for="fat-hip">Cadera · cm</label><input id="fat-hip" type="number" inputmode="decimal" min="1" max="300" step="any" value="${bf?.hip ?? ""}"></div></div><p class="help-text">Mide el cuello debajo de la nuez. Para hombre, mide el abdomen a la altura del ombligo; para mujer, la cintura más estrecha y la cadera en su parte más ancha. Mantén la cinta horizontal y sin apretar.</p><p class="source-note">Método Navy: estimación orientativa, sensible a cómo tomas las medidas; no es una medición clínica. <a href="https://www.mynavyhr.navy.mil/Portals/55/Support/Culture%20Resilience/Physical/Guide%204%20-%20Body%20Composition%20Assessment.pdf?ver=E7NbYxxBqU4PkbWxQqnglQ%3D%3D" target="_blank" rel="noopener">Guía de medición Navy</a>.</p><p id="fat-preview" aria-live="polite"></p></div><div class="modal-footer"><button type="button" class="btn" data-action="close">Cancelar</button><button type="submit" class="btn primary">${icon("check")}Guardar registro</button></div></form>`);
  const enabled = $("#fat-enabled"), fields = $("#fat-fields"), sex = $("#fat-sex"), hip = $("#fat-hip"), unit = $("#weight-unit"), value = $("#weight-value");
  let previousUnit = initialUnit, weightEdited = false;
  const updateWeightLimits = () => { value.min = unit.value === "kg" ? 1 : Math.floor(kgToLb(1) * 100) / 100; value.max = unit.value === "kg" ? 500 : Math.ceil(kgToLb(500) * 100) / 100; };
  updateWeightLimits();
  value.addEventListener("input", () => { weightEdited = true; });
  unit.addEventListener("change", () => {
    if (value.value) value.value = String(Math.round((previousUnit === "kg" ? kgToLb(+value.value) : lbToKg(+value.value)) * 100) / 100);
    previousUnit = unit.value;
    state.weightUnit = unit.value;
    updateWeightLimits();
    persist();
  });
  const measurement = () => ({ sex: sex.value, height: +$("#fat-height").value, neck: +$("#fat-neck").value, waist: +$("#fat-waist").value, ...(sex.value === "female" ? { hip: +hip.value } : {}) });
  const update = () => { fields.hidden = !enabled.checked; $("#fat-hip-field").hidden = sex.value !== "female"; for (const id of ["fat-height", "fat-neck", "fat-waist"]) $("#" + id).required = enabled.checked; hip.required = enabled.checked && sex.value === "female"; const result = navyBodyFat(measurement()); $("#fat-preview").textContent = enabled.checked && result !== null ? `Grasa corporal estimada: ${fmt(result, 1)} %` : ""; };
  enabled.addEventListener("change", update); fields.addEventListener("input", update); fields.addEventListener("change", update); update();
  $("#weight-form").addEventListener("submit", (e) => {
    e.preventDefault(); const d = new FormData(e.target), day = d.get("date"), kg = prior && day === date && !weightEdited ? prior.kg : unit.value === "lb" ? lbToKg(+d.get("weight")) : +d.get("weight");
    if (kg < 1 || kg > 500) { value.setCustomValidity("Introduce un peso válido."); value.reportValidity(); value.setCustomValidity(""); return; }
    const bodyFat = enabled.checked ? measurement() : undefined;
    if (bodyFat && navyBodyFat(bodyFat) === null) { $("#fat-preview").textContent = "Revisa las medidas: no permiten calcular un porcentaje válido."; return; }
    const existing = state.weights.find((w) => w.date === day), record = { date: day, kg, ...(bodyFat ? { bodyFat } : {}) };
    if (existing) { existing.kg = kg; if (bodyFat) existing.bodyFat = bodyFat; else delete existing.bodyFat; } else state.weights.push(record);
    closeModal(); save("Registro guardado.");
  });
}
function newSessionModal() {
  openModal(
    "Tu próxima sesión.",
    "Elige una base o empieza con tus propios ejercicios.",
    `<div class="field"><label for="session-name">Nombre de la sesión</label><input id="session-name" maxlength="100" value="Mi entrenamiento" placeholder="Ej. Torso A"></div><div class="spacer-top">${routineCatalog()
      .map(
        (r, i) =>
          `<div class="routine-card"><h3>${esc(r.name)}</h3><p>${esc(r.note || "Mi rutina")} · ${routineExercises(r).length} ejercicios</p>${button("Empezar esta rutina", "use-routine", "arrow", "small", `data-index="${i}"`)}</div>`,
      )
      .join(
        "",
      )}</div><div class="modal-footer">${button("Crear sesión libre", "blank-session", "plus", "primary")}${button("Crear rutina", "create-routine", "book", "")}</div>`,
  );
}
function startSession(routine = null) {
  const name =
    $("#session-name")?.value.trim() || routine?.name || "Mi entrenamiento";
  const session = {
    id: uid(),
    date: selectedDate,
    name: routine?.name || name,
    finished: false,
    feeling: 3,
    notes: "",
    exercises: routine ? routineExercises(routine) : [],
  };
  state.sessions.push(session);
  currentSessionId = session.id;
  view = "training";
  tab = "session";
  closeModal();
  save("Sesión creada. Tú marcas el ritmo.");
  if (routine)
    $(".workout-header")?.scrollIntoView({
      block: "start",
      behavior: "instant",
    });
  if (!routine) exerciseModal(session.id);
}
function makeExercise(ex, date = selectedDate) {
  const roles = exerciseMuscles(ex);
  const load = exerciseLoadSuggestion(state.sessions, ex.id, date, ex.equipment);
  const unit = recentExerciseUnit(ex.id, date);
  return {
    exerciseId: ex.id,
    equipment: ex.equipment || "Personalizado",
    movement: exerciseMovement(ex).group,
    name: ex.name,
    muscle: ex.muscle,
    primaryMuscles: roles.primary,
    secondaryMuscles: roles.secondary,
    muscleRegions: exerciseRegions(ex),
    note: "",
    feeling: 0,
    sets: Array.from({ length: 3 }, () => ({
      kg: load.kg,
      unit,
      reps: "",
      rir: "",
      done: false,
    })),
  };
}
const routineCatalog = () =>
  [...(state.routines || [])].reverse().concat(routines);
function routineExercises(r) {
  if (r.ids)
    return r.ids.map((id) => makeExercise(exercises.find((e) => e.id === id)));
  return routinePlan(r.exercises);
}
function routinesPage() {
  return `<div class="section-heading"><div><h2>Tus rutinas</h2><p>Elige ejercicios por patrón de movimiento y guarda tu propia combinación.</p></div>${button("Crear rutina", "create-routine", "plus")}</div><div class="grid-2">${routineCatalog()
    .map(
      (r, i) =>
        `<article class="card" data-routine-card="${esc(r.id || "template-" + i)}"><div class="card-title"><h2>${esc(r.name)}</h2><span class="tag">${r.id ? "Mi rutina" : "Plantilla"}</span></div><p class="help-text">${esc(r.note || "Lista para tu próxima sesión.")}</p><div class="spacer-top">${routineExercises(
          r,
        )
          .map(
            (ex) =>
              `<div class="history-row">${exerciseSvg(ex)}<div><h4>${esc(ex.name)}</h4><p>${esc(exerciseMovement(ex).label)} · ${ex.sets.length} series</p></div></div>`,
          )
          .join(
            "",
          )}</div><div class="routine-actions">${button("Usar rutina", "use-routine", "plus", "primary", `data-index="${i}"`)}${button(r.id ? "Editar" : "Personalizar", "edit-routine", "edit", "", `data-index="${i}"`)}${r.id ? button("Eliminar", "delete-routine", "trash", "", `data-id="${r.id}" aria-label="Eliminar ${esc(r.name)}"`) : ""}</div></article>`,
    )
    .join("")}</div>`;
}
function exerciseBrowserMarkup() {
  return `<div class="exercise-browser"><div class="search">${icon("search")}<input id="exercise-search" placeholder="Buscar ejercicio, músculo o equipo…" aria-label="Buscar ejercicio"></div><div class="movement-filters" role="group" aria-label="Patrón de movimiento">${[{ id: "all", name: "Todos" }, ...movementGroups].map((g) => `<button class="filter ${g.id === "all" ? "active" : ""}" type="button" data-movement-filter="${g.id}" aria-pressed="${g.id === "all"}">${g.name}</button>`).join("")}</div><div id="exercise-list" class="modal-food-list exercise-browser-list"></div></div>`;
}
function bindExerciseBrowser(onSelect, selectedIds = () => []) {
  let group = "all";
  const draw = () => {
    const q = normalize($("#exercise-search").value).trim();
    const selected = selectedIds();
    const found = exerciseCatalog().filter((ex) => {
      const move = exerciseMovement(ex),
        roles = exerciseMuscles(ex);
      const label = movementGroups.find((g) => g.id === move.group).name;
      const text = normalize(
        [
          ex.name,
          ex.equipment,
          label,
          move.label,
          ...roles.primary,
          ...roles.secondary,
        ].join(" "),
      );
      return (
        (group === "all" || move.group === group) &&
        q
          .split(/\s+/)
          .every(
            (term) =>
              text.includes(term) || text.replaceAll(" ", "").includes(term),
          )
      );
    });
    $("#exercise-list").innerHTML =
      movementGroups
        .map((g) => {
          const items = found.filter(
            (ex) => exerciseMovement(ex).group === g.id,
          );
          if (!items.length) return "";
          return `<section class="movement-section"><h3 class="movement-heading">${g.name}<span>${items.length} ejercicios · ${g.detail}</span></h3>${items
            .map((ex) => {
              const roles = exerciseMuscles(ex),
                chosen = selected.includes(ex.id);
              return `<div class="exercise-picker">${exerciseSvg(ex)}<div class="exercise-picker-copy"><h3>${esc(ex.name)}</h3><p>${esc(exerciseMovement(ex).label)} · ${esc(ex.equipment)}</p><small>${esc(roles.primary.join(" + "))}${roles.secondary.length ? " · Indirectas: " + esc(roles.secondary.join(", ")) : ""}</small></div><button type="button" class="icon-btn" data-pick-exercise="${esc(ex.id)}" aria-label="${chosen ? "Ya añadido: " : "Añadir "}${esc(ex.name)}" ${chosen ? "disabled" : ""}>${icon(chosen ? "check" : "plus")}</button></div>`;
            })
            .join("")}</section>`;
        })
        .join("") ||
      empty(
        "No encontramos ese ejercicio.",
        "Prueba otro patrón, músculo o nombre.",
      );
  };
  $("#exercise-search").addEventListener("input", draw);
  document.querySelectorAll("[data-movement-filter]").forEach((b) =>
    b.addEventListener("click", () => {
      group = b.dataset.movementFilter;
      document.querySelectorAll("[data-movement-filter]").forEach((tab) => {
        tab.classList.toggle("active", tab === b);
        tab.setAttribute("aria-pressed", String(tab === b));
      });
      draw();
    }),
  );
  $("#exercise-list").addEventListener("click", (event) => {
    const target = event.target.closest("[data-pick-exercise]");
    if (!target || target.disabled) return;
    const ex = exerciseCatalog().find(
      (ex) => ex.id === target.dataset.pickExercise,
    );
    if (ex) onSelect(ex);
  });
  draw();
  return draw;
}
function exerciseModal(sessionId) {
  openModal(
    "Añade tu próximo ejercicio.",
    "Explora por patrón de movimiento o busca en la biblioteca.",
    `${exerciseBrowserMarkup()}<div class="modal-footer">${button("Crear ejercicio", "custom-exercise", "plus", "small", `data-id="${sessionId}"`)}</div>`,
  );
  bindExerciseBrowser((ex) => {
    const session = state.sessions.find((s) => s.id === sessionId);
    if (session.exercises.length >= 100)
      return toast("Esta sesión ya tiene 100 ejercicios.");
    session.exercises.push(makeExercise(ex, session.date));
    closeModal();
    save("Ejercicio añadido a tu sesión.");
  });
}
function routineModal(routine = null, session = null) {
  const draft = session
    ? routineExercises({ exercises: session.exercises })
    : routine
      ? routineExercises(routine)
      : [];
  openModal(
    routine?.id ? "Editar rutina" : "Crear tu rutina",
    "Combina patrones y ordena los ejercicios a tu manera.",
    `<div class="routine-builder"><div class="field"><label for="routine-name">Nombre de la rutina</label><input id="routine-name" maxlength="100" required placeholder="Ej. Empuje A" value="${esc(routine?.name || session?.name || "")}"></div><div class="tabs routine-builder-tabs" role="tablist" aria-label="Editor de rutina"><button type="button" class="tab ${draft.length ? "" : "active"}" role="tab" aria-selected="${!draft.length}" data-routine-panel="browse">Explorar ejercicios</button><button type="button" class="tab ${draft.length ? "active" : ""}" role="tab" aria-selected="${!!draft.length}" data-routine-panel="selection" id="routine-selection-tab">Mi selección (${draft.length})</button></div><div class="routine-builder-panel" data-routine-pane="browse" ${draft.length ? "hidden" : ""}>${exerciseBrowserMarkup()}</div><div class="routine-builder-panel" data-routine-pane="selection" ${draft.length ? "" : "hidden"}><div id="routine-draft" class="routine-draft"></div><p class="help-text">Ajusta el orden y las series; los objetivos de reps y RIR son opcionales. En la sesión podrás editar cada serie.</p></div><p id="routine-message" class="routine-message" role="status" aria-live="polite" hidden></p><div class="modal-footer"><button type="button" class="btn" data-action="close">Cancelar</button><button type="button" class="btn primary" id="save-routine">${icon("check")}Guardar rutina</button></div></div>`,
  );
  document.querySelectorAll("[data-routine-panel]").forEach((button) =>
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-routine-panel]").forEach((tab) => {
        tab.classList.toggle("active", tab === button);
        tab.setAttribute("aria-selected", String(tab === button));
      });
      document
        .querySelectorAll("[data-routine-pane]")
        .forEach(
          (pane) =>
            (pane.hidden =
              pane.dataset.routinePane !== button.dataset.routinePanel),
        );
    }),
  );
  const showRoutineMessage = (message) => {
    $("#routine-message").textContent = message;
    $("#routine-message").hidden = false;
  };
  const drawDraft = () => {
    $("#routine-selection-tab").textContent = `Mi selección (${draft.length})`;
    $("#routine-draft").innerHTML = draft.length
      ? draft
          .map(
            (ex, i) =>
              `<div class="routine-draft-row">${exerciseSvg(ex)}<div class="routine-draft-copy"><strong>${i + 1}. ${esc(ex.name)}</strong><div class="routine-targets">${[
                ["sets", "Series", ex.sets.length, 1, 200],
                ["reps", "Reps", ex.sets[0].reps, 1, 200],
                ["rir", "RIR", ex.sets[0].rir, 0, 10],
              ]
                .map(
                  ([field, label, value, min, max]) =>
                    `<label>${label}<input type="number" inputmode="numeric" data-routine-field="${field}" data-index="${i}" aria-label="${label} de ${esc(ex.name)}" min="${min}" max="${max}" step="1" value="${value}" ${field === "sets" ? "required" : ""}></label>`,
                )
                .join(
                  "",
                )}</div></div><div class="routine-order"><button type="button" class="icon-btn" data-routine-step="up" data-index="${i}" aria-label="Subir ${esc(ex.name)}" ${i === 0 ? "disabled" : ""}>↑</button><button type="button" class="icon-btn" data-routine-step="down" data-index="${i}" aria-label="Bajar ${esc(ex.name)}" ${i === draft.length - 1 ? "disabled" : ""}>↓</button><button type="button" class="icon-btn" data-routine-step="remove" data-index="${i}" aria-label="Quitar ${esc(ex.name)}">${icon("x")}</button></div></div>`,
          )
          .join("")
      : '<p class="help-text routine-empty">Añade ejercicios de la biblioteca. Se guardarán aquí en el orden que elijas.</p>';
  };
  const refreshBrowser = bindExerciseBrowser(
    (ex) => {
      if (draft.length >= 100)
        return showRoutineMessage("La rutina admite hasta 100 ejercicios.");
      if (draft.some((item) => item.exerciseId === ex.id)) return;
      $("#routine-message").hidden = true;
      draft.push(makeExercise(ex));
      drawDraft();
      refreshBrowser();
    },
    () => draft.map((ex) => ex.exerciseId),
  );
  $("#routine-draft").addEventListener("click", (event) => {
    const b = event.target.closest("[data-routine-step]");
    if (!b || b.disabled) return;
    const i = Number(b.dataset.index),
      action = b.dataset.routineStep;
    if (action === "remove") draft.splice(i, 1);
    else {
      const j = i + (action === "up" ? -1 : 1);
      [draft[i], draft[j]] = [draft[j], draft[i]];
    }
    drawDraft();
    refreshBrowser();
  });
  $("#routine-draft").addEventListener("change", (event) => {
    const input = event.target.closest("[data-routine-field]");
    if (!input) return;
    if (!input.reportValidity()) return;
    const ex = draft[Number(input.dataset.index)],
      field = input.dataset.routineField;
    const value =
      input.value === "" && field !== "sets" ? "" : Number(input.value);
    if (field === "sets")
      ex.sets = Array.from({ length: value }, (_, i) => ({
        ...(ex.sets[i] || ex.sets.at(-1)),
        done: false,
      }));
    else ex.sets.forEach((set) => (set[field] = value));
  });
  $("#save-routine").addEventListener("click", () => {
    if (!$("#routine-name").reportValidity()) return;
    if (!$("#routine-name").value.trim())
      return showRoutineMessage("Ponle un nombre a tu rutina.");
    if (!draft.length)
      return showRoutineMessage("Añade al menos un ejercicio a la rutina.");
    if (
      [...document.querySelectorAll("[data-routine-field]")].some(
        (input) => !input.reportValidity(),
      )
    )
      return;
    if ((state.routines || []).length >= 500 && !routine?.id)
      return showRoutineMessage("Ya tienes 500 rutinas guardadas.");
    const saved = {
      id: routine?.id || "routine-" + uid(),
      name: $("#routine-name").value.trim(),
      note: routine?.note || "Rutina personal",
      exercises: draft,
    };
    state.routines ||= [];
    const index = state.routines.findIndex((r) => r.id === saved.id);
    if (index < 0) state.routines.push(saved);
    else state.routines[index] = saved;
    closeModal();
    view = "training";
    tab = "routines";
    save("Rutina guardada. Puedes usarla en tu próxima sesión.");
    document
      .querySelector(`[data-routine-card="${saved.id}"]`)
      ?.scrollIntoView({ block: "start", behavior: "instant" });
  });
  drawDraft();
}
function customExerciseModal(sessionId) {
  openModal(
    "Crea tu ejercicio.",
    "Se añadirá a esta sesión y podrás repetirlo copiando la sesión.",
    `<form id="custom-exercise-form"><div class="form-grid"><div class="field wide"><label for="exercise-name">Nombre</label><input id="exercise-name" name="name" maxlength="100" required placeholder="Ej. Remo en máquina" autofocus></div><div class="field wide"><label for="exercise-muscle">Grupo muscular principal</label><select id="exercise-muscle" name="muscle">${muscleNames.map((m) => `<option>${m}</option>`).join("")}</select></div><div class="field wide"><label for="exercise-movement">Patrón de movimiento</label><select id="exercise-movement" name="movement"><option value="">Según el músculo principal</option>${movementGroups.map((g) => `<option value="${g.id}">${g.name}</option>`).join("")}</select></div><fieldset class="field wide secondary-muscles"><legend>Músculos secundarios · opcional</legend><div class="muscle-checkboxes">${muscleNames.map((m) => `<label><input type="checkbox" name="secondary" value="${m}"> ${m}</label>`).join("")}</div></fieldset></div><div class="modal-footer"><button type="button" class="btn" data-action="close">Cancelar</button><button class="btn primary" type="submit">Añadir ejercicio</button></div></form>`,
  );
  $("#custom-exercise-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    if (!d.get("name").trim()) return;
    const session = state.sessions.find((s) => s.id === sessionId);
    session.exercises.push(
      makeExercise({
        id: "exercise-" + uid(),
        name: d.get("name").trim(),
        muscle: d.get("muscle"),
        equipment: "Personalizado",
        movement: d.get("movement") || undefined,
        primaryMuscles: [d.get("muscle")],
        secondaryMuscles: d
          .getAll("secondary")
          .filter((m) => m !== d.get("muscle")),
      }),
    );
    closeModal();
    save("Ejercicio añadido.");
  });
}
function regionEditorMarkup(regions, roles) {
  return `<details class="muscle-region-editor"><summary>Detalle por músculo / porción</summary><p class="help-text">Ajusta qué músculos participan dentro de cada grupo seleccionado. Si no asignas ninguno, sus series quedarán sin especificar.</p>${muscleNames.map((group) => {
    const active = roles.primary.includes(group) || roles.secondary.includes(group);
    const counts = regions[group] || { direct: [], indirect: [] };
    return `<details class="region-editor-group" data-region-editor="${group}" ${active ? "" : "hidden"}><summary>${group}</summary>${muscleRegions[group].map(([id, name]) => {
      const current = counts.direct.includes(id) ? "direct" : counts.indirect.includes(id) ? "indirect" : "none";
      return `<label class="region-role-field"><span>${name}</span><select name="region-${id}" aria-label="${group}: ${name}" ${active ? "" : "disabled"}>${[["direct", "Directo"], ["indirect", "Indirecto"], ["none", "Sin asignar"]].map(([value, text]) => `<option value="${value}" ${value === current ? "selected" : ""}>${text}</option>`).join("")}</select></label>`;
    }).join("")}</details>`;
  }).join("")}</details>`;
}
function editExerciseMuscles(sessionId, index) {
  const exercise = state.sessions.find((s) => s.id === sessionId).exercises[
    index
  ];
  const roles = exerciseMuscles(withCurrentRowMuscles(exercise));
  const regions = exerciseRegions(exercise);
  openModal(
    "Músculos de este ejercicio",
    esc(exercise.name),
    `<form id="exercise-muscles-form"><p class="help-text">Ajusta la participación en esta sesión. Cada músculo puede recibir una serie directa, una indirecta o ninguna por cada serie completada.</p><table class="roles-table"><thead><tr><th>Músculo</th><th>Directo</th><th>Indirecto</th><th>No cuenta</th></tr></thead><tbody>${muscleNames
      .map(
        (m, i) =>
          `<tr><th scope="row">${m}</th>${[
            ["direct", "Directo"],
            ["indirect", "Indirecto"],
            ["none", "No cuenta"],
          ]
            .map(
              ([role, label]) =>
                `<td><input type="radio" name="muscle-${i}" value="${role}" aria-label="${m}: ${label.toLowerCase()}" ${(role === "direct" && roles.primary.includes(m)) || (role === "indirect" && roles.secondary.includes(m)) || (role === "none" && !roles.primary.includes(m) && !roles.secondary.includes(m)) ? "checked" : ""}></td>`,
            )
            .join("")}</tr>`,
      )
      .join(
        "",
      )}</tbody></table>${regionEditorMarkup(regions, roles)}<p class="source-note">Selecciona al menos un músculo directo. Los cambios se aplican a todas las series de este ejercicio en esta sesión y actualizan el resumen del periodo.</p><div class="modal-footer"><button class="btn" type="button" data-action="close">Cancelar</button><button class="btn primary" type="submit">Guardar músculos</button></div></form>`,
  );
  $("#exercise-muscles-form").addEventListener("change", (event) => {
    if (event.target.name.startsWith("region-")) {
      const editor = event.target.closest("[data-region-editor]");
      const values = [...editor.querySelectorAll("select")].map((select) => select.value);
      const role = values.includes("direct") ? "direct" : values.includes("indirect") ? "indirect" : null;
      const index = muscleNames.indexOf(editor.dataset.regionEditor);
      if (role) event.currentTarget.querySelector(`input[name="muscle-${index}"][value="${role}"]`).checked = true;
      return;
    }
    if (!event.target.name.startsWith("muscle-")) return;
    const index = Number(event.target.name.slice(7));
    const editor = document.querySelector(`[data-region-editor="${muscleNames[index]}"]`);
    if (!editor) return;
    editor.hidden = event.target.value === "none";
    for (const select of editor.querySelectorAll("select")) {
      select.disabled = editor.hidden;
      if (!editor.hidden && select.value !== "none") select.value = event.target.value;
    }
  });
  $("#exercise-muscles-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const primary = muscleNames.filter(
      (_, i) => form.get("muscle-" + i) === "direct",
    );
    const secondary = muscleNames.filter(
      (_, i) => form.get("muscle-" + i) === "indirect",
    );
    if (!primary.length) {
      toast("Elige al menos un músculo directo.");
      return;
    }
    exercise.primaryMuscles = primary;
    exercise.secondaryMuscles = secondary;
    exercise.muscle = primary[0];
    exercise.muscleRegions = Object.fromEntries([...primary, ...secondary].map((group) => [group, {
      direct: muscleRegions[group].filter(([id]) => form.get("region-" + id) === "direct").map(([id]) => id),
      indirect: muscleRegions[group].filter(([id]) => form.get("region-" + id) === "indirect").map(([id]) => id),
    }]));
    closeModal();
    save("Distribución de músculos actualizada.");
  });
}
function confirmModal(title, description, onConfirm, label = "Confirmar") {
  openModal(
    title,
    "",
    `<p class="help-text">${description}</p><div class="modal-footer"><button class="btn" data-action="close">Cancelar</button><button class="btn primary" id="confirm-action">${label}</button></div>`,
  );
  $("#confirm-action").addEventListener("click", () => {
    closeModal();
    onConfirm();
  });
}

// ===== Consulta de datos con una IA =====

const LLM_GUIDE = `Actúa como el analista de mi diario Pulso, donde registro mi entrenamiento, mi cardio, mi peso y análisis por video de mis series. Más abajo te paso mis datos reales en JSON. Léelos una vez y respóndeme a partir de ellos sin repetir estas instrucciones.

CÓMO LEER LOS DATOS
- "perfil" y "objetivos": mis datos y metas configuradas. Las metas de peso y entrenamiento son configurables.
- "entrenamiento": mis sesiones y sus series completadas (kg × reps). "rir" son las repeticiones que creo me quedaban al terminar la serie. 0 indica ninguna en reserva y null indica que no lo anoté. Para el promedio de RIR y el conteo de series efectivas, Pulso trata el RIR vacío como 0. Para el 1RM estimado, descarta la última repetición si el RIR está vacío. El volumen es kg × reps registradas.
- "cardio": minutos y kcal activas estimadas con MET de referencia o introducidas por mí desde un dispositivo; no son una medición individual.
- "analisisVideo": medidas estimadas desde la posición detectada de mi cuerpo (rodilla en sentadilla, codo en press): repeticiones, ROM medio en grados, tiempos de fase y velocidad aproximada de subida. Son referencias de registro, no una evaluación de mi técnica.
- "peso": mis pesajes; la tendencia importa más que un día puntual.
- "resumen" es un conteo rápido para orientarte; los bloques detallados son la fuente.

CÓMO RESPONDERME
- En español, cercano y objetivo. Sin culpa ni juicios sobre el cuerpo; un día incompleto no es un fracaso.
- Cita números y fechas concretas de los datos al responder. Si algo no está en los datos, di "no registrado" en vez de inventarlo.
- Sé breve y accionable; usa tablas o listas al comparar o resumir. Contesta primero lo que pregunté y no pidas más datos salvo que falten de verdad.
- Compara tendencias (semanas o medias) en vez de días sueltos cuando hable de progreso, y menciona los límites de las estimaciones si afectan la conclusión.
- No hagas diagnósticos ni planes clínicos; si pregunto algo médico, sugiéreme un profesional de la salud.

Mis datos empiezan justo después de esta línea.`;

function llmText(days) {
  const digest = llmDigest(state, { days });
  delete digest.alimentacion;
  for (const key of ["dias_con_alimentacion", "kcal_media_dias_registrados"]) delete digest.resumen[key];
  for (const key of ["kcal_diarias", "mantenimiento_kcal", "proteina_g", "carbohidratos_g", "grasa_g"]) delete digest.objetivos[key];
  return `${LLM_GUIDE}\n\n${JSON.stringify(digest, null, 1)}`;
}

function llmModal() {
  openModal(
    "Consultar mis datos con una IA",
    "Un solo texto con instrucciones y tus registros, listo para pegar en ChatGPT, Claude o Gemini.",
    `<div class="field wide"><label for="llm-period">Periodo incluido</label><select id="llm-period"><option value="30">Últimos 30 días</option><option value="90" selected>Últimos 90 días</option><option value="">Todo el historial</option></select></div><textarea id="llm-text" class="llm-text" readonly spellcheck="false"></textarea><div class="settings-actions">${button("Copiar texto", "llm-copy", "copy", "")}${button("Descargar .txt", "llm-download", "download", "")}</div><p class="help-text">El texto sale de este dispositivo solo cuando lo pegas o lo envías al chat que elijas: revisa la política de privacidad de ese servicio.</p>`,
  );
  const fill = () => {
    const value = $("#llm-period").value;
    $("#llm-text").value = llmText(value === "" ? 0 : +value);
  };
  fill();
  $("#llm-period").addEventListener("change", fill);
}

function exportData() {
  const blob = new Blob(
    [
      JSON.stringify(
        { ...state, exportedAt: new Date().toISOString() },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `pulso-copia-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Copia de seguridad exportada.");
}
async function importFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 10 * 1024 * 1024) throw Error("large");
    const data = JSON.parse(await file.text());
    if (!validState(data)) throw Error("invalid");
    confirmModal(
      "Importar tu copia de seguridad",
      `La copia contiene ${data.entries.length} alimentos registrados, ${data.sessions.length} sesiones de fuerza, ${data.cardio?.length || 0} registros de cardio, ${data.videoAnalyses?.length || 0} análisis de video y ${data.weights.length} registros de peso. Sustituirá tus datos actuales. Exporta una copia antes si quieres conservarlos.`,
      () => {
        state = data;
        currentSessionId = null;
        save("Copia importada correctamente.");
      },
      "Sustituir mis datos",
    );
  } catch {
    toast("No se pudo importar. Usa una copia válida de Pulso de hasta 10 MB.");
  } finally {
    e.target.value = "";
  }
}
document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-set-picker]");
  if (trigger) {
    openSetPicker(trigger.dataset.session, +trigger.dataset.ei, +trigger.dataset.si, trigger.dataset.setPicker);
    return;
  }
  const unitButton = event.target.closest("[data-picker-unit]");
  if (unitButton && activeSetPicker) {
    if (activeSetPicker.unit !== unitButton.dataset.pickerUnit) {
      activeSetPicker.unit = unitButton.dataset.pickerUnit;
      renderSetPickerWheel();
    }
    return;
  }
  if (event.target.closest("[data-set-picker-cancel]")) {
    activeSetPicker = null;
    closeModal();
    return;
  }
  if (event.target.closest("[data-set-picker-save]")) {
    commitSetPicker();
    return;
  }
});
document.addEventListener("input", (e) => {
  const note = e.target.closest?.(".exercise-note");
  if (!note) return;
  const s = state.sessions.find((s) => s.id === note.dataset.session);
  const ex = s?.exercises[+note.dataset.ei];
  if (ex) {
    ex.note = note.value;
    persist();
  }
});
function showPlotTip(point) {
  const wrap = point.closest(".plot-wrap"), tip = wrap.querySelector(".plot-tip");
  tip.innerHTML = JSON.parse(point.dataset.plotPoint).map((t, i) => i ? `<span>${esc(t)}</span>` : `<b>${esc(t)}</b>`).join("");
  tip.hidden = false;
  const px = +point.dataset.px, py = +point.dataset.py;
  tip.style.left = `${px * 100}%`;
  tip.style.top = `${py * 100}%`;
  tip.classList.toggle("below", py < 0.45);
  tip.classList.toggle("left", px > 0.7);
  tip.classList.toggle("right", px < 0.3);
}
document.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches?.("[data-plot-point]")) { e.preventDefault(); showPlotTip(e.target); } });
document.addEventListener("click", (e) => {
  document.querySelectorAll(".plot-tip:not([hidden])").forEach((t) => { if (!e.target.closest?.("[data-plot-point]")) t.hidden = true; });
  const plotPoint = e.target.closest("[data-plot-point]");
  if (plotPoint) { showPlotTip(plotPoint); return; }
  const muscleToggle = e.target.closest('[data-action="toggle-muscle"]');
  if (muscleToggle) {
    const open = muscleToggle.getAttribute("aria-expanded") !== "true";
    muscleToggle.setAttribute("aria-expanded", String(open));
    document.getElementById(muscleToggle.getAttribute("aria-controls")).hidden = !open;
    if (open) expandedMuscles.add(muscleToggle.dataset.group);
    else expandedMuscles.delete(muscleToggle.dataset.group);
    return;
  }
  const period = e.target.closest("[data-training-window]");
  if (period) {
    state.trainingWindow = period.dataset.trainingWindow;
    save();
    return;
  }
  const nav = e.target.closest("[data-nav]");
  if (nav) {
    view = nav.dataset.nav;
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
    return;
  }
  const tt = e.target.closest("[data-training-tab]");
  if (tt) {
    if (tt.dataset.trainingTab === "session" && tab === "session" && selectedDate !== today()) {
      selectedDate = today();
      currentSessionId = null;
    }
    tab = tt.dataset.trainingTab;
    render();
    return;
  }
  const pt = e.target.closest("[data-progress-tab]");
  if (pt) {
    progressTab = pt.dataset.progressTab;
    render();
    return;
  }
  const filter = e.target.closest("[data-food-filter]");
  if (filter) {
    foodFilter = filter.dataset.foodFilter;
    render();
    return;
  }
  const b = e.target.closest("[data-action]");
  if (!b) return;
  const d = b.dataset;
  switch (d.action) {
    case "new-cardio":
      cardioModal();
      break;
    case "edit-cardio": {
      const entry = (state.cardio || []).find((r) => r.id === d.id);
      if (entry) cardioModal(entry);
      break;
    }
    case "delete-cardio":
      confirmModal("Eliminar cardio", "Se eliminará este registro de cardio.", () => {
        state.cardio = state.cardio.filter((r) => r.id !== d.id);
        save("Cardio eliminado.");
      }, "Eliminar cardio");
      break;
    case "cardio-nutrition":
      view = "nutrition";
      render();
      window.scrollTo({ top: 0, behavior: "instant" });
      break;
    case "new-video-analysis":
      videoModal();
      break;
    case "start-video": {
      const file = $("#video-file")?.files[0];
      const select = $("#video-exercise");
      if (file && select) {
        runVideoAnalysis(file, select.value, select.selectedOptions[0]?.dataset.kind || "squat", videoClip);
      }
      break;
    }
    case "cancel-video":
      videoCancel = true;
      break;
    case "replay-video": {
      const v = videoReplay?.video;
      if (!v) break;
      if (v.paused) startVideoReplay();
      else {
        v.pause();
        stopVideoReplayLoop();
        drawVideoReplay();
        setReplayLabel("Continuar");
      }
      break;
    }
    case "view-video":
      openVideoResults(d.id);
      break;
    case "delete-video":
      confirmModal("Eliminar análisis", "Se eliminará este análisis de video y sus medidas.", () => {
        state.videoAnalyses = (state.videoAnalyses || []).filter((r) => r.id !== d.id);
        save("Análisis eliminado.");
      }, "Eliminar análisis");
      break;
    case "open-form-3d":
      openForm3d(d.id);
      break;
    case "record-video-set": {
      const record = (state.videoAnalyses || []).find((r) => r.id === d.id);
      const openSession = state.sessions.find((s) => s.date === selectedDate && !s.finished);
      if (record && openSession && openSession.exercises.length) videoSetModal(record);
      else toast("Crea una sesión del día para registrar la serie.");
      break;
    }
    case "stop-rest-timer":
      state.restTimer = null;
      save();
      break;
    case "open-rest-session": {
      const timer = currentRestTimer(state);
      if (!timer) break;
      currentSessionId = timer.sessionId;
      selectedDate = timer.session.date;
      view = "training";
      tab = "session";
      render();
      const row = document.querySelector(`[data-set-row="${timer.exerciseIndex}-${timer.setIndex}"]`);
      row?.scrollIntoView({ block: "center", behavior: "instant" });
      row?.querySelector("button")?.focus({ preventScroll: true });
      break;
    }
    case "close":
      closeModal();
      break;
    case "settings":
      view = "goals";
      render();
      break;
    case "start":
      onboardingActive = true;
      openModal(
        "Tu diario empieza aquí",
        "Completa los datos básicos para comenzar.",
        goalsForm(true),
        { dismissible: false },
      );
      bindOnboarding();
      break;
    case "add-food":
      showFoodPicker(d.meal || "Desayuno");
      break;
    case "select-food":
    case "pick-direct": {
      const f =
        findFood(d.id) || state.entries.find((e) => e.food.id === d.id)?.food;
      if (f) portionModal(f, d.meal || "Desayuno");
      break;
    }
    case "edit-entry": {
      const entry = state.entries.find((e) => e.id === d.id);
      portionModal(entry.food, entry.meal, entry);
      break;
    }
    case "delete-entry":
      state.entries = state.entries.filter((e) => e.id !== d.id);
      save("Alimento eliminado del diario.");
      break;
    case "duplicate-entry": {
      const entry = state.entries.find((e) => e.id === d.id);
      state.entries.push({ ...structuredClone(entry), id: uid() });
      save("Alimento repetido con la misma porción.");
      break;
    }
    case "copy-day": {
      const previous = state.entries.filter(
        (e) => e.date === shiftDate(selectedDate, -1),
      );
      if (!previous.length) {
        toast("El día anterior no tiene alimentos registrados.");
        break;
      }
      confirmModal(
        "Repetir el día anterior",
        `Se añadirán ${previous.length} alimentos con sus mismas porciones al ${dateLabel(selectedDate)}. Los alimentos actuales se conservarán.`,
        () => {
          state.entries.push(
            ...previous.map((e) => ({
              ...structuredClone(e),
              id: uid(),
              date: selectedDate,
            })),
          );
          save("Alimentos del día anterior añadidos.");
        },
        "Añadir alimentos",
      );
      break;
    }
    case "custom-food":
      customFoodModal(null, d.meal || "Desayuno");
      break;
    case "edit-custom":
      customFoodModal(state.customFoods.find((f) => f.id === d.id));
      break;
    case "favorite":
      state.favorites = state.favorites.includes(d.id)
        ? state.favorites.filter((id) => id !== d.id)
        : [...state.favorites, d.id];
      save();
      break;
    case "weight":
      weightModal(d.date || selectedDate);
      break;
    case "delete-weight":
      confirmModal(
        "Eliminar registro de peso",
        `Se eliminará el registro del ${dateLabel(d.date)}.`,
        () => {
          state.weights = state.weights.filter((w) => w.date !== d.date);
          save("Registro eliminado.");
        },
        "Eliminar",
      );
      break;
    case "new-session":
      newSessionModal();
      break;
    case "blank-session":
      startSession();
      break;
    case "create-routine":
      routineModal();
      break;
    case "edit-routine":
      routineModal(routineCatalog()[+d.index]);
      break;
    case "save-session-routine":
      routineModal(
        null,
        state.sessions.find((s) => s.id === d.id),
      );
      break;
    case "delete-routine":
      confirmModal(
        "Eliminar rutina",
        "La rutina se eliminará de tu lista. Las sesiones ya registradas se conservan.",
        () => {
          state.routines = (state.routines || []).filter((r) => r.id !== d.id);
          save("Rutina eliminada.");
        },
        "Eliminar rutina",
      );
      break;
    case "use-routine":
      startSession(routineCatalog()[+d.index]);
      break;
    case "add-exercise":
      exerciseModal(d.id);
      break;
    case "select-exercise": {
      const s = state.sessions.find((s) => s.id === d.session);
      s.exercises.push(
        makeExercise(exerciseCatalog().find((e) => e.id === d.id)),
      );
      closeModal();
      save("Ejercicio añadido a tu sesión.");
      break;
    }
    case "custom-exercise":
      customExerciseModal(d.id);
      break;
    case "edit-exercise-muscles":
      editExerciseMuscles(d.session, +d.ei);
      break;
    case "rename-session": {
      const s = state.sessions.find((s) => s.id === d.id);
      openModal(
        "Nombre de la sesión",
        "",
        `<form id="rename-form"><div class="field"><label for="rename-input">Nombre</label><input id="rename-input" maxlength="100" required value="${esc(s.name)}"></div><div class="modal-footer"><button class="btn primary" type="submit">Guardar nombre</button></div></form>`,
      );
      $("#rename-form").addEventListener("submit", (e) => {
        e.preventDefault();
        if (!$("#rename-input").value.trim()) return;
        s.name = $("#rename-input").value.trim();
        closeModal();
        save("Nombre actualizado.");
      });
      break;
    }
    case "delete-session":
      confirmModal(
        "Eliminar sesión",
        "Se eliminará esta sesión y sus series registradas.",
        () => {
          state.sessions = state.sessions.filter((s) => s.id !== d.id);
          if (currentSessionId === d.id) currentSessionId = null;
          save("Sesión eliminada.");
        },
        "Eliminar sesión",
      );
      break;
    case "remove-exercise": {
      const s = state.sessions.find((s) => s.id === d.session),
        ex = s.exercises[+d.ei];
      const remove = () => {
        s.exercises.splice(+d.ei, 1);
        save("Ejercicio eliminado.");
      };
      if (ex.sets.some((t) => t.done))
        confirmModal(
          "Quitar ejercicio",
          `Se quitará ${esc(ex.name)} y sus series completadas.`,
          remove,
          "Quitar ejercicio",
        );
      else remove();
      break;
    }
    case "add-set": {
      const s = state.sessions.find((s) => s.id === d.session),
        ex = s.exercises[+d.ei];
      ex.sets.push(pendingSet(ex.sets.at(-1) || { kg: 0, unit: "kg", reps: "", rir: "" }));
      save();
      break;
    }
    case "remove-set": {
      const ex = state.sessions.find((s) => s.id === d.session).exercises[
        +d.ei
      ];
      ex.sets.splice(+d.si, 1);
      save();
      break;
    }
    case "feeling":
      state.sessions.find((s) => s.id === d.id).feeling = +d.value;
      save();
      break;
    case "exercise-feeling": {
      const s = state.sessions.find((s) => s.id === d.session);
      const ex = s?.exercises[+d.ei];
      if (!ex) break;
      ex.feeling = +d.value;
      save();
      break;
    }
    case "body-chart":
      bodyChart = d.value;
      render();
      break;
    case "progress-pattern":
      progressPattern = d.value;
      progressExercise = null;
      render();
      break;
    case "finish-session": {
      const s = state.sessions.find((s) => s.id === d.id);
      if (!s.finished && !completedSets(s).length) {
        toast("Marca al menos una serie como realizada para finalizar.");
        break;
      }
      s.finished = !s.finished;
      save(
        s.finished
          ? "Sesión completada. Cada serie cuenta."
          : "Sesión reabierta.",
      );
      break;
    }
    case "session-today":
      selectedDate = today();
      currentSessionId = null;
      tab = "session";
      render();
      break;
    case "open-session":
      currentSessionId = d.id;
      selectedDate = state.sessions.find((s) => s.id === d.id).date;
      tab = "session";
      render();
      break;
    case "repeat-session": {
      const source = state.sessions.find((s) => s.id === d.id);
      const copied = {
        ...structuredClone(source),
        id: uid(),
        date: today(),
        finished: false,
        notes: "",
        feeling: 3,
      };
      copied.exercises = routinePlan(copied.exercises);
      state.sessions.push(copied);
      currentSessionId = copied.id;
      selectedDate = today();
      tab = "session";
      save("Sesión repetida para hoy. Las series están pendientes.");
      break;
    }
    case "export":
      exportData();
      break;
    case "llm-export":
      llmModal();
      break;
    case "llm-copy": {
      const llm = $("#llm-text")?.value;
      if (!llm) break;
      navigator.clipboard?.writeText(llm).then(
        () => toast("Texto copiado. Pégalo en tu chat de IA."),
        () => {
          $("#llm-text").select();
          document.execCommand("copy");
          toast("Texto copiado.");
        },
      );
      break;
    }
    case "llm-download": {
      const llmTxt = $("#llm-text")?.value;
      if (!llmTxt) break;
      const llmBlob = new Blob([llmTxt], { type: "text/plain;charset=utf-8" });
      const llmUrl = URL.createObjectURL(llmBlob);
      const llmA = document.createElement("a");
      llmA.href = llmUrl;
      llmA.download = `pulso-para-ia-${today()}.txt`;
      llmA.click();
      setTimeout(() => URL.revokeObjectURL(llmUrl), 1000);
      break;
    }
    case "import":
      $("#import-file")?.click();
      break;
    case "load-demo":
      confirmModal(
        "Explorar los datos de ejemplo",
        "La demo sustituirá los registros actuales de este navegador. Exporta tu copia antes para conservarlos.",
        () => {
          state = seedDemo();
          currentSessionId = null;
          view = "home";
          save("Vista de ejemplo cargada.");
        },
        "Cargar demo",
      );
      break;
  }
});
$("#modal").addEventListener("click", (e) => {
  if (!onboardingActive && e.target === $("#modal")) {
    const r = $("#modal").getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      closeModal();
  }
});
$("#modal").addEventListener("cancel", (e) => {
  if (onboardingActive) {
    e.preventDefault();
    return;
  }
  modalCleanup();
  if (activeSetPicker?.settleTimer) clearTimeout(activeSetPicker.settleTimer);
  activeSetPicker = null;
});
async function init() {
  try {
    const response = await fetch("foods.json");
    if (!response.ok) throw Error();
    foods = await response.json();
    let showOnboarding = false;
    try {
      const stored = localStorage.getItem(STORAGE);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (!validState(parsed)) throw Error("invalid-state");
        if (parsed.demo) {
          state = defaults();
          persist();
          showOnboarding = true;
        } else {
          state = parsed;
          if (state.onboardingComplete === false) showOnboarding = true;
          else if (state.onboardingComplete === undefined)
            showOnboarding = true;
        }
      } else {
        state = defaults();
        persist();
        showOnboarding = true;
      }
    } catch {
      state = defaults();
      storageFailed = true;
      showOnboarding = true;
      toast(
        "No se pudo leer el almacenamiento. Importa una copia o exporta antes de cerrar.",
      );
    }
    const closedSessions = closePastSessions(state);
    if (closedSessions) {
      persist();
      toast(
        closedSessions === 1
          ? "El día cambió: cerramos la sesión que quedó abierta. Puedes reabrirla cuando quieras."
          : `El día cambió: cerramos ${closedSessions} sesiones que quedaron abiertas. Puedes reabrirlas cuando quieras.`,
      );
    }
    render();
    if (showOnboarding) {
      onboardingActive = true;
      openModal(
        "Tu diario empieza aquí",
        "Completa los datos básicos para comenzar.",
        onboardingForm(),
        { dismissible: false },
      );
      bindOnboarding();
    }
  } catch {
    $("#app").innerHTML =
      '<main style="max-width:500px;margin:15vh auto;padding:25px;font-family:sans-serif"><h1>No pudimos abrir la biblioteca.</h1><p style="margin-top:20px">Revisa tu conexión y vuelve a cargar la página.</p><button class="btn primary" onclick="location.reload()" style="margin-top:20px">Volver a intentar</button></main>';
  }
}
init();
