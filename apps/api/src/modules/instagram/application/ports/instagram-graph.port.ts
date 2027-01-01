export const INSTAGRAM_GRAPH = Symbol('INSTAGRAM_GRAPH');

export type Recipient = { id: string } | { comment_id: string };

/** La API de Instagram, con la clave de nuestra cuenta. */
export interface InstagramGraphPort {
  me(token: string): Promise<{ igUserId: string; username: string }>;
  /** Cuándo caduca la clave. Falla si el secreto no es el de su aplicación. */
  expiry(token: string, appSecret: string): Promise<Date>;
  /** Pide a Meta que avise de los privados y los comentarios. */
  subscribe(token: string, igUserId: string): Promise<void>;
  unsubscribe(token: string, igUserId: string): Promise<void>;
  /** Renueva la clave 60 días más. */
  renew(
    token: string,
    appSecret: string,
  ): Promise<{ accessToken: string; expiresAt: Date }>;
  profile(
    token: string,
    contactId: string,
  ): Promise<{ username: string | null; name: string | null }>;
  send(
    token: string,
    igUserId: string,
    recipient: Recipient,
    text: string,
  ): Promise<{ externalId: string; recipientId: string | null }>;
}
