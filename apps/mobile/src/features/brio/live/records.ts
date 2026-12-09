import { doneSets, isAssisted, repSets, type LiveExercise, type LiveWorkout, type SetRecord } from './live-workout';

/**
 * Marcas personales y músculos trabajados de un entreno terminado. Todo puro:
 * la pantalla trae del histórico lo mejor que habías hecho en cada ejercicio
 * (antes de guardar el entreno de hoy) y aquí se compara.
 */

/** Lo mejor de cada ejercicio antes de hoy, del análisis de fuerza de la API. */
export interface ExerciseBest {
  /** Mayor peso movido en una serie de trabajo. */
  heaviestKg: number | null;
  /** Mejor serie (por e1RM). */
  bestSet: { weightKg: number; reps: number } | null;
  /** Más repeticiones en una serie, de todas las sesiones. */
  maxReps: number | null;
  /** Menos peso (ayuda) usado en una serie de trabajo; 0 = sin ayuda. Solo cuenta en los ejercicios asistidos. */
  lightestKg?: number | null;
}

export type RecordKind = SetRecord;

export interface RecordHit {
  exerciseId: string;
  name: string;
  kind: RecordKind;
  /** Lo de hoy y lo anterior (kg, kg estimados o repeticiones). */
  value: number;
  previous: number;
  /** La serie de hoy que la bate. */
  weightKg: number;
  reps: number;
}

/** Epley, con un tope de repeticiones: más allá no es una estimación fiable. */
export const epley = (weightKg: number, reps: number): number => (reps <= 1 ? weightKg : weightKg * (1 + Math.min(reps, 12) / 30));

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Marcas que bate el entreno. Un ejercicio sin histórico no cuenta (la primera
 * vez todo sería récord). Por ejercicio sale una sola marca: el peso máximo si
 * lo has subido; si no, el mejor 1RM estimado; y en peso corporal, las
 * repeticiones.
 */
export function detectRecords(w: LiveWorkout, bests: Map<string, ExerciseBest | null>): RecordHit[] {
  const hits: RecordHit[] = [];
  for (const e of w.exercises) {
    if (e.measure !== 'REPS') continue;
    const best = bests.get(e.exerciseId);
    if (!best) continue;
    const sets = doneSets(e).filter((s) => !s.isWarmup && s.reps >= 1);
    if (!sets.length) continue;

    // Asistidos: el peso es la ayuda, así que la marca es usar MENOS (o repetir más con la misma).
    if (isAssisted(e)) {
      const lightest = best.lightestKg;
      if (lightest === null || lightest === undefined) continue;
      const low = sets.reduce((a, s) => (s.weightKg < a.weightKg || (s.weightKg === a.weightKg && s.reps > a.reps) ? s : a));
      if (low.weightKg < lightest) {
        hits.push({ exerciseId: e.exerciseId, name: e.name, kind: 'assist', value: low.weightKg, previous: lightest, weightKg: low.weightKg, reps: low.reps });
      } else if (best.maxReps !== null && low.weightKg === lightest && low.reps > best.maxReps) {
        hits.push({ exerciseId: e.exerciseId, name: e.name, kind: 'reps', value: low.reps, previous: best.maxReps, weightKg: low.weightKg, reps: low.reps });
      }
      continue;
    }

    const withWeight = sets.filter((s) => s.weightKg > 0);
    if (withWeight.length && best.heaviestKg !== null) {
      const top = withWeight.reduce((a, s) => (s.weightKg > a.weightKg || (s.weightKg === a.weightKg && s.reps > a.reps) ? s : a));
      if (top.weightKg > best.heaviestKg) {
        hits.push({
          exerciseId: e.exerciseId,
          name: e.name,
          kind: 'weight',
          value: top.weightKg,
          previous: best.heaviestKg,
          weightKg: top.weightKg,
          reps: top.reps,
        });
        continue;
      }
      if (best.bestSet) {
        const prev = epley(best.bestSet.weightKg, best.bestSet.reps);
        const top1 = withWeight.reduce((a, s) => (epley(s.weightKg, s.reps) > epley(a.weightKg, a.reps) ? s : a));
        const today = epley(top1.weightKg, top1.reps);
        if (today > prev + 0.05) {
          hits.push({
            exerciseId: e.exerciseId,
            name: e.name,
            kind: 'e1rm',
            value: round1(today),
            previous: round1(prev),
            weightKg: top1.weightKg,
            reps: top1.reps,
          });
          continue;
        }
      }
    }
    if (!withWeight.length && best.maxReps !== null) {
      const top = Math.max(...sets.map((s) => s.reps));
      if (top > best.maxReps) {
        hits.push({
          exerciseId: e.exerciseId,
          name: e.name,
          kind: 'reps',
          value: top,
          previous: best.maxReps,
          weightKg: 0,
          reps: top,
        });
      }
    }
  }
  return hits;
}

export interface MuscleLoad {
  /** Músculo → carga relativa de 0 a 1 (el más trabajado vale 1). */
  values: Record<string, number>;
  /** Series «efectivas» por músculo, ordenadas de más a menos (sin calentamientos). */
  ranking: { muscle: string; sets: number }[];
}

/**
 * Qué músculos has trabajado hoy: cada serie de trabajo suma a cada músculo
 * del ejercicio según su peso (1 principal, 0,5 secundario, 0,25 indirecto).
 */
export function muscleLoad(w: LiveWorkout, muscles: Map<string, { muscle: string; weight: number }[]>): MuscleLoad {
  const raw: Record<string, number> = {};
  for (const e of w.exercises) {
    const n = doneSets(e).filter((s) => !s.isWarmup).length;
    if (!n) continue;
    for (const m of muscles.get(e.exerciseId) ?? []) raw[m.muscle] = (raw[m.muscle] ?? 0) + n * m.weight;
  }
  const max = Math.max(0, ...Object.values(raw));
  const values: Record<string, number> = {};
  for (const [m, v] of Object.entries(raw)) values[m] = max ? Math.round((v / max) * 100) / 100 : 0;
  const ranking = Object.entries(raw)
    .map(([muscle, sets]) => ({ muscle, sets: Math.round(sets * 10) / 10 }))
    .sort((a, b) => b.sets - a.sets);
  return { values, ranking };
}

/**
 * ¿Bate esta serie una marca? Se compara con lo mejor de antes de hoy y con lo
 * ya hecho hoy en el ejercicio (la medalla es para la primera serie que supera
 * el máximo, no para todas las siguientes). Sin histórico, nunca: la primera
 * vez todo sería récord.
 */
export function recordForSet(e: LiveExercise, k: number, best: ExerciseBest | null | undefined): RecordKind | null {
  if (!best || e.measure !== 'REPS') return null;
  const all = repSets(e);
  const set = all.find((s) => s.k === k);
  if (!set || set.warmup) return null;
  const before = all.filter((s) => s.k !== k && s.done && !s.warmup);

  // Asistidos: gana quien usa menos ayuda (0 = sin ayuda) o, con la misma, más repeticiones.
  if (isAssisted(e)) {
    if (best.lightestKg === null || best.lightestKg === undefined) return null;
    const lightest = Math.min(best.lightestKg, ...before.map((s) => s.weightKg));
    if (set.weightKg < lightest) return 'assist';
    const mostReps = Math.max(best.maxReps ?? 0, ...before.filter((s) => s.weightKg <= lightest).map((s) => s.reps));
    return best.maxReps !== null && set.weightKg === lightest && set.reps > mostReps ? 'reps' : null;
  }

  if (set.weightKg > 0) {
    const heaviest = Math.max(best.heaviestKg ?? 0, ...before.map((s) => s.weightKg));
    if (best.heaviestKg !== null && set.weightKg > heaviest) return 'weight';
    if (best.bestSet) {
      const prev = Math.max(epley(best.bestSet.weightKg, best.bestSet.reps), ...before.filter((s) => s.weightKg > 0).map((s) => epley(s.weightKg, s.reps)));
      if (epley(set.weightKg, set.reps) > prev + 0.05) return 'e1rm';
    }
    return null;
  }
  const mostReps = Math.max(best.maxReps ?? 0, ...before.filter((s) => s.weightKg === 0).map((s) => s.reps));
  return best.maxReps !== null && set.reps > mostReps ? 'reps' : null;
}
