// Presupuestos de una finca a una pareja que aún no tiene boda aquí: qué se
// cobra, en qué estado está cada uno y qué hace falta para poder firmarlo.
// Reglas puras, sin Nest ni Prisma. Los importes van en céntimos, IVA incluido.

import { canEditVenue, plannerCan, type WeddingActor } from './wedding-actor';

export const OFFER_STATUSES = ['DRAFT', 'SENT', 'SIGNED', 'CANCELLED'] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

/** El estado que se enseña: el guardado más lo que ha hecho la pareja. */
export const OFFER_STATES = [
  'DRAFT',
  'SENT',
  'VIEWED',
  'INTERESTED',
  'ACCEPTED',
  'DECLINED',
  'EXPIRED',
  'SIGNED',
  'CANCELLED',
] as const;
export type OfferState = (typeof OFFER_STATES)[number];

export const OFFER_EVENTS = [
  'CREATED',
  'SENT',
  'CHANGED',
  'VIEWED',
  'INTERESTED',
  'ACCEPTED',
  'DECLINED',
  'MESSAGE',
  'SIGNATURE_ASKED',
  'SIGNED',
  'DEPOSIT_PAID',
  'ORGANIZATION_TOLD',
  'WEDDING_CREATED',
  'CANCELLED',
] as const;
export type OfferEventKind = (typeof OFFER_EVENTS)[number];

export const OFFER_LINE_KINDS = ['SPACE', 'MENU', 'EXTRA', 'FREE'] as const;
export type OfferLineKind = (typeof OFFER_LINE_KINDS)[number];

export interface OfferLine {
  kind: OfferLineKind;
  /** El espacio, el menú o el extra; `null` en un concepto escrito a mano. */
  refId: string | null;
  name: string;
  unitCents: number;
  perGuest: boolean;
  quantity: number;
  totalCents: number;
  /** Los platos del menú o, en lo escrito a mano, qué incluye. */
  detail: string | null;
}

export const DEFAULT_VALIDITY_DAYS = 21;
export const MAX_GUESTS = 5000;
/** Diez millones de euros: por encima es un error al escribir. */
export const MAX_CENTS = 1_000_000_000;
export const MAX_FREE_LINES = 20;
export const MAX_MESSAGES = 20;
/** Un presupuesto sin firmar se borra a los días de caducar. */
export const FORGET_UNSIGNED_DAYS = 90;

// ── Conceptos y total ────────────────────────────────────────────────────

export interface FreeLine {
  name: string;
  amountCents: number;
  /** El importe es por invitado y no el total. */
  perGuest?: boolean;
  /** Qué incluye. */
  detail?: string | null;
}

export interface OfferSelection {
  guests: number;
  spaceIds: string[];
  menuId: string | null;
  extraIds: string[];
  /** Lo que se escribe a mano, con o sin conceptos de la tarifa. */
  freeLines: FreeLine[];
}

export interface OfferCatalog {
  /** Sin precio, va incluido. */
  spaces: { id: string; name: string; priceCents: number | null }[];
  menus: {
    id: string;
    name: string;
    priceCents: number | null;
    detail: string | null;
  }[];
  extras: { id: string; name: string; priceCents: number; perGuest: boolean }[];
}

/**
 * Los conceptos elegidos con su importe. Lo que ya estaba en el presupuesto
 * conserva su precio aunque la finca haya cambiado la tarifa. Devuelve el
 * motivo si algo de lo elegido no existe o no tiene precio.
 */
export function buildLines(
  s: OfferSelection,
  catalog: OfferCatalog,
  previous: OfferLine[] = [],
): OfferLine[] | string {
  const lines: OfferLine[] = [];
  const add = (
    kind: OfferLineKind,
    refId: string | null,
    name: string,
    unitCents: number,
    perGuest: boolean,
    detail: string | null = null,
  ) => {
    const quantity = perGuest ? s.guests : 1;
    lines.push({
      kind,
      refId,
      name,
      unitCents,
      perGuest,
      quantity,
      totalCents: unitCents * quantity,
      detail,
    });
  };
  const kept = (kind: OfferLineKind, id: string) => {
    const l = previous.find((p) => p.kind === kind && p.refId === id);
    if (l) add(kind, id, l.name, l.unitCents, l.perGuest, l.detail);
    return Boolean(l);
  };
  for (const id of new Set(s.spaceIds)) {
    if (kept('SPACE', id)) continue;
    const x = catalog.spaces.find((c) => c.id === id);
    if (!x) return 'Uno de los espacios ya no existe.';
    add('SPACE', id, x.name, x.priceCents ?? 0, false);
  }
  if (s.menuId && !kept('MENU', s.menuId)) {
    const m = catalog.menus.find((c) => c.id === s.menuId);
    if (!m) return 'Ese menú ya no existe.';
    if (m.priceCents === null) return `${m.name} no tiene precio en la carta.`;
    add('MENU', m.id, m.name, m.priceCents, true, m.detail);
  }
  for (const id of new Set(s.extraIds)) {
    if (kept('EXTRA', id)) continue;
    const x = catalog.extras.find((c) => c.id === id);
    if (!x) return 'Uno de los extras ya no existe.';
    add('EXTRA', id, x.name, x.priceCents, x.perGuest);
  }
  for (const f of s.freeLines) {
    const name = f.name.trim();
    if (!name) return 'Escribe el concepto que has añadido.';
    add(
      'FREE',
      null,
      name,
      f.amountCents,
      f.perGuest ?? false,
      f.detail?.trim() || null,
    );
  }
  return lines;
}

/** El total, o por qué no vale. */
export function offerTotal(
  lines: Pick<OfferLine, 'totalCents'>[],
  discountCents: number,
): number | string {
  const subtotal = lines.reduce((n, l) => n + l.totalCents, 0);
  if (subtotal > MAX_CENTS) return 'El importe es demasiado alto.';
  if (discountCents > subtotal)
    return 'El descuento es mayor que el presupuesto.';
  return subtotal - discountCents;
}

// ── Estado ───────────────────────────────────────────────────────────────

export interface OfferMarks {
  status: OfferStatus;
  /** AAAA-MM-DD */
  validUntil: string;
  viewedAt: Date | null;
  interestedAt: Date | null;
  acceptedAt: Date | null;
  declinedAt: Date | null;
  weddingId: string | null;
}

export const isExpired = (
  o: Pick<OfferMarks, 'status' | 'validUntil'>,
  today: string,
) => o.status === 'SENT' && o.validUntil < today;

export function offerState(o: OfferMarks, today: string): OfferState {
  if (o.status !== 'SENT') return o.status;
  if (o.declinedAt) return 'DECLINED';
  // Se acepta antes de caducar: después ya está hecho.
  if (o.acceptedAt) return 'ACCEPTED';
  // Con la boda dada de alta ya no caduca.
  if (!o.weddingId && isExpired(o, today)) return 'EXPIRED';
  if (o.interestedAt) return 'INTERESTED';
  return o.viewedAt ? 'VIEWED' : 'SENT';
}

/**
 * De aquí puede salir una boda: lo han firmado o, si no se les pidió firma,
 * les interesa o lo han aceptado.
 */
export const leadsToWedding = (o: {
  status: OfferStatus;
  asksSignature: boolean;
  interestedAt: Date | null;
  acceptedAt: Date | null;
  declinedAt: Date | null;
}) =>
  o.status === 'SIGNED' ||
  (o.status === 'SENT' &&
    !o.asksSignature &&
    o.declinedAt === null &&
    (o.interestedAt ?? o.acceptedAt) !== null);

export const OFFER_ANSWERS = ['ACCEPTED', 'DECLINED'] as const;
export type OfferAnswer = (typeof OFFER_ANSWERS)[number];

/** Por qué no se puede contestar así a un presupuesto; `null` si se puede. */
export function answerProblem(
  o: Pick<OfferMarks, 'status' | 'validUntil' | 'weddingId'> & {
    asksSignature: boolean;
  },
  answer: OfferAnswer,
  today: string,
): string | null {
  if (o.weddingId)
    return 'La boda ya está en marcha con esta finca: habladlo con ella.';
  if (o.status === 'SIGNED')
    return 'Este presupuesto ya está firmado: habladlo con la finca.';
  if (o.status !== 'SENT') return 'Este presupuesto ya no está en pie.';
  if (answer === 'DECLINED') return null;
  if (isExpired(o, today))
    return 'Este presupuesto ha caducado. Pedidle a la finca que lo renueve.';
  return o.asksSignature
    ? 'La finca pide que lo firméis: hacedlo desde su enlace.'
    : null;
}

// ── Permisos ─────────────────────────────────────────────────────────────

/** Llevan importes: los hace la gerencia de la finca, no todo su equipo. */
export const canManageOffers = (actor: WeddingActor, venueId: string) =>
  canEditVenue(actor, venueId);

/**
 * La organización no ve lo que la finca presupuesta hasta que la finca le
 * avisa; entonces lo ve quien puede dar de alta la boda.
 */
export function canSeeOffer(
  actor: WeddingActor,
  o: { venueId: string; toldAt: Date | null },
): boolean {
  return (
    canManageOffers(actor, o.venueId) ||
    (o.toldAt !== null && plannerCan(actor, 'weddings', 'WRITE'))
  );
}

// ── Firma ────────────────────────────────────────────────────────────────

export const SIGNATURE_NEEDS = [
  'CANCELLATION',
  'PAYMENT',
  'VENUE_IDENTITY',
] as const;
export type SignatureNeed = (typeof SIGNATURE_NEEDS)[number];

/** Lo que le falta a la finca para poder pedir una firma. */
export function signatureNeeds(
  terms: { cancellationText: string | null; paymentText: string | null },
  venue: { legalName: string | null; taxId: string | null },
): SignatureNeed[] {
  const out: SignatureNeed[] = [];
  if (!terms.cancellationText?.trim()) out.push('CANCELLATION');
  if (!terms.paymentText?.trim()) out.push('PAYMENT');
  // Un contrato dice con quién se firma.
  if (!venue.legalName?.trim() || !venue.taxId?.trim())
    out.push('VENUE_IDENTITY');
  return out;
}

export const NEED_TEXT: Record<SignatureNeed, string> = {
  CANCELLATION: 'las condiciones de cancelación',
  PAYMENT: 'las condiciones de pago',
  VENUE_IDENTITY: 'la razón social y el NIF de la finca',
};

const DNI_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE';

/**
 * DNI, NIE o pasaporte sin espacios ni guiones, o `null` si no puede ser. A un
 * DNI o NIE se le comprueba la letra; de un pasaporte solo se mira la forma.
 */
export function parseIdNumber(value: string): string | null {
  const id = value.toUpperCase().replace(/[\s.-]/g, '');
  const m = /^([XYZ]?)(\d{7,8})([A-Z])$/.exec(id);
  if (m && m[2].length === (m[1] ? 7 : 8)) {
    const n = Number(`${m[1] ? 'XYZ'.indexOf(m[1]) : ''}${m[2]}`);
    return DNI_LETTERS[n % 23] === m[3] ? id : null;
  }
  // Ocho cifras solas son un DNI al que le falta la letra.
  if (/^\d{8}$/.test(id)) return null;
  return /^(?=.*\d)[A-Z0-9]{6,15}$/.test(id) ? id : null;
}

/** "12345678Z" → "•••••678Z" */
export const maskId = (id: string) =>
  '•'.repeat(Math.max(0, id.length - 4)) + id.slice(-4);

/** "berta@ejemplo.com" → "b•••@ejemplo.com" */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  return `${email.slice(0, 1)}•••${email.slice(at)}`;
}

export const CODE_MINUTES = 15;
export const CODE_ATTEMPTS = 5;
/** Entre un código y el siguiente. */
export const CODE_WAIT_SECONDS = 45;
/** Códigos al día por presupuesto. */
export const CODE_SENDS_PER_DAY = 8;

/** Tras firmar, cuánto rato se puede bajar la copia desde el mismo enlace. */
export const COPY_MINUTES = 60;

// ── Textos ───────────────────────────────────────────────────────────────

/** "Berta y Gael" → ["Berta", "Gael"]; sin separador, la segunda queda vacía. */
export function splitCouple(names: string): [string, string] {
  const [a, ...rest] = names.split(/\s+(?:y|e|&|\+)\s+/i);
  return [a.trim(), rest.join(' y ').trim()];
}

const LONG_DAY = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "sábado, 26 de junio de 2027" */
export const longDay = (day: string) => LONG_DAY.format(new Date(day));

export function euros(cents: number): string {
  const [int, dec] = (Math.abs(cents) / 100).toFixed(2).split('.');
  const miles = int.replace(/\B(?=(\d{3})+$)/g, '.');
  return `${cents < 0 ? '-' : ''}${miles}${dec === '00' ? '' : `,${dec}`} €`;
}

/** "120 × 125 €", o qué clase de concepto es. */
export function lineMath(l: OfferLine): string {
  if (l.perGuest) return `${l.quantity} × ${euros(l.unitCents)}`;
  return l.kind === 'SPACE' ? 'Espacio' : 'Precio fijo';
}
