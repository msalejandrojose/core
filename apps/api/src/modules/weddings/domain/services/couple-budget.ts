// El presupuesto de la pareja: varias opciones por gasto y varias versiones
// completas que las combinan. Reglas puras, en céntimos y con el IVA sumado.

import { bps, DEFAULT_VAT_BPS } from './finance';
import { euros, type OfferLine } from './offers';
import type { WeddingActor } from './wedding-actor';

export const MAX_VERSIONS = 12;
export const MAX_COUPLE_ITEMS = 60;
export const MAX_COUPLE_QUOTES = 15;
export const MAX_COUPLE_PAYMENTS = 200;
export const MAX_FACTS = 12;

/** Las versiones y las respuestas a las fincas son solo de la pareja. */
export const isCouple = (actor: WeddingActor, weddingId: string) =>
  actor.coupleWeddingIds.includes(weddingId);

// ── IVA ──────────────────────────────────────────────────────────────────

export interface Priced {
  amountCents: number;
  /** `amountCents` ya lo lleva. */
  includesVat: boolean;
  /** Lo que se suma si no lo lleva; 0 es sin IVA. */
  vatBps: number | null;
}

/** Lo que cuesta de verdad: con dos precios, siempre se compara este. */
export const totalWithVat = (q: Priced): number =>
  q.includesVat
    ? q.amountCents
    : q.amountCents + bps(q.amountCents, q.vatBps ?? DEFAULT_VAT_BPS);

// ── Si son más o menos ───────────────────────────────────────────────────

/** Lo que una pareja apunta de una finca que no usa Unaly. */
export interface GuestPricing {
  /** Para cuántos es el precio que tienen. */
  guests: number;
  /** De ese precio, lo que va por invitado. */
  perGuestCents: number;
  /** Los que cobra aunque vengan menos. */
  minGuests: number | null;
}

export interface PricingExtra {
  id: string;
  name: string;
  cents: number;
  perGuest: boolean;
}

/** Con esto se calcula una opción para otro número de invitados. */
export interface QuotePricing extends GuestPricing {
  /** Lo que se puede quitar, como la recena. Ya va en el precio. */
  extras: PricingExtra[];
}

/** Lo que cambia en una versión sin cambiar de opción. */
export interface VersionTweaks {
  /** `null`: los que dice cada presupuesto. */
  guests: number | null;
  /** Extras que no quieren, como «opción:extra». */
  leftOut: string[];
}
export const NO_TWEAKS: VersionTweaks = { guests: null, leftOut: [] };

export const MAX_LEFT_OUT = 60;
export const leftOutKey = (quoteId: string, extraId: string) =>
  `${quoteId}:${extraId}`;

/**
 * El precio por invitado de lo que mandó una finca. Si se lo presupuestó para
 * menos del mínimo del menú, es que a ellos no se lo cobra.
 */
export function offerPricing(
  o: { guests: number; lines: OfferLine[] },
  menuMinimum: number | null,
): QuotePricing {
  return {
    guests: o.guests,
    perGuestCents: o.lines
      .filter((l) => l.perGuest)
      .reduce((n, l) => n + l.unitCents, 0),
    minGuests:
      menuMinimum !== null && menuMinimum <= o.guests ? menuMinimum : null,
    extras: o.lines
      .filter((l) => l.kind === 'EXTRA' && l.totalCents > 0)
      .map((l) => ({
        id: l.refId ?? l.name,
        name: l.name,
        cents: l.unitCents,
        perGuest: l.perGuest,
      })),
  };
}

export type PricedQuote = Priced & {
  id: string;
  pricing: QuotePricing | null;
};

/** Lo que cuesta una opción, con IVA, para tantos invitados y sin tal extra. */
export function quoteTotal(q: PricedQuote, t: VersionTweaks): number {
  const p = q.pricing;
  if (!p) return totalWithVat(q);
  const guests = Math.max(t.guests ?? p.guests, p.minGuests ?? 0);
  let amountCents = q.amountCents + p.perGuestCents * (guests - p.guests);
  for (const x of p.extras)
    if (t.leftOut.includes(leftOutKey(q.id, x.id)))
      amountCents -= x.perGuest ? x.cents * guests : x.cents;
  return totalWithVat({ ...q, amountCents: Math.max(0, amountCents) });
}

// ── Versiones ────────────────────────────────────────────────────────────

export interface VersionItem {
  id: string;
  estimatedCents: number;
  acceptedQuoteId: string | null;
  quotes: (PricedQuote & { covers: string[] })[];
}

/** Por partida: la opción, o `null` si van sin eso. Si no está, por decidir. */
export type Picks = ReadonlyMap<string, string | null>;

export const LINE_STATES = ['PICKED', 'COVERED', 'NONE', 'OPEN'] as const;
export type LineState = (typeof LINE_STATES)[number];

export interface VersionLine {
  budgetItemId: string;
  state: LineState;
  /** La elegida, aunque ahora vaya incluida en otra. */
  quoteId: string | null;
  /** Con COVERED, la partida cuya opción ya lo trae. */
  coveredBy: string | null;
  amountCents: number;
}

/**
 * Qué cuesta cada partida en una versión. Lo que ya trae otra opción (el DJ de
 * la finca) no se paga dos veces, y su elección se guarda por si se cambia.
 * Lo que está por decidir cuenta con lo previsto.
 */
export function versionLines(
  items: VersionItem[],
  picks: Picks,
  tweaks: VersionTweaks = NO_TWEAKS,
): VersionLine[] {
  const pickedOf = (i: VersionItem) =>
    i.quotes.find((q) => q.id === picks.get(i.id)) ?? null;
  const coveredBy = new Map<string, string>();
  for (const i of items) {
    if (coveredBy.has(i.id)) continue;
    for (const id of pickedOf(i)?.covers ?? [])
      if (id !== i.id && !coveredBy.has(id)) coveredBy.set(id, i.id);
  }
  return items.map((i) => {
    const quote = pickedOf(i);
    const by = coveredBy.get(i.id) ?? null;
    const state: LineState = by
      ? 'COVERED'
      : quote
        ? 'PICKED'
        : picks.get(i.id) === null
          ? 'NONE'
          : 'OPEN';
    return {
      budgetItemId: i.id,
      state,
      quoteId: quote?.id ?? null,
      coveredBy: by,
      amountCents:
        state === 'PICKED'
          ? quoteTotal(quote!, tweaks)
          : state === 'OPEN'
            ? i.estimatedCents
            : 0,
    };
  });
}

export const linesTotal = (lines: Pick<VersionLine, 'amountCents'>[]) =>
  lines.reduce((n, l) => n + l.amountCents, 0);

/** Para empezar: lo ya contratado, y lo que solo tiene una opción. */
export function defaultPicks(items: VersionItem[]): Map<string, string | null> {
  const out = new Map<string, string | null>();
  for (const i of items) {
    const only = i.quotes.length === 1 ? i.quotes[0].id : null;
    const id = i.acceptedQuoteId ?? only;
    if (id) out.set(i.id, id);
  }
  return out;
}

// ── Lo que cuenta de un presupuesto de finca ─────────────────────────────

export interface Fact {
  label: string;
  value: string;
}

/** Lo que manda la finca, en puntos que se comparan con los de otra. */
export function offerFacts(o: {
  guests: number;
  lines: OfferLine[];
  depositCents: number | null;
}): Fact[] {
  const price = (l: OfferLine) =>
    !l.totalCents
      ? 'Incluido'
      : l.perGuest
        ? `${euros(l.unitCents)} por invitado`
        : euros(l.totalCents);
  const spaces = o.lines.filter((l) => l.kind === 'SPACE').map((l) => l.name);
  const facts: Fact[] = [
    { label: 'Invitados', value: String(o.guests) },
    ...o.lines
      .filter((l) => l.kind === 'MENU')
      .map((l) => ({ label: 'Menú', value: `${l.name}, ${price(l)}` })),
    ...(spaces.length ? [{ label: 'Espacios', value: spaces.join(', ') }] : []),
    ...(o.depositCents
      ? [{ label: 'Señal', value: euros(o.depositCents) }]
      : []),
    ...o.lines
      .filter((l) => l.kind === 'EXTRA' || l.kind === 'FREE')
      .map((l) => ({ label: l.name, value: price(l) })),
  ];
  return facts.slice(0, MAX_FACTS).map((f) => ({
    label: f.label.slice(0, 120),
    value: f.value.slice(0, 200),
  }));
}

// ── Resumen ──────────────────────────────────────────────────────────────

export interface MoneySummary {
  costCents: number;
  paidCents: number;
  toPayCents: number;
  /** Quién ha pagado; `null` si no se ha apuntado. */
  payers: { name: string | null; amountCents: number }[];
}

export function moneySummary(
  costCents: number,
  payments: { status: string; amountCents: number; payer: string | null }[],
): MoneySummary {
  const paid = payments.filter((p) => p.status === 'PAID');
  const paidCents = paid.reduce((n, p) => n + p.amountCents, 0);
  const by = new Map<string | null, number>();
  for (const p of paid) {
    const name = p.payer?.trim() || null;
    by.set(name, (by.get(name) ?? 0) + p.amountCents);
  }
  return {
    costCents,
    paidCents,
    toPayCents: Math.max(0, costCents - paidCents),
    payers: [...by]
      .map(([name, amountCents]) => ({ name, amountCents }))
      .sort((a, b) => b.amountCents - a.amountCents),
  };
}
