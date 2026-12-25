/* eslint-disable @typescript-eslint/require-await -- dobles de prueba en memoria */
import type { ConfigService } from '@nestjs/config';
import { applyChange, type DayChange } from '../../domain/services/day';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  DayItem,
  DayLink,
  NewDayEvent,
  WeddingDayRepositoryPort,
} from '../ports/wedding-day-repository.port';
import type { WeddingRepositoryPort } from '../ports/wedding-repository.port';
import { DayUseCases, type DayActionInput } from './day.use-cases';
import type { MusicUseCases } from './music.use-cases';

const NOW = new Date('2027-06-12T16:10:00Z');
const base: WeddingActor = {
  userId: 'u',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: [],
};
const planner = { ...base, planner: { read: true, write: true } };
const viewer = { ...base, planner: { read: true, write: false } };
const couple = { ...base, coupleWeddingIds: ['w1'] };
const manager: WeddingActor = {
  ...base,
  venues: [{ venueId: 'v1', role: 'MANAGER' }],
};
const staff: WeddingActor = {
  ...base,
  venues: [{ venueId: 'v1', role: 'STAFF' }],
};

const item = (
  id: string,
  hour: string,
  extra: Partial<DayItem> = {},
): DayItem => ({
  id,
  title: id,
  description: `nota de ${id}`,
  startsAt: new Date(`2027-06-12T${hour}:00Z`),
  endsAt: null,
  startedAt: null,
  finishedAt: null,
  delayMin: 0,
  space: null,
  location: null,
  responsible: null,
  visibleToCouple: true,
  supplier: null,
  ...extra,
});
const FOTO = { id: 's-foto', name: 'Foto Luz' };
const DJ = { id: 's-dj', name: 'DJ Sol' };

function setup(opts: { cancelled?: boolean; date?: Date } = {}) {
  let items = [
    item('ceremonia', '16:00', { supplier: FOTO }),
    item('sorpresa', '17:00', { visibleToCouple: false, supplier: DJ }),
    item('banquete', '18:00'),
  ];
  const events: NewDayEvent[] = [];
  const links = new Map<
    string,
    { token: string; arrivedAt: Date | null; openedAt: Date | null }
  >();
  const day: WeddingDayRepositoryPort = {
    items: async () => items,
    suppliers: async () =>
      [FOTO, DJ].map((s) => ({
        ...s,
        phone: '600000000',
        arrivedAt: links.get(s.id)?.arrivedAt ?? null,
        token: links.get(s.id)?.token ?? null,
      })),
    events: async () => events.map((e) => ({ ...e, by: 'Olga' })),
    record: async (_w, e, change: DayChange) => {
      if (events.some((x) => x.id === e.id)) return false;
      events.push(e);
      items = applyChange(items, change);
      return true;
    },
    setLink: async (_w, id, token) => {
      links.set(id, {
        token,
        arrivedAt: links.get(id)?.arrivedAt ?? null,
        openedAt: null,
      });
    },
    findLink: async (token): Promise<DayLink | null> => {
      const hit = [...links].find(([, l]) => l.token === token);
      return hit
        ? {
            id: hit[0],
            weddingId: 'w1',
            arrivedAt: hit[1].arrivedAt,
            openedAt: hit[1].openedAt,
            supplier: hit[0] === FOTO.id ? FOTO : DJ,
            wedding: {
              title: 'Lucía & Pablo',
              date: opts.date ?? new Date('2027-06-12T00:00:00Z'),
              cancelled: opts.cancelled ?? false,
              venue: null,
            },
          }
        : null;
    },
    markOpened: async (id, at) => {
      links.get(id)!.openedAt = at;
    },
    markArrived: async (l, _id, at) => {
      links.get(l.id)!.arrivedAt ??= at;
      return true;
    },
  };
  const weddings = {
    findById: async (id: string) =>
      id === 'w1' ? { id, venue: { id: 'v1' } } : null,
  } as unknown as WeddingRepositoryPort;
  const config = {
    get: (k: string) =>
      k === 'RSVP_PUBLIC_URL' ? 'https://unaly.test/rsvp' : undefined,
  } as unknown as ConfigService;
  const played = jest.fn(async () => undefined);
  const music = {
    forSupplier: async (_w: string, id: string) =>
      id === DJ.id ? { isDj: true } : null,
    played,
  } as unknown as MusicUseCases;
  return {
    uc: new DayUseCases(day, weddings, music, config),
    events,
    links,
    played,
  };
}

let n = 0;
const act = (
  type: DayActionInput['type'],
  itemId: string,
  extra: Partial<DayActionInput> = {},
): DayActionInput => ({
  id: `a${++n}`,
  type,
  itemId,
  at: NOW.toISOString(),
  ...extra,
});
const tokenOf = (url: string | null) => url!.split('#')[1];

describe('DayUseCases', () => {
  it('reenviar lo guardado sin cobertura no lo aplica dos veces', async () => {
    const { uc, events } = setup();
    const batch = [
      act('START', 'ceremonia'),
      act('DELAY', 'sorpresa', { minutes: 15 }),
    ];
    await uc.act(planner, 'w1', batch, NOW);
    const { day, rejected } = await uc.act(planner, 'w1', batch, NOW);
    expect(rejected).toEqual([]);
    expect(events).toHaveLength(2);
    expect(day.items.map((i) => i.delayMin)).toEqual([0, 15, 15]);
  });

  it('una acción que ya no encaja no para las demás', async () => {
    const { uc } = setup();
    const { day, rejected } = await uc.act(
      planner,
      'w1',
      [act('START', 'borrado', { id: 'mala' }), act('START', 'ceremonia')],
      NOW,
    );
    expect(rejected.map((r) => r.id)).toEqual(['mala']);
    expect(day.items[0].state).toBe('LIVE');
  });

  it('el personal de la finca marca, pero no mueve horas ni da enlaces', async () => {
    const { uc } = setup();
    const r = await uc.act(
      staff,
      'w1',
      [
        act('START', 'ceremonia'),
        act('DELAY', 'banquete', { minutes: 10, id: 'no' }),
      ],
      NOW,
    );
    expect(r.day.items[0].state).toBe('LIVE');
    expect(r.rejected.map((x) => x.id)).toEqual(['no']);
    await expect(uc.createLink(staff, 'w1', FOTO.id)).rejects.toMatchObject({
      code: 'WEDDING_FORBIDDEN',
    });
  });

  it('novios y quien solo mira no marcan nada; un extraño no ve la boda', async () => {
    const { uc } = setup();
    for (const a of [couple, viewer])
      await expect(
        uc.act(a, 'w1', [act('START', 'ceremonia')], NOW),
      ).rejects.toMatchObject({ code: 'WEDDING_FORBIDDEN' });
    await expect(uc.view(base, 'w1', NOW)).rejects.toMatchObject({
      code: 'WEDDING_NOT_FOUND',
    });
  });

  it('los novios no ven sorpresas, proveedores ni registro', async () => {
    const { uc } = setup();
    await uc.act(planner, 'w1', [act('START', 'sorpresa')], NOW);
    const v = await uc.view(couple, 'w1', NOW);
    expect(v.items.map((i) => i.id)).toEqual(['ceremonia', 'banquete']);
    expect(v).toMatchObject({ suppliers: [], events: [], canRun: false });
  });

  it('fuera del día no se marca nada', async () => {
    const { uc, events } = setup();
    const early = new Date('2027-03-01T10:00:00Z');
    const { rejected } = await uc.act(
      planner,
      'w1',
      [act('START', 'ceremonia', { at: early.toISOString() })],
      early,
    );
    expect(rejected).toHaveLength(1);
    expect(events).toHaveLength(0);
  });

  it('teléfono y enlace del proveedor, solo a quien le toca', async () => {
    const { uc } = setup();
    await uc.createLink(planner, 'w1', FOTO.id, NOW);
    const foto = async (a: WeddingActor) =>
      (await uc.view(a, 'w1', NOW)).suppliers.find((s) => s.id === FOTO.id);
    expect((await foto(planner))?.phone).toBe('600000000');
    expect((await foto(planner))?.url).toMatch(
      /^https:\/\/unaly\.test\/proveedor#[\w-]{32}$/,
    );
    expect(await foto(manager)).toMatchObject({ phone: null });
    expect((await foto(manager))?.url).not.toBeNull();
    expect(await foto(staff)).toMatchObject({ phone: null, url: null });
    expect(await foto(viewer)).toMatchObject({ url: null });
  });

  it('el proveedor ve lo suyo y el programa, sin sorpresas ajenas ni notas de otros', async () => {
    const { uc } = setup();
    const v = await uc.createLink(planner, 'w1', FOTO.id, NOW);
    const s = await uc.supplierView(
      tokenOf(v.suppliers.find((x) => x.id === FOTO.id)!.url),
      {},
      NOW,
    );
    expect(s.items.map((i) => [i.id, i.mine, i.description])).toEqual([
      ['ceremonia', true, 'nota de ceremonia'],
      ['banquete', false, null],
    ]);
  });

  it('avisar de la llegada conserva la primera hora', async () => {
    const { uc } = setup();
    const v = await uc.createLink(planner, 'w1', DJ.id, NOW);
    const token = tokenOf(v.suppliers.find((x) => x.id === DJ.id)!.url);
    const later = new Date(NOW.getTime() + 600_000);
    await uc.supplierArrived(token, { id: 'e1', at: NOW.toISOString() }, NOW);
    const s = await uc.supplierArrived(
      token,
      { id: 'e2', at: later.toISOString() },
      later,
    );
    expect(s.arrivedAt).toEqual(NOW);
  });

  it('se apunta cuándo lo abre el proveedor, no la organización', async () => {
    const { uc, links } = setup();
    const v = await uc.createLink(planner, 'w1', DJ.id, NOW);
    const token = tokenOf(v.suppliers.find((x) => x.id === DJ.id)!.url);
    await uc.supplierView(token, { peek: true }, NOW);
    expect(links.get(DJ.id)?.openedAt).toBeNull();
    await uc.supplierView(token, {}, NOW);
    await uc.supplierView(token, {}, new Date(NOW.getTime() + 60_000));
    expect(links.get(DJ.id)?.openedAt).toEqual(NOW);
  });

  it('la música solo sale en el enlace de quien la pone', async () => {
    const { uc, played } = setup();
    const view = async (id: string) => {
      const v = await uc.createLink(planner, 'w1', id, NOW);
      const token = tokenOf(v.suppliers.find((x) => x.id === id)!.url);
      return { token, day: await uc.supplierView(token, {}, NOW) };
    };
    expect((await view(FOTO.id)).day.music).toBeNull();
    const dj = await view(DJ.id);
    expect(dj.day.music).toEqual({ isDj: true });
    await uc.supplierPlayed(dj.token, { songId: 's1', played: true }, NOW);
    expect(played).toHaveBeenCalledWith('w1', DJ.id, 's1', true, NOW);
  });

  it('un enlace nuevo anula el anterior; caduca tras la boda y si se cancela', async () => {
    const bad = { code: 'WEDDING_DAY_LINK_NOT_FOUND' };
    const { uc } = setup();
    const url = async (u: DayUseCases) =>
      tokenOf(
        (await u.createLink(planner, 'w1', FOTO.id, NOW)).suppliers[0].url,
      );
    const old = await url(uc);
    const fresh = await url(uc);
    await expect(uc.supplierView(old, {}, NOW)).rejects.toMatchObject(bad);
    await expect(uc.supplierView('', {}, NOW)).rejects.toMatchObject(bad);
    await expect(uc.supplierView(fresh, {}, NOW)).resolves.toBeDefined();
    await expect(
      uc.supplierView(fresh, {}, new Date('2027-06-16T00:00:00Z')),
    ).rejects.toMatchObject(bad);
    const c = setup({ cancelled: true }).uc;
    await expect(c.supplierView(await url(c), {}, NOW)).rejects.toMatchObject(
      bad,
    );
  });

  it('solo se comparte con proveedores que salen en el cronograma', async () => {
    const { uc } = setup();
    await expect(
      uc.createLink(planner, 'w1', 's-otro', NOW),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
  });
});
