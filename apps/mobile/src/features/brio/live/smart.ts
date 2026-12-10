import { normalizeGroups } from '../routines/supersets';
import type { Exercise } from '../performance/perf.api';
import { EMPTY_LIVE_SET, isAssisted, type LiveExercise, type LiveSet, type LiveWorkout, type PreviousSets } from './live-workout';

/**
 * Ayudas del entreno en vivo: el peso que toca hoy, el calentamiento, un
 * ejercicio parecido si la máquina está ocupada, el teclado de ±2,5 y el
 * arrastrar para ordenar o juntar en superserie. Todo puro.
 */

/** Un número como en la app: coma decimal y como mucho dos decimales. */
export const fmtKg = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
const num = (v: string | undefined) => {
  if (v === undefined) return null;
  const n = Number(v.replace(',', '.'));
  return v.trim() !== '' && Number.isFinite(n) ? n : null;
};
/** Redondea al múltiplo de `step` más cercano (2,5 kg por defecto). */
export const roundTo = (n: number, step = 2.5) => Math.round(n / step) * step;

/** Lo que sube o baja el peso de un salto: 1 kg en pesos pequeños (mancuernas), 2,5 kg en el resto. */
export const weightStep = (kg: number) => (kg > 0 && kg < 20 ? 1 : 2.5);

export interface WeightSuggestion {
  kg: number;
  /** Sube (o, en asistidos, baja la ayuda) respecto a la última vez. */
  progress: boolean;
  why: string;
}

const workSets = (e: LiveExercise) => e.sets.filter((s) => !s.warmup);

/**
 * El peso que toca hoy según la última vez (doble progresión): si hiciste
 * todas las repeticiones previstas con el peso más alto y no ibas al límite
 * (te quedaba al menos una en reserva, o no lo apuntaste), toca subir un
 * salto; si no, repetir hasta completarlas. Solo ejercicios por repeticiones
 * con peso; null si no hay con qué comparar.
 */
export function suggestWeight(e: LiveExercise): WeightSuggestion | null {
  if (e.measure !== 'REPS' || e.method === 'LADDER') return null;
  const prev = e.previous?.sets.filter((s) => s.reps > 0) ?? [];
  if (!prev.length) return null;
  const assisted = isAssisted(e);
  const top = assisted ? Math.min(...prev.map((s) => s.weightKg)) : Math.max(...prev.map((s) => s.weightKg));
  if (!(top > 0)) return null;
  const planned = num(workSets(e)[0]?.reps);
  const target = planned && planned > 0 ? planned : prev[0].reps;
  const atTop = prev.filter((s) => s.weightKg === top);
  const hit = atTop.every((s) => s.reps >= target);
  const rirs = atTop.map((s) => s.rir).filter((r): r is number => typeof r === 'number');
  const limit = rirs.length > 0 && Math.min(...rirs) === 0;
  const step = weightStep(top);
  if (hit && !limit) {
    const kg = assisted ? Math.max(0, top - step) : top + step;
    return {
      kg,
      progress: true,
      why: assisted ? `Completaste las ${target} reps: toca menos ayuda` : `Completaste las ${target} reps la última vez: toca subir`,
    };
  }
  return {
    kg: top,
    progress: false,
    why: hit ? 'La última vez fuiste al límite: repite peso' : `Repite peso hasta completar las ${target} reps`,
  };
}

/** Pone ese peso en las series de trabajo que quedan por hacer. */
export function applyWeight(w: LiveWorkout, i: number, kg: number): LiveWorkout {
  return {
    ...w,
    exercises: w.exercises.map((e, j) =>
      j === i ? { ...e, sets: e.sets.map((s) => (s.done || s.warmup ? s : { ...s, weight: fmtKg(kg) })) } : e,
    ),
  };
}

/** Las series de trabajo pendientes ya llevan ese peso. */
export const hasWeight = (e: LiveExercise, kg: number) =>
  workSets(e)
    .filter((s) => !s.done)
    .every((s) => num(s.weight) === kg);

/**
 * Calentamiento para un peso de trabajo: rampas al 50, 70 y 85 % (menos
 * escalones cuanto menos peso), redondeadas a 2,5 kg. Con menos de 20 kg no
 * hace falta.
 */
export function warmupPlan(workKg: number): { kg: number; reps: number }[] {
  if (!(workKg >= 20)) return [];
  const ramps: [number, number][] =
    workKg >= 60
      ? [
          [0.5, 8],
          [0.7, 5],
          [0.85, 3],
        ]
      : workKg >= 40
        ? [
            [0.5, 8],
            [0.75, 4],
          ]
        : [[0.6, 6]];
  const out: { kg: number; reps: number }[] = [];
  for (const [pct, reps] of ramps) {
    const kg = roundTo(workKg * pct);
    if (kg > 0 && kg < workKg && !out.some((x) => x.kg === kg)) out.push({ kg, reps });
  }
  return out;
}

/** ¿Se le puede poner calentamiento? Por repeticiones, con peso, sin calentamiento ni series hechas. */
export function canWarmUp(e: LiveExercise): boolean {
  if (e.measure !== 'REPS' || isAssisted(e) || e.sets.some((s) => s.warmup || s.done)) return false;
  return warmupPlan(num(workSets(e)[0]?.weight ?? '') ?? 0).length > 0;
}

/** Añade las series de calentamiento delante de las de trabajo. */
export function addWarmups(w: LiveWorkout, i: number): LiveWorkout {
  const e = w.exercises[i];
  if (!e || !canWarmUp(e)) return w;
  const plan = warmupPlan(num(workSets(e)[0].weight) ?? 0);
  const warm: LiveSet[] = plan.map((p) => ({ ...EMPTY_LIVE_SET, weight: fmtKg(p.kg), reps: String(p.reps), warmup: true }));
  return { ...w, exercises: w.exercises.map((x, j) => (j === i ? { ...x, sets: [...warm, ...x.sets] } : x)) };
}

/**
 * Ejercicios parecidos para cambiar uno (máquina ocupada): los que trabajan
 * los mismos músculos en proporción parecida y se miden igual, de más a
 * menos parecido.
 */
export function alternatives(exerciseId: string, catalog: Exercise[], exclude: string[] = [], limit = 6): Exercise[] {
  const me = catalog.find((c) => c.id === exerciseId);
  if (!me || !me.muscles.length) return [];
  const mine = new Map(me.muscles.map((m) => [m.muscle, m.weight] as const));
  const measure = me.measure ?? 'REPS';
  const scored = catalog
    .filter((c) => c.id !== exerciseId && !exclude.includes(c.id) && (c.measure ?? 'REPS') === measure)
    .map((c) => {
      const theirs = new Map(c.muscles.map((m) => [m.muscle, m.weight] as const));
      let common = 0;
      let all = 0;
      for (const k of new Set([...mine.keys(), ...theirs.keys()])) {
        const a = mine.get(k) ?? 0;
        const b = theirs.get(k) ?? 0;
        common += Math.min(a, b);
        all += Math.max(a, b);
      }
      // Que compartan el músculo principal pesa más.
      const primary = me.muscles.filter((m) => m.weight >= 1).some((m) => (theirs.get(m.muscle) ?? 0) >= 1);
      return { c, score: (all ? common / all : 0) + (primary ? 0.25 : 0) };
    })
    .filter((x) => x.score >= 0.5)
    .sort((a, b) => b.score - a.score || a.c.name.localeCompare(b.c.name, 'es'));
  return scored.slice(0, limit).map((x) => x.c);
}

/**
 * Cambia el ejercicio `i` por otro: mismas series y repeticiones, mismo
 * descanso y sitio (superserie incluida); el peso, el de la última vez que
 * hiciste el nuevo. Los calentamientos se quitan (eran para otro peso). Solo
 * si aún no has hecho ninguna serie.
 */
export function swapExercise(
  w: LiveWorkout,
  i: number,
  next: Pick<LiveExercise, 'exerciseId' | 'name' | 'bodyweight' | 'measure' | 'muscles'>,
  previous: PreviousSets | null,
): LiveWorkout {
  const e = w.exercises[i];
  if (!e || e.sets.some((s) => s.done)) return w;
  const top = previous?.sets.length ? Math.max(...previous.sets.map((s) => s.weightKg)) : null;
  const sets = workSets(e).map((s) => ({ ...s, weight: top && top > 0 ? fmtKg(top) : '', pr: undefined }));
  return {
    ...w,
    exercises: w.exercises.map((x, j) => (j === i ? { ...x, ...next, previous, sets: sets.length ? sets : x.sets } : x)),
  };
}

/** Suma (o resta) a un valor del teclado, sin bajar de 0. */
export function stepValue(value: string, delta: number): string {
  const n = num(value) ?? 0;
  return fmtKg(Math.max(0, Math.round((n + delta) * 100) / 100));
}

export type DropZone = 'before' | 'after' | 'join';

/** En qué zona de una fila cae el dedo: arriba o abajo cambian el orden, el centro junta. */
export const zoneAt = (fraction: number): DropZone => (fraction < 0.28 ? 'before' : fraction > 0.72 ? 'after' : 'join');

/**
 * Suelta el ejercicio `from` sobre `target`:
 * - `before`/`after`: lo coloca ahí. Si cae entre dos de la misma superserie,
 *   entra en ella; si no, va suelto.
 * - `join`: lo junta en superserie con `target` (y su grupo, si tiene),
 *   justo detrás del último de ese grupo.
 * Las superseries que se quedan con uno solo se deshacen.
 */
export function dropExercise(w: LiveWorkout, from: number, target: number, zone: DropZone): LiveWorkout {
  const n = w.exercises.length;
  if (from === target || from < 0 || target < 0 || from >= n || target >= n) return w;
  const moved = w.exercises[from];
  const rest = w.exercises.filter((_, j) => j !== from);
  const t = rest.indexOf(w.exercises[target]);
  let exs: LiveExercise[];
  let placed: LiveExercise;
  if (zone === 'join') {
    const fresh = Math.max(0, ...w.exercises.map((e) => e.group ?? 0)) + 1;
    const g = rest[t].group ?? fresh;
    let at = t + 1;
    while (at < rest.length && rest[at].group != null && rest[at].group === rest[t].group) at += 1;
    placed = { ...moved, group: g };
    exs = [...rest.slice(0, at), placed, ...rest.slice(at)];
    exs[t] = { ...exs[t], group: g };
  } else {
    const at = zone === 'before' ? t : t + 1;
    const prev = rest[at - 1];
    const next = rest[at];
    const g = prev && next && prev.group != null && prev.group === next.group ? prev.group : null;
    placed = { ...moved, group: g };
    exs = [...rest.slice(0, at), placed, ...rest.slice(at)];
  }
  const groups = normalizeGroups(exs.map((e) => e.group));
  // El foco sigue al mismo ejercicio, se haya movido él u otro.
  const was = w.focus !== undefined ? w.exercises[w.focus] : undefined;
  const focus = was === undefined ? -1 : was === moved ? exs.indexOf(placed) : exs.findIndex((e, k) => e === was || (zone === 'join' && k === t && was === w.exercises[target]));
  return { ...w, exercises: exs.map((e, k) => ({ ...e, group: groups[k] })), ...(focus >= 0 ? { focus } : {}) };
}

/** Saca el ejercicio `i` de su superserie y lo deja suelto justo detrás de ella. */
export function unlinkExercise(w: LiveWorkout, i: number): LiveWorkout {
  const e = w.exercises[i];
  if (!e || e.group == null) return w;
  let last = i;
  while (last + 1 < w.exercises.length && w.exercises[last + 1].group === e.group) last += 1;
  if (last === i) {
    // Ya es el último: basta con soltarlo del grupo.
    const groups = normalizeGroups(w.exercises.map((x, j) => (j === i ? null : x.group)));
    return { ...w, exercises: w.exercises.map((x, j) => ({ ...x, group: groups[j] })) };
  }
  return dropExercise(w, i, last, 'after');
}
