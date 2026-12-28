// Qué contesta el agente solo y qué pasa a una persona. Estas reglas no
// dependen de las instrucciones del agente: se miran antes de preguntarle y
// antes de enviar lo que ha escrito.

export type Status = 'AGENT' | 'WAITING' | 'HUMAN';
export type Author = 'CONTACT' | 'AGENT' | 'PERSON';

export interface Message {
  author: Author;
  kind: 'DIRECT' | 'COMMENT';
  externalId: string | null;
  body: string;
  status: 'RECEIVED' | 'SENDING' | 'SENT' | 'FAILED';
  answered: boolean;
  sentAt: Date;
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;

/** Con esto se guarda lo que llega sin texto. */
export const NO_TEXT = '[Foto, audio u otro archivo]';
export const UNSENT = '[Mensaje eliminado por la persona]';

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const SENSITIVE: { reason: string; pattern: RegExp }[] = [
  {
    reason: 'Pide hablar con una persona',
    pattern:
      /^\W*(una )?persona\W*$|\b(hablar|hable|contactar|atienda|atendais|pasame|pasarme|comunicar)\b.{0,30}\b(persona|humano|alguien|agente|responsable|encargad[oa])\b|\b(persona|humano) real\b/,
  },
  {
    reason: 'Es una queja',
    pattern:
      /\b(queja|reclamacion(es)?|reclamar|denuncia|denunciar|estafa|timo|verguenza|indignad[oa]s?|decepcionad[oa]s?|pesim[oa]|abogad[oa])\b/,
  },
  {
    reason: 'Habla de un cobro o una devolución',
    pattern:
      /\b(reembols\w*|devoluci\w*|devolver(me|nos)? el dinero|me habeis cobrado|nos habeis cobrado|factura|transferencia|iban)\b/,
  },
  {
    reason: 'Pregunta por sus datos personales',
    pattern:
      /\b(rgpd|gdpr|proteccion de datos|borr\w+ (mis|nuestros|todos mis) datos|elimin\w+ (mis|nuestros|todos mis) datos|datos personales)\b/,
  },
  {
    reason: 'Pregunta por su boda o su cuenta',
    pattern:
      /\b(mi|nuestra) cuenta\b|\bno (puedo|podemos|me deja|nos deja) (entrar|acceder)\b|\b(mi|nuestro) (acceso|contrato)\b/,
  },
];

/** Por qué no le toca al agente, o `null` si puede contestar. */
export function sensitiveReason(text: string): string | null {
  const t = plain(text);
  return SENSITIVE.find((s) => s.pattern.test(t))?.reason ?? null;
}

/** Un comentario con solo emojis o menciones no espera respuesta. */
export const saysNothing = (text: string): boolean =>
  !/\p{L}{2,}/u.test(text.replace(/@[\w.]+/g, ''));

const MONEY =
  /(\d[\d.,]*)\s*(?:€|euros?\b|eur\b)|€\s*(\d[\d.,]*)|(\d[\d.,]*)\s*%/gi;
const LINK =
  /\b(?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:com|es|net|org|online|app|io|eu|info|me)\b(?:\/\S*)?/gi;

/**
 * Lo que el agente ha escrito y no puede salir sin que lo vea alguien: importes
 * y enlaces que no están en lo que se le ha contado (`known`).
 */
export function unsafeReply(reply: string, known: string): string | null {
  const digits = (s: string) => s.replace(/[.,]+$/, '');
  const amounts = (s: string) =>
    [...s.matchAll(MONEY)].map((m) => digits(m[1] ?? m[2] ?? m[3]));
  const allowed = new Set(amounts(known));
  if (amounts(reply).some((a) => !allowed.has(a)))
    return 'Iba a dar un precio que no tiene confirmado';
  const links = plain(known);
  if ([...reply.matchAll(LINK)].some((m) => !links.includes(plain(m[0]))))
    return 'Iba a mandar un enlace que no conoce';
  return null;
}

/** Sin contestar tanto tiempo, la conversación empieza de nuevo. */
const NEW_TALK = 7 * DAY;

export const INTRO =
  'Hola, soy el asistente de Unaly, una inteligencia artificial.';
export const ASK_FOR_PERSON =
  'Si prefieres hablar con alguien del equipo, escribe «persona».';

/**
 * Hay que decir que contesta una IA al empezar, tras un tiempo y cuando antes
 * estaba contestando una persona.
 */
export function mustDisclose(messages: Message[], now: Date): boolean {
  const ours = messages.filter(
    (m) => m.author !== 'CONTACT' && m.status === 'SENT',
  );
  const last = ours[ours.length - 1];
  return (
    last?.author !== 'AGENT' || now.getTime() - last.sentAt.getTime() > NEW_TALK
  );
}

/** Lo que se le dice al pasar la conversación a una persona. */
export const HANDOFF_TEXT =
  'Esto te lo contesta mejor alguien del equipo. Ya lo hemos avisado y te escribirá por aquí.';

/** A quién se puede escribir ahora, según las reglas de Instagram. */
export type Target =
  | { to: 'direct'; until: Date }
  /** El único privado que se puede mandar a quien ha comentado. */
  | { to: 'comment'; commentId: string; until: Date };

export function replyTarget(messages: Message[], now: Date): Target | null {
  const from = messages.filter((m) => m.author === 'CONTACT');
  const direct = from.filter((m) => m.kind === 'DIRECT').pop();
  if (direct) {
    const until = new Date(direct.sentAt.getTime() + DAY);
    if (until > now) return { to: 'direct', until };
  }
  const comment = from.filter((m) => m.kind === 'COMMENT').pop();
  if (comment?.externalId && !comment.answered) {
    const until = new Date(comment.sentAt.getTime() + 7 * DAY);
    if (until > now)
      return { to: 'comment', commentId: comment.externalId, until };
  }
  return null;
}

/** Instagram admite 1.000 bytes por mensaje: se corta por frases. */
export const MAX_BYTES = 1000;
const bytes = (s: string) => Buffer.byteLength(s, 'utf8');

export function splitMessage(text: string, max = MAX_BYTES): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (bytes(rest) > max) {
    let cut = rest.length;
    while (bytes(rest.slice(0, cut)) > max) cut--;
    // Sin partir un emoji por la mitad.
    if (/[\uD800-\uDBFF]/.test(rest[cut - 1])) cut--;
    const head = rest.slice(0, cut);
    const at = Math.max(
      head.lastIndexOf('\n'),
      head.lastIndexOf('. ') + 1,
      head.lastIndexOf('? ') + 1,
    );
    const end = at > cut / 3 ? at : head.lastIndexOf(' ') || cut;
    const take = end > 0 ? end : cut;
    out.push(rest.slice(0, take).trim());
    rest = rest.slice(take).trim();
  }
  if (rest) out.push(rest);
  return out;
}
