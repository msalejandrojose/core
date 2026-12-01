import type { ActivityKind } from '../entities/performance.entity';
import type {
  ActualSession,
  PlanLoad,
  PlannedSession,
} from '../entities/plan.entity';
import { shiftDay } from './calendar';

/**
 * Plan semanal: plantillas de sesión, estado de cada día y dieta según la
 * carga. Dominio puro.
 */

// ------------------------------ Plantillas --------------------------------

export interface PlanTemplate {
  code: string;
  title: string;
  /** Nombre corto para el selector. */
  short: string;
  kind: ActivityKind;
  load: PlanLoad;
  durationMin: number | null;
  distanceM: number | null;
  structure: Record<string, unknown> | null;
}

/** Sesiones tipo con las que se monta una semana en dos toques. */
export const PLAN_TEMPLATES: readonly PlanTemplate[] = [
  {
    code: 'fsup',
    title: 'Fuerza · tren superior',
    short: 'Fuerza superior',
    kind: 'STRENGTH',
    load: 'MEDIUM',
    durationMin: 50,
    distanceM: null,
    structure: null,
  },
  {
    code: 'fpie',
    title: 'Fuerza · pierna y core',
    short: 'Fuerza pierna',
    kind: 'STRENGTH',
    load: 'MEDIUM',
    durationMin: 45,
    distanceM: null,
    structure: null,
  },
  {
    code: 'gym',
    title: 'Gimnasio',
    short: 'Gimnasio',
    kind: 'STRENGTH',
    load: 'MEDIUM',
    durationMin: 60,
    distanceM: null,
    structure: null,
  },
  // Deportes de equipo y raqueta (TASK-429): la semana real de mucha gente.
  {
    code: 'futsal',
    title: 'Fútbol sala',
    short: 'Futsal',
    kind: 'OTHER',
    load: 'HIGH',
    durationMin: 60,
    distanceM: null,
    structure: null,
  },
  {
    code: 'f7',
    title: 'Fútbol 7',
    short: 'Fútbol 7',
    kind: 'OTHER',
    load: 'HIGH',
    durationMin: 60,
    distanceM: null,
    structure: null,
  },
  {
    code: 'futbol',
    title: 'Fútbol',
    short: 'Fútbol',
    kind: 'OTHER',
    load: 'HIGH',
    durationMin: 90,
    distanceM: null,
    structure: null,
  },
  {
    code: 'padel',
    title: 'Pádel',
    short: 'Pádel',
    kind: 'OTHER',
    load: 'MEDIUM',
    durationMin: 90,
    distanceM: null,
    structure: null,
  },
  {
    code: 'z2',
    title: 'Rodaje Z2',
    short: 'Rodaje Z2',
    kind: 'RUN',
    load: 'MEDIUM',
    durationMin: 45,
    distanceM: null,
    structure: null,
  },
  {
    code: 'series',
    title: 'Series 6 × 800 m',
    short: 'Series',
    kind: 'RUN',
    load: 'HIGH',
    durationMin: 55,
    distanceM: null,
    structure: { reps: 6, repDistanceM: 800, recoverySec: 120 },
  },
  {
    code: 'larga',
    title: 'Tirada larga',
    short: 'Tirada larga',
    kind: 'RUN',
    load: 'HIGH',
    durationMin: 80,
    distanceM: null,
    structure: null,
  },
  {
    code: 'bici',
    title: 'Bici suave',
    short: 'Bici',
    kind: 'CYCLE',
    load: 'LOW',
    durationMin: 60,
    distanceM: null,
    structure: null,
  },
  {
    code: 'mov',
    title: 'Movilidad',
    short: 'Movilidad',
    kind: 'OTHER',
    load: 'LOW',
    durationMin: 15,
    distanceM: null,
    structure: null,
  },
  {
    code: 'rest',
    title: 'Descanso',
    short: 'Descanso',
    kind: 'OTHER',
    load: 'REST',
    durationMin: null,
    distanceM: null,
    structure: null,
  },
];

export function templateByCode(code: string): PlanTemplate | undefined {
  return PLAN_TEMPLATES.find((t) => t.code === code);
}

/** Semana tipo (lunes a domingo) para empezar sin plan. */
export const DEFAULT_WEEK: readonly string[] = [
  'fsup',
  'z2',
  'mov',
  'z2',
  'series',
  'fpie',
  'larga',
];

// ------------------------------- Calendario -------------------------------

/** Lunes de la semana de `day`. */
export function mondayOf(day: string): string {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = domingo
  return shiftDay(day, -((dow + 6) % 7));
}

/** Los siete días (lunes a domingo) de la semana de `day`. */
export function weekDays(day: string): string[] {
  const monday = mondayOf(day);
  return Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
}

/** Semana ISO 8601 (la que contiene el jueves). */
export function isoWeek(day: string): number {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return (
    1 +
    Math.round(
      ((d.getTime() - firstThursday.getTime()) / 86_400_000 -
        3 +
        ((firstThursday.getUTCDay() + 6) % 7)) /
        7,
    )
  );
}

// ------------------------------ Estado del día ----------------------------

export type DayStatus =
  /** Hecha: marcada a mano o con un entreno real de la misma disciplina. */
  | 'DONE'
  /** Es hoy y aún no está hecha. */
  | 'TODAY'
  /** Día futuro con sesión. */
  | 'PLANNED'
  /** Día pasado con sesión sin hacer. */
  | 'MISSED'
  /** Se decidió no hacerla. */
  | 'SKIPPED'
  /** Descanso planificado. */
  | 'REST'
  /** Sin nada planificado. */
  | 'FREE';

/** Una sesión planificada con su estado: un día puede tener varias. */
export interface DaySession extends PlannedSession {
  status: DayStatus;
  /** Entreno real que la cumple. */
  actual: ActualSession | null;
  /** true si se dio por hecha sola, por un entreno registrado. */
  autoCompleted: boolean;
}

export interface WeekDay {
  day: string;
  /**
   * La sesión principal del día: la primera pendiente o, si todas están
   * hechas, la primera. Con una sola sesión, esa.
   */
  planned: PlannedSession | null;
  /** Todas las sesiones del día, en orden (puede haber varias). */
  sessions: DaySession[];
  status: DayStatus;
  /** Entreno real que cumple la sesión, o el del día si no había plan. */
  actual: ActualSession | null;
  /** true si la sesión se dio por hecha sola, por un entreno registrado. */
  autoCompleted: boolean;
  /**
   * Todos los entrenos registrados ese día (cumplan o no el plan), en orden.
   * La tira de la semana los usa para enseñar el deporte que hiciste.
   */
  workouts: ActualSession[];
}

/** Un entreno real cumple una sesión si es de la misma disciplina. */
function matches(planned: PlannedSession, actual: ActualSession): boolean {
  return planned.kind === actual.kind;
}

export function dayStatus(
  planned: PlannedSession | null,
  actuals: ActualSession[],
  day: string,
  today: string,
): Pick<WeekDay, 'status' | 'actual' | 'autoCompleted'> {
  if (!planned) {
    return { status: 'FREE', actual: actuals[0] ?? null, autoCompleted: false };
  }
  if (planned.load === 'REST') {
    return { status: 'REST', actual: actuals[0] ?? null, autoCompleted: false };
  }
  const linked = actuals.find((a) => a.id === planned.completedSessionId);
  const matched = linked ?? actuals.find((a) => matches(planned, a)) ?? null;
  if (planned.completedAt || matched) {
    return {
      status: 'DONE',
      actual: matched,
      autoCompleted: !planned.completedAt,
    };
  }
  if (planned.skipped)
    return { status: 'SKIPPED', actual: null, autoCompleted: false };
  const status: DayStatus =
    day < today ? 'MISSED' : day === today ? 'TODAY' : 'PLANNED';
  return { status, actual: null, autoCompleted: false };
}

export interface WeekSummary {
  /** Sesiones planificadas que no son descanso. */
  planned: number;
  done: number;
  missed: number;
  plannedMinutes: number;
}

export interface WeekView {
  from: string;
  to: string;
  isoWeek: number;
  days: WeekDay[];
  summary: WeekSummary;
}

/** Carga más alta entre las sesiones de un día (la que manda en la dieta). */
export function dayLoad(sessions: { load: PlanLoad }[]): PlanLoad {
  return sessions.reduce<PlanLoad>(
    (top, s) => (LOAD_EXTRA_KCAL[s.load] > LOAD_EXTRA_KCAL[top] ? s.load : top),
    'REST',
  );
}

/**
 * Carga que supone lo que de verdad se ha entrenado ese día, por los minutos
 * totales: así un día con un entreno que no estaba en el plan (o más largo de
 * lo previsto) también pide más comida. Menos de 20 min no cuenta.
 */
export function workoutsLoad(workouts: { durationSec: number }[]): PlanLoad {
  const minutes = workouts.reduce((s, w) => s + w.durationSec, 0) / 60;
  if (minutes < 20) return 'REST';
  if (minutes < 40) return 'LOW';
  if (minutes < 75) return 'MEDIUM';
  return 'HIGH';
}

/** Carga de un día para la dieta: la mayor entre lo planificado (sin las saltadas) y lo entrenado. */
export function dietDayLoad(day: {
  sessions: { load: PlanLoad; status: DayStatus }[];
  workouts: { durationSec: number }[];
}): PlanLoad {
  const planned = dayLoad(day.sessions.filter((s) => s.status !== 'SKIPPED'));
  const done = workoutsLoad(day.workouts);
  return LOAD_EXTRA_KCAL[done] > LOAD_EXTRA_KCAL[planned] ? done : planned;
}

const PENDING: DayStatus[] = ['TODAY', 'PLANNED', 'MISSED'];

export function buildWeek(
  day: string,
  today: string,
  planned: PlannedSession[],
  actuals: ActualSession[],
): WeekView {
  const dates = weekDays(day);
  const days = dates.map((date): WeekDay => {
    const ofDay = actuals.filter((a) => a.day === date);
    // Cada entreno real cumple una sola sesión (si hay dos de fútbol planificadas,
    // un partido no las da por hechas a las dos).
    const used = new Set<string>();
    const sessions = planned
      .filter((x) => x.day === date)
      .map((p): DaySession => {
        const st = dayStatus(
          p,
          ofDay.filter((a) => !used.has(a.id)),
          date,
          today,
        );
        if (st.status === 'DONE' && st.actual) used.add(st.actual.id);
        return { ...p, ...st };
      });
    const work = sessions.filter((x) => x.status !== 'REST');
    const primary =
      sessions.find((x) => PENDING.includes(x.status)) ?? sessions[0] ?? null;
    const allDone = work.length > 0 && work.every((x) => x.status === 'DONE');
    const status: DayStatus = !primary
      ? 'FREE'
      : allDone
        ? 'DONE'
        : primary.status;
    return {
      day: date,
      planned: primary ? plannedOf(primary) : null,
      sessions,
      status,
      actual: primary?.actual ?? ofDay[0] ?? null,
      autoCompleted: primary?.autoCompleted ?? false,
      workouts: ofDay,
    };
  });
  const sessions = days.flatMap((d) =>
    d.sessions.filter((x) => x.load !== 'REST'),
  );
  return {
    from: dates[0],
    to: dates[6],
    isoWeek: isoWeek(day),
    days,
    summary: {
      planned: sessions.length,
      done: sessions.filter((x) => x.status === 'DONE').length,
      missed: sessions.filter((x) => x.status === 'MISSED').length,
      plannedMinutes: sessions.reduce(
        (m, x) => m + (x.plannedDurationMin ?? 0),
        0,
      ),
    },
  };
}

/** La sesión sin el estado calculado (para `planned`, que siempre fue una sesión pura). */
function plannedOf(s: DaySession): PlannedSession {
  const { status: _s, actual: _a, autoCompleted: _c, ...rest } = s;
  void _s;
  void _a;
  void _c;
  return rest;
}

// --------------------------------- Dieta ----------------------------------

/** kcal que pide de más cada carga respecto a un día de descanso. */
export const LOAD_EXTRA_KCAL: Record<PlanLoad, number> = {
  REST: 0,
  LOW: 200,
  MEDIUM: 450,
  HIGH: 800,
};
/** Parte de las kcal del día que va a grasa. */
const FAT_SHARE = 0.25;

export interface DayDiet {
  day: string;
  load: PlanLoad;
  kcalTarget: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /**
   * kcal de entreno que cuentan ese día (las ya hechas, con el porcentaje que
   * la persona haya elegido contar). Suman al objetivo igual que en Hoy.
   */
  exerciseKcal: number;
}

/**
 * Reparte las calorías de la semana según la carga de cada día.
 *
 * El objetivo diario del perfil ya incluye tu actividad media, así que no se
 * SUMA nada: se redistribuye. Cada día recibe la base más su extra menos el
 * extra medio de la semana, de modo que la semana suma exactamente 7 × base.
 * Los días duros comen más y los de descanso menos.
 *
 * Macros: proteína fija (la del perfil), 25 % de las kcal en grasa y el resto
 * en hidratos, que es lo que sube y baja con la carga.
 */
export function weekDiet(
  days: { day: string; load: PlanLoad }[],
  baseKcal: number,
  proteinG: number,
  exerciseKcal: Record<string, number> = {},
): DayDiet[] {
  const meanExtra =
    days.reduce((s, d) => s + LOAD_EXTRA_KCAL[d.load], 0) / (days.length || 1);
  return days.map(({ day, load }) => {
    const kcalTarget = Math.round(baseKcal + LOAD_EXTRA_KCAL[load] - meanExtra);
    const fatG = Math.round((kcalTarget * FAT_SHARE) / 9);
    const carbsG = Math.max(
      0,
      Math.round((kcalTarget - proteinG * 4 - fatG * 9) / 4),
    );
    return {
      day,
      load,
      kcalTarget,
      proteinG: Math.round(proteinG),
      carbsG,
      fatG,
      exerciseKcal: exerciseKcal[day] ?? 0,
    };
  });
}
