// Avisos: qué temas hay, a quién le llega cada uno y cómo quiere enterarse.

import type { DeliveryKind } from './deliveries';
import type { PartyRole } from './operations';
import {
  plannerCan,
  profilesOf,
  type PlannerArea,
  type WeddingActor,
} from './wedding-actor';

export const NOTICE_TOPICS = [
  'DELIVERED',
  'CHANGED',
  'DEADLINE',
  'MESSAGE',
  'VENUE_NOTE',
  'PAYMENT',
  'RSVP',
  'APPOINTMENT',
  'GIFT',
  'MUSIC',
  'OFFER',
  'INSTAGRAM',
  'TASK',
] as const;
export type NoticeTopic = (typeof NOTICE_TOPICS)[number];

export const DEADLINE_LEADS = ['SEVEN_AND_TWO', 'TWO', 'SAME_DAY'] as const;
export type DeadlineLead = (typeof DEADLINE_LEADS)[number];

export const EMAIL_MODES = ['NOW', 'DAILY'] as const;
export type EmailMode = (typeof EMAIL_MODES)[number];

export interface TopicChannels {
  inApp: boolean;
  email: boolean;
}

export interface NoticePreferences {
  topics: Record<NoticeTopic, TopicChannels>;
  deadlineLead: DeadlineLead;
  emailMode: EmailMode;
}

/** Hora (de España) de los plazos, los pagos vencidos y el resumen diario. */
export const DAILY_HOUR = 8;

/** Por email, solo lo importante: mensajes, pagos y respuestas ya son muchos. */
const EMAIL_BY_DEFAULT: Record<NoticeTopic, boolean> = {
  DELIVERED: true,
  CHANGED: true,
  DEADLINE: true,
  MESSAGE: false,
  VENUE_NOTE: true,
  PAYMENT: false,
  RSVP: false,
  APPOINTMENT: true,
  GIFT: false,
  // Lo manda la organización a mano: sin email, no se enterarían.
  MUSIC: true,
  OFFER: true,
  // Solo se puede contestar durante 24 horas.
  INSTAGRAM: true,
  // Quien no abre la app no sabría que le toca algo.
  TASK: true,
};

/** Lo guardado sobre las opciones por defecto; un tema nuevo sale activado. */
export function withDefaults(
  saved?: {
    topics?: unknown;
    deadlineLead?: DeadlineLead;
    emailMode?: EmailMode;
  } | null,
): NoticePreferences {
  const stored = (saved?.topics ?? {}) as Partial<
    Record<NoticeTopic, Partial<TopicChannels>>
  >;
  const topics = {} as Record<NoticeTopic, TopicChannels>;
  for (const t of NOTICE_TOPICS)
    topics[t] = {
      inApp: stored[t]?.inApp ?? true,
      email: stored[t]?.email ?? EMAIL_BY_DEFAULT[t],
    };
  return {
    topics,
    deadlineLead: saved?.deadlineLead ?? 'SEVEN_AND_TWO',
    emailMode: saved?.emailMode ?? 'NOW',
  };
}

/** Qué área del organizador hace falta para recibir cada tema. */
export const TOPIC_AREA: Record<NoticeTopic, PlannerArea> = {
  DELIVERED: 'guests',
  CHANGED: 'guests',
  DEADLINE: 'guests',
  MESSAGE: 'messages',
  VENUE_NOTE: 'weddings',
  PAYMENT: 'finance',
  RSVP: 'guests',
  APPOINTMENT: 'weddings',
  // Los dos, solo a los novios.
  GIFT: 'guests',
  MUSIC: 'guests',
  OFFER: 'weddings',
  INSTAGRAM: 'team',
  // Solo a los novios.
  TASK: 'weddings',
};

const RECEIVES: Record<PartyRole, NoticeTopic[]> = {
  PLANNER: [
    'DELIVERED',
    'CHANGED',
    'DEADLINE',
    'MESSAGE',
    'VENUE_NOTE',
    'PAYMENT',
    'APPOINTMENT',
    'OFFER',
    'INSTAGRAM',
  ],
  VENUE: ['DELIVERED', 'CHANGED', 'MESSAGE', 'APPOINTMENT', 'OFFER'],
  COUPLE: [
    'DELIVERED',
    'CHANGED',
    'DEADLINE',
    'MESSAGE',
    'VENUE_NOTE',
    'RSVP',
    'APPOINTMENT',
    'GIFT',
    'MUSIC',
    'OFFER',
    'TASK',
  ],
  CATERER: ['DELIVERED', 'CHANGED', 'MESSAGE', 'APPOINTMENT'],
};

/** Temas que le pueden llegar, para no enseñar opciones que no hacen nada. */
export function topicsFor(actor: WeddingActor): NoticeTopic[] {
  const profiles = profilesOf(actor);
  return NOTICE_TOPICS.filter((t) =>
    profiles.some(
      (p) =>
        RECEIVES[p].includes(t) &&
        (p !== 'PLANNER' || plannerCan(actor, TOPIC_AREA[t], 'READ')) &&
        // Es de administración, que es quien lleva el equipo.
        (t !== 'INSTAGRAM' || plannerCan(actor, 'team', 'WRITE')) &&
        // Los presupuestos son de la gerencia de la finca.
        (t !== 'OFFER' ||
          p !== 'VENUE' ||
          actor.venues.some((v) => v.role === 'MANAGER')),
    ),
  );
}

/**
 * El mismo asunto otra vez: ¿otro email? Sí, si ya había leído el anterior; si
 * no lo ha leído, como mucho uno al día (o uno por hora si solo quiere emails,
 * porque entonces no hay forma de saber si lo ha leído).
 */
export function emailAgain(
  was: { readAt: Date | null; emailedAt: Date | null; inApp: boolean },
  now: Date,
): boolean {
  if (!was.emailedAt || was.readAt) return true;
  const gap = was.inApp ? 24 : 1;
  return now.getTime() - was.emailedAt.getTime() >= gap * 3600_000;
}

// ── Plazos ───────────────────────────────────────────────────────────────

const LEAD_DAYS: Record<DeadlineLead, number[]> = {
  SEVEN_AND_TWO: [0, 2, 7],
  TWO: [0, 2],
  SAME_DAY: [0],
};

/**
 * De qué recordatorio toca avisar cuando quedan `days` días: el más cercano
 * que ya ha llegado. Así, si un día no se pudo avisar, se avisa al siguiente.
 * El mismo día se avisa siempre. `null` si aún no toca o ya venció.
 */
export function leadFor(pref: DeadlineLead, days: number): number | null {
  if (days < 0) return null;
  return LEAD_DAYS[pref].find((lead) => days <= lead) ?? null;
}

export function dueText(days: number): string {
  if (days === 0) return 'vence hoy';
  return days === 1 ? 'vence mañana' : `vence en ${days} días`;
}

// ── Textos ───────────────────────────────────────────────────────────────

export const DELIVERY_NAME: Record<DeliveryKind, string> = {
  GUESTS: 'la lista de invitados',
  MENUS: 'los menús',
  ALLERGIES: 'alergias y dietas',
  TABLES: 'el plano de mesas',
};

export function joinNames(names: string[]): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const clip = (s: string, max: number) =>
  s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;

/**
 * El email no lleva detalles (ni nombres de invitados ni alergias): solo que
 * hay algo nuevo y en qué boda.
 */
export function noticeEmail(weddings: string[]): {
  subject: string;
  title: string;
  intro: string;
} {
  const where = weddings.length ? ` en ${joinNames(weddings)}` : '';
  return {
    subject:
      weddings.length === 1 ? `Hay algo nuevo${where}` : 'Hay avisos nuevos',
    title: 'Tienes avisos nuevos',
    intro: `Hay algo nuevo${where}. Por privacidad, el detalle se ve al entrar.`,
  };
}

/** Asunto del aviso de que le han pasado una tarea. */
export const taskKey = (taskId: string) => `task:${taskId}`;

/** Asunto del aviso de que un grupo ha respondido. */
export const rsvpKey = (groupId: string) => `rsvp:${groupId}`;
