import type { AppointmentKind } from '../../domain/services/appointments';
import type {
  ReminderAudience,
  ReminderOrigin,
} from '../../domain/services/reminders';
import type { WeddingScope } from '../../domain/services/wedding-actor';
import type { Person } from './wedding-ops-repository.port';

export const WEDDING_ASSISTANT_REPOSITORY = Symbol(
  'WEDDING_ASSISTANT_REPOSITORY',
);

// ── Recordatorios ────────────────────────────────────────────────────────

export interface ReminderRow {
  id: string;
  title: string;
  dueAt: Date;
  audience: ReminderAudience;
  origin: ReminderOrigin;
  createdById: string;
  createdBy: Person | null;
  assigneeId: string | null;
  assignee: Person | null;
  doneAt: Date | null;
  wedding: {
    id: string;
    title: string;
    venueId: string | null;
    venueName: string | null;
  } | null;
}

export interface ReminderData {
  createdById: string;
  weddingId: string | null;
  title: string;
  dueAt: Date;
  audience: ReminderAudience;
  assigneeId: string | null;
  origin: ReminderOrigin;
}

/** Qué recordatorios puede ver alguien (antes de filtrar por perfil). */
export interface ReminderVisibility {
  userId: string;
  coupleWeddingIds: string[];
  venueIds: string[];
}

/** Aviso que sale solo de los datos (pagos, firmas, RSVP). */
export interface AutoItem {
  key: string;
  kind: 'PAYMENT' | 'SIGNATURE' | 'RSVP' | 'DELIVERY';
  title: string;
  dueAt: Date;
  wedding: { id: string; title: string };
}

// ── Lecturas para el asistente ───────────────────────────────────────────

export interface AssistantWedding {
  id: string;
  title: string;
  date: Date | null;
  status: string;
  venue: { id: string; name: string } | null;
  estimatedGuests: number | null;
  guests: { total: number; attending: number; pending: number };
}

export interface AssistantWeddingDetail extends AssistantWedding {
  rsvpDeadline: Date | null;
  coordinator: Person | null;
  guestsDeclined: number;
  children: number;
  allergens: { name: string; count: number }[];
  menus: { name: string; count: number }[];
  dietaryNotes: number;
  tasks: {
    title: string;
    responsible: 'PLANNER' | 'VENUE' | 'COUPLE';
    status: string;
    dueDate: Date | null;
    visibleToCouple: boolean;
  }[];
  timeline: {
    title: string;
    startsAt: Date;
    visibleToCouple: boolean;
  }[];
  payments: {
    concept: string;
    amountCents: number;
    dueDate: Date | null;
    status: string;
    payer: string | null;
  }[];
  pendingSignatures: { document: string; signer: Person }[];
}

export interface AssistantPayment {
  concept: string;
  amountCents: number;
  dueDate: Date | null;
  status: string;
  payer: string | null;
  wedding: { id: string; title: string };
}

export interface VenueDay {
  venue: {
    id: string;
    name: string;
    city: string | null;
    maxCapacity: number | null;
  };
  /** Boda ese día (no cancelada), si la hay. */
  wedding: { id: string; title: string; status: string } | null;
  /** Marca manual de ese día para la finca entera. */
  manual: { status: string; holdUntil: Date | null } | null;
}

// ── Borradores ───────────────────────────────────────────────────────────

export type DraftKind =
  | 'MESSAGE'
  | 'REMINDER'
  | 'APPOINTMENT'
  | 'QUOTE'
  | 'CONTACT';
export type DraftStatus = 'PENDING' | 'DONE' | 'DISCARDED';

export interface MessageDraftPayload {
  /** Hilo existente al que contestar; si no, se abre uno en la boda. */
  threadId: string | null;
  weddingId: string | null;
  subject: string | null;
  includesCouple: boolean;
  includesVenue: boolean;
  /** "Lucía & Marcos", "Finca El Olivar"… (lo que se enseña en "Para"). */
  toLabel: string;
  body: string;
}

export interface ReminderDraftPayload {
  title: string;
  dueAt: string;
  weddingId: string | null;
  weddingTitle: string | null;
  audience: ReminderAudience;
}

/** Una cita: la persona elige una de las horas y la pide. */
export interface AppointmentDraftPayload {
  kind: AppointmentKind;
  /** `null` si es una visita desde la web. */
  weddingId: string | null;
  weddingTitle: string | null;
  venueId: string | null;
  /** Finca o catering con quien es. */
  placeName: string;
  options: string[];
  chosen: string | null;
  people: number | null;
}

/** Petición de presupuesto por email a un proveedor. */
export interface QuoteDraftPayload {
  supplierId: string;
  supplierName: string;
  weddingId: string;
  weddingTitle: string;
  body: string;
}

/** Lo que cuenta en la web una pareja que aún no es cliente. */
export interface ContactDraftPayload {
  name: string | null;
  date: string | null;
  guests: number | null;
  area: string | null;
  notes: string | null;
}

/** De cada tipo de borrador, lo que lleva. */
export interface DraftPayloads {
  MESSAGE: MessageDraftPayload;
  REMINDER: ReminderDraftPayload;
  APPOINTMENT: AppointmentDraftPayload;
  QUOTE: QuoteDraftPayload;
  CONTACT: ContactDraftPayload;
}
export type DraftPayload = DraftPayloads[DraftKind];

export interface DraftRow {
  id: string;
  /** `null` si se propuso a alguien sin cuenta. */
  userId: string | null;
  conversationId: string | null;
  agentCode: string;
  /** Quién usaba el agente; sin ella, lo dice su código. */
  audience?: string | null;
  kind: DraftKind;
  payload: DraftPayload;
  status: DraftStatus;
  resultId: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
}

export interface WeddingAssistantRepositoryPort {
  listReminders(v: ReminderVisibility): Promise<ReminderRow[]>;
  findReminder(id: string): Promise<ReminderRow | null>;
  createReminder(data: ReminderData): Promise<string>;
  setReminderDone(
    id: string,
    doneAt: Date | null,
    doneById: string | null,
  ): Promise<void>;
  updateReminder(
    id: string,
    data: { title?: string; dueAt?: Date },
  ): Promise<void>;
  deleteReminder(id: string): Promise<void>;

  /**
   * Avisos automáticos de las bodas visibles: pagos que vencen hasta `until`
   * (solo con `amounts`), firmas pendientes (de `signerId` si se da) y bodas
   * con invitados sin contestar cuya fecha límite del RSVP cae hasta `until`.
   */
  autoItems(
    scope: WeddingScope,
    opts: {
      amounts: boolean;
      signerId: string | null;
      now: Date;
      until: Date;
    },
  ): Promise<AutoItem[]>;

  weddings(
    scope: WeddingScope,
    filter: { q?: string; from?: Date; to?: Date; limit: number },
  ): Promise<AssistantWedding[]>;
  weddingDetail(id: string): Promise<AssistantWeddingDetail | null>;
  payments(
    scope: WeddingScope,
    filter: { from?: Date; to: Date; weddingId?: string },
  ): Promise<AssistantPayment[]>;
  venueDays(venueIds: string[] | null, date: Date): Promise<VenueDay[]>;

  createDraft(data: {
    userId: string | null;
    conversationId: string | null;
    agentCode: string;
    audience: string | null;
    kind: DraftKind;
    payload: DraftPayload;
  }): Promise<DraftRow>;
  findDraft(id: string): Promise<DraftRow | null>;
  /** `userId` null: los de una conversación sin cuenta. */
  listDrafts(
    userId: string | null,
    conversationId: string,
  ): Promise<DraftRow[]>;
  resolveDraft(
    id: string,
    status: 'DONE' | 'DISCARDED',
    resultId: string | null,
    payload?: DraftPayload,
  ): Promise<DraftRow>;
}
