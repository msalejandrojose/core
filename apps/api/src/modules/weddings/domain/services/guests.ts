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
  /** Nombres de pila del grupo. El nombre del grupo es interno: no se enseña. */
  guestNames: string[];
  coupleNames: string;
  date: Date | null;
  venueName: string | null;
  deadline: Date | null;
  url: string;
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

/** Texto de la invitación o del recordatorio (WhatsApp y versión texto del email). */
export function invitationText(t: InvitationText): string {
  const when = formatWeddingDate(t.date);
  const where = t.venueName ? ` en ${t.venueName}` : '';
  const deadline = t.deadline
    ? ` hasta el ${new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(t.deadline)}`
    : '';
  const hello = t.guestNames.length
    ? `¡Hola, ${greetingNames(t.guestNames)}!`
    : '¡Hola!';
  if (t.guestNames.length === 1) {
    return t.isReminder
      ? `${hello} Te recordamos que aún no nos has dicho si vienes a la boda de ${t.coupleNames}${when ? ` el ${when}` : ''}. Puedes confirmar${deadline} aquí: ${t.url}`
      : `${hello} ${t.coupleNames} nos casamos${when ? ` el ${when}` : ''}${where} y nos encantaría que nos acompañaras. Confirma${deadline} aquí: ${t.url}`;
  }
  if (t.isReminder) {
    return `${hello} Os recordamos que aún no nos habéis dicho si venís a la boda de ${t.coupleNames}${when ? ` el ${when}` : ''}. Podéis confirmar${deadline} aquí: ${t.url}`;
  }
  return `${hello} ${t.coupleNames} nos casamos${when ? ` el ${when}` : ''}${where} y nos encantaría que nos acompañarais. Confirmad${deadline} aquí: ${t.url}`;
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

/** Mensaje para quien ya ha confirmado, con el mismo enlace. */
export function detailsText(t: {
  guestNames: string[];
  coupleNames: string;
  url: string;
}): string {
  const hello = t.guestNames.length
    ? `¡Hola, ${greetingNames(t.guestNames)}!`
    : '¡Hola!';
  const can = t.guestNames.length === 1 ? 'puedes' : 'podéis';
  return `${hello} Ya ${can} ver todos los detalles de la boda de ${t.coupleNames} aquí: ${t.url}`;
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
