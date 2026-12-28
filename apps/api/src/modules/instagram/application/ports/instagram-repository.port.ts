import type { Message, Status } from '../../domain/rules';

export const INSTAGRAM_REPOSITORY = Symbol('INSTAGRAM_REPOSITORY');

/** La cuenta conectada, con los secretos ya descifrados. */
export interface Account {
  igUserId: string;
  username: string;
  accessToken: string;
  tokenExpiresAt: Date;
  appSecret: string;
  lastError: string | null;
  /** Última vez que se conectó o se intentó renovar. */
  tokenTriedAt: Date;
}

export interface ConversationRow {
  id: string;
  contactId: string;
  username: string | null;
  name: string | null;
  status: Status;
  reason: string | null;
  unread: number;
  lastMessageAt: Date;
}

export interface MessageRow extends Message {
  id: string;
}

export interface Conversation extends ConversationRow {
  /** Cuántos mensajes ha recibido: si cambia, ha llegado otro. */
  inbound: number;
  /** Los últimos, del más antiguo al más nuevo. */
  messages: MessageRow[];
}

export interface ConversationSummary extends ConversationRow {
  lastMessage: MessageRow | null;
}

export interface Incoming {
  contactId: string;
  username: string | null;
  kind: Message['kind'];
  externalId: string;
  body: string;
  at: Date;
}

export interface InstagramRepositoryPort {
  account(): Promise<Account | null>;
  /** Solo hay una cuenta: la nueva sustituye a la anterior. */
  saveAccount(
    account: Omit<Account, 'lastError' | 'tokenTriedAt'>,
  ): Promise<void>;
  renewToken(accessToken: string, expiresAt: Date, now: Date): Promise<void>;
  renewFailed(error: string, now: Date): Promise<void>;
  setError(error: string | null): Promise<void>;
  removeAccount(): Promise<void>;

  /**
   * Guarda lo que ha escrito alguien y devuelve su conversación. Si el aviso
   * está repetido no lo guarda otra vez.
   */
  receive(message: Incoming): Promise<{ id: string; repeated: boolean }>;
  /** Lo ha escrito el equipo desde la app de Instagram: la lleva una persona. */
  recordFromApp(message: Omit<Incoming, 'username' | 'kind'>): Promise<void>;
  /** Reconoce lo que enviamos nosotros, aunque Meta avise antes de contestar. */
  matchSent(externalId: string, body: string, since: Date): Promise<boolean>;
  forgetMessage(externalId: string): Promise<void>;

  list(filter: {
    status?: Status;
    limit: number;
  }): Promise<ConversationSummary[]>;
  countWaiting(): Promise<number>;
  find(id: string, messages: number): Promise<Conversation | null>;
  setProfile(
    id: string,
    profile: { username: string | null; name: string | null },
  ): Promise<void>;
  /** Un comentario y un privado pueden traer ids distintos de la persona. */
  setContactId(id: string, contactId: string): Promise<void>;
  markRead(id: string): Promise<void>;
  /** Lo decide una persona: lo que estaba pendiente deja de estarlo. */
  setStatus(id: string, status: Status): Promise<void>;
  /** Pasa a esperar a una persona solo si aún la llevaba el agente. */
  handOff(id: string, reason: string): Promise<boolean>;
  remove(id: string): Promise<boolean>;
  removeOlderThan(before: Date): Promise<number>;

  /** Se queda con la conversación para contestarla. `false` si no toca. */
  claim(id: string, now: Date, until: Date): Promise<boolean>;
  /** La suelta si no ha llegado nada más desde `inbound`. */
  release(id: string, inbound: number): Promise<boolean>;
  /** Las que se quedaron a medias. */
  stuck(before: Date, now: Date): Promise<string[]>;

  startSending(
    conversationId: string,
    author: 'AGENT' | 'PERSON',
    body: string,
    at: Date,
  ): Promise<string>;
  finishSending(
    messageId: string,
    result: { externalId: string } | 'FAILED',
  ): Promise<void>;
  markCommentAnswered(externalId: string): Promise<void>;
}
