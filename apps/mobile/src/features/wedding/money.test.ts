import { describe, expect, it } from 'vitest';
import type { BudgetItem, Quote } from './budget';
import {
  difference,
  draftLines,
  itemNote,
  parseFacts,
  picksOf,
  splitNames,
  totalOf,
  vatBpsOf,
  vatText,
  withVat,
} from './money';

const quote = (id: string, totalCents: number, covers: string[] = []) =>
  ({
    id,
    title: id,
    totalCents,
    covers,
    supplier: null,
    highlights: [],
  }) as unknown as Quote;
const item = (id: string, quotes: Quote[], estimatedCents = 0) =>
  ({ id, name: id, quotes, estimatedCents }) as BudgetItem;

const items = [
  item('finca', [quote('olivar', 900_000, ['dj']), quote('soto', 700_000)]),
  item('dj', [quote('barato', 50_000), quote('bueno', 100_000)]),
  item('flores', [], 60_000),
];

describe('versiones', () => {
  it('suma lo elegido, lo calculado y nada de lo que no quieren', () => {
    const lines = draftLines(items, { finca: 'soto', dj: 'bueno' });
    expect(totalOf(lines)).toBe(860_000);
    expect(
      totalOf(draftLines(items, { finca: 'soto', dj: null, flores: null })),
    ).toBe(700_000);
  });

  it('no paga dos veces lo que trae la finca y recuerda lo elegido', () => {
    const picks = { finca: 'olivar', dj: 'bueno', flores: null };
    const lines = draftLines(items, picks);
    expect(lines[1]).toMatchObject({ state: 'COVERED', amountCents: 0 });
    expect(picksOf(lines)).toEqual(picks);
  });

  it('dice cuánto se pasan del tope', () => {
    expect(difference(2_850_000, 2_800_000)).toMatchObject({ over: true });
    expect(difference(2_800_000, 2_800_000)?.text).toBe('Justo en el tope');
    expect(difference(1, null)).toBeNull();
  });
});

describe('IVA', () => {
  it('lee lo que se elige', () => {
    expect(vatBpsOf('IN', '')).toBeNull();
    expect(vatBpsOf('1000', '')).toBe(1000);
    expect(vatBpsOf('OTHER', '7,5 %')).toBe(750);
    expect(vatBpsOf('OTHER', '')).toBeUndefined();
    expect(vatBpsOf('OTHER', '80')).toBeUndefined();
  });
  it('lo cuenta igual que la API', () => {
    expect(withVat(100_000, 2100)).toBe(121_000);
    expect(withVat(100_000, null)).toBe(100_000);
    expect(
      vatText({ amountCents: 100_000, includesVat: false, vatBps: 1000 }),
    ).toMatch(/\+ 10 % de IVA/);
  });
});

it('separa los puntos de lo que incluye', () =>
  expect(parseFacts('Fiesta: 4 horas\n\nAltavoces y mesa')).toEqual([
    { label: 'Fiesta', value: '4 horas' },
    { label: 'Incluye', value: 'Altavoces y mesa' },
  ]));

it('resume las opciones de un gasto', () => {
  expect(itemNote(items[1])).toMatch(/^2 opciones, de 500/);
  expect(itemNote(items[2])).toMatch(/calculados/);
});

it('parte los nombres de la pareja', () => {
  expect(splitNames('Berta y Gael')).toEqual(['Berta', 'Gael']);
  expect(splitNames('Yolanda e Iván')).toEqual(['Yolanda', 'Iván']);
  expect(splitNames('Familia Soler')).toEqual(['Familia Soler', '']);
});
