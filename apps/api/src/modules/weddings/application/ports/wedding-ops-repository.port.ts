import type {
  ManualDay,
  PartyRole,
  WeddingOnDay,
} from '../../domain/services/operations';

export const WEDDING_OPS_REPOSITORY = Symbol('WEDDING_OPS_REPOSITORY');

export interface Person {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
}

// ── Disponibilidad ───────────────────────────────────────────────────────

export interface ManualDayRow extends ManualDay {
  id: string;
  date: Date;
  notes: string | null;
}

export interface WeddingDayRow extends WeddingOnDay {
  date: Date;
}

export interface ManualDayData {
  status: 'HOLD' | 'BLOCKED';
  holdUntil: Date | null;
  notes: string | null;
}

// ── Personal ─────────────────────────────────────────────────────────────

export interface Staff {
  id: string;
  venueId: string;
  userId: string | null;
  name: string;
  position: string;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  upcomingAssignments: number;
}

export interface StaffData {
  name: string;
  position: string;
  phone: string | null;
  email: string | null;
  isActive: boolean;
}

export interface StaffAssignment {
  id: string;
  staff: { id: string; name: string; position: string; phone: string | null };
  role: string | null;
  startsAt: Date | null;
  endsAt: Date | null;
}

export interface StaffAssignmentData {
  staffId: string;
  role: string | null;
  startsAt: Date | null;
  endsAt: Date | null;
}

/** Turno del personal en otra boda, para avisar de solapes. */
export interface StaffShift {
  staffId: string;
  weddingId: string;
  weddingTitle: string;
  date: Date | null;
}

// ── Espacios de la boda ──────────────────────────────────────────────────

export interface SpaceBooking {
  id: string;
  space: { id: string; name: string };
  purpose: string;
  startsAt: Date;
  endsAt: Date;
}

export interface SpaceBookingData {
  spaceId: string;
  purpose: string;
  startsAt: Date;
  endsAt: Date;
}

export interface SpaceBookingClash {
  spaceId: string;
  startsAt: Date;
  endsAt: Date;
  weddingTitle: string;
}

// ── Mensajes ─────────────────────────────────────────────────────────────

export interface ThreadRow {
  id: string;
  weddingId: string | null;
  /** Finca del hilo; si es de una boda, la de la boda. */
  venueId: string | null;
  wedding: { id: string; title: string; date: Date | null } | null;
  venue: { id: string; name: string } | null;
  /** Catering con el que se abrió, aunque ya no lleve la boda. */
  caterer: { id: string; name: string } | null;
  /** El mismo, solo si sigue llevando la boda: es quien puede leerlo. */
  catererId: string | null;
  subject: string | null;
  includesVenue: boolean;
  includesCouple: boolean;
  lastMessageAt: Date | null;
  createdAt: Date;
  lastMessage: {
    body: string;
    authorRole: PartyRole;
    author: Person | null;
  } | null;
  unread: number;
}

export interface Message {
  id: string;
  threadId: string;
  author: Person | null;
  authorRole: PartyRole;
  body: string;
  file: { id: string; originalName: string } | null;
  createdAt: Date;
}

export interface ThreadFilter {
  /**
   * Hilos visibles: todos (organizador que ve todas las bodas) o por fincas,
   * bodas de novios y bodas que lleva el organizador (todos sus hilos).
   */
  scope:
    | { all: true }
    | {
        all: false;
        venueIds: string[];
        coupleWeddingIds: string[];
        plannerWeddingIds?: string[];
        catererIds?: string[];
      };
  weddingId?: string;
  venueId?: string;
}

export interface NewThreadData {
  weddingId: string | null;
  venueId: string | null;
  subject: string | null;
  includesVenue: boolean;
  includesCouple: boolean;
  catererId?: string | null;
}

export interface WeddingOpsRepositoryPort {
  // Disponibilidad
  weddingsBetween(
    venueId: string,
    from: Date,
    to: Date,
  ): Promise<WeddingDayRow[]>;
  manualDaysBetween(
    venueId: string,
    from: Date,
    to: Date,
  ): Promise<ManualDayRow[]>;
  findManualDay(venueId: string, date: Date): Promise<ManualDayRow | null>;
  saveManualDay(
    venueId: string,
    date: Date,
    data: ManualDayData,
  ): Promise<void>;
  clearManualDay(venueId: string, date: Date): Promise<void>;

  // Personal
  listStaff(venueId: string): Promise<Staff[]>;
  findStaff(id: string): Promise<Staff | null>;
  createStaff(venueId: string, data: StaffData): Promise<string>;
  updateStaff(id: string, data: Partial<StaffData>): Promise<void>;
  deleteStaff(id: string): Promise<void>;
  assignments(weddingId: string): Promise<StaffAssignment[]>;
  replaceAssignments(
    weddingId: string,
    rows: StaffAssignmentData[],
  ): Promise<void>;
  /** Turnos de esas personas en otras bodas del mismo día. */
  shiftsOn(
    staffIds: string[],
    date: Date,
    exceptWeddingId: string,
  ): Promise<StaffShift[]>;

  // Espacios
  spaceBookings(weddingId: string): Promise<SpaceBooking[]>;
  replaceSpaceBookings(
    weddingId: string,
    rows: SpaceBookingData[],
  ): Promise<void>;
  /** Reservas de otras bodas en esos espacios que pisan esas franjas. */
  spaceClashes(
    rows: SpaceBookingData[],
    exceptWeddingId: string,
  ): Promise<SpaceBookingClash[]>;

  // Mensajes
  listThreads(userId: string, filter: ThreadFilter): Promise<ThreadRow[]>;
  findThread(id: string, userId: string): Promise<ThreadRow | null>;
  createThread(data: NewThreadData): Promise<string>;
  messages(threadId: string): Promise<Message[]>;
  addMessage(
    threadId: string,
    data: {
      authorId: string;
      authorRole: PartyRole;
      body: string;
      fileId: string | null;
    },
  ): Promise<string>;
  markRead(threadId: string, userId: string, at: Date): Promise<void>;
  unreadThreads(userId: string, filter: ThreadFilter): Promise<number>;
  /** El fichero existe; con `ownerUserId`, además lo subió esa persona. */
  fileExists(fileId: string, ownerUserId?: string): Promise<boolean>;
}
