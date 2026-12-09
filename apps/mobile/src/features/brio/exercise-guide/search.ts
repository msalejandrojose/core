import type { Exercise } from '../performance/perf.api';

/** Minúsculas y sin tildes, para buscar «press frances» o «buenos dias». */
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Distancia de edición (con intercambio de letras seguidas); corta en cuanto pasa de `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

/** Errores que se perdonan según lo larga que sea la palabra buscada (palabras cortas, ninguno). */
const allowed = (len: number) => (len <= 3 ? 0 : len <= 6 ? 1 : 2);

/**
 * Cuánto encaja una palabra buscada con el nombre de un ejercicio (0 = nada):
 * si está tal cual, mucho; si no, se perdonan letras que sobran, faltan o van
 * cambiadas («sentadila», «pres banca», «dominads»), también escribiendo solo el principio.
 */
function tokenScore(token: string, name: string, words: string[]): number {
  if (name.includes(token)) return words.some((w) => w.startsWith(token)) ? 120 : 100;
  const max = allowed(token.length);
  if (max === 0) return 0;
  let best = 0;
  for (const w of words) {
    const full = editDistance(token, w, max);
    // Escribiendo solo el principio: se compara con el comienzo de la palabra.
    const start = w.length > token.length ? editDistance(token, w.slice(0, token.length), max) : max + 1;
    const d = Math.min(full, start);
    if (d <= max) best = Math.max(best, 70 - d * 15);
  }
  return best;
}

/** Puntuación de un nombre para una búsqueda de varias palabras: todas tienen que encajar. 0 = no encaja. */
export function nameScore(name: string, query: string): number {
  const q = fold(query);
  const n = fold(name);
  if (!q) return 1;
  const words = n.split(/[^a-z0-9ñ]+/).filter(Boolean);
  let total = 0;
  for (const token of q.split(/\s+/)) {
    const s = tokenScore(token, n, words);
    if (s === 0) return 0;
    total += s;
  }
  return total;
}

/**
 * Ejercicios que encajan con la búsqueda: primero los que la tienen en el
 * nombre (o casi: perdona alguna letra mal puesta o que falte), por lo bien que
 * encajan, y después los que solo la mencionan en la descripción (así «buenos
 * días» encuentra el good morning).
 */
export function searchExercises(list: Exercise[], query: string): Exercise[] {
  const q = fold(query);
  if (!q) return list;
  const scored = list
    .map((e, i) => ({ e, i, s: nameScore(e.name, q) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.e);
  const byText = list.filter((e) => !scored.includes(e) && !!e.description && fold(e.description).includes(q));
  return [...scored, ...byText];
}

/** ¿Hay algún ejercicio que lo tenga tal cual en el nombre? Si no, lo que sale son sugerencias aproximadas. */
export const hasExactName = (list: Exercise[], query: string): boolean => {
  const q = fold(query);
  return !q || list.some((e) => fold(e.name).includes(q));
};
