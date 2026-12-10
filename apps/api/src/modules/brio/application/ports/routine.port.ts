import type {
  CleanRoutine,
  RoutineKind,
  RoutineMethod,
  RoutineSetPlan,
} from '../../domain/services/routine';

export const BRIO_ROUTINE_REPOSITORY = Symbol('BRIO_ROUTINE_REPOSITORY');

export interface RoutineExerciseView {
  exerciseId: string;
  code: string | null;
  name: string;
  sets: number;
  reps: number;
  weightKg: number | null;
  /** Repeticiones y peso de cada serie cuando no son todas iguales. */
  setPlan: RoutineSetPlan[] | null;
  restSec: number | null;
  supersetGroup: number | null;
  /** Método de entreno (escalera…); nulo = series normales. */
  method: RoutineMethod | null;
  measure: 'REPS' | 'DISTANCE' | 'TIME' | 'CALORIES';
  isBodyweight: boolean;
  distanceM: number | null;
  durationSec: number | null;
  calories: number | null;
  muscles: { muscle: string; weight: number }[];
}

export interface RoutineView {
  id: string;
  name: string;
  kind: RoutineKind;
  notes: string | null;
  plannedDurationMin: number | null;
  plannedDistanceM: number | null;
  targetPaceSecPerKm: number | null;
  hevyRoutineId: string | null;
  hevySentAt: Date | null;
  exercises: RoutineExerciseView[];
  /** Última vez que se hizo (sesión enlazada más reciente). */
  lastDoneAt: Date | null;
  timesDone: number;
}

export interface LinkableSession {
  id: string;
  startedAt: Date;
  kind: string;
}

/** Series de trabajo de la última sesión en que se hizo un ejercicio. */
export interface PreviousSets {
  exerciseId: string;
  startedAt: Date;
  sets: {
    weightKg: number;
    reps: number;
    distanceM: number | null;
    durationSec: number | null;
    calories: number | null;
    /** Repeticiones en reserva apuntadas; nulo si no se apuntó. */
    rir: number | null;
  }[];
}

/** Nota de la persona sobre un ejercicio. */
export interface ExerciseNote {
  exerciseId: string;
  note: string;
}

export interface BrioRoutineRepositoryPort {
  list(userId: string): Promise<RoutineView[]>;
  get(userId: string, id: string): Promise<RoutineView | null>;
  create(userId: string, data: CleanRoutine): Promise<string>;
  update(userId: string, id: string, data: CleanRoutine): Promise<boolean>;
  archive(userId: string, id: string): Promise<boolean>;
  /** Ejercicios que el usuario no puede usar (ni globales ni suyos). */
  missingExercises(userId: string, ids: string[]): Promise<string[]>;
  setHevyRoutine(id: string, hevyRoutineId: string | null): Promise<void>;

  /** Enlaza una sesión del usuario con una de sus rutinas. */
  linkSession(
    userId: string,
    sessionId: string,
    routineId: string,
  ): Promise<boolean>;
  /** Enlaza el entreno importado (fuente + id externo) con la rutina, si no tenía ya una. */
  linkImported(
    userId: string,
    source: 'HEVY' | 'GARMIN',
    externalId: string,
    routineId: string,
  ): Promise<void>;
  /** Entrenos de Garmin desde `since` sin rutina, el más reciente primero. */
  unlinkedGarminSessions(
    userId: string,
    since: Date,
  ): Promise<LinkableSession[]>;
  /** Lo que se hizo la última vez en cada ejercicio (si se ha hecho alguna). */
  previousSets(userId: string, exerciseIds: string[]): Promise<PreviousSets[]>;
  /** Notas de la persona en esos ejercicios (solo los que tienen). */
  exerciseNotes(userId: string, exerciseIds: string[]): Promise<ExerciseNote[]>;
  /**
   * Guarda (o borra, con texto vacío) la nota de un ejercicio. false si el
   * ejercicio no existe o no es suyo ni del catálogo.
   */
  saveExerciseNote(
    userId: string,
    exerciseId: string,
    note: string,
  ): Promise<boolean>;
  /** Ids de los ejercicios del catálogo global por código. */
  exerciseIdsByCode(codes: string[]): Promise<Map<string, string>>;
}
