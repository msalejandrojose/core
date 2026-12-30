import { useCallback, useEffect, useRef } from 'react';
import { useIonViewWillEnter } from '@ionic/react';
import type { components } from '@core/api-client';
import { create } from 'zustand';
import { apiClient } from '@/api/client';
import type { BudgetItem, Quote } from './budget';
import { daysUntil, euros, shortDay } from './format';
import type { Tone } from './ui';

type S = components['schemas'];
export type Money = S['CoupleBudgetDto'];
export type Version = S['BudgetVersionDto'];
export type Line = S['VersionLineDto'];
export type SavedOffer = S['SavedOfferDto'];
export type OptionBody = S['QuoteInputDto'];
/** Partida → opción, o `null` si van sin eso; si no está, por decidir. */
export type Picks = Record<string, string | null>;
/** Lo que cambia en una versión sin cambiar de opción. */
export interface Tweaks {
  /** `null`: los que dice cada presupuesto. */
  guests: number | null;
  /** Extras de la finca que no quieren, como «opción:extra». */
  leftOut: string[];
}
export const NO_TWEAKS: Tweaks = { guests: null, leftOut: [] };
type Result<T> = Promise<{ data?: T; error?: unknown }>;

interface MoneyStore {
  weddingId?: string;
  data?: Money;
  error: boolean;
}
/** Una sola copia: lo que cambia en una pantalla lo ven todas. */
const useStore = create<MoneyStore>(() => ({ error: false }));

/** Todo el dinero de la pareja. Se recarga cada vez que se vuelve a verlo. */
export function useMoney(weddingId: string | undefined) {
  const { data, error, weddingId: owner } = useStore();
  const setData = useCallback(
    (money: Money) =>
      useStore.setState({ weddingId, data: money, error: false }),
    [weddingId],
  );
  const reload = useCallback(async () => {
    if (!weddingId) return;
    try {
      const res = await apiClient.GET('/weddings/{id}/couple-budget', {
        params: { path: { id: weddingId } },
      });
      if (res.data) setData(res.data);
      else useStore.setState({ error: true });
    } catch {
      useStore.setState({ error: true });
    }
  }, [weddingId, setData]);
  useEffect(() => {
    void reload();
  }, [reload]);
  // Ionic se queda con la primera función que se le da.
  const latest = useRef(reload);
  useEffect(() => {
    latest.current = reload;
  });
  const enter = useCallback(() => void latest.current(), []);
  useIonViewWillEnter(enter);
  // Lo de otra cuenta no se enseña mientras llega lo suyo.
  return {
    data: weddingId && owner === weddingId ? data : undefined,
    setData,
    error,
    reload,
  };
}

// ── Llamadas ─────────────────────────────────────────────────────────────

const pickList = (picks: Picks) =>
  Object.entries(picks).map(([budgetItemId, quoteId]) => ({
    budgetItemId,
    quoteId,
  }));

export const createVersion = (
  id: string,
  name: string,
  picks: Picks,
  tweaks: Tweaks,
) =>
  apiClient.POST('/weddings/{id}/budget-versions', {
    params: { path: { id } },
    body: { name, picks: pickList(picks), ...tweaks },
  });
/** Para cuántos es y qué extras no quieren se quedan como estaban. */
export const saveVersion = (versionId: string, name: string, picks: Picks) =>
  apiClient.PUT('/wedding-budget-versions/{versionId}', {
    params: { path: { versionId } },
    body: { name, picks: pickList(picks) },
  });
export const chooseVersion = (versionId: string): Result<Money> =>
  apiClient.POST('/wedding-budget-versions/{versionId}/choose', {
    params: { path: { versionId } },
  });
export const removeVersion = (versionId: string): Result<Money> =>
  apiClient.DELETE('/wedding-budget-versions/{versionId}', {
    params: { path: { versionId } },
  });
export const setTarget = (
  id: string,
  targetCents: number | null,
): Result<Money> =>
  apiClient.PUT('/weddings/{id}/couple-budget/target', {
    params: { path: { id } },
    body: { targetCents },
  });
export const answerOffer = (
  o: SavedOffer,
  answer: 'ACCEPTED' | 'DECLINED',
): Result<Money> =>
  apiClient.PUT('/wedding-quotes/{quoteId}/offer-answer', {
    params: { path: { quoteId: o.quoteId } },
    body: { answer, revision: o.revision },
  });

/** Sube el PDF o la foto de un presupuesto. */
export function uploadFile(file: File) {
  const form = new FormData();
  form.append('file', file);
  return apiClient.POST('/files', {
    body: {} as never,
    bodySerializer: () => form,
  });
}

// ── Totales ──────────────────────────────────────────────────────────────

export const leftOutKey = (quoteId: string, extraId: string) =>
  `${quoteId}:${extraId}`;

/** Lo que cuesta una opción para tantos invitados y sin tal extra. */
export function quoteTotal(q: Quote, t: Tweaks): number {
  const p = q.pricing;
  if (!p) return q.totalCents;
  const guests = Math.max(t.guests ?? p.guests, p.minGuests ?? 0);
  let cents = q.amountCents + p.perGuestCents * (guests - p.guests);
  for (const x of p.extras)
    if (t.leftOut.includes(leftOutKey(q.id, x.id)))
      cents -= x.perGuest ? x.cents * guests : x.cents;
  return withVat(Math.max(0, cents), addedVat(q));
}

/** «Sin recena»: los extras que han quitado de lo elegido. */
export const leftOutText = (
  items: BudgetItem[],
  lines: Line[],
  leftOut: string[],
): string[] =>
  items.flatMap((i) => {
    const line = lines.find((l) => l.budgetItemId === i.id);
    const q = i.quotes.find((x) => x.id === line?.quoteId);
    return line?.state === 'PICKED' && q?.pricing
      ? q.pricing.extras
          .filter((x) => leftOut.includes(leftOutKey(q.id, x.id)))
          .map((x) => `sin ${x.name.toLowerCase()}`)
      : [];
  });

/** Lo que cuesta cada partida con lo elegido. La misma cuenta que la API. */
export function draftLines(
  items: BudgetItem[],
  picks: Picks,
  tweaks: Tweaks = NO_TWEAKS,
): Line[] {
  const chosen = (i: BudgetItem) => i.quotes.find((q) => q.id === picks[i.id]);
  const covered = new Map<string, string>();
  for (const i of items) {
    if (covered.has(i.id)) continue;
    for (const id of chosen(i)?.covers ?? [])
      if (id !== i.id && !covered.has(id)) covered.set(id, i.id);
  }
  return items.map((i) => {
    const q = chosen(i);
    const coveredBy = covered.get(i.id) ?? null;
    const state = coveredBy
      ? 'COVERED'
      : q
        ? 'PICKED'
        : picks[i.id] === null
          ? 'NONE'
          : 'OPEN';
    return {
      budgetItemId: i.id,
      state,
      quoteId: q?.id ?? null,
      coveredBy,
      amountCents:
        state === 'PICKED'
          ? quoteTotal(q!, tweaks)
          : state === 'OPEN'
            ? i.estimatedCents
            : 0,
    };
  });
}

export const totalOf = (lines: Line[]) =>
  lines.reduce((n, l) => n + l.amountCents, 0);

/** Lo elegido en una versión, para partir de ahí. */
export function picksOf(lines: Line[]): Picks {
  const picks: Picks = {};
  for (const l of lines)
    if (l.quoteId) picks[l.budgetItemId] = l.quoteId;
    else if (l.state === 'NONE') picks[l.budgetItemId] = null;
  return picks;
}

/** «1.620 € por debajo» del tope. */
export function difference(
  totalCents: number,
  targetCents: number | null | undefined,
): { text: string; long: string; over: boolean } | null {
  if (targetCents == null) return null;
  const d = totalCents - targetCents;
  const text = `${euros(Math.abs(d))} por ${d > 0 ? 'encima' : 'debajo'}`;
  return d
    ? { text, long: `${text} de vuestro tope`, over: d > 0 }
    : { text: 'Justo en el tope', long: 'Justo en vuestro tope', over: false };
}

// ── Textos ───────────────────────────────────────────────────────────────

export const optionName = (q: Quote) => q.supplier?.name ?? q.title;

/** Lo que distingue dos opciones del mismo sitio. */
export function optionNote(q: Quote): string {
  if (q.supplier && q.title !== q.supplier.name) return q.title;
  return q.highlights.find((h) => h.label === 'Menú')?.value ?? '';
}

const rate = (bps: number) => `${String(bps / 100).replace('.', ',')} %`;

export function vatText(
  q: Pick<Quote, 'amountCents' | 'includesVat' | 'vatBps'>,
): string {
  if (q.includesVat) return 'IVA incluido';
  if (q.vatBps === 0) return 'Sin IVA';
  return `${euros(q.amountCents)} + ${rate(q.vatBps ?? 2100)} de IVA`;
}

/** Qué pone en una partida de una versión. */
export function lineText(l: Line, items: BudgetItem[]): string {
  const item = items.find((i) => i.id === l.budgetItemId);
  if (l.state === 'PICKED') {
    const q = item?.quotes.find((x) => x.id === l.quoteId);
    if (!q) return '';
    const note = optionNote(q);
    return note ? `${optionName(q)}, ${note}` : optionName(q);
  }
  if (l.state === 'NONE') return 'Sin esto';
  if (l.state === 'COVERED') {
    const by = items.find((i) => i.id === l.coveredBy);
    return `Va con ${by?.name.toLowerCase() ?? 'otra opción'}`;
  }
  return l.amountCents ? 'Calculado' : 'Por decidir';
}

/** Debajo de cada gasto: cuántas opciones y entre qué precios. */
export function itemNote(i: BudgetItem): string {
  const prices = i.quotes.map((q) => q.totalCents);
  if (!prices.length)
    return i.estimatedCents
      ? `${euros(i.estimatedCents)} calculados, sin opciones`
      : 'Sin opciones todavía';
  if (prices.length === 1) return `Una opción, ${euros(prices[0])}`;
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  return low === high
    ? `${prices.length} opciones, ${euros(low)}`
    : `${prices.length} opciones, de ${euros(low)} a ${euros(high)}`;
}

/** «Está en «La barata»». */
export function whereUsed(quoteId: string, versions: Version[]): string {
  const names = versions
    .filter((v) =>
      v.lines.some((l) => l.quoteId === quoteId && l.state === 'PICKED'),
    )
    .map((v) => `«${v.name}»`);
  if (!names.length) return versions.length ? 'No está en ninguna versión' : '';
  return `Está en ${
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`
  }`;
}

/** Los puntos de una opción, juntando los que se llaman igual. */
export function factsOf(q: Quote): Map<string, string> {
  const facts = new Map<string, string>();
  for (const { label, value } of q.highlights)
    facts.set(
      label,
      facts.has(label) ? `${facts.get(label)}, ${value}` : value,
    );
  return facts;
}

/** «Fiesta: 4 horas», una por línea → puntos que se pueden comparar. */
export const parseFacts = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [, label, value] = /^([^:]{1,60}):\s*(.+)$/.exec(l) ?? [];
      return label
        ? { label: label.trim(), value }
        : { label: 'Incluye', value: l };
    });

export const factsText = (q: Quote) =>
  q.highlights
    .map((h) => (h.label === 'Incluye' ? h.value : `${h.label}: ${h.value}`))
    .join('\n');

/** Cómo va el presupuesto que mandó una finca. */
export function offerPill(o: SavedOffer): { label: string; tone: Tone } {
  switch (o.state) {
    case 'SIGNED':
      return { label: 'Firmado', tone: 'green' };
    case 'ACCEPTED':
      return { label: 'Aceptado', tone: 'green' };
    case 'DECLINED':
      return { label: 'Dijisteis que no', tone: 'neutral' };
    case 'EXPIRED':
      return { label: 'Caducado', tone: 'neutral' };
    case 'CANCELLED':
    case 'DRAFT':
      return { label: 'Anulado', tone: 'neutral' };
    case 'INTERESTED':
      return { label: 'Os interesa', tone: 'blue' };
    default:
      return { label: 'Sin contestar', tone: 'amber' };
  }
}

export const isAnswerable = (o: SavedOffer) =>
  ['SENT', 'VIEWED', 'INTERESTED', 'ACCEPTED', 'DECLINED'].includes(o.state);

export const validText = (day: string | null) =>
  !day
    ? 'Sin fecha'
    : daysUntil(day) < 0
      ? `Caducó el ${shortDay(day)}`
      : shortDay(day);

/** El IVA de una opción, como se elige al añadirla. */
export const VAT_CHOICES = [
  { id: 'IN', label: 'Ya incluido' },
  { id: '2100', label: '+ 21 %' },
  { id: '1000', label: '+ 10 %' },
  { id: '400', label: '+ 4 %' },
  { id: 'OTHER', label: 'Otro' },
  { id: '0', label: 'Sin IVA' },
] as const;
export type VatChoice = (typeof VAT_CHOICES)[number]['id'];

export function vatChoice(q: Pick<Quote, 'includesVat' | 'vatBps'>): VatChoice {
  if (q.includesVat) return 'IN';
  const id = String(q.vatBps ?? 2100);
  return VAT_CHOICES.find((c) => c.id === id)?.id ?? 'OTHER';
}

/** Puntos básicos, `null` si va incluido y `undefined` si no se entiende. */
export function vatBpsOf(
  choice: VatChoice,
  other: string,
): number | null | undefined {
  if (choice === 'IN') return null;
  if (choice !== 'OTHER') return Number(choice);
  const n = Number(other.replace('%', '').replace(',', '.').trim() || 'x');
  return n >= 0 && n <= 50 ? Math.round(n * 100) : undefined;
}

/** El IVA que hay que sumar; `null` si ya va dentro. */
export const addedVat = (q: Pick<Quote, 'includesVat' | 'vatBps'>) =>
  q.includesVat ? null : (q.vatBps ?? 2100);

export const withVat = (cents: number, bps: number | null) =>
  cents + Math.round((cents * (bps ?? 0)) / 10_000);

/** «Berta y Gael» → los dos nombres, para no pedirlos otra vez. */
export function splitNames(names: string): [string, string] {
  const [a = '', b = ''] = names.split(/\s+(?:y|e|&)\s+/i);
  return [a.trim(), b.trim()];
}
