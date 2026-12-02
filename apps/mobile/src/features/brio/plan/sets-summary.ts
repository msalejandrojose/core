import { formatNumber } from '../format';
import type { DraftExercise } from '../sheets/workout-draft';

/** «4 × 8 · 60 kg» si todas las series son iguales; si no, cada serie («60×8 · 60×6 · 55×8»). */
export function setsSummary(ex: DraftExercise): string {
  const work = ex.sets.filter((s) => !s.warmup);
  const warm = ex.sets.length - work.length;
  const list = work.length ? work : ex.sets;
  const fmt = (n: string) => formatNumber(Number(n), Number.isInteger(Number(n)) ? 0 : 1);
  const kg = (s: { weight: string }) => (Number(s.weight) > 0 ? `${fmt(s.weight)} kg` : 'peso corporal');
  const noWeight = list.every((s) => !(Number(s.weight) > 0));
  const same = list.every((s) => s.weight === list[0].weight && s.reps === list[0].reps);
  const body = same
    ? `${list.length} × ${list[0].reps}${noWeight ? '' : ` · ${kg(list[0])}`}`
    : noWeight
      ? `${list.map((s) => s.reps).join(' · ')} reps`
      : list.map((s) => `${Number(s.weight) > 0 ? fmt(s.weight) : 'PC'}×${s.reps}`).join(' · ');
  return warm ? `${body} (+${warm} de calentamiento)` : body;
}
