import type {
  ActualSession,
  Plan,
  PlannedSession,
} from '../../domain/entities/plan.entity';
import type { WeekSlot } from '../../domain/services/week-template';

export const BRIO_PLAN_REPOSITORY = Symbol('BRIO_PLAN_REPOSITORY');

export interface SavePlanData {
  name: string;
  raceDate: string | null;
  raceDistanceM: number | null;
  targetTimeSec: number | null;
  notes: string | null;
}

/** Lo que define una sesión planificada (sin el check de completado). */
export type PlannedSessionData = Pick<
  PlannedSession,
  | 'kind'
  | 'templateCode'
  | 'title'
  | 'load'
  | 'startTime'
  | 'plannedDurationMin'
  | 'plannedDistanceM'
  | 'targetPaceSecPerKm'
  | 'structure'
  | 'notes'
>;

export interface CompletionData {
  completedAt: Date | null;
  completedSessionId: string | null;
  actualNotes: string | null;
  skipped: boolean;
}

export interface BrioPlanRepositoryPort {
  findActivePlan(userId: string): Promise<Plan | null>;
  /** Crea el plan activo o actualiza el que haya. */
  saveActivePlan(userId: string, data: SavePlanData): Promise<Plan>;
  /** Archiva el plan activo (no borra sus sesiones). `false` si no había. */
  archiveActivePlan(userId: string): Promise<boolean>;

  plannedBetween(
    userId: string,
    from: string,
    to: string,
  ): Promise<PlannedSession[]>;
  /** La primera sesión del día (puede haber varias). */
  findPlanned(userId: string, day: string): Promise<PlannedSession | null>;
  findPlannedById(userId: string, id: string): Promise<PlannedSession | null>;
  /**
   * Pone la sesión de un día. Si ya había una, sustituye la primera y le
   * quita el check si cambia el tipo: es otra sesión. Las demás no se tocan.
   */
  upsertPlanned(
    userId: string,
    day: string,
    planId: string | null,
    data: PlannedSessionData,
  ): Promise<PlannedSession>;
  /** Añade otra sesión al día, detrás de las que ya hubiera. */
  addPlanned(
    userId: string,
    day: string,
    planId: string | null,
    data: PlannedSessionData,
  ): Promise<PlannedSession>;
  /** Cambia una sesión concreta. `null` si no existe. */
  updatePlannedById(
    userId: string,
    id: string,
    data: PlannedSessionData,
  ): Promise<PlannedSession | null>;
  /** Quita todas las sesiones de un día. */
  deletePlanned(userId: string, day: string): Promise<boolean>;
  deletePlannedById(userId: string, id: string): Promise<boolean>;
  /** Check de la primera sesión del día. */
  setCompletion(
    userId: string,
    day: string,
    data: CompletionData,
  ): Promise<PlannedSession | null>;
  setCompletionById(
    userId: string,
    id: string,
    data: CompletionData,
  ): Promise<PlannedSession | null>;

  /** Semana tipo del usuario (vacía si no ha puesto ninguna). */
  getWeekSlots(userId: string): Promise<WeekSlot[]>;
  saveWeekSlots(userId: string, slots: WeekSlot[]): Promise<WeekSlot[]>;

  /** Entrenos reales entre dos días, para cruzarlos con el plan. */
  actualsBetween(
    userId: string,
    from: string,
    to: string,
  ): Promise<ActualSession[]>;
}
