import { describe, expect, it } from 'vitest';
import type { Progress } from '../api';
import type { PlanDay } from '../plan/plan.api';
import { monthStats, monthWeeks, monthsBack, weekSummary } from './month-stats';

const day = (d: string, workouts: { title: string; min: number; km?: number }[] = []): PlanDay =>
  ({
    day: d,
    planned: null,
    status: workouts.length ? 'DONE' : 'FREE',
    actual: null,
    autoCompleted: false,
    workouts: workouts.map((w, i) => ({ id: `${d}-${i}`, kind: 'STRENGTH', title: w.title, durationSec: w.min * 60, distanceM: w.km ? w.km * 1000 : null })),
  }) as PlanDay;

describe('semanas de un mes', () => {
  it('diciembre de 2026 va de la semana del 30 nov a la del 28 dic, con los días de fuera marcados', () => {
    const rows = monthWeeks('2026-12-01');
    expect(rows.map((r) => r.from)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
    expect(rows[0].days.map((d) => d.inMonth)).toEqual([false, true, true, true, true, true, true]);
    expect(rows[4].days.map((d) => d.inMonth)).toEqual([true, true, true, true, false, false, false]);
    expect(rows[0].isoWeek).toBe(49);
  });

  it('un mes que empieza en lunes y acaba en domingo tiene semanas completas', () => {
    const rows = monthWeeks('2026-06-01');
    expect(rows[0].days.every((d) => d.inMonth)).toBe(true);
    expect(rows).toHaveLength(5);
  });
});

describe('estadísticas del mes', () => {
  const plan = new Map<string, PlanDay>(
    [
      day('2026-11-30', [{ title: 'Gimnasio', min: 60 }]), // fuera del mes
      day('2026-12-01', [{ title: 'Gimnasio', min: 70 }]),
      day('2026-12-03', [{ title: 'Rodaje', min: 40, km: 8 }, { title: 'Gimnasio', min: 30 }]),
      day('2026-12-10', [{ title: 'Rodaje', min: 50, km: 10.5 }]),
      day('2026-12-02'),
    ].map((d) => [d.day, d]),
  );
  const progress = {
    from: '2026-12-01',
    to: '2026-12-31',
    weights: [{ day: '2026-12-01', weightKg: 80.2 }, { day: '2026-12-20', weightKg: 79.0 }],
    days: [
      { day: '2026-12-01', kcalIn: 2000, kcalBurned: 400, mealsLogged: 3 },
      { day: '2026-12-02', kcalIn: 0, kcalBurned: 0, mealsLogged: 0 },
      { day: '2026-12-03', kcalIn: 2400, kcalBurned: 500, mealsLogged: 4 },
    ],
  } as unknown as Progress;

  it('cuenta entrenos, tiempo, km y días entrenados solo del mes', () => {
    const s = monthStats('2026-12-01', plan, progress);
    expect(s).toMatchObject({ workouts: 4, minutes: 190, km: 18.5, trainedDays: 3 });
    expect(s.sports.map((x) => [x.name, x.count])).toEqual([['Gimnasio', 2], ['Rodaje', 2]]);
    expect(s.sports.find((x) => x.name === 'Rodaje')).toMatchObject({ minutes: 90, km: 18.5 });
  });

  it('la semana con más entrenos y las calorías', () => {
    const s = monthStats('2026-12-01', plan, progress);
    // La semana del 30 nov: 3 entrenos dentro del mes (el del 30 nov no cuenta).
    expect(s.bestWeek).toEqual({ isoWeek: 49, workouts: 3 });
    expect(s.kcalBurned).toBe(900);
    // Solo cuentan los días con comidas apuntadas.
    expect(s.avgKcalIn).toBe(2200);
    expect(s.daysLogged).toBe(2);
  });

  it('el peso: primero, último y diferencia', () => {
    expect(monthStats('2026-12-01', plan, progress)).toMatchObject({ weightStart: 80.2, weightEnd: 79, weightDelta: -1.2 });
    expect(monthStats('2026-12-01', plan, null)).toMatchObject({ weightStart: null, weightDelta: null, avgKcalIn: null });
  });

  it('un mes sin nada sale a cero sin romper', () => {
    const s = monthStats('2026-10-01', plan, progress);
    expect(s).toMatchObject({ workouts: 0, minutes: 0, km: 0, trainedDays: 0, sports: [], bestWeek: null });
  });

  it('el resumen de una semana solo cuenta los días del mes', () => {
    const rows = monthWeeks('2026-12-01');
    expect(weekSummary(rows[0], plan)).toEqual({ workouts: 3, minutes: 140 });
  });
});

describe('meses para elegir', () => {
  it('del actual hacia atrás, cruzando el año', () => {
    expect(monthsBack('2026-02-14', 4)).toEqual(['2026-02-01', '2026-01-01', '2025-12-01', '2025-11-01']);
  });
});
