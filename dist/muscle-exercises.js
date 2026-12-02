import { exercises } from "./exercises.js";
import { exerciseMuscles, canonicalMuscle } from "./exercises.js";
import { exerciseRegions } from "./muscle-regions.js";

// Lista del catálogo, limitada a la porción anatómica seleccionada en el modelo.
export function exercisesForMuscleRegion(group, region, catalog = exercises) {
  const canonicalGroup = canonicalMuscle(group);
  const matches = catalog.flatMap((exercise) => {
    const roles = exerciseMuscles(exercise);
    const groupRole = roles.primary.includes(canonicalGroup)
      ? "direct"
      : roles.secondary.includes(canonicalGroup) ? "indirect" : null;
    if (!groupRole) return [];
    const regions = exerciseRegions(exercise)[canonicalGroup];
    if (!regions) return [];
    const role = regions.direct.includes(region)
      ? "direct"
      : regions.indirect.includes(region) ? "indirect" : null;
    return role ? [{ exercise, role: groupRole === "indirect" ? "indirect" : role }] : [];
  });
  return matches.sort((left, right) => (left.role === "indirect") - (right.role === "indirect"));
}
