import { describe, expect, it } from 'vitest';
import type { BudgetItem, Quote } from './budget';
import {
  addedCents,
  askMessage,
  cardOf,
  cardsOf,
  detailsTotal,
  extraChoices,
  hourChoices,
  leftWith,
  startWants,
  summary,
  wantsFor,
  type Details,
  type Extra,
} from './quotes-read';
import { NO_TWEAKS } from './money';

const from = { quote: 'x', page: 1 };
const extra = (
  name: string,
  state: Extra['state'],
  cents: number | null = null,
  required = false,
): Extra => ({ name, state, cents, required, source: from });
const details = (over: Partial<Details>): Details => ({
  name: 'Foto',
  priceCents: 100_000,
  priceSource: from,
  includesVat: true,
  vatBps: null,
  vatSource: from,
  guests: null,
  perGuestCents: null,
  minGuests: null,
  perGuestSource: null,
  hours: null,
  hoursSource: null,
  extraHourCents: null,
  extraHourSource: null,
  extras: [],
  terms: [],
  notes: [],
  wants: null,
  ...over,
});
const quote = (d: Details): Quote =>
  ({
    id: d.name,
    title: d.name,
    budgetItemId: 'foto',
    supplier: null,
    highlights: [],
    covers: [],
    amountCents: d.priceCents,
    totalCents: detailsTotal(d),
    includesVat: d.includesVat ?? true,
    vatBps: d.vatBps,
    pricing: null,
    details: d,
  }) as unknown as Quote;

const ribera = details({
  name: 'Foto Ribera',
  priceCents: 120_000,
  hours: 5,
  extraHourCents: 12_000,
  extras: [
    extra('Álbum', 'PRICED', 28_000),
    extra('Vídeo', 'NOT_OFFERED'),
    extra('Desplazamiento', 'UNPRICED', null, true),
  ],
  terms: [
    {
      label: 'Si no pueden ir',
      text: null,
      question: '¿Y si no podéis ir?',
      source: null,
    },
  ],
});
const luz = details({
  name: 'Luz Clara',
  priceCents: 190_000,
  hours: 10,
  extras: [extra('álbum', 'INCLUDED'), extra('Vídeo', 'INCLUDED')],
});
const olmo = details({
  name: 'Marta Olmo',
  priceCents: 145_000,
  includesVat: false,
  vatBps: 2100,
  hours: 8,
  extraHourCents: 10_000,
  extras: [
    extra('Album', 'PRICED', 24_000),
    extra('Vídeo', 'PRICED', 35_000),
    extra('Desplazamiento', 'INCLUDED'),
  ],
});
const list = [ribera, luz, olmo];
const quotes = list.map(quote);

describe('comparar presupuestos leídos', () => {
  it('ofrece las horas y los extras que hay, sin repetir ni lo obligatorio', () => {
    expect(hourChoices(list)).toEqual([5, 8, 10]);
    expect(extraChoices(list)).toEqual(['Álbum', 'Vídeo']);
    expect(startWants(list)).toEqual({ hours: 8, extras: [] });
  });

  it('suma lo que quieren, con IVA, y dice qué falta', () => {
    const w = { hours: 8, extras: ['Álbum'] };
    const [a, b, c] = quotes.map((q) => cardOf(q, w, NO_TWEAKS));
    expect(a.totalCents).toBe(120_000 + 36_000 + 28_000);
    expect(a.lines.map((l) => l.label)).toEqual([
      '3 horas más',
      'Álbum',
      'Desplazamiento',
    ]);
    expect(a.open).toBe(true);
    expect(b).toMatchObject({ totalCents: 190_000, complete: true });
    expect(c.totalCents).toBe(Math.round((145_000 + 24_000) * 1.21));
  });

  it('lo que no hacen va al final aunque sea más barato', () => {
    const cards = cardsOf(quotes, { hours: 5, extras: ['Vídeo'] }, NO_TWEAKS);
    expect(cards.map((c) => c.q.id)).toEqual([
      'Luz Clara',
      'Marta Olmo',
      'Foto Ribera',
    ]);
    expect(cards[2].missing).toEqual(['Vídeo: no lo hace']);
    expect(summary(quotes, { hours: 5, extras: ['Vídeo'] }, NO_TWEAKS)).toMatch(
      /falta algo/,
    );
  });

  it('dice si lo barato sigue siéndolo', () => {
    // 5 horas más a 120 € y el álbum: 1.200 + 600 + 280.
    expect(
      summary(
        [quote(ribera), quote(luz)],
        { hours: 10, extras: ['Álbum'] },
        NO_TWEAKS,
      ),
    ).toMatch(
      /^En el papel, Foto Ribera cuesta 700\s€ menos que Luz Clara\. Con lo que queréis, 180\s€ más\. Le falta/,
    );
  });

  it('cuenta los invitados de su versión, también el mínimo', () => {
    const catering = quote(
      details({
        priceCents: null,
        guests: 100,
        perGuestCents: 9_000,
        minGuests: 80,
      }),
    );
    catering.pricing = {
      guests: 100,
      perGuestCents: 9_000,
      minGuests: 80,
      extras: [],
    };
    const at = (guests: number) =>
      cardOf(catering, startWants([]), { guests, leftOut: [] }).totalCents;
    expect(at(120)).toBe(1_080_000);
    expect(at(50)).toBe(720_000);
  });

  it('al guardarlo usa los nombres de cada presupuesto', () => {
    const w = { hours: 8, extras: ['Álbum'] };
    expect(wantsFor(olmo, w)).toEqual({ hours: null, extras: ['Album'] });
    const mine = wantsFor(ribera, w);
    expect(mine).toEqual({ hours: 8, extras: ['Álbum'] });
    expect(detailsTotal({ ...ribera, wants: mine })).toBe(184_000);
    expect(addedCents(ribera, null)).toBe(0);
  });

  it('dice cuánto queda hasta el tope', () => {
    const items = [
      { id: 'foto', name: 'Foto', quotes, estimatedCents: 0 },
    ] as unknown as BudgetItem[];
    const w = { hours: 5, extras: [] };
    const card = cardOf(quotes[0], w, NO_TWEAKS);
    expect(leftWith(card, w, items, {}, NO_TWEAKS, 100_000)).toMatch(
      /pasaríais 200\s€ del tope/,
    );
  });
});

describe('preguntar lo que falta', () => {
  it('numera las preguntas y pone la boda', () => {
    const text = askMessage(
      { ...ribera, includesVat: null },
      { names: 'Berta y Gael', date: '2027-06-26', place: 'Finca El Olivar' },
    );
    expect(text).toContain(
      'Somos Berta y Gael, nos casamos el 26 de junio de 2027 en Finca El Olivar. Gracias por el presupuesto. Nos faltan 3 cosas',
    );
    expect(text).toContain('1. ¿El precio lleva el IVA incluido?');
    expect(text).toContain('3. ¿Y si no podéis ir?');
  });
});
