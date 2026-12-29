import type {
  DocumentKind,
  PartyRole,
  TaskStatus,
} from '../../domain/services/planning';
import type {
  WeddingScope,
  WeddingStatus,
} from '../../domain/services/wedding-actor';

export const WEDDING_PLANNING_REPOSITORY = Symbol(
  'WEDDING_PLANNING_REPOSITORY',
);

export interface PersonRef {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
}

export interface TaskPhase {
  id: string;
  weddingId: string;
  name: string;
  monthsBefore: number | null;
  sortOrder: number;
}

export interface TaskPhaseData {
  name: string;
  monthsBefore: number | null;
  sortOrder: number;
}

export interface Task {
  id: string;
  weddingId: string;
  phaseId: string | null;
  title: string;
  description: string | null;
  responsible: PartyRole;
  assignee: PersonRef | null;
  status: TaskStatus;
  dueDate: Date | null;
  completedAt: Date | null;
  visibleToCouple: boolean;
  /** La añadió la finca. */
  byVenue: boolean;
  sortOrder: number;
}

export interface TaskData {
  phaseId: string | null;
  title: string;
  description: string | null;
  responsible: PartyRole;
  assigneeId: string | null;
  status: TaskStatus;
  dueDate: Date | null;
  completedAt: Date | null;
  visibleToCouple: boolean;
  /** La añadió la finca. */
  byVenue: boolean;
  sortOrder: number;
}

export interface TimelineItem {
  id: string;
  weddingId: string;
  title: string;
  description: string | null;
  startsAt: Date;
  endsAt: Date | null;
  space: { id: string; name: string } | null;
  supplier: { id: string; name: string } | null;
  location: string | null;
  responsible: PartyRole | null;
  visibleToCouple: boolean;
  visibleToGuests: boolean;
}

export interface TimelineItemData {
  title: string;
  description: string | null;
  startsAt: Date;
  endsAt: Date | null;
  spaceId: string | null;
  supplierId: string | null;
  location: string | null;
  responsible: PartyRole | null;
  visibleToCouple: boolean;
  visibleToGuests: boolean;
}

export interface DocumentSignature {
  id: string;
  user: PersonRef;
  status: 'PENDING' | 'SIGNED' | 'DECLINED';
  signedAt: Date | null;
  documentHash: string | null;
}

export interface WeddingDocument {
  id: string;
  weddingId: string;
  kind: DocumentKind;
  title: string;
  file: {
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
  };
  visibleToCouple: boolean;
  visibleToVenue: boolean;
  requiresSignature: boolean;
  uploadedBy: PersonRef | null;
  signatures: DocumentSignature[];
  createdAt: Date;
}

export interface DocumentData {
  kind: DocumentKind;
  title: string;
  fileId: string;
  visibleToCouple: boolean;
  visibleToVenue: boolean;
  requiresSignature: boolean;
  uploadedById: string;
}

export interface CalendarWedding {
  id: string;
  title: string;
  date: Date;
  status: WeddingStatus;
  venue: { id: string; name: string } | null;
}

export interface CalendarTask {
  id: string;
  title: string;
  dueDate: Date;
  status: TaskStatus;
  responsible: PartyRole;
  visibleToCouple: boolean;
  wedding: { id: string; title: string; venueId: string | null };
}

/** Tarea sin hacer de una finca, con su boda. */
export interface VenueTask {
  id: string;
  title: string;
  dueDate: Date | null;
  status: TaskStatus;
  wedding: { id: string; title: string; date: Date | null };
}

export interface CalendarHold {
  venue: { id: string; name: string };
  date: Date;
  status: 'AVAILABLE' | 'HOLD' | 'BOOKED' | 'BLOCKED';
  weddingId: string | null;
  notes: string | null;
}

export interface WeddingPlanningRepositoryPort {
  // Tareas
  listPhases(weddingId: string): Promise<TaskPhase[]>;
  findPhase(id: string): Promise<TaskPhase | null>;
  createPhase(weddingId: string, data: TaskPhaseData): Promise<TaskPhase>;
  updatePhase(id: string, data: Partial<TaskPhaseData>): Promise<TaskPhase>;
  deletePhase(id: string): Promise<void>;
  listTasks(weddingId: string): Promise<Task[]>;
  findTask(id: string): Promise<Task | null>;
  createTask(weddingId: string, data: TaskData): Promise<Task>;
  updateTask(id: string, data: Partial<TaskData>): Promise<Task>;
  deleteTask(id: string): Promise<void>;
  /** Lo que les queda por hacer a estas fincas en las bodas por celebrar. */
  venueTasks(venueIds: string[], today: Date): Promise<VenueTask[]>;
  /** Crea fases y tareas de una plantilla en una transacción. */
  createPlan(
    weddingId: string,
    phases: (TaskPhaseData & { tasks: Omit<TaskData, 'phaseId'>[] })[],
  ): Promise<void>;

  // Cronograma
  listTimeline(weddingId: string): Promise<TimelineItem[]>;
  findTimelineItem(id: string): Promise<TimelineItem | null>;
  createTimelineItem(
    weddingId: string,
    data: TimelineItemData,
  ): Promise<TimelineItem>;
  /** `resetDelay`: la hora nueva ya es la buena, sin retraso acumulado. */
  updateTimelineItem(
    id: string,
    data: Partial<TimelineItemData>,
    resetDelay?: boolean,
  ): Promise<TimelineItem>;
  deleteTimelineItem(id: string): Promise<void>;
  supplierExists(id: string): Promise<boolean>;

  // Calendario
  calendar(
    scope: WeddingScope,
    from: Date,
    to: Date,
  ): Promise<{
    weddings: CalendarWedding[];
    tasks: CalendarTask[];
    holds: CalendarHold[];
  }>;

  // Documentos
  listDocuments(weddingId: string): Promise<WeddingDocument[]>;
  findDocument(id: string): Promise<WeddingDocument | null>;
  createDocument(
    weddingId: string,
    data: DocumentData,
    signerIds: string[],
  ): Promise<WeddingDocument>;
  updateDocument(
    id: string,
    data: Partial<Omit<DocumentData, 'fileId' | 'uploadedById'>>,
  ): Promise<WeddingDocument>;
  /** Pide firma a estas personas (no duplica las que ya la tienen). */
  requestSignatures(documentId: string, userIds: string[]): Promise<void>;
  deleteDocument(id: string): Promise<void>;
  sign(
    documentId: string,
    userId: string,
    data: {
      status: 'SIGNED' | 'DECLINED';
      ipAddress: string | null;
      userAgent: string | null;
      documentHash: string | null;
    },
  ): Promise<void>;
  /**
   * El fichero existe y está listo. Con `ownerUserId`, además tiene que
   * haberlo subido esa persona.
   */
  fileExists(fileId: string, ownerUserId?: string): Promise<boolean>;
}
