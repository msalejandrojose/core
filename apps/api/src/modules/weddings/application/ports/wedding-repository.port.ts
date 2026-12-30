import type {
  WeddingScope,
  WeddingStatus,
} from '../../domain/services/wedding-actor';

export const WEDDING_REPOSITORY = Symbol('WEDDING_REPOSITORY');

export type { WeddingStatus };

export interface WeddingPerson {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
}

export interface WeddingListItem {
  id: string;
  title: string;
  partnerAName: string;
  partnerBName: string;
  date: Date | null;
  status: WeddingStatus;
  venue: { id: string; name: string; city: string | null } | null;
  coordinator: WeddingPerson | null;
  estimatedGuests: number | null;
  guestsTotal: number;
  guestsAttending: number;
  budgetTargetCents: number | null;
  tasksTotal: number;
  tasksDone: number;
  /** Sin hacer y con la fecha límite pasada. */
  tasksLate: number;
  createdAt: Date;
}

export interface WeddingDetail extends WeddingListItem {
  /** Email y móvil de la persona 1, la de contacto. */
  contactEmail: string | null;
  contactPhone: string | null;
  partnerALastName: string | null;
  partnerBLastName: string | null;
  partnerBEmail: string | null;
  partnerBPhone: string | null;
  leadSource: string | null;
  notes: string | null;
  rsvpDeadline: Date | null;
  publicSlug: string | null;
  pack: { id: string; name: string; priceCents: number } | null;
  couple: (WeddingPerson & { lastLoginAt: Date | null })[];
  /** Catering asignado: su equipo ve lo que hace falta para cocina. */
  caterer: { id: string; name: string } | null;
  guestsDeclined: number;
  guestsPending: number;
  spaceBookings: {
    id: string;
    spaceId: string;
    spaceName: string;
    purpose: string;
    startsAt: Date;
    endsAt: Date;
  }[];
  /** Reserva de la fecha en la finca (provisional o firme), si la hay. */
  venueHold: { status: 'HOLD' | 'BOOKED'; holdUntil: Date | null } | null;
  /** Cuándo se borraron sus invitados, mensajes y adjuntos. */
  dataErasedAt: Date | null;
  updatedAt: Date;
}

export interface WeddingListFilter {
  status?: WeddingStatus[];
  venueId?: string;
  q?: string;
  from?: Date;
  to?: Date;
  page: number;
  limit: number;
}

export interface WeddingCreateData {
  title: string;
  partnerAName: string;
  partnerBName: string;
  /** Email y móvil de la persona 1, la de contacto. */
  contactEmail: string | null;
  contactPhone: string | null;
  partnerALastName: string | null;
  partnerBLastName: string | null;
  partnerBEmail: string | null;
  partnerBPhone: string | null;
  leadSource: string | null;
  date: Date | null;
  status: WeddingStatus;
  venueId: string | null;
  coordinatorId: string | null;
  packId: string | null;
  estimatedGuests: number | null;
  budgetTargetCents: number | null;
  notes: string | null;
}

export type WeddingUpdateData = Partial<WeddingCreateData> & {
  rsvpDeadline?: Date | null;
  catererId?: string | null;
};

export interface WeddingPack {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priceCents: number;
}

export interface WeddingRepositoryPort {
  list(
    scope: WeddingScope,
    filter: WeddingListFilter,
  ): Promise<{ items: WeddingListItem[]; total: number }>;
  /** Cuántas bodas hay por estado (con el mismo alcance que el listado). */
  countByStatus(scope: WeddingScope): Promise<Record<WeddingStatus, number>>;
  findById(id: string): Promise<WeddingDetail | null>;
  /**
   * Crea la boda y, en la misma transacción, la reserva de la fecha en la
   * finca (`hold`) y el vínculo con los novios (`coupleUserIds`).
   */
  create(
    data: WeddingCreateData,
    extra: {
      hold: { status: 'HOLD' | 'BOOKED'; holdUntil: Date | null } | null;
      coupleUserIds: string[];
      /** El presupuesto firmado: la fecha que reservó pasa a la boda. */
      offerId?: string | null;
      /**
       * La boda que la pareja ya tenía en su cuenta, aún sin finca: se
       * completa esa en vez de crear otra.
       */
      joinWeddingId?: string | null;
    },
  ): Promise<string>;
  update(id: string, data: WeddingUpdateData): Promise<void>;
  /** Cambia (o quita) la reserva de la fecha de la boda en su finca. */
  setVenueHold(
    weddingId: string,
    hold: {
      venueId: string;
      date: Date;
      status: 'HOLD' | 'BOOKED';
      holdUntil: Date | null;
    } | null,
  ): Promise<void>;
  addCouple(weddingId: string, userId: string): Promise<void>;
  /** Quita el acceso de una persona invitada como pareja. */
  removeCouple(weddingId: string, userId: string): Promise<void>;
  coupleWeddingIdsOf(userId: string): Promise<string[]>;
  listPacks(): Promise<WeddingPack[]>;
  packExists(id: string): Promise<boolean>;
  /** Equipo organizador: usuarios BACKOFFICE activos que no son de una finca ni de un catering. */
  listPlanners(): Promise<WeddingPerson[]>;
  isPlanner(userId: string): Promise<boolean>;
}
