import type { GuestDiet } from '../../domain/services/diet';
import type {
  GuestAgeGroup,
  GuestSide,
  InvitationChannel,
  InvitationStatus,
  RsvpStatus,
} from '../../domain/services/guests';

export const WEDDING_GUEST_REPOSITORY = Symbol('WEDDING_GUEST_REPOSITORY');

export interface AllergenRef {
  id: string;
  code: string;
  name: string;
}

export interface Guest {
  id: string;
  groupId: string;
  firstName: string;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  ageGroup: GuestAgeGroup;
  isPlusOne: boolean;
  rsvpStatus: RsvpStatus;
  respondedAt: Date | null;
  dietaryNotes: string | null;
  diet: GuestDiet | null;
  isPregnant: boolean;
  severeAllergy: boolean;
  /** Apuntado por otra persona y sin confirmar por el invitado. */
  healthNotedAt: Date | null;
  needsBus: boolean;
  notes: string | null;
  allergens: AllergenRef[];
  menuId: string | null;
  tableId: string | null;
  seatNumber: number | null;
}

export interface InvitationRef {
  channel: InvitationChannel;
  status: InvitationStatus;
  isReminder: boolean;
  sentAt: Date | null;
  openedAt: Date | null;
}

export interface GuestGroup {
  id: string;
  weddingId: string;
  name: string;
  side: GuestSide;
  rsvpToken: string;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  allowedPlusOnes: number;
  respondedAt: Date | null;
  responseNote: string | null;
  /** Consentimiento para tratar alergias y dietas. */
  healthConsentAt: Date | null;
  /** Última vez que se les mandaron los detalles. */
  detailsSentAt: Date | null;
  createdAt: Date;
  guests: Guest[];
  /** Último envío (invitación o recordatorio). */
  lastInvitation: InvitationRef | null;
  invitationsSent: number;
}

export interface GuestGroupData {
  name: string;
  side: GuestSide;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  allowedPlusOnes: number;
}

export interface GuestData {
  firstName: string;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  ageGroup: GuestAgeGroup;
  isPlusOne: boolean;
  rsvpStatus: RsvpStatus;
  dietaryNotes: string | null;
  diet: GuestDiet | null;
  isPregnant: boolean;
  severeAllergy: boolean;
  /** Sin él, se entiende que lo dice el propio invitado. */
  healthNotedAt?: Date | null;
  needsBus: boolean;
  notes: string | null;
  allergenIds: string[];
  menuId: string | null;
}

export interface GuestSummary {
  groups: number;
  guests: number;
  attending: number;
  declined: number;
  pending: number;
  adults: number;
  children: number;
  babies: number;
  needsBus: number;
  withDiet: number;
  /** De esos, los apuntados por otra persona que no lo han confirmado. */
  dietToConfirm: number;
  groupsInvited: number;
  groupsOpened: number;
  groupsResponded: number;
}

/** Acompañante de la respuesta: `guestId` si ya estaba, null si es nuevo. */
export interface RsvpPlusOne {
  guestId: string | null;
  data: GuestData;
}

export interface RsvpAnswer {
  guestId: string;
  rsvpStatus: Exclude<RsvpStatus, 'PENDING'>;
  dietaryNotes: string | null;
  diet: GuestDiet | null;
  isPregnant: boolean;
  severeAllergy: boolean;
  needsBus: boolean;
  allergenIds: string[];
}

export interface InvitationRecord {
  weddingId: string;
  groupId: string;
  channel: InvitationChannel;
  status: InvitationStatus;
  isReminder: boolean;
  recipient: string | null;
  errorMessage: string | null;
}

export interface WeddingGuestRepositoryPort {
  listGroups(weddingId: string): Promise<GuestGroup[]>;
  findGroup(id: string): Promise<GuestGroup | null>;
  findGroupByToken(token: string): Promise<GuestGroup | null>;
  createGroup(
    weddingId: string,
    token: string,
    data: GuestGroupData,
    guests: GuestData[],
  ): Promise<GuestGroup>;
  updateGroup(id: string, data: Partial<GuestGroupData>): Promise<GuestGroup>;
  setGroupToken(id: string, token: string): Promise<void>;
  deleteGroup(id: string): Promise<void>;

  findGuest(id: string): Promise<(Guest & { weddingId: string }) | null>;
  addGuest(weddingId: string, groupId: string, data: GuestData): Promise<Guest>;
  updateGuest(id: string, data: Partial<GuestData>): Promise<Guest>;
  deleteGuest(id: string): Promise<void>;

  summary(weddingId: string): Promise<GuestSummary>;
  /** ¿El menú es de esa boda? (para asignarlo a un invitado). */
  menuBelongsTo(menuId: string, weddingId: string): Promise<boolean>;
  /** Nombre de cada menú de la boda, por id. */
  menuNames(weddingId: string): Promise<Map<string, string>>;
  listAllergens(): Promise<AllergenRef[]>;

  recordInvitation(data: InvitationRecord): Promise<void>;
  recordDetailsSent(groupId: string): Promise<void>;
  /** Marca como abiertas las invitaciones enviadas del grupo (visitó su enlace). */
  markOpened(groupId: string): Promise<void>;
  /**
   * El grupo confirma lo que otros apuntaron de sus alergias y dietas. `false`
   * si ha cambiado desde la versión que vieron.
   */
  confirmHealth(groupId: string, version: string): Promise<boolean>;
  /**
   * Guarda la respuesta del grupo en una transacción: respuestas por persona,
   * acompañantes y nota. Los acompañantes que siguen conservan su menú, su
   * mesa y los datos que llevan los novios; los que no vienen en la lista se
   * borran. Marca el grupo como respondido y sus invitaciones como RESPONDED.
   * Con `version`, solo si el grupo sigue como se cargó: si no, no guarda nada
   * y devuelve `false`.
   */
  applyRsvp(
    groupId: string,
    weddingId: string,
    answers: RsvpAnswer[],
    plusOnes: RsvpPlusOne[],
    note: string | null,
    healthConsent: boolean,
    version?: string,
  ): Promise<boolean>;
}
