/**
 * Método escalera: peldaños de repeticiones que suben de uno en uno (3, 4, 5…
 * hasta 7) con solo 15 s entre peldaño y peldaño. Al acabar la escalera se
 * descansa más (2:30 por defecto) y se repite. Con 15 s el músculo no llega a
 * recargarse y cada peldaño exige más. Mismas reglas que la API.
 */

export type RoutineMethod = 'LADDER';

/** Descanso entre peldaños (s). */
export const LADDER_RUNG_REST_SEC = 15;

/** La escalera de partida: de 3 a 7, dos veces y 2:30 entre una y otra. */
export const DEFAULT_LADDER = { from: 3, to: 7, rounds: 2 } as const;
export const DEFAULT_LADDER_REST_SEC = 150;

/** Descansos entre escaleras que se ofrecen. */
export const LADDER_REST_OPTIONS = [60, 90, 120, 150, 180] as const;

export const MAX_LADDER_SETS = 20;

export interface LadderShape {
  from: number;
  to: number;
  rounds: number;
}

export const LADDER_TIP = 'Elige un peso con el que harías unas 10 repeticiones y empieza por el primer peldaño.';

/** Las repeticiones de cada serie: 3, 4, 5, 6, 7, 3, 4… (como mucho 20 series). */
export function ladderReps({ from, to, rounds }: LadderShape): number[] {
  const steps = Array.from({ length: Math.max(1, to - from + 1) }, (_, k) => from + k);
  const out: number[] = [];
  for (let r = 0; r < Math.max(1, rounds); r += 1) out.push(...steps);
  return out.slice(0, MAX_LADDER_SETS);
}

/**
 * Forma de la escalera a partir de las repeticiones de sus series. Null si no
 * es regular (peldaños de uno en uno y todas las escaleras iguales).
 */
export function ladderShape(reps: number[]): LadderShape | null {
  if (reps.length < 2) return null;
  const from = reps[0];
  let to = from;
  while (reps[to - from + 1] === to + 1) to += 1;
  const size = to - from + 1;
  if (size < 2 || reps.length % size) return null;
  return reps.every((r, k) => r === from + (k % size)) ? { from, to, rounds: reps.length / size } : null;
}

/** Ajusta una escalera para que tenga sentido y quepa en 20 series. */
export function clampLadder(s: LadderShape): LadderShape {
  const from = Math.min(30, Math.max(1, Math.round(s.from)));
  const to = Math.min(from + 15, Math.max(from + 1, Math.round(s.to)));
  const size = to - from + 1;
  const rounds = Math.min(Math.max(1, Math.floor(MAX_LADDER_SETS / size)), Math.max(1, Math.round(s.rounds)));
  return { from, to, rounds };
}

/**
 * ¿Cierra la serie `k` una escalera? Sí si es la última o la siguiente no sube
 * (vuelve a empezar).
 */
export const closesLadder = (reps: number[], k: number) => !(k + 1 < reps.length && reps[k + 1] > reps[k]);

/** Descanso después de la serie `k`: 15 s entre peldaños y el del ejercicio al acabar la escalera. */
export const ladderRestAfter = (reps: number[], k: number, roundRestSec: number | null): number | null =>
  closesLadder(reps, k) ? roundRestSec : LADDER_RUNG_REST_SEC;

/** Índices de las series agrupados por escalera: [[0..4], [5..9]]. */
export function ladderRounds(reps: number[]): number[][] {
  const out: number[][] = [];
  reps.forEach((_, k) => {
    if (!out.length || reps[k] <= reps[k - 1]) out.push([]);
    out[out.length - 1].push(k);
  });
  return out;
}

/** «Escalera 3→7 × 2» (o los peldaños tal cual si no es regular). */
export function ladderLine(reps: number[]): string {
  const s = ladderShape(reps);
  if (!s) return `Escalera ${reps.join('-')}`;
  return `Escalera ${s.from}→${s.to}${s.rounds > 1 ? ` × ${s.rounds}` : ''}`;
}
