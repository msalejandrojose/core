import type { BudgetItem, Quote } from './budget';
import {
  draftLines,
  leftOutKey,
  optionName,
  totalOf,
  type Picks,
  type Tweaks,
} from './money';

/** «¿Qué pasa si…?»: lo que se está probando. */
export interface Draft extends Tweaks {
  picks: Picks;
}

/** Las opciones que se pagan, sin lo que ya va con otra. */
export function paidQuotes(items: BudgetItem[], d: Draft): Quote[] {
  return draftLines(items, d.picks, d)
    .filter((l) => l.state === 'PICKED')
    .map((l) =>
      items
        .find((i) => i.id === l.budgetItemId)!
        .quotes.find((q) => q.id === l.quoteId)!,
    );
}

/** De cuántos se parte: de la versión, de la finca o de lo que han dicho. */
export function startGuests(
  items: BudgetItem[],
  d: Draft,
  estimated: number | null,
): number {
  if (d.guests) return d.guests;
  const priced = paidQuotes(items, d).filter((q) => q.pricing);
  const main = priced.find((q) => q.pricing!.perGuestCents > 0) ?? priced[0];
  return main?.pricing?.guests ?? estimated ?? 100;
}

export interface GuestNote {
  /** Lo que sube con cada uno; 0 si no se sabe. */
  eachCents: number;
  /** Cuántos caben en el tope; `null` si no se puede decir. */
  fit: number | null;
  /** Con menos se paga lo mismo. */
  minimum: { name: string; guests: number } | null;
  /** Una finca que solo dio el total. */
  flat: { name: string; guests: number | null } | null;
}

const MOST = 2000;

export function guestNote(
  items: BudgetItem[],
  d: Draft,
  guests: number,
  targetCents: number | null | undefined,
): GuestNote {
  const at = (n: number) =>
    totalOf(draftLines(items, d.picks, { ...d, guests: n }));
  const paid = paidQuotes(items, d);
  const minimum = Math.max(1, ...paid.map((q) => q.pricing?.minGuests ?? 1));
  const top = paid.find((q) => (q.pricing?.minGuests ?? 0) > guests);
  const eachCents = at(minimum + 1) - at(minimum);
  const venue = items.find((i) => i.isVenue);
  const flat = paid.find(
    (q) => venue?.id === q.budgetItemId && !q.pricing?.perGuestCents,
  );
  let fit: number | null = null;
  if (eachCents > 0 && targetCents != null) {
    // El coste solo sube: se busca partiendo por la mitad.
    let low = 0;
    let high = MOST;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (at(mid) <= targetCents) low = mid;
      else high = mid - 1;
    }
    fit = low;
  }
  return {
    eachCents,
    fit,
    minimum: top
      ? { name: optionName(top), guests: top.pricing!.minGuests! }
      : null,
    flat: flat
      ? { name: optionName(flat), guests: flat.pricing?.guests ?? null }
      : null,
  };
}

/** El nombre que se propone, con lo que ha cambiado. */
export function draftName(
  items: BudgetItem[],
  before: Draft,
  now: Draft,
): string {
  const parts: string[] = [];
  if (now.guests !== before.guests && now.guests)
    parts.push(`con ${now.guests} invitados`);
  for (const i of items) {
    const id = now.picks[i.id];
    if (id === before.picks[i.id]) continue;
    const q = i.quotes.find((x) => x.id === id);
    if (q) parts.push(optionName(q));
    else if (id === null) parts.push(`sin ${i.name.toLowerCase()}`);
  }
  for (const q of paidQuotes(items, now))
    for (const x of q.pricing?.extras ?? []) {
      const key = leftOutKey(q.id, x.id);
      if (now.leftOut.includes(key) && !before.leftOut.includes(key))
        parts.push(`sin ${x.name.toLowerCase()}`);
    }
  const name = parts.join(', ') || 'otra versión';
  return (name[0].toUpperCase() + name.slice(1)).slice(0, 80);
}

export const sameDraft = (a: Draft, b: Draft) => {
  const key = (d: Draft) =>
    JSON.stringify([
      d.guests,
      [...d.leftOut].sort(),
      Object.entries(d.picks).sort(([x], [y]) => x.localeCompare(y)),
    ]);
  return key(a) === key(b);
};
