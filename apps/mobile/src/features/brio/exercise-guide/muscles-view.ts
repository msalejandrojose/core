import type { AtlasView } from '../performance/body-atlas';

/** Peso de cada músculo en el ejercicio: 1 principal, 0,5 secundario, 0,25 indirecto. */
export type MuscleWeights = Record<string, number>;

export type Role = 'primary' | 'secondary' | 'minor';

export const roleOf = (w: number): Role => (w >= 1 ? 'primary' : w >= 0.5 ? 'secondary' : 'minor');

export const weightsOf = (muscles: { muscle: string; weight: number }[]): MuscleWeights =>
  Object.fromEntries(muscles.map((m) => [m.muscle, m.weight]));

/** Cuánto se trabaja una zona del dibujo: lo que más pese de los músculos que representa (0 si ninguno). */
export function zoneWeight(partMuscles: string[], weights: MuscleWeights): number {
  return partMuscles.reduce((top, m) => Math.max(top, weights[m] ?? 0), 0);
}

/** Cuánto del trabajo del ejercicio se ve en una vista (frente o espalda). */
export function viewShare(view: Pick<AtlasView, 'parts'>, weights: MuscleWeights): number {
  return view.parts.reduce((sum, p) => sum + zoneWeight(p.muscles, weights), 0);
}

/**
 * Qué vistas enseñar: las dos si ambas llevan trabajo importante; si una lleva
 * casi todo, solo esa, más grande.
 */
export function viewsToShow(front: number, back: number): ('front' | 'back')[] {
  const total = front + back;
  if (total === 0) return ['front', 'back'];
  if (front / total >= 0.8) return ['front'];
  if (back / total >= 0.8) return ['back'];
  return ['front', 'back'];
}
