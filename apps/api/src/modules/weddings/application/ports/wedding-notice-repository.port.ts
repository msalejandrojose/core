import type {
  NoticePreferences,
  NoticeTopic,
} from '../../domain/services/notices';
import type { PartyRole } from '../../domain/services/operations';
import type { WeddingStatus } from '../../domain/services/wedding-actor';

export const WEDDING_NOTICE_REPOSITORY = Symbol('WEDDING_NOTICE_REPOSITORY');

/** Quién es quién en una boda, para saber a quién avisar. Solo cuentas activas. */
export interface WeddingParties {
  id: string;
  title: string;
  date: Date | null;
  status: WeddingStatus;
  venue: { id: string; name: string; email: string | null } | null;
  /** Coordinación y equipo de la boda. */
  planners: string[];
  couple: string[];
  venueMembers: { id: string; email: string }[];
  /** El catering que la lleva, si tiene cuenta. */
  caterer: { id: string; members: { id: string; email: string }[] } | null;
}

export interface NoticeContent {
  topic: NoticeTopic;
  weddingId: string | null;
  /** Uno por persona y asunto. */
  key: string;
  title: string;
  body: string;
  important: boolean;
  /** Con la misma huella que el aviso que ya hay, no se repite. */
  revision: string | null;
}

export interface NewNotice extends NoticeContent {
  userId: string;
  audience: PartyRole;
  path: string;
  inApp: boolean;
  email: boolean;
}

export interface NoticeRow {
  id: string;
  topic: NoticeTopic;
  wedding: { id: string; title: string } | null;
  title: string;
  body: string;
  path: string;
  important: boolean;
  readAt: Date | null;
  happenedAt: Date;
}

export interface PendingEmail {
  id: string;
  userId: string;
  email: string;
  audience: PartyRole;
  weddingTitle: string | null;
  path: string;
  happenedAt: Date;
}

export interface OverduePayment {
  id: string;
  weddingId: string;
  concept: string;
  amountCents: number;
  dueDate: Date;
}

export interface VenueNote {
  body: string;
  publishedAt: Date;
}

export interface WeddingNoticeRepositoryPort {
  parties(weddingId: string): Promise<WeddingParties | null>;
  /** Quien lleva la plataforma: a quien avisar si la boda no tiene equipo. */
  admins(): Promise<string[]>;
  venueMembers(venueId: string): Promise<string[]>;

  /** Crea el aviso o actualiza el del mismo asunto. */
  push(notices: NewNotice[], at: Date): Promise<void>;
  list(
    userId: string,
    page: { unreadOnly: boolean; cursor: string | null; limit: number },
  ): Promise<NoticeRow[]>;
  unread(userId: string): Promise<number>;
  markRead(userId: string, id: string, at: Date): Promise<void>;
  markAllRead(userId: string, at: Date): Promise<void>;
  /** Marca como leído un asunto para una persona o para todo un perfil. */
  markKeyRead(
    key: string,
    who: { userId: string } | { audience: PartyRole },
    at: Date,
  ): Promise<void>;

  preferences(userIds: string[]): Promise<Map<string, NoticePreferences>>;
  savePreferences(userId: string, p: NoticePreferences): Promise<void>;

  /** Emails por enviar de avisos sin leer, desde `since`. */
  pendingEmails(since: Date, userIds?: string[]): Promise<PendingEmail[]>;
  lastEmailedAt(userIds: string[]): Promise<Map<string, Date>>;
  /** Los da por enviados; devuelve cuántos no había cogido ya otro proceso. */
  claimEmails(ids: string[], at: Date): Promise<number>;
  releaseEmails(ids: string[]): Promise<void>;

  overduePayments(from: Date, before: Date): Promise<OverduePayment[]>;

  venueNote(weddingId: string): Promise<VenueNote | null>;
  saveVenueNote(
    weddingId: string,
    authorId: string,
    body: string,
    at: Date,
  ): Promise<void>;
  removeVenueNote(weddingId: string): Promise<void>;
}
