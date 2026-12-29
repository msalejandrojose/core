import { randomUUID } from 'node:crypto';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  Contribution,
  Gift,
  GiftData,
  GiftSettings,
  NewContribution,
  NotedGift,
} from '../ports/wedding-gift-repository.port';
import type { WeddingRepositoryPort } from '../ports/wedding-repository.port';
import { GiftsUseCases } from './gifts.use-cases';
import { GuestGiftsUseCases } from './guest-gifts.use-cases';
import type { GuestSiteUseCases, SiteVisitor } from './guest-site.use-cases';
import type { HistoryUseCases } from './history.use-cases';
import type { NoticesUseCases } from './notices.use-cases';
import type { SiteFiles } from './site-files';
import type { SiteUseCases } from './site.use-cases';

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

const IBAN = 'ES91 2100 0418 4502 0005 1332';

/** Repositorio en memoria: lo justo para probar las reglas. */
class FakeGifts {
  saved: GiftSettings = {
    intro: null,
    accountHolder: null,
    iban: null,
    acceptsBizum: false,
    bizumPhone: null,
    showProgress: true,
  };
  items: Gift[] = [];
  given: Contribution[] = [];

  settings = () => Promise.resolve(this.saved);
  saveSettings = (_: string, data: Partial<GiftSettings>) => {
    this.saved = { ...this.saved, ...data };
    return Promise.resolve();
  };
  gifts = () => Promise.resolve([...this.items]);
  createGift = (_: string, data: GiftData) => {
    const id = randomUUID();
    this.items.push({ ...data, id, photoKey: null, thumbKey: null });
    return Promise.resolve(id);
  };
  updateGift = (id: string, data: Partial<Gift>) => {
    this.items = this.items.map((g) => (g.id === id ? { ...g, ...data } : g));
    return Promise.resolve();
  };
  moveGiftFirst = () => Promise.resolve();
  deleteGift = (id: string) => {
    if (this.given.some((c) => c.giftId === id)) return Promise.resolve(false);
    this.items = this.items.filter((g) => g.id !== id);
    return Promise.resolve(true);
  };
  contributions = () => Promise.resolve([...this.given]);
  give = (
    _: string,
    giftId: string,
    data: NewContribution,
    check: (gift: Gift, given: { amountCents: number | null }[]) => void,
  ) =>
    Promise.resolve().then(() => {
      const gift = this.items.find((g) => g.id === giftId);
      if (!gift) return null;
      check(
        gift,
        this.given.filter((c) => c.giftId === giftId),
      );
      const id = randomUUID();
      this.given.push({
        ...data,
        id,
        giftId,
        thing: null,
        phone: '600 111 222',
        receivedAt: null,
        askedAt: null,
        thankedAt: null,
        createdAt: new Date(),
      });
      return id;
    });
  note = (_: string, data: NotedGift, at: Date) => {
    const id = randomUUID();
    this.given.push({
      ...data,
      id,
      giftId: null,
      phone: null,
      receivedAt: at,
      askedAt: null,
      thankedAt: null,
      createdAt: at,
    });
    return Promise.resolve(id);
  };
  updateNoted = (_: string, id: string, data: NotedGift) => {
    const mine = this.given.some((c) => c.id === id && c.giftId === null);
    if (mine)
      this.given = this.given.map((c) => (c.id === id ? { ...c, ...data } : c));
    return Promise.resolve(mine);
  };
  givers = () =>
    Promise.resolve([
      { id: 'ruiz', name: 'Familia Ruiz' },
      { id: 'campos', name: 'Alberto' },
    ]);
  updateContribution = (id: string, data: Partial<Contribution>) => {
    this.given = this.given.map((c) => (c.id === id ? { ...c, ...data } : c));
    return Promise.resolve();
  };
  deleteContribution = (id: string, pendingOnly: boolean) => {
    const before = this.given.length;
    this.given = this.given.filter(
      (c) => c.id !== id || (pendingOnly && c.receivedAt),
    );
    return Promise.resolve(this.given.length < before);
  };
}

const person = (firstName: string, rsvpStatus = 'ATTENDING') => ({
  firstName,
  rsvpStatus,
  ageGroup: 'ADULT',
});
const GROUPS: Record<string, unknown> = {
  ruiz: {
    id: 'ruiz',
    name: 'Familia Ruiz',
    guests: [person('Carmen'), person('Antonio'), person('Pepe', 'DECLINED')],
  },
  campos: { id: 'campos', name: 'Alberto', guests: [person('Alberto')] },
};

function setup() {
  const repo = new FakeGifts();
  const history = { record: jest.fn().mockResolvedValue(undefined) };
  const notices = { gift: jest.fn().mockResolvedValue(undefined) };
  const files = {
    url: (k: string) => Promise.resolve(`/f/${k}`),
    remove: jest.fn().mockResolvedValue(undefined),
    save: () =>
      Promise.resolve({ storageKey: 'grande', thumbKey: 'mini', id: 'x' }),
  };
  const gifts = new GiftsUseCases(
    repo,
    {
      findById: (id: string) =>
        Promise.resolve(id === 'w' ? { id, venue: { id: 'v' } } : null),
    } as unknown as WeddingRepositoryPort,
    {
      view: () =>
        Promise.resolve({
          isPublished: true,
          previewUrl: 'https://x.test/boda/l-y-m#ver=abc',
        }),
    } as unknown as SiteUseCases,
    files as unknown as SiteFiles,
    history as unknown as HistoryUseCases,
  );
  const guests = new GuestGiftsUseCases(
    repo,
    {
      visit: (_: string, v: SiteVisitor) =>
        Promise.resolve({
          site: { style: 'PLUM' },
          wedding: { id: 'w', partnerAName: 'Lucía', partnerBName: 'Marcos' },
          isPreview: !!v.preview,
          account: v.session ? { guestId: `de-${v.session}` } : null,
          group: v.session ? GROUPS[v.session] : null,
        }),
    } as unknown as GuestSiteUseCases,
    files as unknown as SiteFiles,
    notices as unknown as NoticesUseCases,
  );
  return { repo, history, notices, files, gifts, guests };
}

const MONEY = (name: string, priceCents: number | null): GiftData => ({
  kind: 'MONEY',
  name,
  note: null,
  priceCents,
  shopUrl: null,
});
const MUG: GiftData = {
  kind: 'THING',
  name: 'Cafetera',
  note: null,
  priceCents: 4500,
  shopUrl: 'tienda.es/cafetera',
};

async function ready() {
  const s = setup();
  await s.gifts.update(couple, 'w', {
    accountHolder: ' Lucía y Marcos ',
    iban: IBAN,
  });
  const trip = (await s.gifts.addGift(couple, 'w', MONEY('Viaje', 32000))).id;
  const mug = (await s.gifts.addGift(couple, 'w', MUG)).id;
  const pay = (
    session: string,
    amountCents: number,
    more: { fromName?: string; message?: string } = {},
  ) =>
    s.guests.give('l-y-m', session, trip, {
      fromName: 'Carmen y Antonio',
      amountCents,
      method: 'TRANSFER',
      ...more,
    });
  return { ...s, trip, mug, pay };
}

describe('lista de regalos', () => {
  it('es solo de los novios: ni la organización ni la finca la abren', async () => {
    const { gifts } = setup();
    for (const actor of [planner, venue])
      await expect(gifts.view(actor, 'w')).rejects.toMatchObject({
        code: 'WEDDING_FORBIDDEN',
      });
    await expect(gifts.view(couple, 'otra')).rejects.toMatchObject({
      code: 'WEDDING_NOT_FOUND',
    });
  });

  it('no se enseña hasta que hay regalos y cuenta', async () => {
    const { gifts, guests } = setup();
    expect(await gifts.view(couple, 'w')).toMatchObject({
      missing: 'GIFTS',
      isVisible: false,
    });
    const { list } = await gifts.addGift(couple, 'w', MONEY('Viaje', null));
    expect(list.missing).toBe('ACCOUNT');
    expect((await guests.view('x', { session: 'ruiz' })).list).toBeNull();
    const done = await gifts.update(couple, 'w', {
      accountHolder: 'Lucía',
      iban: IBAN,
    });
    expect(done).toMatchObject({
      missing: null,
      isVisible: true,
      iban: IBAN,
      previewUrl: 'https://x.test/boda/l-y-m/regalos#ver=abc',
    });
  });

  it('el historial, que ve la organización, no lleva el número', async () => {
    const { history } = await ready();
    expect(history.record).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(history.record.mock.calls)).not.toContain('2100');
  });

  it('rechaza una cuenta o un Bizum a medias', async () => {
    const { gifts } = setup();
    for (const bad of [
      { iban: 'ES00 0000' },
      { bizumPhone: '912 345 678' },
      { acceptsBizum: true },
    ])
      await expect(gifts.update(couple, 'w', bad)).rejects.toMatchObject({
        code: 'WEDDING_INVALID',
      });
  });

  it('un invitado aporta, los novios lo confirman y lo agradecen', async () => {
    const { gifts, guests, notices, pay } = await ready();
    const start = await guests.view('x', { session: 'ruiz' });
    expect(start.list).toMatchObject({
      fromName: 'Carmen y Antonio',
      account: { holder: 'Lucía y Marcos', iban: IBAN, bizumPhone: null },
    });
    const after = await pay('ruiz', 20000, { message: ' ¡Disfrutad! ' });
    expect(after.list!.gifts[0]).toMatchObject({
      remainingCents: 12000,
      mine: true,
    });
    expect(notices.gift).toHaveBeenCalledTimes(1);

    let list = await gifts.view(couple, 'w');
    expect(list).toMatchObject({ receivedCents: 0, pendingCents: 20000 });
    const [c] = list.contributions;
    expect(c).toMatchObject({ pending: true, message: '¡Disfrutad!' });
    list = await gifts.mark(couple, 'w', c.id, { asked: true });
    expect(list.contributions[0].asked).toBe(true);
    expect((await guests.view('x', { session: 'ruiz' })).list!.mine).toEqual([
      expect.objectContaining({ asked: true, received: false }),
    ]);
    list = await gifts.mark(couple, 'w', c.id, {
      received: true,
      thanked: true,
    });
    expect(list).toMatchObject({ receivedCents: 20000, pendingCents: 0 });
    expect(list.contributions[0]).toMatchObject({
      pending: false,
      asked: false,
      thanked: true,
    });
    await expect(guests.cancel('x', 'ruiz', c.id)).rejects.toMatchObject({
      code: 'WEDDING_INVALID',
    });
  });

  it('nadie ve lo de los demás', async () => {
    const { guests, pay } = await ready();
    await pay('ruiz', 20000, { message: 'Un secreto' });
    const other = await guests.view('x', { session: 'campos' });
    expect(other.list!.mine).toEqual([]);
    expect(JSON.stringify(other)).not.toMatch(/Carmen|secreto|20000/);
  });

  it('no se pasa de lo que cuesta', async () => {
    const { guests, pay, trip } = await ready();
    const problem = (cents: number) =>
      guests.problem('x', 'campos', trip, cents);
    await pay('ruiz', 20000);
    expect(await problem(12001)).toContain('solo faltan 120');
    expect(await problem(12000)).toBeNull();
    const full = await pay('campos', 12000);
    expect(full.list!.gifts[0].taken).toBe(true);
    expect(await problem(100)).toContain('ya está conseguido');
  });

  it('si ya lo ha enviado, se apunta aunque otro se haya adelantado', async () => {
    const { gifts, pay } = await ready();
    await pay('ruiz', 32000);
    await pay('campos', 5000);
    const list = await gifts.view(couple, 'w');
    expect(list.pendingCents).toBe(37000);
    expect(list.gifts[0]).toMatchObject({ remainingCents: 0, taken: true });
    await expect(pay('campos', 0)).rejects.toMatchObject({
      code: 'WEDDING_INVALID',
    });
  });

  it('si los novios lo prefieren, no se ve cuánto falta', async () => {
    const { gifts, guests } = await ready();
    await gifts.update(couple, 'w', { showProgress: false });
    const { list } = await guests.view('x', { session: 'ruiz' });
    expect(list!.gifts[0]).toMatchObject({
      priceCents: null,
      remainingCents: null,
    });
    expect(list!.gifts[1].priceCents).toBe(4500);
  });

  it('un objeto lo regala uno solo y puede soltarlo', async () => {
    const { gifts, guests, mug } = await ready();
    const mine = await guests.give('x', 'ruiz', mug, { fromName: 'Carmen' });
    await expect(
      guests.give('x', 'campos', mug, { fromName: 'Alberto' }),
    ).rejects.toThrow('se ha adelantado');
    const list = await gifts.view(couple, 'w');
    expect(list.gifts[1]).toMatchObject({ takenBy: 'Carmen', given: true });
    expect(list.contributions[0].pending).toBe(false);
    await expect(gifts.deleteGift(couple, 'w', mug)).rejects.toMatchObject({
      code: 'WEDDING_INVALID',
    });
    const id = mine.list!.mine[0].id;
    // Otro grupo no puede anularlo.
    await guests.cancel('x', 'campos', id);
    expect((await gifts.view(couple, 'w')).contributions).toHaveLength(1);
    const free = await guests.cancel('x', 'ruiz', id);
    expect(free.list!.gifts[1].taken).toBe(false);
  });

  it('la prueba no lleva la cuenta ni lo recaudado', async () => {
    const { guests, pay, trip } = await ready();
    await pay('ruiz', 20000);
    const preview = await guests.view('x', { preview: 'abc' });
    expect(preview.isPreview).toBe(true);
    expect(preview.list!.gifts[0].remainingCents).toBe(32000);
    expect(JSON.stringify(preview)).not.toMatch(/2100|Carmen/);
    await expect(guests.view('x', {})).rejects.toMatchObject({
      code: 'WEDDING_GUEST_SESSION',
    });
    await expect(
      guests.give('x', undefined, trip, { fromName: 'Yo' }),
    ).rejects.toMatchObject({ code: 'WEDDING_GUEST_SESSION' });
  });

  it('no deja bajar el total por debajo de lo puesto ni cambiar el tipo', async () => {
    const { gifts, pay, trip } = await ready();
    await pay('ruiz', 20000);
    for (const bad of [{ priceCents: 19999 }, { kind: 'THING' as const }])
      await expect(
        gifts.updateGift(couple, 'w', trip, bad),
      ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
    const list = await gifts.updateGift(couple, 'w', trip, {
      priceCents: 20000,
    });
    expect(list.gifts[0].taken).toBe(true);
  });

  it('al cambiar la foto se borra la de antes', async () => {
    const { gifts, files, mug } = await ready();
    const file = { photo: Buffer.from(''), thumb: Buffer.from('') };
    await gifts.setPhoto(couple, 'w', mug, file);
    const list = await gifts.setPhoto(couple, 'w', mug, null);
    expect(files.remove).toHaveBeenLastCalledWith(['grande', 'mini']);
    expect(list.gifts[1].photoUrl).toBeNull();
  });
});

describe('lo que apuntan los novios', () => {
  const sobre: NotedGift = {
    groupId: 'ruiz',
    fromName: ' Familia Ruiz ',
    message: null,
    amountCents: 20000,
    method: null,
    thing: null,
  };

  it('un sobre cuenta como recibido y quita al grupo de los que faltan', async () => {
    const { gifts } = setup();
    const list = await gifts.note(couple, 'w', sobre);
    expect(list.contributions).toMatchObject([
      {
        giftId: null,
        fromName: 'Familia Ruiz',
        method: 'CASH',
        pending: false,
      },
    ]);
    expect(list.without).toEqual([{ id: 'campos', name: 'Alberto' }]);
  });

  it('pide dinero o regalo, y no guarda un grupo de otra boda', async () => {
    const { gifts, repo } = setup();
    await expect(
      gifts.note(couple, 'w', { ...sobre, amountCents: null }),
    ).rejects.toThrow(/cuánto dinero o qué regalo/);
    await gifts.note(couple, 'w', { ...sobre, groupId: 'otra' });
    expect(repo.given[0].groupId).toBeNull();
  });

  it('ni la finca ni la organización pueden apuntar ni verlo', async () => {
    const { gifts } = setup();
    for (const who of [planner, venue])
      await expect(gifts.note(who, 'w', sobre)).rejects.toThrow();
  });
});
