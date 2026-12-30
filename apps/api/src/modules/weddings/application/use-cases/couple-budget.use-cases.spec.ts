// pdfkit trae módulos ESM que jest no carga.
jest.mock('../../infrastructure/pdf/offer-pdf', () => ({
  renderOfferPdf: jest.fn(),
}));

import type { WeddingActor } from '../../domain/services/wedding-actor';
import { CoupleBudgetUseCases } from './couple-budget.use-cases';

const NOW = new Date('2027-01-05T10:00:00Z');
const couple: WeddingActor = {
  userId: 'lucia',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: ['w'],
};
const planner: WeddingActor = {
  ...couple,
  planner: { read: true, write: true },
  coupleWeddingIds: [],
};
const venue: WeddingActor = {
  ...couple,
  venues: [{ venueId: 'v', role: 'MANAGER' }],
  coupleWeddingIds: [],
};
const alone: WeddingActor = { ...couple, coupleWeddingIds: [] };

const offerOf = (over: object = {}) => ({
  id: 'o',
  token: 't',
  venueId: 'v',
  venue: { name: 'El Olivar' },
  coupleNames: 'Lucía y Marcos',
  status: 'SENT',
  revision: 3,
  date: '2027-06-26',
  guests: 100,
  validUntil: '2027-01-20',
  asksSignature: false,
  viewedAt: NOW,
  interestedAt: null,
  acceptedAt: null as Date | null,
  declinedAt: null as Date | null,
  weddingId: null,
  ...over,
});

function setup(o: object | null = {}, userType = 'APP') {
  const offer = o && offerOf(o);
  const versions = {
    list: jest.fn().mockResolvedValue([]),
    find: jest.fn().mockResolvedValue({ id: 'b', weddingId: 'w' }),
    create: jest.fn().mockResolvedValue('b'),
    save: jest.fn(),
    choose: jest.fn(),
    remove: jest.fn(),
    saveOffer: jest.fn().mockResolvedValue('q'),
  };
  const offers = {
    find: jest.fn().mockResolvedValue(offer),
    findByToken: jest.fn().mockResolvedValue(offer),
    savedIn: jest.fn().mockResolvedValue(null),
    answer: jest.fn().mockResolvedValue(true),
    managers: jest.fn().mockResolvedValue(['jefa']),
    markFirst: jest.fn(),
  };
  const weddings = { create: jest.fn().mockResolvedValue('nueva') };
  const notices = { offer: jest.fn() };
  const quote = {
    id: 'q',
    weddingId: 'w',
    offerId: 'o',
    amountCents: 100,
    includesVat: true,
    vatBps: null,
    covers: [],
    pricing: null,
  };
  const budgets = {
    budget: jest.fn().mockResolvedValue({
      items: [
        { id: 'i', estimatedCents: 0, acceptedQuoteId: null, quotes: [quote] },
      ],
      payments: [],
    }),
    coupleQuote: jest.fn().mockResolvedValue(quote),
  };
  const uc = new CoupleBudgetUseCases(
    budgets as never,
    versions as never,
    offers as never,
    weddings as never,
    { contributions: () => Promise.resolve([]) } as never,
    { message: jest.fn() } as never,
    notices as never,
    {
      findUser: () =>
        Promise.resolve({ id: 'lucia', email: 'l@x.test', userType }),
    } as never,
    { get: () => 'https://unaly.test' } as never,
    { ready: () => Promise.resolve(true) } as never,
  );
  return { uc, versions, offers, weddings, notices };
}

describe('versiones de la pareja', () => {
  it('ni la finca ni la organización las ven', async () => {
    for (const who of [planner, venue]) {
      const { uc, versions } = setup();
      await expect(uc.view(who, 'w')).rejects.toThrow();
      await expect(uc.choose(who, 'b')).rejects.toThrow(/ya no existe/);
      expect(versions.choose).not.toHaveBeenCalled();
    }
  });

  it('la primera es la suya; la siguiente copia la elegida', async () => {
    const t = setup();
    await t.uc.create(couple, 'w', { name: ' La barata ' }, NOW);
    expect(t.versions.create).toHaveBeenCalledWith('w', {
      name: 'La barata',
      picks: new Map([['i', 'q']]),
      chosenAt: NOW,
      guests: null,
      leftOut: [],
    });
    const picks = new Map([['i', null]]);
    t.versions.list.mockResolvedValue([
      {
        id: 'b',
        name: 'La barata',
        picks,
        chosenAt: NOW,
        guests: 80,
        leftOut: ['q:recena'],
      },
    ]);
    await t.uc.create(couple, 'w', { name: 'Otra' }, NOW);
    expect(t.versions.create).toHaveBeenLastCalledWith('w', {
      name: 'Otra',
      picks,
      guests: 80,
      leftOut: ['q:recena'],
      chosenAt: null,
    });
  });

  it('elegir una no avisa a nadie', async () => {
    const t = setup();
    await t.uc.choose(couple, 'b');
    expect(t.notices.offer).not.toHaveBeenCalled();
  });

  it('no admite opciones que no son de esa partida', () =>
    expect(
      setup().uc.change(couple, 'b', {
        name: 'x',
        picks: [{ budgetItemId: 'i', quoteId: 'ajena' }],
      }),
    ).rejects.toThrow(/ya no existe/));
});

describe('contestar a una finca', () => {
  const yes = { answer: 'ACCEPTED' as const, revision: 3 };

  it('avisa a la finca una sola vez', async () => {
    const t = setup();
    await t.uc.answer(couple, 'q', yes, NOW);
    expect(t.notices.offer).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'o' }),
      'ACCEPTED',
      ['jefa'],
      NOW,
    );
    const again = setup({ acceptedAt: NOW });
    await again.uc.answer(couple, 'q', yes, NOW);
    expect(again.offers.answer).not.toHaveBeenCalled();
    expect(again.notices.offer).not.toHaveBeenCalled();
  });

  it('no acepta una versión que ya ha cambiado, ni una caducada', async () => {
    const t = setup();
    t.offers.answer.mockResolvedValue(false);
    await expect(t.uc.answer(couple, 'q', yes, NOW)).rejects.toThrow(
      /ha cambiado/,
    );
    expect(t.notices.offer).not.toHaveBeenCalled();
    await expect(
      setup({ validUntil: '2027-01-01' }).uc.answer(couple, 'q', yes, NOW),
    ).rejects.toThrow(/caducado/);
  });

  it('si pide firma, se acepta firmando', () =>
    expect(
      setup({ asksSignature: true }).uc.answer(couple, 'q', yes, NOW),
    ).rejects.toThrow(/firméis/));
});

describe('guardar el presupuesto de una finca', () => {
  const input = { token: 't', partnerAName: 'Lucía', partnerBName: 'Marcos' };

  it('quien aún no tiene boda la estrena, sin finca', async () => {
    const t = setup();
    expect(await t.uc.save(alone, input)).toEqual({
      weddingId: 'nueva',
      quoteId: 'q',
    });
    expect(t.weddings.create).toHaveBeenCalledWith(
      expect.objectContaining({ venueId: null, estimatedGuests: 100 }),
      { hold: null, coupleUserIds: ['lucia'] },
    );
  });

  it('quien ya la tiene lo suma a sus fincas', async () => {
    const t = setup();
    expect((await t.uc.save(couple, input)).weddingId).toBe('w');
    expect(t.weddings.create).not.toHaveBeenCalled();
  });

  it('no se guarda dos veces ni en otra cuenta', async () => {
    const t = setup();
    t.offers.savedIn.mockResolvedValue({ weddingId: 'w', quoteId: 'q' });
    await t.uc.save(couple, input);
    expect(t.versions.saveOffer).not.toHaveBeenCalled();
    await expect(t.uc.save(alone, input)).rejects.toThrow(/otra cuenta/);
    expect(t.weddings.create).not.toHaveBeenCalled();
  });

  it('ni borradores, ni cuentas de trabajo, ni sin nombres', async () => {
    await expect(
      setup({ status: 'DRAFT' }).uc.save(alone, input),
    ).rejects.toThrow();
    await expect(
      setup({}, 'BACKOFFICE').uc.save(alone, input),
    ).rejects.toThrow();
    await expect(
      setup().uc.save(alone, { ...input, partnerBName: ' ' }),
    ).rejects.toThrow(/nombres/);
  });
});
