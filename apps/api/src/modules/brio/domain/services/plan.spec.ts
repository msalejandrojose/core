import type { ActualSession, PlannedSession } from '../entities/plan.entity';
import {
  buildWeek,
  dayLoad,
  dietDayLoad,
  workoutsLoad,
  isoWeek,
  mondayOf,
  templateByCode,
  weekDays,
  weekDiet,
} from './plan';

const TODAY = '2026-11-12'; // jueves

function planned(
  day: string,
  data: Partial<PlannedSession> = {},
): PlannedSession {
  return {
    id: `p-${day}`,
    planId: null,
    day,
    kind: 'RUN',
    templateCode: 'z2',
    title: 'Rodaje Z2',
    load: 'MEDIUM',
    startTime: null,
    plannedDurationMin: 45,
    plannedDistanceM: null,
    targetPaceSecPerKm: null,
    structure: null,
    notes: null,
    completedAt: null,
    completedSessionId: null,
    actualNotes: null,
    skipped: false,
    position: 0,
    ...data,
  };
}
const actual = (
  day: string,
  kind: ActualSession['kind'],
  id = `a-${day}`,
): ActualSession => ({
  id,
  day,
  kind,
  title: 'Entreno',
  durationSec: 2700,
  distanceM: 8000,
});

describe('calendario del plan', () => {
  it('la semana va de lunes a domingo', () => {
    expect(mondayOf('2026-11-12')).toBe('2026-11-09');
    expect(mondayOf('2026-11-15')).toBe('2026-11-09'); // domingo
    expect(mondayOf('2026-11-09')).toBe('2026-11-09');
    expect(weekDays(TODAY)).toHaveLength(7);
    expect(weekDays(TODAY)[6]).toBe('2026-11-15');
  });

  it('calcula la semana ISO, también en el cambio de año', () => {
    expect(isoWeek('2026-11-12')).toBe(46);
    expect(isoWeek('2027-01-01')).toBe(53);
    expect(isoWeek('2027-01-04')).toBe(1);
  });
});

describe('buildWeek', () => {
  const status = (w: ReturnType<typeof buildWeek>, day: string) =>
    w.days.find((d) => d.day === day)!;

  it('clasifica cada día según la fecha y lo hecho', () => {
    const w = buildWeek(
      TODAY,
      TODAY,
      [
        planned('2026-11-09'),
        planned('2026-11-10', { completedAt: new Date() }),
        planned('2026-11-11', { skipped: true }),
        planned('2026-11-12'),
        planned('2026-11-13'),
        planned('2026-11-14', {
          load: 'REST',
          kind: 'OTHER',
          title: 'Descanso',
          plannedDurationMin: null,
        }),
      ],
      [],
    );
    expect(w.days.map((d) => d.status)).toEqual([
      'MISSED',
      'DONE',
      'SKIPPED',
      'TODAY',
      'PLANNED',
      'REST',
      'FREE',
    ]);
    expect(w.isoWeek).toBe(46);
    expect(w.summary).toEqual({
      planned: 5,
      done: 1,
      missed: 1,
      plannedMinutes: 225,
    });
  });

  it('da por hecha la sesión si ese día hay un entreno de la misma disciplina', () => {
    const w = buildWeek(
      TODAY,
      TODAY,
      [planned('2026-11-09')],
      [actual('2026-11-09', 'RUN')],
    );
    const d = status(w, '2026-11-09');
    expect(d).toMatchObject({ status: 'DONE', autoCompleted: true });
    expect(d.actual?.id).toBe('a-2026-11-09');
  });

  it('un entreno de otra disciplina no la cumple', () => {
    const w = buildWeek(
      TODAY,
      TODAY,
      [planned('2026-11-09')],
      [actual('2026-11-09', 'STRENGTH')],
    );
    expect(status(w, '2026-11-09').status).toBe('MISSED');
    // …pero el día sigue contando lo que entrenaste, para la tira de la semana.
    expect(status(w, '2026-11-09').workouts.map((a) => a.kind)).toEqual([
      'STRENGTH',
    ]);
  });

  it('prefiere el entreno enlazado a mano', () => {
    const w = buildWeek(
      TODAY,
      TODAY,
      [
        planned('2026-11-09', {
          completedAt: new Date(),
          completedSessionId: 'elegido',
        }),
      ],
      [
        actual('2026-11-09', 'RUN', 'otro'),
        actual('2026-11-09', 'RUN', 'elegido'),
      ],
    );
    expect(status(w, '2026-11-09')).toMatchObject({ autoCompleted: false });
    expect(status(w, '2026-11-09').actual?.id).toBe('elegido');
  });

  it('en un día sin plan enseña lo que se entrenó', () => {
    const w = buildWeek(TODAY, TODAY, [], [actual('2026-11-10', 'CYCLE')]);
    expect(status(w, '2026-11-10')).toMatchObject({ status: 'FREE' });
    expect(status(w, '2026-11-10').actual?.kind).toBe('CYCLE');
  });
});

describe('weekDiet', () => {
  const week = weekDays(TODAY).map((day, i) => ({
    day,
    load: (
      ['MEDIUM', 'MEDIUM', 'LOW', 'MEDIUM', 'HIGH', 'REST', 'HIGH'] as const
    )[i],
  }));

  it('redistribuye sin cambiar el total de la semana', () => {
    const diet = weekDiet(week, 2500, 150);
    const total = diet.reduce((s, d) => s + d.kcalTarget, 0);
    expect(Math.abs(total - 7 * 2500)).toBeLessThanOrEqual(4);
    const of = (load: string) => diet.find((d) => d.load === load)!.kcalTarget;
    expect(of('HIGH') - of('REST')).toBe(800);
    expect(of('HIGH')).toBeGreaterThan(2500);
    expect(of('REST')).toBeLessThan(2500);
  });

  it('mantiene la proteína y mueve los hidratos con la carga', () => {
    const diet = weekDiet(week, 2500, 150);
    const high = diet.find((d) => d.load === 'HIGH')!;
    const rest = diet.find((d) => d.load === 'REST')!;
    expect(high.proteinG).toBe(150);
    expect(rest.proteinG).toBe(150);
    expect(high.carbsG).toBeGreaterThan(rest.carbsG);
    // Las kcal de los macros cuadran con el objetivo del día.
    expect(
      Math.abs(
        high.proteinG * 4 + high.carbsG * 4 + high.fatG * 9 - high.kcalTarget,
      ),
    ).toBeLessThan(10);
  });

  it('con todos los días iguales, cada día es la base', () => {
    const flat = weekDiet(
      week.map((d) => ({ ...d, load: 'MEDIUM' as const })),
      2400,
      140,
    );
    expect(flat.every((d) => d.kcalTarget === 2400)).toBe(true);
  });
});

describe('plantillas', () => {
  it('existen las de la semana tipo', () => {
    expect(templateByCode('series')).toMatchObject({
      kind: 'RUN',
      load: 'HIGH',
    });
    expect(templateByCode('nope')).toBeUndefined();
  });
});

describe('varias sesiones el mismo día', () => {
  const day = '2026-11-14'; // sábado
  const cell = (w: ReturnType<typeof buildWeek>) =>
    w.days.find((d) => d.day === day)!;

  it('las enseña todas, en orden, y la principal es la primera pendiente', () => {
    const w = buildWeek(
      TODAY,
      TODAY,
      [
        planned(day, {
          id: 'a',
          kind: 'STRENGTH',
          title: 'Pierna',
          position: 0,
        }),
        planned(day, { id: 'b', kind: 'RUN', title: 'Rodaje', position: 1 }),
      ],
      [],
    );
    expect(cell(w).sessions.map((s) => s.title)).toEqual(['Pierna', 'Rodaje']);
    expect(cell(w).planned?.title).toBe('Pierna');
    expect(cell(w).status).toBe('PLANNED');
    expect(w.summary.planned).toBe(2);
  });

  it('un entreno real cumple una sola sesión: dos de fuerza, un solo gimnasio', () => {
    const w = buildWeek(
      TODAY,
      '2026-11-15',
      [
        planned(day, {
          id: 'a',
          kind: 'STRENGTH',
          title: 'Pierna',
          position: 0,
        }),
        planned(day, {
          id: 'b',
          kind: 'STRENGTH',
          title: 'Brazo',
          position: 1,
        }),
      ],
      [actual(day, 'STRENGTH', 'g1')],
    );
    expect(cell(w).sessions.map((s) => s.status)).toEqual(['DONE', 'MISSED']);
    // Queda una pendiente: el día no está completo y la principal es la pendiente.
    expect(cell(w).status).toBe('MISSED');
    expect(cell(w).planned?.title).toBe('Brazo');
    expect(w.summary).toMatchObject({ planned: 2, done: 1, missed: 1 });
  });

  it('con todas hechas, el día está hecho', () => {
    const w = buildWeek(
      TODAY,
      '2026-11-15',
      [
        planned(day, { id: 'a', kind: 'STRENGTH', position: 0 }),
        planned(day, { id: 'b', kind: 'RUN', position: 1 }),
      ],
      [actual(day, 'STRENGTH', 'g1'), actual(day, 'RUN', 'r1')],
    );
    expect(cell(w).status).toBe('DONE');
  });

  it('la dieta usa la carga más alta del día', () => {
    expect(
      dayLoad([{ load: 'LOW' }, { load: 'HIGH' }, { load: 'MEDIUM' }]),
    ).toBe('HIGH');
    expect(dayLoad([])).toBe('REST');
  });

  it('un entreno hecho sube la carga del día aunque no estuviera planificado', () => {
    expect(workoutsLoad([{ durationSec: 10 * 60 }])).toBe('REST');
    expect(workoutsLoad([{ durationSec: 30 * 60 }])).toBe('LOW');
    expect(workoutsLoad([{ durationSec: 60 * 60 }])).toBe('MEDIUM');
    expect(
      workoutsLoad([{ durationSec: 50 * 60 }, { durationSec: 40 * 60 }]),
    ).toBe('HIGH');
    expect(
      dietDayLoad({ sessions: [], workouts: [{ durationSec: 60 * 60 }] }),
    ).toBe('MEDIUM');
  });

  it('manda la mayor carga entre lo planificado y lo entrenado; lo saltado no cuenta', () => {
    expect(
      dietDayLoad({
        sessions: [{ load: 'HIGH', status: 'DONE' }],
        workouts: [{ durationSec: 30 * 60 }],
      }),
    ).toBe('HIGH');
    expect(
      dietDayLoad({
        sessions: [{ load: 'HIGH', status: 'SKIPPED' }],
        workouts: [],
      }),
    ).toBe('REST');
  });

  it('la dieta lleva las kcal de entreno ya hechas de cada día', () => {
    const diet = weekDiet(
      [
        { day: '2026-11-09', load: 'MEDIUM' },
        { day: '2026-11-10', load: 'REST' },
      ],
      2200,
      160,
      { '2026-11-09': 420 },
    );
    expect(diet.map((d) => d.exerciseKcal)).toEqual([420, 0]);
  });
});
