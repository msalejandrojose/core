/* eslint-disable @typescript-eslint/require-await -- dobles de prueba con jest.fn */
import type { ConfigService } from '@nestjs/config';
import type { MagicLinkUseCase } from '../../../iam/application/use-cases/magic-link.use-case';
import type { MailerPort } from '../../../mailer/application/ports/mailer.port';
import {
  factsOf,
  type DeliveryData,
  type DeliveryGuest,
  type DeliveryKind,
} from '../../domain/services/deliveries';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  CatererReceipt,
  CatererWedding,
  WeddingCatererRepositoryPort,
} from '../ports/wedding-caterer-repository.port';
import type { WeddingCateringRepositoryPort } from '../ports/wedding-catering-repository.port';
import type {
  DeliveryRow,
  WeddingDeliveryRepositoryPort,
} from '../ports/wedding-delivery-repository.port';
import type { WeddingPlanningRepositoryPort } from '../ports/wedding-planning-repository.port';
import type { WeddingTeamRepositoryPort } from '../ports/wedding-team-repository.port';
import type { CateringUseCases } from './catering.use-cases';
import { CatererUseCases } from './caterer.use-cases';
import type { HistoryUseCases } from './history.use-cases';
import type { NoticesUseCases } from './notices.use-cases';
import type { WeddingActorResolver } from './wedding-actor.resolver';

// Aquí se prueba con todos los roles activos; los que hay hoy, en
// active-roles.spec.ts.
jest.mock('../../domain/services/active-roles', () => ({
  CATERER_ACCOUNTS: true,
  isActiveTeamRole: () => true,
  onlyRetiredRole: () => false,
}));

const W = 'w1';
const S = 'sabores';
const NOW = new Date('2027-05-01T10:00:00Z');
const later = (min: number) => new Date(NOW.getTime() + min * 60_000);
const none = { read: false, write: false };
const ana: WeddingActor = {
  userId: 'ana',
  planner: none,
  venues: [],
  coupleWeddingIds: [],
  catererIds: [S],
};
const planner: WeddingActor = {
  userId: 'org',
  planner: { read: true, write: true },
  venues: [],
  coupleWeddingIds: [],
};

const guest = (over: Partial<DeliveryGuest> = {}): DeliveryGuest => ({
  id: 'g1',
  firstName: 'Luis',
  lastName: null,
  groupName: 'Luis',
  ageGroup: 'ADULT',
  rsvpStatus: 'ATTENDING',
  dietaryNotes: null,
  diet: null,
  isPregnant: false,
  severeAllergy: false,
  allergens: [{ name: 'Gluten' }],
  menuId: null,
  tableId: null,
  ...over,
});

function setup(status: CatererWedding['status'] = 'BOOKED') {
  const data: DeliveryData = { guests: [guest()], menus: [], tables: [] };
  const rows: DeliveryRow[] = [];
  const receipts: CatererReceipt[] = [];
  const receipt = (kind: DeliveryKind) => {
    let r = receipts.find((x) => x.kind === kind);
    if (!r)
      receipts.push(
        (r = {
          weddingId: W,
          supplierId: S,
          kind,
          snapshot: null,
          seenAt: null,
          seenBy: null,
          notifiedAt: null,
          notifiedRevision: null,
        }),
      );
    return r;
  };
  const wedding: CatererWedding = {
    id: W,
    title: 'Ana & Luis',
    date: new Date('2027-06-26T00:00:00Z'),
    status,
    venue: { name: 'Finca', address: null, city: null },
    caterer: { id: S, name: 'Catering Sabores' },
  };
  const members = ['ana@sabores.test'];
  const repo = {
    membershipsOf: async () => [{ id: S, name: 'Catering Sabores' }],
    find: async (id: string) =>
      id === 'nadie'
        ? null
        : { id, name: id, isActive: true, isCatering: id !== 'flores' },
    listMembers: jest.fn(async () => []),
    addMember: jest.fn(async () => undefined),
    removeMember: jest.fn(async () => undefined),
    memberEmails: async () => members,
    weddings: async () => [wedding],
    findWedding: async () => wedding,
    receipts: async () => receipts.map((r) => ({ ...r })),
    acknowledge: async (_w, _s, kind, by, snapshot, at) =>
      void Object.assign(receipt(kind), {
        snapshot,
        seenAt: at,
        seenBy: by,
        notifiedAt: null,
        notifiedRevision: null,
      }),
    clearReceipts: async () => undefined,
    watched: async () => (rows.some((r) => r.snapshot) ? [wedding] : []),
    claimNotice: async (_w, _s, kind, last, n) => {
      const r = receipt(kind);
      if (r.notifiedAt !== last) return false;
      Object.assign(r, { notifiedAt: n.at, notifiedRevision: n.revision });
      return true;
    },
    setNotice: async (_w, _s, kind, n) =>
      void Object.assign(receipt(kind), {
        notifiedAt: n.at,
        notifiedRevision: n.revision,
      }),
  } satisfies WeddingCatererRepositoryPort;
  const sheet = {
    weddingTitle: wedding.title,
    totals: {
      attending: 1,
      pending: 0,
      babies: 0,
      withoutMenu: 1,
      conflicts: 1,
    },
    menus: [{ id: 'm1', name: 'Menú' }],
    adaptations: [{ name: 'Luis', allergens: ['Gluten'] }],
    notes: [{ groupName: 'Luis', note: 'soy celíaco' }],
  };
  const send = jest.fn<Promise<void>, Parameters<MailerPort['send']>>(
    async () => undefined,
  );
  const link = jest.fn(async () => 'https://x');
  const roles: string[] = [];
  const record = jest.fn(async () => undefined);
  const catererAcknowledged = jest.fn(async () => undefined);
  let wanted: string[] | null = null;
  const setWanted = (emails: string[]) => void (wanted = emails);
  const uc = new CatererUseCases(
    repo,
    {
      rows: async () => rows,
      data: async () => new Map([[W, data]]),
    } as unknown as WeddingDeliveryRepositoryPort,
    {
      listTables: async () => [{ id: 't1', name: 'Mesa 1', seats: 8 }],
      listSeatGuests: async () => data.guests,
    } as unknown as WeddingCateringRepositoryPort,
    {
      listTimeline: async () => [
        {
          id: 'i1',
          title: 'Banquete',
          description: 'Pago en mano al terminar',
          startsAt: NOW,
          endsAt: null,
          space: { id: 's', name: 'Salón' },
          location: null,
          supplier: { id: S, name: 'Catering Sabores' },
        },
      ],
    } as unknown as WeddingPlanningRepositoryPort,
    {
      findMember: async () => ({ roleCodes: roles }),
    } as unknown as WeddingTeamRepositoryPort,
    { buildKitchen: async () => sheet } as unknown as CateringUseCases,
    {
      findOrCreateUser: async (i: { email: string }) => ({
        id: 'nueva',
        email: i.email,
        isActive: true,
      }),
    } as unknown as WeddingActorResolver,
    { send: link } as unknown as MagicLinkUseCase,
    { send },
    {
      get: (k: string) =>
        k === 'MAGIC_LINK_BACKOFFICE_URL'
          ? 'https://bodas.test/acceso'
          : undefined,
    } as unknown as ConfigService,
    { record } as unknown as HistoryUseCases,
    {
      catererAcknowledged,
      catererEmails: async () => wanted ?? members,
    } as unknown as NoticesUseCases,
  );
  const deliver = (kind: DeliveryKind) =>
    rows.push({
      weddingId: W,
      kind,
      deliveredAt: NOW,
      snapshot: factsOf(kind, data),
      dueDate: null,
    } as unknown as DeliveryRow);
  const section = async (kind: DeliveryKind) =>
    (await uc.wedding(ana, W, NOW)).sections.find((s) => s.kind === kind)!;
  return {
    uc,
    repo,
    data,
    deliver,
    section,
    send,
    link,
    roles,
    members,
    record,
    catererAcknowledged,
    setWanted,
  };
}

describe('CatererUseCases: qué ve', () => {
  it('sin entregar solo sabe cuántos son', async () => {
    const { uc } = setup();
    const v = await uc.wedding(ana, W, NOW);
    expect(v).toMatchObject({
      headcount: { attending: 1, pending: 0 },
      allergiesReady: false,
      dietGuests: null,
      kitchen: null,
      tables: null,
      seating: null,
    });
    expect(v.sections.every((s) => s.status === 'DRAFT')).toBe(true);
    expect(JSON.stringify(v)).not.toMatch(/Gluten|celíaco/);
  });

  it('con los menús pero sin alergias no enseña ninguna', async () => {
    const { uc, deliver } = setup();
    deliver('MENUS');
    const v = await uc.wedding(ana, W, NOW);
    expect(v.kitchen?.menus).toHaveLength(1);
    expect(v.allergiesReady).toBe(false);
    expect(v.kitchen?.totals.conflicts).toBe(0);
    expect(v.seating).toBeNull();
    expect(JSON.stringify(v)).not.toMatch(/Gluten|celíaco/);
  });

  it('un cambio de mesa no descubre alergias sin entregar', async () => {
    const { uc, data, deliver, section } = setup();
    data.tables.push({ id: 't1', name: 'Mesa 1' });
    deliver('TABLES');
    await uc.acknowledge(
      ana,
      W,
      'TABLES',
      (await section('TABLES')).revision,
      NOW,
    );
    data.guests[0].tableId = 't1';
    const [change] = (await section('TABLES')).changes;
    expect(change).toMatchObject({ label: 'Luis', diet: null });
    deliver('ALLERGIES');
    expect((await section('TABLES')).changes[0].diet).toContain('Gluten');
  });

  it('con las alergias tiene la hoja de cocina, las mesas y los horarios', async () => {
    const { uc, deliver } = setup();
    deliver('ALLERGIES');
    const v = await uc.wedding(ana, W, NOW);
    expect(v.allergiesReady).toBe(true);
    expect(v.dietGuests).toBe(1);
    expect(v.kitchen?.adaptations).toHaveLength(1);
    expect(v.seating?.canEdit).toBe(false);
    expect(v.tables).toEqual([
      { id: 't1', name: 'Mesa 1', seats: 8, guests: 0 },
    ]);
    expect(v.timeline).toEqual([
      expect.objectContaining({
        title: 'Banquete',
        place: 'Salón',
        mine: true,
      }),
    ]);
    // Las notas del cronograma son de la organización.
    expect(JSON.stringify(v)).not.toContain('Pago en mano');
  });

  it('no entra en bodas de otros ni sin confirmar', async () => {
    await expect(
      setup().uc.wedding({ ...ana, catererIds: ['otro'] }, W, NOW),
    ).rejects.toMatchObject({ code: 'WEDDING_NOT_FOUND' });
    await expect(
      setup('INQUIRY').uc.wedding(ana, W, NOW),
    ).rejects.toMatchObject({ code: 'WEDDING_NOT_FOUND' });
    await expect(setup().uc.overview(planner, NOW)).rejects.toMatchObject({
      code: 'WEDDING_FORBIDDEN',
    });
  });
});

describe('CatererUseCases: dar por visto', () => {
  it('no deja marcar algo que ha cambiado mientras lo miraba', async () => {
    const { uc, data, deliver, section } = setup();
    deliver('ALLERGIES');
    const { revision } = await section('ALLERGIES');
    data.guests[0].allergens = [{ name: 'Frutos secos' }];
    await expect(
      uc.acknowledge(ana, W, 'ALLERGIES', revision, NOW),
    ).rejects.toMatchObject({ code: 'WEDDING_DELIVERY_OUTDATED' });
    expect((await section('ALLERGIES')).status).toBe('NEW');
  });

  it('visto, y vuelve a salir si cambia', async () => {
    const { uc, data, deliver, section, record, catererAcknowledged } = setup();
    deliver('ALLERGIES');
    const { revision } = await section('ALLERGIES');
    await uc.acknowledge(ana, W, 'ALLERGIES', revision, NOW);
    expect(record).toHaveBeenCalledTimes(1);
    expect(catererAcknowledged).toHaveBeenCalledWith(W, S, 'ALLERGIES', NOW);
    expect(await section('ALLERGIES')).toMatchObject({
      status: 'SEEN',
      seenBy: 'ana',
    });
    data.guests[0].allergens = [{ name: 'Frutos secos' }];
    expect((await section('ALLERGIES')).status).toBe('CHANGED');
  });

  it('lo que no está entregado no se puede marcar', async () => {
    const { uc, section } = setup();
    const { revision } = await section('MENUS');
    await expect(
      uc.acknowledge(ana, W, 'MENUS', revision, NOW),
    ).rejects.toThrow('Todavía no');
  });
});

describe('CatererUseCases: avisos', () => {
  it('avisa al entregar y al cambiar, sin nombres ni alergias', async () => {
    const { uc, data, deliver, send } = setup();
    await uc.notifyPending(NOW);
    expect(send).not.toHaveBeenCalled();
    deliver('ALLERGIES');
    await uc.notifyPending(NOW);
    await uc.notifyPending(later(5));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toMatchObject({
      to: 'ana@sabores.test',
      subject: 'Entrega de alergias: Ana & Luis',
    });
    expect(send.mock.calls[0][0].text).toContain(
      'https://bodas.test/catering/bodas/w1',
    );
    data.guests[0].allergens = [{ name: 'Frutos secos' }];
    await uc.notifyPending(later(10));
    expect(send).toHaveBeenCalledTimes(1);
    await uc.notifyPending(later(61));
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][0].subject).toContain('Cambios');
    expect(JSON.stringify(send.mock.calls)).not.toMatch(/Gluten|Frutos/);
  });

  it('si ya lo ha visto, solo avisa de lo que cambie después', async () => {
    const { uc, data, deliver, section, send } = setup();
    deliver('ALLERGIES');
    await uc.acknowledge(
      ana,
      W,
      'ALLERGIES',
      (await section('ALLERGIES')).revision,
      NOW,
    );
    await uc.notifyPending(NOW);
    expect(send).not.toHaveBeenCalled();
    data.guests[0].allergens = [];
    await uc.notifyPending(later(1));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('junta en un email lo que entregan a la vez', async () => {
    const { uc, deliver, send } = setup();
    deliver('MENUS');
    deliver('ALLERGIES');
    await uc.notifyPending(NOW);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].subject).toBe(
      'Entrega de menús y alergias: Ana & Luis',
    );
    deliver('TABLES');
    await uc.notifyPending(later(5));
    expect(send.mock.calls[1][0].subject).toBe('Entrega de mesas: Ana & Luis');
  });

  it('si el correo falla lo vuelve a intentar', async () => {
    const { uc, deliver, send } = setup();
    deliver('ALLERGIES');
    send.mockRejectedValueOnce(new Error('sin correo'));
    await uc.notifyPending(NOW);
    await uc.notifyPending(later(10));
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('sin nadie que lo quiera por email no manda nada, ni luego lo atrasado', async () => {
    const { uc, deliver, send, setWanted, members } = setup();
    setWanted([]);
    deliver('ALLERGIES');
    await uc.notifyPending(NOW);
    setWanted(members);
    await uc.notifyPending(later(10));
    expect(send).not.toHaveBeenCalled();
  });

  it('sin nadie con acceso no manda nada', async () => {
    const { uc, deliver, send, members } = setup();
    members.length = 0;
    deliver('ALLERGIES');
    await uc.notifyPending(NOW);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('CatererUseCases: quién entra', () => {
  const input = { email: 'ana@sabores.test', firstName: 'Ana', lastName: null };

  it('la administración da acceso y manda el enlace', async () => {
    const { uc, repo, link } = setup();
    await uc.invite(planner, S, input);
    expect(repo.addMember).toHaveBeenCalledWith(S, 'nueva');
    expect(link).toHaveBeenCalledTimes(1);
  });

  it('nadie más, ni para otro tipo de proveedor', async () => {
    const { uc, repo, roles } = setup();
    const coord: WeddingActor = {
      ...planner,
      planner: { read: true, write: true, areas: { venues: 'READ' } },
    };
    for (const a of [ana, coord])
      await expect(uc.invite(a, S, input)).rejects.toMatchObject({
        code: 'WEDDING_FORBIDDEN',
      });
    await expect(uc.invite(planner, 'flores', input)).rejects.toThrow(
      'Solo los proveedores de catering',
    );
    roles.push('bodas-coordinacion');
    await expect(uc.invite(planner, S, input)).rejects.toThrow(
      'equipo organizador',
    );
    expect(repo.addMember).not.toHaveBeenCalled();
  });
});
