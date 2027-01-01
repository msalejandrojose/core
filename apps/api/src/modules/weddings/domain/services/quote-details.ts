// Lo que dice un presupuesto en PDF: lo lee una inteligencia artificial y la
// pareja lo revisa. Cada dato lleva la frase de donde sale; sin frase no vale,
// porque sería inventado. Reglas puras, con los importes como están escritos.

import {
  MAX_FACTS,
  totalWithVat,
  type Fact,
  type GuestPricing,
} from './couple-budget';
import { DEFAULT_VAT_BPS } from './finance';
import { euros, MAX_CENTS, MAX_GUESTS } from './offers';

/** El agente que los lee; se cambia en el panel. */
export const QUOTE_READER_AGENT = 'unaly-lector-presupuestos';

/** De dónde sale; `null` si lo ha apuntado la pareja. */
export interface Source {
  quote: string;
  page: number;
}

export const EXTRA_STATES = [
  'INCLUDED',
  'PRICED',
  'UNPRICED',
  'NOT_OFFERED',
] as const;
export type ExtraState = (typeof EXTRA_STATES)[number];

export interface QuoteExtra {
  name: string;
  /** UNPRICED: va aparte y no dice cuánto. */
  state: ExtraState;
  cents: number | null;
  /** Se paga sí o sí, como el desplazamiento. */
  required: boolean;
  source: Source | null;
}

export interface QuoteTerm {
  label: string;
  /** `null`: no lo dice. */
  text: string | null;
  /** Cómo preguntarlo, si no lo dice. */
  question: string | null;
  source: Source | null;
}

/** Lo que quieren de esta opción además de lo que trae. */
export interface QuoteWants {
  hours: number | null;
  extras: string[];
}

export interface QuoteDetails {
  name: string;
  /** El precio escrito, sin lo que se pida aparte. */
  priceCents: number | null;
  priceSource: Source | null;
  /** `null`: no dice si lleva el IVA. */
  includesVat: boolean | null;
  vatBps: number | null;
  vatSource: Source | null;
  guests: number | null;
  perGuestCents: number | null;
  minGuests: number | null;
  perGuestSource: Source | null;
  hours: number | null;
  hoursSource: Source | null;
  extraHourCents: number | null;
  extraHourSource: Source | null;
  extras: QuoteExtra[];
  terms: QuoteTerm[];
  /** La letra pequeña que conviene saber. */
  notes: { text: string; source: Source | null }[];
  wants: QuoteWants | null;
}

export const READING_PROBLEMS = ['UNREADABLE', 'NOT_A_QUOTE', 'ERROR'] as const;
export type ReadingProblem = (typeof READING_PROBLEMS)[number];

export const READING_STATUSES = [
  'QUEUED',
  'READING',
  'READ',
  'FAILED',
] as const;
export type ReadingStatus = (typeof READING_STATUSES)[number];

export const MAX_EXTRAS = 12;
export const MAX_TERMS = 8;
export const MAX_NOTES = 5;
export const MAX_READING_FILE = 15 * 1024 * 1024;
export const READING_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
];
/** A la vez en un gasto, y por boda al día: cada lectura cuesta dinero. */
export const MAX_READINGS_OPEN = 10;
export const MAX_READINGS_DAY = 30;
export const READING_ATTEMPTS = 2;
/** Si en este tiempo no ha acabado, es que se cortó. */
export const READING_STUCK_MS = 3 * 60_000;

// ── Lo que se le pide a la IA ────────────────────────────────────────────

const text = { type: 'string' };
const orNull = (type: string) => ({ type: [type, 'null'] });
const object = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const list = (items: unknown) => ({ type: 'array', items });
const from = { quote: orNull('string'), page: orNull('integer') };

/** JSON Schema de la respuesta, en modo estricto: todo obligatorio o `null`. */
export const READING_SCHEMA = object({
  legible: { type: 'boolean' },
  isQuote: { type: 'boolean' },
  provider: orNull('string'),
  price: object({ euros: orNull('number'), ...from }),
  vat: object({
    state: { type: 'string', enum: ['INCLUDED', 'ADDED', 'NOT_SAID'] },
    percent: orNull('number'),
    ...from,
  }),
  guests: object({
    count: orNull('integer'),
    eurosEach: orNull('number'),
    minimum: orNull('integer'),
    ...from,
  }),
  hours: object({ count: orNull('number'), ...from }),
  extraHour: object({ euros: orNull('number'), ...from }),
  extras: list(
    object({
      name: text,
      state: { type: 'string', enum: [...EXTRA_STATES] },
      euros: orNull('number'),
      required: { type: 'boolean' },
      ...from,
    }),
  ),
  terms: list(
    object({
      label: text,
      text: orNull('string'),
      question: orNull('string'),
      ...from,
    }),
  ),
  smallPrint: list(object({ text, ...from })),
});

/**
 * Va aquí y no en las instrucciones del agente: esas se cambian en el panel y
 * el seed no las pisa.
 */
const TOTAL_RULE =
  'Si el documento suma varias líneas en un total, un subtotal o una base imponible, "price" es esa suma (la de antes del IVA, si pone las dos) y su frase es la de la suma. Todo lo que entra en ella va como INCLUDED, con "euros" null y "required" false, aunque su línea lleve importe. Solo es PRICED lo que queda fuera de esa suma.';

export const readingRequest = (item: string, known: string[]) =>
  [
    `Lee este presupuesto. Es para el gasto «${item}» de una boda.`,
    TOTAL_RULE,
    known.length
      ? `En otros presupuestos de este gasto ya hay estos extras: ${known.join(', ')}. Si aquí sale lo mismo, usa ese nombre exacto; si no sale, no lo pongas.`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

// ── Lo que contesta ──────────────────────────────────────────────────────

type Json = Record<string, unknown>;
const obj = (v: unknown): Json =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {};
const arr = (v: unknown): Json[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
const num = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
    ? v
    : null;
const centsOf = (v: unknown): number | null => {
  const n = num(v, 0, MAX_CENTS / 100);
  return n === null ? null : Math.round(n * 100);
};
const whole = (v: unknown, max: number) => {
  const n = num(v, 1, max);
  return n === null ? null : Math.round(n);
};
const sourceOf = (o: Json): Source | null => {
  const quote = str(o.quote, 300);
  const page = whole(o.page, 500);
  return quote && page ? { quote, page } : null;
};

/** Lo leído, limpio. Un dato sin su frase cuenta como que no lo dice. */
export function parseReading(
  raw: unknown,
): { details: QuoteDetails } | { problem: ReadingProblem } {
  const o = obj(raw);
  if (o.legible === false) return { problem: 'UNREADABLE' };
  if (o.isQuote === false) return { problem: 'NOT_A_QUOTE' };
  const backed = <T>(v: unknown, read: (o: Json) => T | null) => {
    const x = obj(v);
    const source = sourceOf(x);
    const value = source && read(x);
    return value === null || value === undefined
      ? { value: null, source: null }
      : { value, source };
  };
  const price = backed(o.price, (x) => centsOf(x.euros));
  const vat = backed(o.vat, (x) => {
    if (x.state === 'INCLUDED') return { includesVat: true, vatBps: null };
    if (x.state !== 'ADDED') return null;
    const percent = num(x.percent, 0, 50);
    return {
      includesVat: false,
      vatBps: percent === null ? DEFAULT_VAT_BPS : Math.round(percent * 100),
    };
  });
  const guests = backed(o.guests, (x) => ({
    guests: whole(x.count, MAX_GUESTS),
    perGuestCents: centsOf(x.eurosEach) || null,
    minGuests: whole(x.minimum, MAX_GUESTS),
  }));
  const hours = backed(o.hours, (x) => num(x.count, 0.5, 48));
  const extraHour = backed(o.extraHour, (x) => centsOf(x.euros));
  const seen = new Set<string>();
  const details: QuoteDetails = {
    name: str(o.provider, 160) ?? '',
    priceCents: price.value,
    priceSource: price.source,
    includesVat: vat.value?.includesVat ?? null,
    vatBps: vat.value?.vatBps ?? null,
    vatSource: vat.source,
    guests: guests.value?.guests ?? null,
    perGuestCents: guests.value?.perGuestCents ?? null,
    minGuests: guests.value?.minGuests ?? null,
    perGuestSource: guests.source,
    hours: hours.value,
    hoursSource: hours.source,
    extraHourCents: extraHour.value,
    extraHourSource: extraHour.source,
    extras: arr(o.extras)
      .flatMap((x): QuoteExtra[] => {
        const name = str(x.name, 60);
        const source = sourceOf(x);
        const state = EXTRA_STATES.find((s) => s === x.state);
        if (!name || !source || !state || seen.has(name.toLowerCase()))
          return [];
        seen.add(name.toLowerCase());
        const cents = state === 'PRICED' ? centsOf(x.euros) : null;
        return [
          {
            name,
            state: state === 'PRICED' && cents === null ? 'UNPRICED' : state,
            cents,
            required: x.required === true,
            source,
          },
        ];
      })
      .slice(0, MAX_EXTRAS),
    terms: arr(o.terms)
      .flatMap((x): QuoteTerm[] => {
        const label = str(x.label, 60);
        if (!label) return [];
        const source = sourceOf(x);
        const said = source ? str(x.text, 200) : null;
        return [
          {
            label,
            text: said,
            question: said ? null : str(x.question, 200),
            source: said ? source : null,
          },
        ];
      })
      .slice(0, MAX_TERMS),
    notes: arr(o.smallPrint)
      .flatMap((x) => {
        const said = str(x.text, 200);
        const source = sourceOf(x);
        return said && source ? [{ text: said, source }] : [];
      })
      .slice(0, MAX_NOTES),
    wants: null,
  };
  const empty =
    details.priceCents === null &&
    details.perGuestCents === null &&
    !details.extras.length &&
    details.hours === null;
  return empty ? { problem: 'NOT_A_QUOTE' } : { details };
}

// ── De lo revisado a una opción ──────────────────────────────────────────

const chargedGuests = (d: QuoteDetails) =>
  d.guests === null ? null : Math.max(d.guests, d.minGuests ?? 0);

/** Lo que se suma por lo que quieren, y lo que hay que pagar sí o sí. */
export function addedCents(d: QuoteDetails): number {
  const more =
    d.wants?.hours && d.hours !== null
      ? Math.max(0, d.wants.hours - d.hours)
      : 0;
  return d.extras
    .filter((x) => x.required || d.wants?.extras.includes(x.name))
    .reduce(
      (n, x) => n + (x.cents ?? 0),
      Math.round(more * (d.extraHourCents ?? 0)),
    );
}

/** El precio de base: el que pone o, si solo lo da por invitado, el de todos. */
export function baseCents(d: QuoteDetails): number | null {
  if (d.priceCents !== null) return d.priceCents;
  const guests = chargedGuests(d);
  return guests && d.perGuestCents ? guests * d.perGuestCents : null;
}

export interface QuoteFromDetails {
  title: string;
  amountCents: number;
  includesVat: boolean;
  vatBps: number | null;
  highlights: Fact[];
  guestPricing: GuestPricing | null;
}

/** La opción que se guarda, o por qué no se puede. */
export function quoteFromDetails(d: QuoteDetails): QuoteFromDetails | string {
  const title = d.name.trim();
  if (!title) return 'Poned quién os lo ha mandado.';
  const base = baseCents(d);
  if (base === null)
    return d.perGuestCents
      ? 'Poned para cuántos invitados es.'
      : 'Poned el precio: no lo hemos encontrado.';
  const amountCents = base + addedCents(d);
  if (amountCents > MAX_CENTS) return 'Importe no válido.';
  // Si no dice nada del IVA, se cuenta como está y se avisa al comparar.
  const includesVat = d.includesVat ?? true;
  const vatBps = includesVat ? null : (d.vatBps ?? DEFAULT_VAT_BPS);
  const money = (cents: number) =>
    euros(totalWithVat({ amountCents: cents, includesVat, vatBps }));
  const wanted = (x: QuoteExtra) =>
    x.state === 'PRICED' && (x.required || !!d.wants?.extras.includes(x.name));
  const more = d.hours !== null && d.wants?.hours ? d.wants.hours - d.hours : 0;
  const hours = (n: number) => String(n).replace('.', ',');
  const extra = (x: QuoteExtra) =>
    ({
      INCLUDED: 'Incluido',
      PRICED: wanted(x)
        ? 'Contado en el precio'
        : `${money(x.cents ?? 0)} aparte`,
      UNPRICED: 'Aparte, sin precio',
      NOT_OFFERED: 'No lo hace',
    })[x.state];
  const highlights: Fact[] = [
    ...(d.guests ? [{ label: 'Invitados', value: String(d.guests) }] : []),
    ...(d.hours !== null
      ? [
          {
            label: 'Horas',
            value:
              more > 0 && d.extraHourCents !== null
                ? `${hours(d.hours)} y ${hours(more)} más`
                : hours(d.hours),
          },
        ]
      : []),
    ...d.extras.map((x) => ({ label: x.name, value: extra(x) })),
    ...d.terms
      .filter((t) => t.text)
      .map((t) => ({ label: t.label, value: t.text! })),
  ].slice(0, MAX_FACTS);
  const guests = chargedGuests(d);
  return {
    title,
    amountCents,
    includesVat,
    vatBps,
    highlights,
    guestPricing:
      guests && d.perGuestCents && d.perGuestCents * guests <= amountCents
        ? {
            guests,
            perGuestCents: d.perGuestCents,
            minGuests:
              d.minGuests !== null ? Math.min(d.minGuests, guests) : null,
          }
        : null,
  };
}
