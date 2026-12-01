import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Plan, PlannedSession } from '../../domain/entities/plan.entity';
import { BrioActivitySessionNotFoundError } from '../../domain/errors/brio-activity-session-not-found.error';
import { dayInTimezone, shiftDay } from '../../domain/services/calendar';
import {
  invalidWeekSlots,
  weekFromSlots,
  type WeekSlot,
} from '../../domain/services/week-template';
import {
  DEFAULT_WEEK,
  buildWeek,
  dietDayLoad,
  templateByCode,
  weekDays,
  weekDiet,
  type DayDiet,
  type WeekView,
} from '../../domain/services/plan';
import {
  BRIO_ACTIVITY_REPOSITORY,
  type BrioActivityRepositoryPort,
} from '../ports/brio-activity-repository.port';
import {
  BRIO_PLAN_REPOSITORY,
  type PlannedSessionData,
  type BrioPlanRepositoryPort,
  type SavePlanData,
} from '../ports/brio-plan-repository.port';
import {
  BRIO_PROFILE_REPOSITORY,
  type BrioProfileRepositoryPort,
} from '../ports/brio-profile-repository.port';
import {
  BRIO_DIARY_REPOSITORY,
  type BrioDiaryRepositoryPort,
} from '../ports/brio-diary-repository.port';
import {
  BRIO_CONNECTION_PREFS,
  countedExerciseKcal,
  type ConnectionPrefsPort,
} from '../ports/connection-prefs.port';

// Casos de uso del plan de entrenamiento. Van juntos en un archivo porque son
// cortos y comparten el mismo repositorio; cada clase sigue siendo un caso de uso.

/** Días que faltan para la carrera (negativo si ya pasó). */
function daysTo(raceDate: string | null, today: string): number | null {
  if (!raceDate) return null;
  return Math.round((Date.parse(raceDate) - Date.parse(today)) / 86_400_000);
}

export interface PlanWithCountdown extends Plan {
  daysToRace: number | null;
  weeksToRace: number | null;
}

export interface PlanWeek extends WeekView {
  today: string;
  plan: PlanWithCountdown | null;
  /** Calorías y macros de cada día según su carga; null sin objetivo de kcal. */
  diet: DayDiet[] | null;
  /** kcal de referencia: el objetivo diario del perfil. */
  baseKcal: number | null;
}

@Injectable()
export class GetPlanWeekUseCase {
  constructor(
    @Inject(BRIO_PLAN_REPOSITORY)
    private readonly plans: BrioPlanRepositoryPort,
    @Inject(BRIO_PROFILE_REPOSITORY)
    private readonly profiles: BrioProfileRepositoryPort,
    @Inject(BRIO_DIARY_REPOSITORY)
    private readonly diary: BrioDiaryRepositoryPort,
    @Inject(BRIO_CONNECTION_PREFS)
    private readonly prefs: ConnectionPrefsPort,
  ) {}

  async execute(userId: string, day: string | null): Promise<PlanWeek> {
    const profile = await this.profiles.findByUserId(userId);
    const today = dayInTimezone(
      new Date(),
      profile?.timezone ?? 'Europe/Madrid',
    );
    const dates = weekDays(day ?? today);
    const [planned, actuals, plan, logs, prefs] = await Promise.all([
      this.plans.plannedBetween(userId, dates[0], dates[6]),
      this.plans.actualsBetween(userId, dates[0], dates[6]),
      this.plans.findActivePlan(userId),
      this.diary.listDailyLogsBetween(userId, dates[0], dates[6]),
      this.prefs.get(userId),
    ]);
    // Lo mismo que cuenta Hoy: las kcal quemadas por el porcentaje elegido.
    const exerciseKcal = Object.fromEntries(
      logs.map((l) => [
        l.logDate,
        countedExerciseKcal(l.kcalBurned, prefs.exerciseKcalSharePct),
      ]),
    );
    const week = buildWeek(day ?? today, today, planned, actuals);
    const baseKcal = profile?.dailyKcalTarget ?? null;
    const toRace = daysTo(plan?.raceDate ?? null, today);
    return {
      ...week,
      today,
      plan: plan
        ? {
            ...plan,
            daysToRace: toRace,
            weeksToRace: toRace === null ? null : Math.ceil(toRace / 7),
          }
        : null,
      baseKcal,
      diet:
        baseKcal === null
          ? null
          : weekDiet(
              // Un día sin nada planificado ni entrenado cuenta como descanso.
              week.days.map((d) => ({
                day: d.day,
                load: dietDayLoad(d),
              })),
              baseKcal,
              profile?.proteinTargetG ?? 0,
              exerciseKcal,
            ),
    };
  }
}

@Injectable()
export class SavePlanUseCase {
  constructor(
    @Inject(BRIO_PLAN_REPOSITORY)
    private readonly plans: BrioPlanRepositoryPort,
  ) {}

  execute(userId: string, data: SavePlanData): Promise<Plan> {
    return this.plans.saveActivePlan(userId, data);
  }
}

@Injectable()
export class ArchivePlanUseCase {
  constructor(
    @Inject(BRIO_PLAN_REPOSITORY)
    private readonly plans: BrioPlanRepositoryPort,
  ) {}

  async execute(userId: string): Promise<void> {
    await this.plans.archiveActivePlan(userId);
  }
}

/** Datos de una sesión a partir de una plantilla, con los cambios encima. */
export function fromTemplate(
  code: string,
  changes: Partial<PlannedSessionData> = {},
): PlannedSessionData | null {
  const t = templateByCode(code);
  if (!t) return null;
  return {
    kind: t.kind,
    templateCode: t.code,
    title: t.title,
    load: t.load,
    startTime: null,
    plannedDurationMin: t.durationMin,
    plannedDistanceM: t.distanceM,
    targetPaceSecPerKm: null,
    structure: t.structure,
    notes: null,
    ...changes,
  };
}

@Injectable()
export class SetPlannedDayUseCase {
  constructor(
    @Inject(BRIO_PLAN_REPOSITORY)
    private readonly plans: BrioPlanRepositoryPort,
  ) {}

  async execute(
    userId: string,
    day: string,
    data: PlannedSessionData,
  ): Promise<PlannedSession> {
    const plan = await this.plans.findActivePlan(userId);
    return this.plans.upsertPlanned(userId, day, plan?.id ?? null, data);
  }

  /** Otra sesión el mismo día (fútbol por la mañana y gimnasio por la tarde). */
  async add(
    userId: string,
    day: string,
    data: PlannedSessionData,
  ): Promise<PlannedSession> {
    const plan = await this.plans.findActivePlan(userId);
    return this.plans.addPlanned(userId, day, plan?.id ?? null, data);
  }

  /** Cambia una sesión concreta del día. */
  async update(
    userId: string,
    id: string,
    data: PlannedSessionData,
  ): Promise<PlannedSession> {
    const updated = await this.plans.updatePlannedById(userId, id, data);
    if (!updated) throw new NotFoundException('BRIO_PLANNED_SESSION_NOT_FOUND');
    return updated;
  }
}

@Injectable()
export class ClearPlannedDayUseCase {
  constructor(
    @Inject(BRIO_PLAN_REPOSITORY)
    private readonly plans: BrioPlanRepositoryPort,
  ) {}

  async execute(userId: string, day: string): Promise<void> {
    await this.plans.deletePlanned(userId, day);
  }

  /** Quita una sola sesión; las demás del día se quedan. */
  async removeSession(userId: string, id: string): Promise<void> {
    if (!(await this.plans.deletePlannedById(userId, id)))
      throw new NotFoundException('BRIO_PLANNED_SESSION_NOT_FOUND');
  }
}

export interface CompleteDayInput {
  /** true = hecha; false = quitar el check. */
  done: boolean;
  /** Marcarla como «no la voy a hacer». */
  skipped?: boolean;
  /** Entreno real con el que se cumplió. */
  sessionId?: string | null;
  /** Lo que se hizo de verdad: distancia, ritmo, sensaciones. */
  actualNotes?: string | null;
}

/** Check diario: marcar una sesión como hecha (o no) con notas de lo ejecutado. */
@Injectable()
export class CompletePlannedDayUseCase {
  constructor(
    @Inject(BRIO_PLAN_REPOSITORY)
    private readonly plans: BrioPlanRepositoryPort,
    @Inject(BRIO_ACTIVITY_REPOSITORY)
    private readonly activity: BrioActivityRepositoryPort,
  ) {}

  async execute(
    userId: string,
    day: string,
    input: CompleteDayInput,
  ): Promise<PlannedSession> {
    const updated = await this.plans.setCompletion(
      userId,
      day,
      await this.completionOf(userId, input),
    );
    if (!updated) throw new NotFoundException('BRIO_PLANNED_SESSION_NOT_FOUND');
    return updated;
  }

  /** El check de una sesión concreta (si el día tiene varias). */
  async executeById(
    userId: string,
    id: string,
    input: CompleteDayInput,
  ): Promise<PlannedSession> {
    const updated = await this.plans.setCompletionById(
      userId,
      id,
      await this.completionOf(userId, input),
    );
    if (!updated) throw new NotFoundException('BRIO_PLANNED_SESSION_NOT_FOUND');
    return updated;
  }

  private async completionOf(userId: string, input: CompleteDayInput) {
    if (input.sessionId) {
      const session = await this.activity.findSession(input.sessionId, userId);
      if (!session) throw new BrioActivitySessionNotFoundError(input.sessionId);
    }
    return {
      completedAt: input.done ? new Date() : null,
      completedSessionId: input.done ? (input.sessionId ?? null) : null,
      actualNotes: input.actualNotes?.trim() || null,
      skipped: !input.done && !!input.skipped,
    };
  }
}

export type FillMode = 'TEMPLATE' | 'COPY_PREVIOUS';

/**
 * Rellenar una semana de golpe: con la semana tipo o repitiendo la anterior.
 * Solo toca los días vacíos, salvo que se pida sustituir.
 */
@Injectable()
export class FillPlanWeekUseCase {
  constructor(
    @Inject(BRIO_PLAN_REPOSITORY)
    private readonly plans: BrioPlanRepositoryPort,
  ) {}

  async execute(
    userId: string,
    day: string,
    mode: FillMode,
    replace: boolean,
  ): Promise<number> {
    const dates = weekDays(day);
    const [existing, plan] = await Promise.all([
      this.plans.plannedBetween(userId, dates[0], dates[6]),
      this.plans.findActivePlan(userId),
    ]);
    const taken = new Set(existing.map((p) => p.day));

    let source: (PlannedSessionData | null)[];
    if (mode === 'TEMPLATE') {
      // La semana tipo del usuario; sin ella, la de ejemplo.
      const slots = await this.plans.getWeekSlots(userId);
      source = slots.length
        ? weekFromSlots(slots)
        : DEFAULT_WEEK.map((code) => fromTemplate(code));
    } else {
      const previous = await this.plans.plannedBetween(
        userId,
        shiftDay(dates[0], -7),
        shiftDay(dates[6], -7),
      );
      source = dates.map((date) => {
        const p = previous.find((x) => x.day === shiftDay(date, -7));
        if (!p) return null;
        return {
          kind: p.kind,
          templateCode: p.templateCode,
          title: p.title,
          load: p.load,
          startTime: p.startTime,
          plannedDurationMin: p.plannedDurationMin,
          plannedDistanceM: p.plannedDistanceM,
          targetPaceSecPerKm: p.targetPaceSecPerKm,
          structure: p.structure,
          notes: p.notes,
        };
      });
    }

    let written = 0;
    for (const [i, data] of source.entries()) {
      if (!data || (taken.has(dates[i]) && !replace)) continue;
      await this.plans.upsertPlanned(userId, dates[i], plan?.id ?? null, data);
      written += 1;
    }
    return written;
  }
}

/** Semana tipo: leerla y guardarla (TASK-429). */
@Injectable()
export class WeekTemplateUseCase {
  constructor(
    @Inject(BRIO_PLAN_REPOSITORY)
    private readonly plans: BrioPlanRepositoryPort,
  ) {}

  get(userId: string): Promise<WeekSlot[]> {
    return this.plans.getWeekSlots(userId);
  }

  async save(userId: string, slots: WeekSlot[]): Promise<WeekSlot[]> {
    const clean = slots.map((s) => ({
      weekday: s.weekday,
      templateCode: s.templateCode,
      title: s.title?.trim() || null,
      startTime: s.startTime ?? null,
      durationMin: s.durationMin ?? null,
      routineId: s.routineId ?? null,
    }));
    const problem = invalidWeekSlots(clean);
    if (problem) throw new BadRequestException(problem);
    return this.plans.saveWeekSlots(userId, clean);
  }
}
