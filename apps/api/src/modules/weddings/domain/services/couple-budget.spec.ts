import {
  defaultPicks,
  linesTotal,
  moneySummary,
  offerFacts,
  totalWithVat,
  versionLines,
  type VersionItem,
} from './couple-budget';

const quote = (id: string, amountCents: number, covers: string[] = []) => ({
  id,
  amountCents,
  includesVat: true,
  vatBps: null,
  covers,
});
const item = (
  id: string,
  quotes: VersionItem['quotes'],
  estimatedCents = 0,
): VersionItem => ({ id, estimatedCents, acceptedQuoteId: null, quotes });

const items = [
  item('finca', [quote('olivar', 900_000, ['dj']), quote('soto', 700_000)]),
  item('dj', [quote('barato', 50_000), quote('bueno', 100_000)]),
  item('flores', [quote('rosas', 80_000)], 60_000),
];

describe('IVA', () => {
  it('compara siempre lo que se paga', () => {
    const q = { amountCents: 100_000, includesVat: false };
    expect(totalWithVat({ ...q, vatBps: 2100 })).toBe(121_000);
    expect(totalWithVat({ ...q, vatBps: 1000 })).toBe(110_000);
    expect(totalWithVat({ ...q, vatBps: 0 })).toBe(100_000);
    expect(totalWithVat({ ...q, vatBps: null })).toBe(121_000);
    expect(totalWithVat({ ...q, includesVat: true, vatBps: null })).toBe(
      100_000,
    );
  });
});

describe('versiones', () => {
  it('«el barato con el DJ bueno» y sin flores', () => {
    const lines = versionLines(
      items,
      new Map([
        ['finca', 'soto'],
        ['dj', 'bueno'],
        ['flores', null],
      ]),
    );
    expect(lines.map((l) => l.state)).toEqual(['PICKED', 'PICKED', 'NONE']);
    expect(linesTotal(lines)).toBe(800_000);
  });

  it('lo que trae la finca no se paga dos veces', () => {
    const lines = versionLines(
      items,
      new Map([
        ['finca', 'olivar'],
        ['dj', 'bueno'],
      ]),
    );
    expect(lines[1]).toMatchObject({
      state: 'COVERED',
      coveredBy: 'finca',
      quoteId: 'bueno',
      amountCents: 0,
    });
    // Las flores, por decidir: cuentan con lo previsto.
    expect(lines[2]).toMatchObject({ state: 'OPEN', amountCents: 60_000 });
    expect(linesTotal(lines)).toBe(960_000);
  });

  it('una opción borrada vuelve a estar por decidir', () =>
    expect(versionLines(items, new Map([['dj', 'ya no']]))[1].state).toBe(
      'OPEN',
    ));

  it('dos opciones que se cubren entre sí no se anulan', () => {
    const lines = versionLines(
      [
        item('a', [quote('qa', 10, ['b'])]),
        item('b', [quote('qb', 20, ['a'])]),
      ],
      new Map([
        ['a', 'qa'],
        ['b', 'qb'],
      ]),
    );
    expect(linesTotal(lines)).toBe(10);
  });

  it('empieza con lo contratado y lo que solo tiene una opción', () =>
    expect([
      ...defaultPicks([{ ...items[1], acceptedQuoteId: 'bueno' }, items[2]]),
    ]).toEqual([
      ['dj', 'bueno'],
      ['flores', 'rosas'],
    ]));
});

describe('resumen', () => {
  it('suma por quién ha pagado y no debe menos que cero', () =>
    expect(
      moneySummary(100, [
        { status: 'PAID', amountCents: 50, payer: 'Lucía' },
        { status: 'PAID', amountCents: 70, payer: ' Lucía ' },
        { status: 'PENDING', amountCents: 900, payer: null },
      ]),
    ).toEqual({
      costCents: 100,
      paidCents: 120,
      toPayCents: 0,
      payers: [{ name: 'Lucía', amountCents: 120 }],
    }));
});

it('saca los puntos de la finca en el mismo orden', () => {
  const line = {
    refId: null,
    perGuest: false,
    quantity: 1,
    detail: null,
    unitCents: 0,
    totalCents: 0,
  };
  expect(
    offerFacts({
      guests: 100,
      depositCents: null,
      lines: [
        { ...line, kind: 'FREE', name: 'Barra libre' },
        { ...line, kind: 'SPACE', name: 'Jardín' },
      ],
    }).map((f) => f.label),
  ).toEqual(['Invitados', 'Espacios', 'Barra libre']);
});
