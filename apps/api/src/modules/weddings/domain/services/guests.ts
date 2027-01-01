// Reglas de invitados y confirmaciones (RSVP).
//
// Los invitados se agrupan por familia o grupo (`WeddingGuestGroup`): la
// invitación se manda al grupo y cada grupo tiene un enlace propio (token)
// para confirmar en la web pública, persona a persona.

import { createHash } from 'node:crypto';
import type { DietInfo } from './diet';
import {
  plannerCan,
  plannerMay,
  venueRoleOf,
  type WeddingActor,
} from './wedding-actor';

export type GuestAgeGroup = 'ADULT' | 'CHILD' | 'BABY';
export type RsvpStatus = 'PENDING' | 'ATTENDING' | 'DECLINED';
export type GuestSide = 'PARTNER_A' | 'PARTNER_B' | 'BOTH';
export type InvitationChannel = 'WHATSAPP' | 'EMAIL' | 'SMS' | 'PAPER';
export type InvitationStatus =
  | 'DRAFT'
  | 'SENT'
  | 'DELIVERED'
  | 'OPENED'
  | 'RESPONDED'
  | 'FAILED';

/**
 * Ver la lista de invitados y las invitaciones: organizador con el área de
 * invitados, novios y la finca de la boda (sin contactos).
 */
export function canSeeGuests(
  actor: WeddingActor,
  w: { id: string; venueId: string | null },
): boolean {
  return (
    plannerCan(actor, 'guests', 'READ', w.id) ||
    actor.coupleWeddingIds.includes(w.id) ||
    (w.venueId !== null && venueRoleOf(actor, w.venueId) !== null)
  );
}

/** Editan la lista de invitados el organizador (escritura) y los novios. */
export function canEditGuests(actor: WeddingActor, weddingId: string): boolean {
  return (
    plannerCan(actor, 'guests', 'WRITE', weddingId) ||
    actor.coupleWeddingIds.includes(weddingId)
  );
}

/**
 * La página de los invitados y la web de la boda: la organización con su área
 * y los novios. La finca no entra.
 */
export function canSeeGuestPages(
  actor: WeddingActor,
  weddingId: string,
): boolean {
  return (
    plannerCan(actor, 'guests', 'READ', weddingId) ||
    actor.coupleWeddingIds.includes(weddingId)
  );
}

/**
 * Teléfonos y correos: la organización con ese permiso y los novios. La finca
 * ve nombres, respuestas y dietas (lo que necesita para cocina y montaje).
 */
export function canSeeGuestContacts(
  actor: WeddingActor,
  weddingId: string,
): boolean {
  return (
    plannerMay(actor, 'contacts', weddingId) ||
    actor.coupleWeddingIds.includes(weddingId)
  );
}

/** Alergias, dietas y lo que han escrito al responder: datos de salud. */
export function canSeeDiets(
  actor: WeddingActor,
  w: { id: string; venueId: string | null },
): boolean {
  return (
    plannerMay(actor, 'diets', w.id) ||
    actor.coupleWeddingIds.includes(w.id) ||
    (w.venueId !== null && venueRoleOf(actor, w.venueId) !== null)
  );
}

export function canSendInvitations(
  actor: WeddingActor,
  weddingId: string,
): boolean {
  return (
    plannerMay(actor, 'invitations', weddingId) ||
    actor.coupleWeddingIds.includes(weddingId)
  );
}

export function canDeleteGuests(
  actor: WeddingActor,
  weddingId: string,
): boolean {
  return (
    plannerMay(actor, 'deleteGuests', weddingId) ||
    actor.coupleWeddingIds.includes(weddingId)
  );
}

/** Una persona sin sus alergias ni su dieta, para quien no las puede ver. */
export function withoutDiet<T extends DietInfo>(g: T): T {
  return {
    ...g,
    allergens: [],
    diet: null,
    dietaryNotes: null,
    isPregnant: false,
    severeAllergy: false,
  };
}

/**
 * Teléfono para WhatsApp (wa.me): solo dígitos con prefijo de país. Sin
 * prefijo se asume España (+34). Devuelve null si no parece un móvil válido.
 */
export function whatsappNumber(
  phone: string | null | undefined,
): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  let digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('00')) digits = digits.slice(2);
  else if (!trimmed.startsWith('+') && digits.length === 9)
    digits = `34${digits}`;
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

const longDate = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatWeddingDate(date: Date | null): string | null {
  return date ? longDate.format(date) : null;
}

export interface InvitationText {
  /** Una persona sola: se le habla de tú. */
  alone: boolean;
  coupleNames: string;
  date: Date | null;
  venueName: string | null;
  deadline: Date | null;
  isReminder: boolean;
}

/** "Ana", "Ana y Leo", "Ana, Leo, Marta y 2 más". */
export function greetingNames(names: string[]): string {
  const shown = names.length > 4 ? names.slice(0, 3) : names;
  const rest = names.length - shown.length;
  return new Intl.ListFormat('es', { type: 'conjunction' }).format(
    rest ? [...shown, `${rest} más`] : shown,
  );
}

/** Lo que cambia de un grupo a otro dentro de un mismo mensaje. */
export const NAMES_TAG = '{nombres}';
export const LINK_TAG = '{enlace}';
/** Tope de un mensaje editado a mano: más largo no cabe en un WhatsApp. */
export const MAX_MESSAGE = 1500;

/** Mensaje de invitación o recordatorio, con las marcas aún sin rellenar. */
export function invitationTemplate(t: InvitationText): string {
  const day = formatWeddingDate(t.date)?.replace(', ', ' ');
  const where = t.venueName ? ` en ${t.venueName}` : '';
  const deadline = t.deadline
    ? `, hasta el ${new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(t.deadline)}`
    : '';
  // Quien va solo, de tú; los demás, de vosotros.
  const say = (one: string, many: string) => (t.alone ? one : many);
  if (t.isReminder) {
    return `¡Hola, ${NAMES_TAG}! ¿Cómo ${say('estás', 'estáis')}?

Estamos cerrando la lista de invitados y todavía no sabemos si ${say('podrás', 'podréis')} venir a nuestra boda${day ? `, el ${day}` : ''}. ¿Nos lo ${say('dices', 'decís')}? Es un minuto, en este enlace${deadline}:
${LINK_TAG}

¡Mil gracias!
${t.coupleNames}`;
  }
  const plan = day
    ? ` Será el ${day}${where}, y nos`
    : t.venueName
      ? ` Será${where}, y nos`
      : ' Nos';
  return `¡Hola, ${NAMES_TAG}!

¡Nos casamos!${plan} encantaría que ${say('estuvieras', 'estuvierais')} con nosotros. ${say('Dinos si puedes', 'Decidnos si podéis')} venir en este enlace${deadline}:
${LINK_TAG}

Un abrazo,
${t.coupleNames}`;
}

/** Mensaje para quien ya ha confirmado, con las marcas aún sin rellenar. */
export function detailsTemplate(t: {
  alone: boolean;
  coupleNames: string;
}): string {
  return `¡Hola, ${NAMES_TAG}!

¡Qué ganas de ${t.alone ? 'verte' : 'veros'}! Aquí ${t.alone ? 'tienes' : 'tenéis'} todo lo de nuestra boda:
${LINK_TAG}

Un abrazo,
${t.coupleNames}`;
}

/** Pide que confirmen lo que otros apuntaron; no dice qué es, es de salud. */
export function dietTemplate(t: {
  alone: boolean;
  coupleNames: string;
}): string {
  const say = (one: string, many: string) => (t.alone ? one : many);
  return `¡Hola, ${NAMES_TAG}!

Hemos apuntado lo que nos ${say('contaste', 'contasteis')} de lo que ${say('puedes', 'podéis')} comer, para que la cocina lo tenga en cuenta. ¿${say('Miras', 'Miráis')} si está bien y nos lo ${say('confirmas', 'confirmáis')}? Es un momento, en este enlace:
${LINK_TAG}

¡Mil gracias!
${t.coupleNames}`;
}

/**
 * Pone los nombres y el enlace de cada grupo en el mensaje. Si al cambiarlo se
 * ha borrado el enlace, va al final: sin él no se puede contestar. El nombre
 * del grupo es interno y no se enseña: se saluda por los de pila.
 */
export function fillMessage(
  message: string,
  guestNames: string[],
  url: string,
): string {
  const names = greetingNames(guestNames);
  const text = message
    .replace(/(,? ?)\{nombres\}/g, (_, before: string) =>
      names ? `${before}${names}` : '',
    )
    .replaceAll(LINK_TAG, () => url)
    .trim();
  return text.includes(url) ? text : `${text}\n\n${url}`;
}

/** El mismo mensaje en un email: el enlace es el botón, en su sitio. */
export function messageAroundLink(
  text: string,
  url: string,
): { before: string; after: string } {
  const [before, ...rest] = text.split(url);
  return {
    before: before.trim(),
    after: rest
      .join('')
      .replace(/^[\s.,;)]+/, '')
      .trim(),
  };
}

/**
 * Huella de lo respondido por un grupo: si no coincide con la que se cargó,
 * alguien (otro móvil o los novios) lo ha cambiado mientras tanto.
 */
export function answersVersion(
  guests: {
    id: string;
    firstName: string;
    lastName: string | null;
    rsvpStatus: string;
    dietaryNotes: string | null;
    diet: string | null;
    isPregnant: boolean;
    severeAllergy: boolean;
    needsBus: boolean;
    allergens: { id: string }[];
  }[],
  note: string | null,
): string {
  const facts = guests
    .map((g) =>
      JSON.stringify([
        g.id,
        g.firstName,
        g.lastName,
        g.rsvpStatus,
        g.dietaryNotes,
        g.diet,
        g.isPregnant,
        g.severeAllergy,
        g.needsBus,
        g.allergens.map((a) => a.id).sort(),
      ]),
    )
    .sort();
  return createHash('sha256')
    .update(JSON.stringify([facts, note]))
    .digest('base64url')
    .slice(0, 22);
}

/** Enlace público del grupo. */
export function rsvpPublicUrl(
  config: { get<T>(key: string): T | undefined },
  token: string,
): string {
  const base =
    config.get<string>('RSVP_PUBLIC_URL') ??
    `${config.get<string>('APP_URL') ?? ''}/rsvp`;
  return `${base}?t=${encodeURIComponent(token)}`;
}

/** ¿Se puede responder todavía? El plazo incluye el día límite entero. */
export function rsvpOpen(deadline: Date | null, now = new Date()): boolean {
  if (!deadline) return true;
  const end = new Date(deadline);
  end.setUTCHours(23, 59, 59, 999);
  return now.getTime() <= end.getTime();
}
