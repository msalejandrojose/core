import type {
  OfferAnswer,
  OfferCatalog,
  OfferEventKind,
  OfferLine,
  OfferStatus,
} from '../../domain/services/offers';

export const WEDDING_OFFER_REPOSITORY = Symbol('WEDDING_OFFER_REPOSITORY');

/** Con qué opciones nace un presupuesto y qué condiciones lleva. */
export interface OfferTerms {
  validityDays: number;
  asksSignature: boolean;
  depositCents: number | null;
  cancellationText: string | null;
  paymentText: string | null;
}

export interface OfferPricing extends OfferCatalog {
  menus: (OfferCatalog['menus'][number] & { minGuests: number | null })[];
  terms: OfferTerms;
}

export interface OfferPricingData {
  spaces: { id: string; priceCents: number | null }[];
  menus: { id: string; minGuests: number | null }[];
  /** Sin `id` es nuevo; el que ya no viene se borra. */
  extras: {
    id: string | null;
    name: string;
    priceCents: number;
    perGuest: boolean;
  }[];
  terms: OfferTerms;
}

export interface OfferVenue {
  id: string;
  name: string;
  legalName: string | null;
  taxId: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
}

export interface OfferEvent {
  kind: OfferEventKind;
  text: string | null;
  createdAt: Date;
}

export interface OfferSignature {
  at: Date;
  name: string;
  idNumber: string;
  email: string;
  ip: string | null;
  userAgent: string | null;
}

/** Lo que cambia la finca. Las fechas van como AAAA-MM-DD. */
export interface OfferContent {
  coupleNames: string;
  date: string | null;
  guests: number;
  lines: OfferLine[];
  discountCents: number;
  totalCents: number;
  validUntil: string;
  asksSignature: boolean;
  holdsDate: boolean;
  depositCents: number | null;
  cancellationText: string | null;
  paymentText: string | null;
}

export interface Offer extends OfferContent {
  id: string;
  venueId: string;
  venue: OfferVenue;
  status: OfferStatus;
  token: string;
  contactEmail: string | null;
  revision: number;
  sentAt: Date | null;
  viewedAt: Date | null;
  interestedAt: Date | null;
  acceptedAt: Date | null;
  declinedAt: Date | null;
  signature: OfferSignature | null;
  signedFile: { id: string; storageKey: string } | null;
  signedHash: string | null;
  depositPaidAt: Date | null;
  toldAt: Date | null;
  cancelledAt: Date | null;
  weddingId: string | null;
  createdAt: Date;
  updatedAt: Date;
  /** Del más reciente al más antiguo. */
  events: OfferEvent[];
}

export interface OfferListItem {
  id: string;
  coupleNames: string;
  date: string | null;
  guests: number;
  totalCents: number;
  status: OfferStatus;
  validUntil: string;
  viewedAt: Date | null;
  interestedAt: Date | null;
  acceptedAt: Date | null;
  declinedAt: Date | null;
  weddingId: string | null;
  lastEvent: OfferEvent | null;
}

/** Una firma empezada, a falta del código. */
export interface OfferCode {
  revision: number;
  name: string;
  idNumber: string;
  email: string;
  codeHash: string;
  attempts: number;
  sends: number;
  firstAt: Date;
  sentAt: Date;
  expiresAt: Date;
}

/** Cómo está una fecha en la finca, sin contar un presupuesto concreto. */
export type OfferDateStatus = 'FREE' | 'BOOKED' | 'HELD' | 'BLOCKED';

/** `STALE`: alguien lo ha cambiado o firmado entre medias. */
export type OfferSaveResult = 'OK' | 'STALE' | 'DATE_TAKEN';

export interface WeddingOfferRepositoryPort {
  venue(venueId: string): Promise<OfferVenue | null>;
  /** Espacios y menús activos, extras y condiciones. */
  pricing(venueId: string): Promise<OfferPricing>;
  savePricing(venueId: string, data: OfferPricingData): Promise<void>;
  dateStatus(
    venueId: string,
    date: string,
    exceptOfferId: string | null,
    now: Date,
  ): Promise<OfferDateStatus>;

  /** Los de la finca; con `toldOnly`, solo los que ha pasado a la organización. */
  list(venueId: string, toldOnly: boolean): Promise<OfferListItem[]>;
  find(id: string): Promise<Offer | null>;
  findByToken(token: string): Promise<Offer | null>;
  create(
    venueId: string,
    token: string,
    content: OfferContent,
  ): Promise<string>;
  /**
   * Guarda el contenido (sube la revisión y olvida lo que respondieron al
   * anterior) y pone, mueve o quita la fecha guardada. Si la pareja lo tiene
   * en su cuenta, allí también cambia. `status` es cómo queda.
   */
  save(
    offer: Pick<Offer, 'id' | 'revision' | 'venueId'>,
    content: OfferContent,
    opts: {
      status: 'DRAFT' | 'SENT';
      event: OfferEventKind | null;
      /** Hasta cuándo se guarda la fecha; `null` si no se guarda. */
      holdUntil: Date | null;
      /** Lo que ya hizo la pareja sigue valiendo: solo cambia cómo se cierra. */
      keepsAnswer?: boolean;
      now: Date;
    },
  ): Promise<OfferSaveResult>;
  /** Borra uno sin firmar y suelta su fecha. */
  remove(id: string): Promise<boolean>;
  emailed(id: string, email: string, at: Date): Promise<void>;
  event(id: string, kind: OfferEventKind, text: string | null): Promise<void>;
  /** Apunta la primera vez que pasa; `false` si ya estaba. */
  markFirst(
    id: string,
    what: 'viewedAt' | 'interestedAt' | 'toldAt',
    at: Date,
  ): Promise<boolean>;
  /**
   * Lo que contesta la pareja a esa revisión. Una respuesta quita la otra;
   * `false` si ya no se puede.
   */
  answer(
    offer: Pick<Offer, 'id' | 'revision'>,
    answer: OfferAnswer,
    at: Date,
  ): Promise<boolean>;
  /** En qué presupuesto de pareja está guardado. */
  savedIn(id: string): Promise<{ weddingId: string; quoteId: string } | null>;
  setDepositPaid(id: string, at: Date | null): Promise<void>;
  countMessages(id: string): Promise<number>;

  code(offerId: string): Promise<OfferCode | null>;
  saveCode(offerId: string, code: OfferCode): Promise<void>;
  /** Gasta un intento; `false` si no quedaban. */
  useAttempt(offerId: string, max: number): Promise<boolean>;
  /**
   * Firma y reserva la fecha en la misma transacción. Dos parejas que firman
   * a la vez la misma fecha no pueden conseguirla las dos.
   */
  sign(
    offer: Pick<Offer, 'id' | 'revision' | 'venueId' | 'date' | 'coupleNames'>,
    data: OfferSignature & { fileId: string; hash: string },
  ): Promise<OfferSaveResult>;
  /** Anula uno firmado sin boda y deja libre la fecha. */
  cancel(id: string, at: Date): Promise<boolean>;

  managers(venueId: string): Promise<string[]>;

  /** Sin firmar que caducaron, o borradores sin tocar, antes de ese día. */
  forgetUnsigned(before: Date): Promise<number>;
  /** Firmados o anulados que no llegaron a ser una boda. */
  signedWithoutWedding(): Promise<
    { id: string; date: string | null; cancelledAt: Date | null }[]
  >;
  /** Lo borra con sus datos y deja su PDF en la cola de ficheros. */
  erase(id: string): Promise<void>;
}
