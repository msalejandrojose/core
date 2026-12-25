// Historial de cambios de una boda: qué se cuenta de cada cambio y quién lo ve.
//
// Cada línea se lee detrás del nombre de quien lo hizo ("Lucía" + "movió a
// Pedro de mesa"), con el valor de antes y el de después. De los contactos solo
// se dice que han cambiado: el teléfono o el email no hacen falta aquí.

import { dietText, type DietInfo } from './diet';
import type { DeliveryKind } from './deliveries';
import type { GuestAgeGroup, RsvpStatus } from './guests';
import {
  plannerCan,
  plannerMay,
  plannerCovers,
  venueRoleOf,
  type WeddingActor,
} from './wedding-actor';

export const CHANGE_ROLES = [
  'PLANNER',
  'VENUE',
  'CATERING',
  'COUPLE',
  'GUEST',
] as const;
export type ChangeRole = (typeof CHANGE_ROLES)[number];

export const CHANGE_SECTIONS = [
  'WEDDING',
  'GUESTS',
  'DIET',
  'MENUS',
  'SEATING',
  'DELIVERIES',
  'ACCESS',
] as const;
export type ChangeSection = (typeof CHANGE_SECTIONS)[number];

export type ChangeKind = 'CHANGE' | 'DELIVERY' | 'DOWNLOAD';

export interface ChangeEntry {
  section: ChangeSection;
  kind?: ChangeKind;
  action: string;
  before?: string | null;
  after?: string | null;
}

export const ROLE_LABEL: Record<ChangeRole, string> = {
  PLANNER: 'Organización',
  VENUE: 'Finca',
  CATERING: 'Catering',
  COUPLE: 'Novios',
  GUEST: 'Invitado',
};

export const SECTION_LABEL: Record<ChangeSection, string> = {
  WEDDING: 'Datos de la boda',
  GUESTS: 'Invitados',
  DIET: 'Alergias y dietas',
  MENUS: 'Menús',
  SEATING: 'Plano de mesas',
  DELIVERIES: 'Entregas y plazos',
  ACCESS: 'Accesos',
};

type WeddingRef = { id: string; venueId: string | null };

/** Con qué perfil actúa: con varios, organización y luego novios. */
export function changeRoleOf(
  actor: WeddingActor,
  weddingId: string,
): ChangeRole {
  if (plannerCovers(actor, weddingId)) return 'PLANNER';
  return actor.coupleWeddingIds.includes(weddingId) ? 'COUPLE' : 'VENUE';
}

export interface HistoryScope {
  sections: ChangeSection[];
  roles: ChangeRole[];
  /** De estas secciones, solo lo que ha pasado desde entonces. */
  since?: Partial<Record<ChangeSection, Date>>;
}

/** Lo que recibe la finca. */
const RECEIVED: ChangeSection[] = [
  'GUESTS',
  'DIET',
  'MENUS',
  'SEATING',
  'DELIVERIES',
];

/**
 * Qué parte del historial ve cada perfil, o `null` si no ve la boda. La
 * organización, según las áreas de su rol; los novios, lo suyo, lo de sus
 * invitados y lo de la organización; la finca, solo los cambios de lo que
 * recibe.
 */
export function historyScope(
  actor: WeddingActor,
  w: WeddingRef,
): HistoryScope | null {
  if (plannerCan(actor, 'weddings', 'READ', w.id)) {
    const guests = plannerCan(actor, 'guests', 'READ', w.id);
    // Las altas y bajas de invitados llevan sus alergias ("quitó a Pedro", con
    // lo que tenía), así que van con ellas.
    const hidden: ChangeSection[] = plannerMay(actor, 'diets', w.id)
      ? []
      : ['GUESTS', 'DIET'];
    return {
      sections: guests
        ? CHANGE_SECTIONS.filter((s) => !hidden.includes(s))
        : ['WEDDING', 'MENUS', 'ACCESS'],
      roles: [...CHANGE_ROLES],
    };
  }
  if (actor.coupleWeddingIds.includes(w.id))
    return {
      sections: [...CHANGE_SECTIONS],
      roles: ['PLANNER', 'COUPLE', 'GUEST'],
    };
  if (w.venueId !== null && venueRoleOf(actor, w.venueId) !== null)
    return { sections: RECEIVED, roles: [...CHANGE_ROLES] };
  return null;
}

/**
 * El catering ve los cambios de lo que ya le han entregado, desde que se lo
 * entregaron: lo de antes era un borrador. Los de invitados pueden llevar
 * alergias ("quitó a Pedro", con lo que tenía), así que esperan también a que
 * las entreguen.
 */
export function catererHistoryScope(
  deliveries: { kind: DeliveryKind; firstDeliveredAt: Date | null }[],
): HistoryScope {
  const at = (kind: DeliveryKind) =>
    deliveries.find((d) => d.kind === kind)?.firstDeliveredAt ?? null;
  const [guests, diet] = [at('GUESTS'), at('ALLERGIES')];
  const from: [ChangeSection, Date | null][] = [
    ['GUESTS', guests && diet && (guests > diet ? guests : diet)],
    ['DIET', diet],
    ['MENUS', at('MENUS')],
    ['SEATING', at('TABLES')],
  ];
  const open = from.filter((f): f is [ChangeSection, Date] => f[1] !== null);
  return {
    sections: [...open.map(([s]) => s), 'DELIVERIES'],
    roles: [...CHANGE_ROLES],
    since: Object.fromEntries(open),
  };
}

// ── Qué se cuenta de cada cambio ─────────────────────────────────────────

export interface HistoryGuest extends DietInfo {
  firstName: string;
  lastName: string | null;
  email?: string | null;
  phone?: string | null;
  ageGroup: GuestAgeGroup;
  rsvpStatus: RsvpStatus;
  needsBus: boolean;
  notes?: string | null;
  menuId: string | null;
}

export const guestName = (g: { firstName: string; lastName: string | null }) =>
  [g.firstName, g.lastName].filter(Boolean).join(' ');

const AGE: Record<GuestAgeGroup, string> = {
  ADULT: 'Adulto',
  CHILD: 'Niño/a',
  BABY: 'Bebé',
};
const RSVP: Record<RsvpStatus, string> = {
  PENDING: 'Pendiente',
  ATTENDING: 'Confirmada',
  DECLINED: 'No viene',
};
const NO_DIET = 'Sin necesidades';

/** Un invitado nuevo; si ya llega con alergias, en su propia línea. */
export function guestAdded(g: HistoryGuest, groupName: string): ChangeEntry[] {
  const out: ChangeEntry[] = [
    {
      section: 'GUESTS',
      action: `añadió a ${guestName(g)} (${groupName})`,
      after: RSVP[g.rsvpStatus],
    },
  ];
  return [...out, ...dietAdded(g)];
}

export function dietAdded(g: HistoryGuest): ChangeEntry[] {
  const diet = dietText(g);
  return diet
    ? [
        {
          section: 'DIET',
          action: `indicó las alergias o la dieta de ${guestName(g)}`,
          before: NO_DIET,
          after: diet,
        },
      ]
    : [];
}

export function guestRemoved(g: HistoryGuest): ChangeEntry {
  return {
    section: 'GUESTS',
    action: `quitó a ${guestName(g)} de la lista`,
    before: [RSVP[g.rsvpStatus], dietText(g)].filter(Boolean).join(' · '),
  };
}

/** Lo que ha cambiado de un invitado, una línea por cosa. */
export function guestChanges(
  before: HistoryGuest,
  after: HistoryGuest,
  menuName: (id: string) => string | undefined = () => undefined,
): ChangeEntry[] {
  const out: ChangeEntry[] = [];
  const name = guestName(after);
  const add = (
    section: ChangeSection,
    action: string,
    a?: string | null,
    b?: string | null,
  ) => {
    if (a !== b) out.push({ section, action, before: a, after: b });
  };
  add(
    'GUESTS',
    `cambió el nombre de ${guestName(before)}`,
    guestName(before),
    name,
  );
  add(
    'GUESTS',
    `cambió la respuesta de ${name}`,
    RSVP[before.rsvpStatus],
    RSVP[after.rsvpStatus],
  );
  add(
    'GUESTS',
    `cambió la edad de ${name}`,
    AGE[before.ageGroup],
    AGE[after.ageGroup],
  );
  add(
    'GUESTS',
    `cambió el autobús de ${name}`,
    before.needsBus ? 'Con autobús' : 'Sin autobús',
    after.needsBus ? 'Con autobús' : 'Sin autobús',
  );
  const differ = (k: 'email' | 'phone' | 'notes') =>
    (before[k] ?? null) !== (after[k] ?? null);
  if (differ('email') || differ('phone'))
    out.push({ section: 'GUESTS', action: `cambió el contacto de ${name}` });
  if (differ('notes'))
    out.push({ section: 'GUESTS', action: `cambió las notas de ${name}` });
  add(
    'DIET',
    `cambió las alergias o la dieta de ${name}`,
    dietText(before) ?? NO_DIET,
    dietText(after) ?? NO_DIET,
  );
  const menu = (id: string | null) =>
    id ? (menuName(id) ?? 'Otro menú') : 'Sin menú';
  if (before.menuId !== after.menuId)
    out.push({
      section: 'MENUS',
      action: `cambió el menú de ${name}`,
      before: menu(before.menuId),
      after: menu(after.menuId),
    });
  return out;
}

export const people = (n: number) => (n === 1 ? '1 persona' : `${n} personas`);

// ── CSV ──────────────────────────────────────────────────────────────────

/**
 * Celda de CSV. Los textos los escriben los invitados, así que lo que Excel
 * tomaría por una fórmula se guarda como texto.
 */
export function csvCell(value: string | null | undefined): string {
  let v = value ?? '';
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[";\n\r]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v;
}
