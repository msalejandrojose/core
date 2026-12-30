import { useCallback, useEffect, useRef, useState } from 'react';
import { useIonViewDidLeave, useIonViewWillEnter } from '@ionic/react';
import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import type { BudgetItem, Quote } from './budget';
import { euros, longDay } from './format';
import {
  addedVat,
  optionName,
  quoteTotal,
  totalOf,
  draftLines,
  vatText,
  withVat,
  type Picks,
  type Tweaks,
} from './money';

type S = components['schemas'];
export type Reading = S['QuoteReadingDto'];
export type Details = S['QuoteDetailsDto'];
export type Extra = S['QuoteExtraDto'];
export type Wants = S['QuoteWantsDto'];

export const READABLE = 'application/pdf,image/jpeg,image/png,image/webp';
export const MAX_FILE = 15 * 1024 * 1024;

const EVERY_MS = 3000;
const pending = (r: Reading) => r.status === 'QUEUED' || r.status === 'READING';

/** Los que se han subido y faltan por guardar. */
export function useReadings(itemId: string, watch = false) {
  const [data, setData] = useState<Reading[] | null>(null);
  const [error, setError] = useState(false);
  const [seen, setSeen] = useState(true);
  // La pantalla sigue viva al abrir otra encima.
  const enter = useCallback(() => setSeen(true), []);
  const leave = useCallback(() => setSeen(false), []);
  useIonViewWillEnter(enter);
  useIonViewDidLeave(leave);

  const reload = useCallback(async () => {
    try {
      const res = await apiClient.GET(
        '/wedding-budget-items/{itemId}/quote-readings',
        { params: { path: { itemId } } },
      );
      setError(!res.data);
      if (res.data) setData(res.data);
    } catch {
      setError(true);
    }
  }, [itemId]);
  useEffect(() => {
    if (seen) void reload();
  }, [seen, reload]);

  const waiting = !!data?.some(pending);
  useEffect(() => {
    if (!watch || !seen || !waiting) return;
    const t = setInterval(() => void reload(), EVERY_MS);
    return () => clearInterval(t);
  }, [watch, seen, waiting, reload]);

  // Se leen mientras la app lo pide, de uno en uno.
  const asking = useRef(false);
  const [reading, setReading] = useState('');
  const next = data?.some((r) => r.status === 'READING')
    ? undefined
    : data?.find((r) => r.status === 'QUEUED')?.id;
  useEffect(() => {
    if (!watch || !next || asking.current) return;
    asking.current = true;
    setReading(next);
    void readNow(next)
      .catch(() => undefined)
      .finally(() => {
        asking.current = false;
        setReading('');
        void reload();
      });
    // `data`: si sigue en cola, se vuelve a pedir en la siguiente vuelta.
  }, [watch, next, data, reload]);

  return {
    // Se ve que ha empezado sin esperar a la siguiente vuelta.
    data:
      data?.map((r) =>
        r.id === reading && r.status === 'QUEUED'
          ? { ...r, status: 'READING' as const }
          : r,
      ) ?? null,
    error,
    reload,
    waiting,
  };
}

export const readNow = (readingId: string) =>
  apiClient.POST('/wedding-quote-readings/{readingId}/read', {
    params: { path: { readingId } },
  });

// ── Cuentas: las mismas que la API ───────────────────────────────────────

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
export const extraOf = (d: Details, name: string) =>
  d.extras.find((x) => plain(x.name) === plain(name));

const charged = (d: Details) =>
  d.guests === null ? null : Math.max(d.guests, d.minGuests ?? 0);

/** El precio que pone o, si lo da por invitado, el de todos. */
export function baseCents(d: Details): number | null {
  if (d.priceCents !== null) return d.priceCents;
  const guests = charged(d);
  return guests && d.perGuestCents ? guests * d.perGuestCents : null;
}

const vatOf = (d: Details) => ({
  includesVat: d.includesVat ?? true,
  vatBps: d.vatBps,
});
export const detailsVat = (d: Details, cents: number) =>
  withVat(cents, addedVat(vatOf(d)));

const moreHours = (d: Details, w: Wants | null) =>
  w?.hours && d.hours !== null ? Math.max(0, w.hours - d.hours) : 0;

export const addedCents = (d: Details, w: Wants | null) =>
  d.extras
    .filter(
      (x) => x.required || w?.extras.some((n) => plain(n) === plain(x.name)),
    )
    .reduce(
      (n, x) => n + (x.cents ?? 0),
      Math.round(moreHours(d, w) * (d.extraHourCents ?? 0)),
    );

/** En vuestras cuentas, con IVA; `null` si falta el precio. */
export function detailsTotal(d: Details): number | null {
  const base = baseCents(d);
  return base === null ? null : detailsVat(d, base + addedCents(d, d.wants));
}

/** Lo que quieren, con los nombres que usa este presupuesto. */
export const wantsFor = (d: Details, w: Wants): Wants => ({
  hours: moreHours(d, w) && d.extraHourCents !== null ? w.hours : null,
  extras: w.extras.flatMap((n) => extraOf(d, n)?.name ?? []),
});

/** La opción como quedaría con lo que quieren. */
export function wanted(q: Quote, w: Wants): Quote {
  const d = q.details;
  const base = d && baseCents(d);
  if (!d || base === null) return q;
  const amountCents = base + addedCents(d, w);
  return { ...q, amountCents, totalCents: detailsVat(d, amountCents) };
}

// ── Comparar ─────────────────────────────────────────────────────────────

export const hoursText = (n: number) =>
  `${String(n).replace('.', ',')} ${n === 1 ? 'hora' : 'horas'}`;

/** Las horas que ofrece alguno: para elegir cuántas quieren. */
export const hourChoices = (list: Details[]) =>
  [...new Set(list.flatMap((d) => (d.hours === null ? [] : [d.hours])))].sort(
    (a, b) => a - b,
  );

/** Los extras que se eligen; lo obligatorio va siempre. */
export function extraChoices(list: Details[]): string[] {
  const names = new Map<string, string>();
  for (const x of list.flatMap((d) => d.extras))
    if (!names.has(plain(x.name))) names.set(plain(x.name), x.name);
  return [...names.values()].filter((name) => {
    const all = list.map((d) => extraOf(d, name));
    return (
      !all.some((x) => x?.required) &&
      all.some((x) => x && x.state !== 'NOT_OFFERED')
    );
  });
}

export function startWants(list: Details[]): Wants {
  const hours = hourChoices(list);
  return { hours: hours[Math.floor(hours.length / 2)] ?? null, extras: [] };
}

export interface Card {
  q: Quote;
  /** Con IVA y con lo que quieren. */
  totalCents: number;
  /** Lo que se suma a lo escrito. */
  lines: { label: string; text: string }[];
  /** Lo que quieren y no da, o no se sabe. */
  missing: string[];
  /** Falta algún precio: el total se queda corto. */
  open: boolean;
  /** Lo trae todo sin pagar más. */
  complete: boolean;
}

export function cardOf(q: Quote, w: Wants, t: Tweaks): Card {
  const totalCents = quoteTotal(wanted(q, w), t);
  const d = q.details;
  const card: Card = {
    q,
    totalCents,
    lines: [],
    missing: [],
    open: false,
    complete: false,
  };
  if (!d) return card;
  const add = (label: string, cents: number | null) => {
    if (cents === null) card.open = true;
    card.lines.push({
      label,
      text: cents === null ? 'Sin precio' : `+${euros(detailsVat(d, cents))}`,
    });
  };
  const more = moreHours(d, w);
  if (more)
    add(
      `${hoursText(more)} más`,
      d.extraHourCents === null ? null : Math.round(more * d.extraHourCents),
    );
  else if (w.hours && d.hours === null)
    card.missing.push('No dice cuántas horas');
  for (const name of w.extras) {
    const x = extraOf(d, name);
    if (!x) card.missing.push(`${name}: no lo dice`);
    else if (x.state === 'NOT_OFFERED')
      card.missing.push(`${name}: no lo hace`);
    else if (!x.required && x.state !== 'INCLUDED') add(x.name, x.cents);
  }
  for (const x of d.extras)
    if (x.required && x.state !== 'INCLUDED' && x.state !== 'NOT_OFFERED')
      add(x.name, x.cents);
  card.complete =
    (!!w.hours || w.extras.length > 0) &&
    !card.lines.length &&
    !card.missing.length;
  return card;
}

/** Primero lo que da todo lo que quieren y, dentro, lo más barato. */
export const cardsOf = (quotes: Quote[], w: Wants, t: Tweaks): Card[] =>
  quotes
    .map((q) => cardOf(q, w, t))
    .sort(
      (a, b) =>
        Number(a.missing.length > 0) - Number(b.missing.length > 0) ||
        a.totalCents - b.totalCents,
    );

/** Una frase con lo que cambia de lo escrito a lo que quieren. */
export function summary(quotes: Quote[], w: Wants, t: Tweaks): string {
  const read = quotes.filter((q) => q.details);
  if (read.length < 2) return '';
  const paper: Wants = { hours: null, extras: [] };
  const [first, second] = read
    .map((q) => ({ q, cents: cardOf(q, paper, t).totalCents }))
    .sort((a, b) => a.cents - b.cents);
  const name = optionName(first.q);
  const now = cardOf(first.q, w, t);
  if (now.missing.length)
    return `${name} es lo más barato en el papel, pero falta algo que queréis.`;
  const other = cardsOf(
    read.filter((q) => q !== first.q),
    w,
    t,
  )[0];
  const rival = other.missing.length ? cardOf(second.q, w, t) : other;
  const d0 = cardOf(rival.q, paper, t).totalCents - first.cents;
  const d1 = rival.totalCents - now.totalCents;
  const than = optionName(rival.q);
  const unsure = now.open ? ' Le falta algún precio.' : '';
  if (d0 === d1)
    return d0
      ? `${name} cuesta ${euros(d0)} menos que ${than}, también con lo que queréis.${unsure}`
      : `${name} y ${than} cuestan lo mismo.${unsure}`;
  const start = d0
    ? `En el papel, ${name} cuesta ${euros(d0)} menos que ${than}.`
    : `En el papel, ${name} y ${than} cuestan lo mismo.`;
  const end =
    d1 > 0
      ? `${d1 < d0 ? 'solo ' : ''}${euros(d1)} menos.`
      : d1 < 0
        ? `${euros(-d1)} más.`
        : 'cuestan lo mismo.';
  return `${start} Con lo que queréis, ${end}${unsure}`;
}

/** «Con este, os quedarían 1.200 € hasta el tope». */
export function leftWith(
  c: Card,
  w: Wants,
  items: BudgetItem[],
  picks: Picks,
  t: Tweaks,
  targetCents: number | null | undefined,
): string {
  if (targetCents == null) return '';
  const total = totalOf(
    draftLines(
      items.map((i) =>
        i.id === c.q.budgetItemId
          ? {
              ...i,
              quotes: i.quotes.map((q) => (q.id === c.q.id ? wanted(q, w) : q)),
            }
          : i,
      ),
      { ...picks, [c.q.budgetItemId]: c.q.id },
      t,
    ),
  );
  const left = targetCents - total;
  if (!left) return 'Con este, justo en el tope';
  return left > 0
    ? `Con este, os quedarían ${euros(left)} hasta el tope`
    : `Con este, os pasaríais ${euros(-left)} del tope`;
}

export const paperText = (q: Quote): string => {
  const d = q.details;
  const base = d && baseCents(d);
  if (!d || base === null) return '';
  if (d.includesVat === null) return `${euros(base)}, no dice si lleva IVA`;
  const vat = vatText({ amountCents: base, ...vatOf(d) });
  return d.includesVat || d.vatBps === 0 ? `${euros(base)}, ${vat}` : vat;
};

// ── Preguntar ────────────────────────────────────────────────────────────

/** Lo que no dice y conviene saber. */
export function unsaid(d: Details): { label: string; question: string }[] {
  return [
    ...(d.includesVat === null
      ? [
          {
            label: 'Si el precio lleva el IVA',
            question: '¿El precio lleva el IVA incluido?',
          },
        ]
      : []),
    ...d.extras
      .filter((x) => x.state === 'UNPRICED')
      .map((x) => ({
        label: `Cuánto cuesta: ${x.name.toLowerCase()}`,
        question: `¿Cuánto cuesta el extra «${x.name}»?`,
      })),
    ...d.terms
      .filter((x) => !x.text)
      .map((x) => ({ label: x.label, question: x.question ?? `${x.label}:` })),
  ];
}

export function askMessage(
  d: Details,
  w: { names: string; date: string | null; place: string | null },
): string {
  const list = unsaid(d);
  const who = [
    `Somos ${w.names}`,
    [
      w.date && `nos casamos el ${longDay(w.date)}`,
      w.place && `${w.date ? '' : 'nos casamos '}en ${w.place}`,
    ]
      .filter(Boolean)
      .join(' '),
  ]
    .filter(Boolean)
    .join(', ');
  return [
    'Hola:',
    `${who}. Gracias por el presupuesto. ${
      list.length === 1
        ? 'Nos falta una cosa para decidir:'
        : `Nos faltan ${list.length} cosas para decidir:`
    }`,
    list.map((x, i) => `${i + 1}. ${x.question}`).join('\n'),
    '¡Gracias!',
  ].join('\n\n');
}
