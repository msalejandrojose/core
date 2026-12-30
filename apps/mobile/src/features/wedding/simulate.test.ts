import { describe, expect, it } from 'vitest';
import type { BudgetItem, Quote } from './budget';
import { quoteTotal, type Picks } from './money';
import {
  draftName,
  guestNote,
  sameDraft,
  startGuests,
  type Draft,
} from './simulate';

const quote = (id: string, over: Partial<Quote> = {}) =>
  ({
    id,
    title: id,
    amountCents: 0,
    totalCents: 0,
    includesVat: true,
    vatBps: null,
    covers: [],
    supplier: null,
    highlights: [],
    pricing: null,
    ...over,
  }) as unknown as Quote;

// 120 invitados a 100 € y recena a 8 €: 12.000 €, IVA del 10 % aparte.
const olivar = quote('El Olivar', {
  budgetItemId: 'finca',
  amountCents: 1_200_000,
  totalCents: 1_320_000,
  includesVat: false,
  vatBps: 1000,
  pricing: {
    guests: 120,
    perGuestCents: 10_000,
    minGuests: 90,
    extras: [{ id: 'r', name: 'Recena', cents: 800, perGuest: true }],
  },
});
const soto = quote('Soto', {
  budgetItemId: 'finca',
  amountCents: 900_000,
  totalCents: 900_000,
});
const items = [
  {
    id: 'finca',
    name: 'Finca',
    isVenue: true,
    quotes: [olivar, soto],
    estimatedCents: 0,
  },
  { id: 'dj', name: 'Música', quotes: [], estimatedCents: 100_000 },
] as unknown as BudgetItem[];
const draft = (over: Partial<Draft> = {}): Draft => ({
  picks: { finca: 'El Olivar' } as Picks,
  guests: null,
  leftOut: [],
  ...over,
});

describe('¿Qué pasa si…?', () => {
  it('cobra por invitado, el mínimo y sin lo que quitan', () => {
    const at = (guests: number | null, leftOut: string[] = []) =>
      quoteTotal(olivar, { guests, leftOut });
    expect(at(null)).toBe(1_320_000);
    expect(at(100)).toBe(1_100_000);
    expect(at(60)).toBe(at(90));
    expect(at(null, ['El Olivar:r'])).toBe(1_214_400);
    expect(quoteTotal(soto, { guests: 60, leftOut: [] })).toBe(900_000);
  });

  it('dice cuánto es cada uno y cuántos caben', () => {
    const d = draft();
    expect(startGuests(items, d, 80)).toBe(120);
    expect(guestNote(items, d, 120, 1_200_000)).toMatchObject({
      eachCents: 11_000,
      fit: 100,
      minimum: null,
      flat: null,
    });
    expect(guestNote(items, d, 70, null).minimum).toEqual({
      name: 'El Olivar',
      guests: 90,
    });
    expect(guestNote(items, d, 70, 500_000).fit).toBe(0);
  });

  it('no se inventa el precio de quien solo dio el total', () => {
    const d = draft({ picks: { finca: 'Soto' } });
    expect(startGuests(items, d, null)).toBe(100);
    expect(guestNote(items, d, 100, 2_000_000)).toMatchObject({
      eachCents: 0,
      fit: null,
      flat: { name: 'Soto', guests: null },
    });
  });

  it('propone el nombre con lo que cambia', () => {
    const now = draft({ guests: 100, leftOut: ['El Olivar:r'] });
    expect(draftName(items, draft(), now)).toBe(
      'Con 100 invitados, sin recena',
    );
    expect(sameDraft(draft(), draft())).toBe(true);
    expect(sameDraft(draft(), now)).toBe(false);
  });
});
