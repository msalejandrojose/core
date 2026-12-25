// Encuestas y reseñas tras la boda: plazos, quién ve qué y cómo se resumen.

import type {
  PersistedFieldSchema,
  PersistedFormSchema,
} from '../../../dynamic-forms/application/validators/field-spec';
import { canManageLegal } from './legal';
import { addDays, localDate } from './reminders';
import {
  plannerCan,
  venueRoleOf,
  type WeddingActor,
  type WeddingStatus,
} from './wedding-actor';

export type SurveyAudience = 'COUPLE' | 'GUESTS';
export const SURVEY_AUDIENCES: SurveyAudience[] = ['COUPLE', 'GUESTS'];

/**
 * Las encuestas y la reseña se cierran aquí: la ley solo admite reseñas de
 * servicios usados en los 30 días naturales anteriores.
 */
export const SURVEY_DAYS = 30;
/** Con menos, las notas de los invitados no se enseñan: se sabría de quién son. */
export const MIN_GUEST_RESPONSES = 5;
/** Nota de la organización que merece una llamada. */
export const LOW_RATING = 2;
/** Entre el primer correo y el recordatorio, como poco. */
export const REMINDER_GAP_DAYS = 3;

/** Preguntas con un sitio propio en las pantallas. */
export const KEYS = {
  venue: 'venue',
  food: 'food',
  organization: 'organization',
  app: 'app',
  improve: 'improve',
  /** Para los novios: no lo ven ni la finca ni la organización. */
  message: 'message',
} as const;

export type SurveyField = PersistedFieldSchema;
export type SurveyAnswers = Record<string, unknown>;

// ── Plazos ───────────────────────────────────────────────────────────────

const day = (d: Date) => d.toISOString().slice(0, 10);

/** Días desde la boda, en España: 0 es el mismo día. */
export function daysSince(date: Date, now: Date): number {
  return Math.round(
    (Date.parse(localDate(now)) - Date.parse(day(date))) / 86_400_000,
  );
}

/** Último día para contestar, entero. */
export const closesOn = (date: Date): string => addDays(day(date), SURVEY_DAYS);

export type SurveyState = 'NOT_YET' | 'OPEN' | 'CLOSED';

export interface SurveyWedding {
  date: Date | null;
  status: WeddingStatus;
  dataErasedAt: Date | null;
}

export function surveyState(w: SurveyWedding, now: Date): SurveyState {
  if (w.dataErasedAt || w.status === 'CANCELLED') return 'CLOSED';
  if (!w.date || w.status === 'INQUIRY') return 'NOT_YET';
  const days = daysSince(w.date, now);
  if (days < 1) return 'NOT_YET';
  return days <= SURVEY_DAYS ? 'OPEN' : 'CLOSED';
}

// ── A quién se le escribe ────────────────────────────────────────────────

export interface SurveyGuest {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string | null;
}

export interface SurveyGroup {
  contactName: string | null;
  contactEmail: string | null;
  /** Los adultos que vinieron. */
  guests: SurveyGuest[];
}

const plain = (s: string | null | undefined) =>
  (s ?? '').trim().toLocaleLowerCase('es');

/**
 * Cada adulto que vino con email y, si el email es del grupo, la persona de
 * contacto. Un mismo email no recibe dos encuestas.
 */
export function surveyRecipients(
  groups: SurveyGroup[],
): (SurveyGuest & { email: string })[] {
  const out: (SurveyGuest & { email: string })[] = [];
  const used = new Set<string>();
  const add = (guest: SurveyGuest, email: string) => {
    if (used.has(plain(email))) return;
    used.add(plain(email));
    out.push({ ...guest, email: email.trim() });
  };
  for (const g of groups)
    for (const p of g.guests) if (p.email?.trim()) add(p, p.email);
  for (const g of groups) {
    if (!g.contactEmail?.trim()) continue;
    const free = g.guests.filter((p) => !p.email?.trim());
    const name = plain(g.contactName);
    const contact =
      free.find((p) => plain(`${p.firstName} ${p.lastName ?? ''}`) === name) ??
      free.find((p) => plain(p.firstName) === name) ??
      // Si nadie del grupo ha dado su email, el del grupo es el de todos.
      (free.length === g.guests.length ? free[0] : undefined);
    if (contact) add(contact, g.contactEmail);
  }
  return out;
}

export type SurveyMailKind = 'FIRST' | 'REMINDER';

/** Qué correo le toca hoy a una persona que no ha contestado. */
export function mailDue(
  plan: { firstDay: number; reminderDay: number | null },
  days: number,
  firstSentAt: Date | null,
  now: Date,
): SurveyMailKind | null {
  if (days > SURVEY_DAYS) return null;
  if (!firstSentAt) return days >= plan.firstDay ? 'FIRST' : null;
  const waited = (now.getTime() - firstSentAt.getTime()) / 86_400_000;
  return plan.reminderDay !== null &&
    days >= plan.reminderDay &&
    waited >= REMINDER_GAP_DAYS
    ? 'REMINDER'
    : null;
}

// ── Preguntas ────────────────────────────────────────────────────────────

/** Los tres tipos que se pueden elegir en Encuestas. */
export const QUESTION_KINDS = ['STARS', 'TEXT', 'YES_NO'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

export interface Question {
  /** Vacía si es nueva. */
  key?: string;
  label: string;
  kind: QuestionKind;
  required: boolean;
}

const YES_NO = [
  { value: 'yes', label: 'Sí' },
  { value: 'no', label: 'No' },
];
export const MAX_ANSWER = 2000;

export function kindOf(f: SurveyField): QuestionKind {
  if (f.type === 'rating') return 'STARS';
  return f.type === 'radio' ? 'YES_NO' : 'TEXT';
}

/**
 * Las preguntas como formulario. Si una cambia de tipo es otra pregunta: con la
 * clave de antes, sus respuestas se mezclarían con las viejas.
 */
export function toFields(
  questions: Question[],
  before: SurveyField[],
  newKey: () => string,
): SurveyField[] {
  const known = new Map(before.map((f) => [f.key, f]));
  return questions.map((q) => {
    const old = q.key ? known.get(q.key) : undefined;
    if (q.key) known.delete(q.key);
    const key = old && kindOf(old) === q.kind ? old.key : newKey();
    const base = { key, label: q.label.trim(), required: q.required };
    if (q.kind === 'STARS') return { ...base, type: 'rating', max: 5 };
    if (q.kind === 'YES_NO') return { ...base, type: 'radio', options: YES_NO };
    return { ...base, type: 'textarea', rows: 3, maxLength: MAX_ANSWER };
  });
}

/** Solo las preguntas de ahora, con los textos limpios y sin huecos. */
export function cleanAnswers(
  schema: PersistedFormSchema,
  answers: SurveyAnswers,
): SurveyAnswers {
  const out: SurveyAnswers = {};
  for (const f of schema.fields) {
    const v = answers[f.key];
    const value = typeof v === 'string' ? v.trim() : v;
    if (value !== undefined && value !== null && value !== '')
      out[f.key] = value;
  }
  return out;
}

// ── Resumen ──────────────────────────────────────────────────────────────

export const starsOf = (a: SurveyAnswers, key: string): number | null => {
  const v = a[key];
  return typeof v === 'number' && v >= 1 && v <= 5 ? v : null;
};

export const textOf = (a: SurveyAnswers, key: string): string | null => {
  const v = a[key];
  return typeof v === 'string' && v.trim() ? v : null;
};

/** Una respuesta, como se lee. */
export function answerText(
  f: SurveyField,
  answers: SurveyAnswers,
): string | null {
  const stars = f.type === 'rating' ? starsOf(answers, f.key) : null;
  if (stars !== null) return `${stars} de 5`;
  const text = textOf(answers, f.key);
  return f.options?.find((o) => o.value === text)?.label ?? text;
}

export const round1 = (n: number) => Math.round(n * 10) / 10;

export function average(values: number[]): number | null {
  if (!values.length) return null;
  return round1(values.reduce((a, b) => a + b, 0) / values.length);
}

export interface QuestionSummary {
  key: string;
  label: string;
  kind: QuestionKind;
  answers: number;
  /** Estrellas. */
  average: number | null;
  /** Sí o no: cuántos dijeron que sí. */
  yes: number | null;
  texts: string[];
}

/**
 * Las respuestas de los invitados de una boda, sin nombres ni mensajes para los
 * novios; `null` si son tan pocas que se sabría de quién es cada una.
 */
export function guestSummary(
  responses: { answers: SurveyAnswers; schema: PersistedFormSchema }[],
): QuestionSummary[] | null {
  if (responses.length < MIN_GUEST_RESPONSES) return null;
  const fields = new Map<string, SurveyField>();
  for (const r of responses)
    for (const f of r.schema.fields)
      if (f.key !== KEYS.message) fields.set(f.key, f);
  return (
    [...fields.values()]
      .map((f) => {
        const values = responses
          .map((r) => r.answers[f.key])
          .filter((v) => v !== undefined);
        const kind = kindOf(f);
        return {
          key: f.key,
          label: f.label ?? f.key,
          kind,
          answers: values.length,
          average:
            kind === 'STARS'
              ? average(
                  values.filter((v): v is number => typeof v === 'number'),
                )
              : null,
          yes:
            kind === 'YES_NO' ? values.filter((v) => v === 'yes').length : null,
          // Ordenados por el texto: el orden de llegada daría pistas.
          texts:
            kind === 'TEXT'
              ? values
                  .filter((v): v is string => typeof v === 'string')
                  .sort((a, b) => a.localeCompare(b, 'es'))
              : [],
        };
      })
      // Una pregunta opcional puede tener muy pocas respuestas.
      .filter((q) => q.answers >= MIN_GUEST_RESPONSES)
  );
}

/** La nota de los invitados: la media de todas sus estrellas. */
export function guestAverage(
  responses: { answers: SurveyAnswers; schema: PersistedFormSchema }[],
): number | null {
  if (responses.length < MIN_GUEST_RESPONSES) return null;
  return average(
    responses.flatMap((r) =>
      r.schema.fields.flatMap((f) => {
        const n = f.type === 'rating' ? starsOf(r.answers, f.key) : null;
        return n === null ? [] : [n];
      }),
    ),
  );
}

// ── Reseñas ──────────────────────────────────────────────────────────────

export const WITHDRAWAL_REASONS = [
  'INSULTS',
  'PERSONAL_DATA',
  'NOT_REAL',
  'REQUESTED',
] as const;
export type WithdrawalReason = (typeof WITHDRAWAL_REASONS)[number];

export const WITHDRAWAL_LABEL: Record<WithdrawalReason, string> = {
  INSULTS: 'Tiene insultos',
  PERSONAL_DATA: 'Cuenta datos de otras personas',
  NOT_REAL: 'No es de una boda real',
  REQUESTED: 'Lo pide la pareja',
};

export const coupleNames = (w: {
  partnerAName: string;
  partnerBName: string;
}): string => {
  const [a, b] = [w.partnerAName.trim(), w.partnerBName.trim()];
  // «e» ante el sonido «i»: Sara e Iván, Ana e Hilario; pero no «y Hielo».
  const and = /^h?[ií](?![aeoáéó])/i.test(b) ? 'e' : 'y';
  return `${a} ${and} ${b}`;
};

const month = new Intl.DateTimeFormat('es-ES', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
export const monthText = (date: Date): string => month.format(date);

/** Con nombres o sin ellos. */
export function signatures(w: {
  partnerAName: string;
  partnerBName: string;
  date: Date;
}): { names: string; anonymous: string } {
  return {
    names: coupleNames(w),
    anonymous: `Una pareja casada en ${monthText(w.date)}`,
  };
}

// ── Permisos ─────────────────────────────────────────────────────────────

export const isCouple = (actor: WeddingActor, weddingId: string): boolean =>
  actor.coupleWeddingIds.includes(weddingId);

/** Cambiar preguntas y envíos, y retirar reseñas: administración. */
export const canManageSurveys = canManageLegal;

export const canHandleRating = (
  actor: WeddingActor,
  weddingId: string,
): boolean => plannerCan(actor, 'weddings', 'WRITE', weddingId);

/** Responde la finca, no la organización en su nombre. */
export const canReplyReviews = (
  actor: WeddingActor,
  venueId: string,
): boolean => venueRoleOf(actor, venueId) === 'MANAGER';
