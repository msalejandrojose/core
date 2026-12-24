// Entregas a la finca: lo que los novios tienen que cerrar antes de la boda
// (invitados, menús, alergias y mesas), cada cosa con su fecha límite.
//
// Al entregar se guarda una foto de los datos. Nada se bloquea: si después
// cambia algo (lo cambien los novios, la organización o un invitado desde su
// enlace), sale de comparar la foto con lo que hay ahora, así que ningún
// cambio se escapa por venir de otro sitio.

import { canArrangeGuests, canEditWeddingMenus } from './menus';
import { addDays, localDate } from './reminders';
import { venueRoleOf, type WeddingActor } from './wedding-actor';

export type DeliveryKind = 'GUESTS' | 'MENUS' | 'ALLERGIES' | 'TABLES';
export const DELIVERY_KINDS: DeliveryKind[] = [
  'GUESTS',
  'MENUS',
  'ALLERGIES',
  'TABLES',
];

/** Días antes de la boda si nadie ha puesto otra fecha. */
export const DEFAULT_LEAD_DAYS: Record<DeliveryKind, number> = {
  GUESTS: 21,
  MENUS: 14,
  ALLERGIES: 14,
  TABLES: 7,
};

export type DeliveryStatus = 'TODO' | 'LATE' | 'DELIVERED' | 'CHANGED';

/** Lo entregado, línea a línea: de quién es y qué se dijo. */
export interface DeliveryFact {
  key: string;
  label: string;
  value: string;
  /** Menú o mesa: si solo le cambian el nombre, no es un cambio. */
  ref?: string;
  /** Grupo al que pertenece, para distinguir a dos personas que se llaman igual. */
  group?: string;
}

export interface DeliveryChange {
  guestId: string;
  type: 'ADDED' | 'REMOVED' | 'CHANGED';
  label: string;
  /** Lo de antes y lo de ahora, en palabras. `null` si antes no había nada. */
  before: string | null;
  after: string | null;
  group: string | null;
  table: string | null;
  /** Sus alergias y dieta, cuando el cambio es de otra cosa. */
  diet: string | null;
}

export interface DeliveryGuest {
  id: string;
  firstName: string;
  lastName: string | null;
  groupName: string;
  ageGroup: 'ADULT' | 'CHILD' | 'BABY';
  rsvpStatus: 'PENDING' | 'ATTENDING' | 'DECLINED';
  dietaryNotes: string | null;
  allergens: { name: string }[];
  menuId: string | null;
  tableId: string | null;
}

export interface DeliveryData {
  guests: DeliveryGuest[];
  menus: { id: string; name: string }[];
  tables: { id: string; name: string }[];
}

export interface DeliveryProgress {
  /** Líneas ya resueltas y total de las que hacen falta. */
  done: number;
  total: number;
  /** Lo que queda, para avisar antes de entregar. */
  missing: number;
}

type WeddingRef = { id: string; venueId: string | null };

/** Entregar o reabrir: quien lleva la lista (novios y organización). */
export function canDeliver(actor: WeddingActor, weddingId: string): boolean {
  return canArrangeGuests(actor, weddingId);
}

/** Fechas límite: la organización o la gerencia de la finca. */
export function canSetDeadlines(actor: WeddingActor, w: WeddingRef): boolean {
  return canEditWeddingMenus(actor, w);
}

/**
 * Dar por vistos los cambios: solo la finca. Si pudiera la organización, una
 * alergia nueva dejaría de salir sin que la cocina la hubiera visto.
 */
export function canAcknowledge(actor: WeddingActor, w: WeddingRef): boolean {
  return w.venueId !== null && venueRoleOf(actor, w.venueId) !== null;
}

/** Fecha límite "YYYY-MM-DD": la puesta a mano o la que toca por la boda. */
export function dueDateOf(
  kind: DeliveryKind,
  custom: Date | null,
  weddingDate: Date | null,
): string | null {
  if (custom) return custom.toISOString().slice(0, 10);
  if (!weddingDate) return null;
  return addDays(
    weddingDate.toISOString().slice(0, 10),
    -DEFAULT_LEAD_DAYS[kind],
  );
}

/** El día límite cuenta entero, en hora de España. */
export function statusOf(
  d: { deliveredAt: Date | null; dueDate: string | null; changes: number },
  now: Date,
): DeliveryStatus {
  if (d.deliveredAt) return d.changes ? 'CHANGED' : 'DELIVERED';
  return d.dueDate !== null && localDate(now) > d.dueDate ? 'LATE' : 'TODO';
}

const AGE: Record<DeliveryGuest['ageGroup'], string> = {
  ADULT: 'Adulto',
  CHILD: 'Niño/a',
  BABY: 'Bebé',
};

const fullName = (g: DeliveryGuest) =>
  [g.firstName, g.lastName].filter(Boolean).join(' ');

/** Alergias y dieta en una línea; siempre en el mismo orden. */
const dietOf = (g: DeliveryGuest): string | null =>
  [
    ...g.allergens.map((a) => a.name).sort((a, b) => a.localeCompare(b)),
    g.dietaryNotes?.trim(),
  ]
    .filter(Boolean)
    .join(', ') || null;

const coming = (d: DeliveryData) =>
  d.guests.filter((g) => g.rsvpStatus !== 'DECLINED');

/** Por qué ya no hay nada: no es lo mismo que no venga a que no tenga alergias. */
const GONE: Record<DeliveryKind, string> = {
  GUESTS: 'Ya no está en la lista',
  MENUS: 'Sin menú',
  ALLERGIES: 'Sin alergias ni dieta especial',
  TABLES: 'Sin mesa',
};

/** Lo que dice una entrega ahora mismo. Quien no viene no cuenta. */
export function factsOf(
  kind: DeliveryKind,
  data: DeliveryData,
): DeliveryFact[] {
  const menus = new Map(data.menus.map((m) => [m.id, m.name]));
  const tables = new Map(data.tables.map((t) => [t.id, t.name]));
  const out: DeliveryFact[] = [];
  for (const g of coming(data)) {
    let value: string | null = null;
    let ref: string | undefined;
    // Los bebés pueden no llevar menú ni silla; a los demás les falta.
    const none = (text: string) => (g.ageGroup === 'BABY' ? null : text);
    if (kind === 'GUESTS')
      value = `${AGE[g.ageGroup]}, ${g.rsvpStatus === 'ATTENDING' ? 'asiste' : 'sin responder'}`;
    else if (kind === 'ALLERGIES') value = dietOf(g);
    else {
      const [names, id, text] =
        kind === 'MENUS'
          ? ([menus, g.menuId, GONE.MENUS] as const)
          : ([tables, g.tableId, GONE.TABLES] as const);
      const name = names.get(id ?? '');
      if (name) ref = id!;
      value = name ?? none(text);
    }
    if (value)
      out.push({
        key: g.id,
        label: fullName(g),
        value,
        group: g.groupName,
        ...(ref ? { ref } : {}),
      });
  }
  return out;
}

export function progressOf(
  kind: DeliveryKind,
  data: DeliveryData,
): DeliveryProgress {
  const guests = coming(data);
  // Los bebés no llevan menú, y pueden ir en brazos: ni menú ni silla.
  const needed =
    kind === 'MENUS' || kind === 'TABLES'
      ? guests.filter((g) => g.ageGroup !== 'BABY')
      : guests;
  const known = {
    menus: new Set(data.menus.map((m) => m.id)),
    tables: new Set(data.tables.map((t) => t.id)),
  };
  const done = needed.filter((g) => {
    if (kind === 'MENUS') return !!g.menuId && known.menus.has(g.menuId);
    if (kind === 'TABLES') return !!g.tableId && known.tables.has(g.tableId);
    // Invitados y alergias se saben cuando la persona ha respondido.
    return g.rsvpStatus === 'ATTENDING';
  }).length;
  return { done, total: needed.length, missing: needed.length - done };
}

/**
 * Qué ha cambiado desde la foto. Al volver a responder, los acompañantes se
 * crean de nuevo con otro id: se emparejan por nombre dentro de su grupo, para
 * no decir que una persona se ha ido y ha llegado.
 */
export function changesOf(
  kind: DeliveryKind,
  snapshot: DeliveryFact[],
  data: DeliveryData,
): DeliveryChange[] {
  const guests = new Map(data.guests.map((g) => [g.id, g]));
  const tables = new Map(data.tables.map((t) => [t.id, t.name]));
  const now = new Map(factsOf(kind, data).map((f) => [f.key, f]));
  const out: DeliveryChange[] = [];

  const push = (before: DeliveryFact | null, after: DeliveryFact | null) => {
    if (before && after) {
      const same = before.ref
        ? before.ref === after.ref
        : before.value === after.value;
      if (same && before.label === after.label) return;
    }
    const f = (after ?? before)!;
    const g = guests.get(f.key) ?? recreated(data.guests, f, snapshot);
    out.push({
      guestId: f.key,
      type: !before ? 'ADDED' : !after ? 'REMOVED' : 'CHANGED',
      label: f.label,
      before:
        before && after && before.label !== after.label
          ? `${before.label}: ${before.value}`
          : (before?.value ?? null),
      after: after
        ? after.value
        : !g
          ? GONE.GUESTS
          : g.rsvpStatus === 'DECLINED'
            ? 'No viene'
            : GONE[kind],
      group: g?.groupName ?? f.group ?? null,
      table: tables.get(g?.tableId ?? '') ?? null,
      diet: kind !== 'ALLERGIES' && g ? dietOf(g) : null,
    });
  };

  const gone: DeliveryFact[] = [];
  for (const f of snapshot) {
    const match = now.get(f.key);
    if (!match) {
      gone.push(f);
      continue;
    }
    now.delete(f.key);
    push(f, match);
  }
  const added = [...now.values()];
  for (const f of gone) {
    // Solo si la persona de antes ya no existe: si sigue en la lista, lo que
    // ha perdido es suyo, aunque haya otra que se llame igual.
    const i = guests.has(f.key)
      ? -1
      : added.findIndex((a) => a.label === f.label && a.group === f.group);
    push(f, i >= 0 ? added.splice(i, 1)[0] : null);
  }
  for (const f of added) push(null, f);
  return out.sort((a, b) => a.label.localeCompare(b.label, 'es'));
}

/** La misma persona con otro id, si no estaba ya en la foto por su cuenta. */
function recreated(
  guests: DeliveryGuest[],
  f: DeliveryFact,
  snapshot: DeliveryFact[],
): DeliveryGuest | undefined {
  const known = new Set(snapshot.map((x) => x.key));
  return guests.find(
    (g) =>
      !known.has(g.id) && fullName(g) === f.label && g.groupName === f.group,
  );
}
