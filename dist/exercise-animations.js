// Ejercicios del catálogo que tienen animación 3D propia (laboratorio de
// animación). Clave: id del catálogo (exercises.js). Valor: el parámetro
// ?ejercicio= de animation-lab.html. Para sumar uno nuevo basta una línea aquí.
export const exerciseAnimations = {
  curl: "curl",
  "dumbbell-press": "press",
  lateral: "laterales",
  row: "remo",
};

// URL del laboratorio en modo incrustado (solo el modelo, sin panel), o null.
export function animationUrl(exerciseId) {
  const key = exerciseAnimations[exerciseId];
  return key ? `animation-lab.html?ejercicio=${encodeURIComponent(key)}&embed=1` : null;
}

// Los ejercicios con animación van primero; dentro de cada grupo se respeta el
// orden recibido (directos antes que indirectos).
export function animatedFirst(matches) {
  return matches
    .map((match, index) => ({ match, index, animated: Boolean(exerciseAnimations[match.exercise.id]) }))
    .sort((a, b) => (b.animated - a.animated) || (a.index - b.index))
    .map(({ match }) => match);
}
