// Ejercicios del catálogo que tienen animación 3D propia (laboratorio de
// animación). Clave: id del catálogo (exercises.js). Valor: el parámetro
// ?ejercicio= de animation-lab.html. Para sumar uno nuevo basta una línea aquí.
export const exerciseAnimations = {
  curl: "curl",
  "dumbbell-press": "press",
  lateral: "laterales",
  row: "remo",
  squat: "sentadilla",
  calf: "pantorrillas",
};

// URL del laboratorio en modo incrustado (solo el modelo, sin panel), o null.
export function animationUrl(exerciseId) {
  const key = exerciseAnimations[exerciseId];
  return key ? `animation-lab.html?ejercicio=${encodeURIComponent(key)}&embed=1` : null;
}

function animationPriority({ exercise, role }) {
  if (exercise.id === "squat" || exercise.id === "calf") return role === "direct" ? 2 : 0;
  return Number(Boolean(exerciseAnimations[exercise.id]));
}

// La sentadilla y la elevación de talones encabezan sus regiones directas. Entre
// ejercicios de igual prioridad se conserva el orden de la lista.
export function animatedFirst(matches) {
  return matches
    .map((match, index) => ({ match, index, priority: animationPriority(match) }))
    .sort((a, b) => (b.priority - a.priority) || (a.index - b.index))
    .map(({ match }) => match);
}
