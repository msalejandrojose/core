import {
  buildLines,
  canSeeOffer,
  euros,
  maskEmail,
  maskId,
  offerState,
  offerTotal,
  parseIdNumber,
  signatureNeeds,
  splitCouple,
  type OfferCatalog,
  type OfferSelection,
} from './offers';
import type { WeddingActor } from './wedding-actor';

const catalog: OfferCatalog = {
  spaces: [
    { id: 's1', name: 'Jardín', priceCents: 250000 },
    { id: 's2', name: 'Capilla', priceCents: null },
  ],
  menus: [
    { id: 'm1', name: 'Olivo', priceCents: 12500, detail: 'Merluza' },
    { id: 'm2', name: 'Sin precio', priceCents: null, detail: null },
  ],
  extras: [{ id: 'e1', name: 'Barra', priceCents: 1800, perGuest: true }],
};
const pick = (over: Partial<OfferSelection> = {}): OfferSelection => ({
  guests: 100,
  spaceIds: ['s1', 's2'],
  menuId: 'm1',
  extraIds: ['e1'],
  freeLines: [{ name: ' Autobús ', amountCents: 30000 }],
  ...over,
});

describe('conceptos y total', () => {
  it('suma lo fijo y lo que va por persona', () => {
    const lines = buildLines(pick(), catalog);
    if (typeof lines === 'string') throw new Error(lines);
    expect(lines.map((l) => [l.name, l.totalCents])).toEqual([
      ['Jardín', 250000],
      ['Capilla', 0],
      ['Olivo', 1250000],
      ['Barra', 180000],
      ['Autobús', 30000],
    ]);
    expect(offerTotal(lines, 10000)).toBe(1700000);
  });

  it('admite solo un precio puesto a mano, en total o por invitado', () => {
    const hand = (perGuest?: boolean) =>
      buildLines(
        pick({
          spaceIds: [],
          menuId: null,
          extraIds: [],
          freeLines: [
            { name: 'Boda', amountCents: 14500, perGuest, detail: ' Cena ' },
          ],
        }),
        catalog,
      );
    expect(hand()).toMatchObject([{ totalCents: 14500, detail: 'Cena' }]);
    expect(hand(true)).toMatchObject([{ quantity: 100, totalCents: 1450000 }]);
  });

  it('conserva el precio de lo que ya estaba al cambiar la tarifa', () => {
    const before = buildLines(pick(), catalog);
    if (typeof before === 'string') throw new Error(before);
    const dearer = {
      ...catalog,
      spaces: [{ id: 's1', name: 'Jardín', priceCents: 999999 }],
    };
    const after = buildLines(pick({ guests: 50 }), dearer, before);
    if (typeof after === 'string') throw new Error(after);
    expect(after[0].totalCents).toBe(250000);
    expect(after[2].totalCents).toBe(625000);
  });

  it('dice por qué no vale', () => {
    expect(buildLines(pick({ spaceIds: ['x'] }), catalog)).toMatch(/espacios/);
    expect(buildLines(pick({ menuId: 'm2' }), catalog)).toMatch(/precio/);
    expect(offerTotal([{ totalCents: 100 }], 101)).toMatch(/descuento/);
  });
});

describe('estado', () => {
  const base = {
    status: 'SENT' as const,
    validUntil: '2027-01-10',
    viewedAt: null,
    interestedAt: null,
    acceptedAt: null,
    declinedAt: null,
    weddingId: null,
  };
  it('vale el último día entero', () => {
    expect(offerState(base, '2027-01-10')).toBe('SENT');
    expect(offerState(base, '2027-01-11')).toBe('EXPIRED');
  });
  it('con la boda creada tampoco caduca', () =>
    expect(offerState({ ...base, weddingId: 'w' }, '2030-01-01')).toBe('SENT'));
  it('un firmado no caduca', () =>
    expect(offerState({ ...base, status: 'SIGNED' }, '2030-01-01')).toBe(
      'SIGNED',
    ));
  it('el interés pesa más que haberlo visto', () =>
    expect(
      offerState(
        { ...base, viewedAt: new Date(), interestedAt: new Date() },
        '2027-01-01',
      ),
    ).toBe('INTERESTED'));
  it('lo que contesta la pareja pesa más, y no caduca', () => {
    const at = new Date();
    const over = { ...base, interestedAt: at };
    expect(offerState({ ...over, acceptedAt: at }, '2030-01-01')).toBe(
      'ACCEPTED',
    );
    expect(offerState({ ...over, declinedAt: at }, '2027-01-01')).toBe(
      'DECLINED',
    );
  });
});

describe('firma', () => {
  it('comprueba la letra del DNI y del NIE', () => {
    expect(parseIdNumber('12345678-z')).toBe('12345678Z');
    expect(parseIdNumber('12345678A')).toBeNull();
    expect(parseIdNumber('12345678')).toBeNull();
    expect(parseIdNumber('X1234567L')).toBe('X1234567L');
    expect(parseIdNumber('AB1234567')).toBe('AB1234567');
    expect(parseIdNumber('hola')).toBeNull();
  });
  it('pide condiciones y saber quién firma por la finca', () => {
    expect(
      signatureNeeds(
        { cancellationText: ' ', paymentText: null },
        { legalName: 'Finca SL', taxId: null },
      ),
    ).toEqual(['CANCELLATION', 'PAYMENT', 'VENUE_IDENTITY']);
  });
  it('tapa los datos', () => {
    expect(maskId('12345678Z')).toBe('•••••678Z');
    expect(maskEmail('berta@ejemplo.com')).toBe('b•••@ejemplo.com');
  });
});

it('la organización solo ve el que le han pasado', () => {
  const planner: WeddingActor = {
    userId: 'u',
    planner: { read: true, write: true, areas: { venues: 'READ' } },
    venues: [],
    coupleWeddingIds: [],
  };
  expect(canSeeOffer(planner, { venueId: 'v', toldAt: null })).toBe(false);
  expect(canSeeOffer(planner, { venueId: 'v', toldAt: new Date() })).toBe(true);
});

it('separa nombres y escribe importes', () => {
  expect(splitCouple('Berta y Gael')).toEqual(['Berta', 'Gael']);
  expect(splitCouple('Yolanda')).toEqual(['Yolanda', '']);
  expect(euros(2215000)).toBe('22.150 €');
  expect(euros(1250)).toBe('12,50 €');
});
