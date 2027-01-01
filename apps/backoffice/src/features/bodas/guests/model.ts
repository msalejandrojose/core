import type { Tone } from '../format';
import type { Guest, GuestGroup, GuestGroupInput, GuestList } from './api';

// Estado de un grupo en el embudo de invitaciones, como en el prototipo.
export type GroupState =
  'draft' | 'sent' | 'reminded' | 'opened' | 'failed' | 'yes' | 'no';

export const GROUP_STATE: Record<GroupState, { label: string; tone: Tone }> = {
  draft: { label: 'Sin enviar', tone: 'neutral' },
  sent: { label: 'Enviada', tone: 'blue' },
  reminded: { label: 'Recordatorio enviado', tone: 'blue' },
  opened: { label: 'Abierta, sin responder', tone: 'amber' },
  failed: { label: 'Error al enviar', tone: 'plum' },
  yes: { label: 'Asisten', tone: 'green' },
  no: { label: 'No asisten', tone: 'neutral' },
};

export function groupState(g: GuestGroup): GroupState {
  if (g.respondedAt) {
    return g.guests.some((x) => x.rsvpStatus === 'ATTENDING') ? 'yes' : 'no';
  }
  // Respuestas apuntadas a mano (por teléfono) sin pasar por la web.
  if (g.guests.length && g.guests.every((x) => x.rsvpStatus !== 'PENDING')) {
    return g.guests.some((x) => x.rsvpStatus === 'ATTENDING') ? 'yes' : 'no';
  }
  const last = g.lastInvitation;
  if (!last) return 'draft';
  if (last.status === 'FAILED') return 'failed';
  if (last.status === 'OPENED' || last.openedAt) return 'opened';
  return last.isReminder ? 'reminded' : 'sent';
}

/** Tiene la invitación (o falló el envío) y aún no ha contestado. */
export const AWAITING: GroupState[] = ['sent', 'reminded', 'opened', 'failed'];
export const awaitsReply = (g: GuestGroup) => AWAITING.includes(groupState(g));

export const RSVP_META: Record<
  Guest['rsvpStatus'],
  { label: string; tone: Tone }
> = {
  PENDING: { label: 'Sin respuesta', tone: 'amber' },
  ATTENDING: { label: 'Asiste', tone: 'green' },
  DECLINED: { label: 'No asiste', tone: 'neutral' },
};

export const AGE_LABEL: Record<Guest['ageGroup'], string> = {
  ADULT: 'Adulto',
  CHILD: 'Niño/a',
  BABY: 'Bebé',
};

export const SIDE_LABEL: Record<GuestGroup['side'], string> = {
  PARTNER_A: 'Novia/o 1',
  PARTNER_B: 'Novia/o 2',
  BOTH: 'De los dos',
};

export function sideLabel(
  side: GuestGroup['side'],
  a: string,
  b: string,
): string {
  return side === 'PARTNER_A'
    ? `De ${a}`
    : side === 'PARTNER_B'
      ? `De ${b}`
      : 'De los dos';
}

export function guestName(g: Pick<Guest, 'firstName' | 'lastName'>): string {
  return [g.firstName, g.lastName].filter(Boolean).join(' ');
}

export function hasDiet(g: Guest): boolean {
  return !!g.dietSummary;
}

/** "Asiste · sin gluten", como en el detalle del prototipo. */
export function answerText(g: Guest): string {
  const base = RSVP_META[g.rsvpStatus].label;
  if (g.rsvpStatus !== 'ATTENDING') return base;
  const extra = [
    g.dietSummary,
    g.ageGroup === 'CHILD' ? 'infantil' : null,
  ].filter(Boolean);
  return extra.length ? `${base} · ${extra.join(', ')}` : base;
}

// ── Importar una lista pegada ────────────────────────────────────────────

const CHILD_RE = /\s*\((niñ[oa]|niño\/a|infantil|bebé|bebe)\)\s*$/i;
const PHONE_RE = /^\+?[\d\s().-]{9,}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ParsedLine {
  line: number;
  group: GuestGroupInput | null;
  error: string | null;
}

/**
 * Una línea por grupo:
 *   `Familia García: Ana García, Pedro García, Lucas García (niño) | 600 111 222 | garcia@correo.es`
 * Sin `:`, la línea es una persona sola y el grupo se llama como ella. El
 * teléfono y el email son opcionales y van tras `|`, en cualquier orden.
 */
export function parseGuestList(text: string): ParsedLine[] {
  const out: ParsedLine[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const [main, ...extras] = line.split('|').map((s) => s.trim());
    let phone: string | null = null;
    let email: string | null = null;
    for (const e of extras) {
      if (EMAIL_RE.test(e)) email = e;
      else if (PHONE_RE.test(e)) phone = e;
      else if (e) {
        out.push({
          line: i + 1,
          group: null,
          error: `No entiendo «${e}» (ni teléfono ni email)`,
        });
        return;
      }
    }
    const colon = main.indexOf(':');
    const name = (colon >= 0 ? main.slice(0, colon) : main).trim();
    const people = (colon >= 0 ? main.slice(colon + 1) : main)
      .split(/,|\sy\s/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (!name || !people.length) {
      out.push({ line: i + 1, group: null, error: 'Falta el nombre' });
      return;
    }
    out.push({
      line: i + 1,
      error: null,
      group: {
        name,
        contactPhone: phone,
        contactEmail: email,
        contactName: people[0].replace(CHILD_RE, ''),
        guests: people.map((p) => {
          const child = CHILD_RE.exec(p);
          const clean = p.replace(CHILD_RE, '');
          const [firstName, ...rest] = clean.split(/\s+/);
          return {
            firstName,
            lastName: rest.join(' ') || null,
            ageGroup: child
              ? /beb/i.test(child[1])
                ? 'BABY'
                : 'CHILD'
              : 'ADULT',
          };
        }),
      },
    });
  });
  return out;
}

export type Channel = 'WHATSAPP' | 'EMAIL';
export type SendKind = 'invite' | 'remind' | 'details' | 'diets';

/** Alguien tiene alergias o dieta apuntadas por otra persona. */
export const dietsToConfirm = (g: GuestGroup) =>
  g.guests.some((x) => x.dietToConfirm);

/** Por dónde escribir a este grupo: por el canal preferido o, si no, el otro. */
export function channelFor(
  g: Pick<GuestGroup, 'contactPhone' | 'contactEmail'>,
  prefer: Channel,
  sees: Pick<GuestList, 'canSeeContacts' | 'canSeeDiets'>,
): Channel | null {
  // Sin ver los contactos no se sabe quién tiene email: lo dice el envío.
  if (!sees.canSeeContacts) return 'EMAIL';
  // El enlace de WhatsApp abre la página del grupo, con sus alergias.
  if (!sees.canSeeDiets) return g.contactEmail ? 'EMAIL' : null;
  if (prefer === 'EMAIL' && g.contactEmail) return 'EMAIL';
  if (g.contactPhone) return 'WHATSAPP';
  return g.contactEmail ? 'EMAIL' : null;
}
