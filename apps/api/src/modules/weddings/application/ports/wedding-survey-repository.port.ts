import type { PersistedFormSchema } from '../../../dynamic-forms/application/validators/field-spec';
import type {
  SurveyAnswers,
  SurveyAudience,
  SurveyGroup,
  WithdrawalReason,
} from '../../domain/services/surveys';
import type {
  WeddingScope,
  WeddingStatus,
} from '../../domain/services/wedding-actor';

export const WEDDING_SURVEY_REPOSITORY = Symbol('WEDDING_SURVEY_REPOSITORY');

export interface Survey {
  audience: SurveyAudience;
  formId: string;
  firstDay: number;
  reminderDay: number | null;
  schema: PersistedFormSchema;
}

export interface SurveyChoices {
  askGuests: boolean;
  askMessage: boolean;
}

export interface SurveyResponse {
  id: string;
  weddingId: string;
  audience: SurveyAudience;
  /** Nombre del invitado; `null` en la de la pareja. */
  guestName: string | null;
  answers: SurveyAnswers;
  schema: PersistedFormSchema;
  createdAt: Date;
  updatedAt: Date;
}

/** Lo que hace falta saber de una boda ya celebrada. */
export interface PastWedding {
  id: string;
  title: string;
  partnerAName: string;
  partnerBName: string;
  date: Date;
  status: WeddingStatus;
  dataErasedAt: Date | null;
  venue: { id: string; name: string } | null;
  handledAt: Date | null;
}

export interface SurveyMail {
  recipientId: string;
  isReminder: boolean;
  attempts: number;
  sentAt: Date | null;
}

export interface Review {
  id: string;
  weddingId: string;
  venueId: string;
  rating: number;
  text: string;
  signsWithNames: boolean;
  signature: string;
  weddingDate: Date;
  publishedAt: Date;
  updatedAt: Date;
  reply: string | null;
  repliedAt: Date | null;
  withdrawnAt: Date | null;
  withdrawnReason: WithdrawalReason | null;
  withdrawnNote: string | null;
}

export type ReviewData = Pick<
  Review,
  | 'weddingId'
  | 'venueId'
  | 'rating'
  | 'text'
  | 'signsWithNames'
  | 'signature'
  | 'weddingDate'
>;

export interface ReviewVenue {
  id: string;
  name: string;
  slug: string;
  city: string | null;
}

export interface WeddingSurveyRepositoryPort {
  survey(audience: SurveyAudience): Promise<Survey>;
  savePlan(
    audience: SurveyAudience,
    plan: { firstDay: number; reminderDay: number | null },
  ): Promise<void>;

  /** Sin nada guardado, todo activado. */
  choices(weddingId: string): Promise<SurveyChoices>;
  saveChoices(weddingId: string, data: Partial<SurveyChoices>): Promise<void>;
  setHandled(weddingId: string, userId: string, at: Date): Promise<void>;

  findResponse(respondentId: string): Promise<SurveyResponse | null>;
  /** Guarda la respuesta o cambia la que había. */
  saveResponse(data: {
    weddingId: string;
    guestId: string | null;
    answers: SurveyAnswers;
    schema: PersistedFormSchema;
  }): Promise<void>;
  /** De la más nueva a la más antigua. */
  responses(
    weddingIds: string[],
    audience: SurveyAudience,
  ): Promise<SurveyResponse[]>;

  /** El invitado del enlace, si sigue en la lista y su boda no se ha quitado. */
  findGuest(
    id: string,
  ): Promise<{ id: string; firstName: string; weddingId: string } | null>;

  // ── Correos ────────────────────────────────────────────────────────────

  /** Bodas celebradas entre esas fechas, incluidas. */
  weddingsBetween(from: Date, to: Date): Promise<PastWedding[]>;
  groups(weddingId: string): Promise<SurveyGroup[]>;
  couple(
    weddingId: string,
  ): Promise<{ id: string; email: string; firstName: string | null }[]>;
  /** Quien ya ha contestado. */
  respondents(weddingId: string): Promise<Set<string>>;
  mails(weddingId: string): Promise<SurveyMail[]>;
  /** Se queda con el envío, si nadie lo tiene ya. */
  claimMail(
    mail: {
      weddingId: string;
      recipientId: string;
      guestId: string | null;
      isReminder: boolean;
    },
    previousAttempts: number,
  ): Promise<boolean>;
  mailSent(
    weddingId: string,
    recipientId: string,
    isReminder: boolean,
    at: Date,
  ): Promise<void>;

  // ── Organización ───────────────────────────────────────────────────────

  /** Bodas celebradas antes de esa fecha, de la más reciente a la más antigua. */
  pastWeddings(
    scope: WeddingScope,
    before: Date,
    page: { page: number; limit: number },
  ): Promise<{ items: PastWedding[]; total: number }>;
  pastWedding(id: string): Promise<PastWedding | null>;

  // ── Reseñas ────────────────────────────────────────────────────────────

  venue(by: { id: string } | { slug: string }): Promise<ReviewVenue | null>;
  /** Bodas celebradas en la finca que siguen con sus datos. */
  venueWeddings(venueId: string, before: Date): Promise<PastWedding[]>;
  reviewsOfWeddings(weddingIds: string[]): Promise<Review[]>;
  findReview(id: string): Promise<Review | null>;
  /** Las que se ven, de la boda más reciente a la más antigua. */
  venueReviews(venueId: string): Promise<Review[]>;
  saveReview(data: ReviewData): Promise<Review>;
  deleteReview(id: string): Promise<void>;
  setReply(id: string, reply: string | null, at: Date | null): Promise<void>;
  setWithdrawn(
    id: string,
    data: {
      at: Date;
      byId: string;
      reason: WithdrawalReason;
      note: string | null;
    } | null,
  ): Promise<void>;
}
