// Lo que manda Meta al webhook de Instagram, reducido a lo que usamos. Un aviso
// puede traer varios, y lo que no se entiende se ignora.
//
// {
//   object: 'instagram',
//   entry: [{
//     id: '<nuestra cuenta>',
//     messaging: [{ sender: { id }, recipient: { id }, timestamp,
//                   message: { mid, text, attachments, is_echo, is_deleted } }],
//     changes: [{ field: 'comments',
//                 value: { id, text, from: { id, username } } }],
//   }],
// }

export type InstagramEvent =
  | {
      type: 'message';
      accountId: string;
      contactId: string;
      externalId: string;
      /** `null` si manda algo sin texto (foto, audio, historia…). */
      text: string | null;
      at: Date;
    }
  | {
      type: 'comment';
      accountId: string;
      contactId: string;
      username: string | null;
      externalId: string;
      text: string;
      at: Date;
    }
  /** Lo que sale de nuestra cuenta, también desde la app de Instagram. */
  | {
      type: 'echo';
      accountId: string;
      contactId: string;
      externalId: string;
      text: string | null;
      at: Date;
    }
  /** La persona ha anulado el envío de un mensaje. */
  | { type: 'unsent'; accountId: string; externalId: string };

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj =>
  typeof v === 'object' && v !== null ? (v as Obj) : {};
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v : null;

/** Los privados traen milisegundos, y los comentarios, segundos. */
function when(v: unknown, now: Date): Date {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return now;
  const at = new Date(n < 1e11 ? n * 1000 : n);
  return at > now ? now : at;
}

export function parseInstagramWebhook(
  payload: unknown,
  now = new Date(),
): InstagramEvent[] {
  const out: InstagramEvent[] = [];
  const root = obj(payload);
  if (root.object !== 'instagram') return out;
  for (const e of list(root.entry).map(obj)) {
    const accountId = str(e.id);
    if (!accountId) continue;
    for (const m of list(e.messaging).map(obj)) {
      const message = obj(m.message);
      const externalId = str(message.mid);
      const sender = str(obj(m.sender).id);
      const recipient = str(obj(m.recipient).id);
      if (!externalId || !sender || !recipient) continue;
      if (message.is_deleted === true) {
        out.push({ type: 'unsent', accountId, externalId });
        continue;
      }
      const echo = message.is_echo === true;
      out.push({
        type: echo ? 'echo' : 'message',
        accountId,
        contactId: echo ? recipient : sender,
        externalId,
        text: str(message.text),
        at: when(m.timestamp, now),
      });
    }
    for (const c of list(e.changes).map(obj)) {
      if (c.field !== 'comments') continue;
      const value = obj(c.value);
      const from = obj(value.from);
      const externalId = str(value.id);
      const contactId = str(from.id);
      const text = str(value.text);
      // Nuestros propios comentarios también avisan.
      if (!externalId || !contactId || !text || contactId === accountId)
        continue;
      out.push({
        type: 'comment',
        accountId,
        contactId,
        username: str(from.username),
        externalId,
        text,
        at: when(e.time, now),
      });
    }
  }
  return out;
}
