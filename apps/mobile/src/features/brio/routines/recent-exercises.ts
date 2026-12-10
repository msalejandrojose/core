/**
 * Ejercicios elegidos hace poco, para tenerlos a mano en el buscador. Se
 * guardan en el móvil (los últimos 20), el más reciente primero.
 */
const KEY = 'brio.recentExercises';
const MAX = 20;

export function recentExerciseIds(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function rememberExercises(ids: string[]): void {
  if (!ids.length) return;
  const next = [...[...ids].reverse(), ...recentExerciseIds()].filter((id, k, all) => all.indexOf(id) === k).slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Sin espacio o en privado: no pasa nada, solo no se recuerda.
  }
}
