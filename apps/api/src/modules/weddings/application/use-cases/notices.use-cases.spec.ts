/* eslint-disable @typescript-eslint/require-await -- dobles de prueba con jest.fn */
import type { ConfigService } from '@nestjs/config';
import type { MailerPort } from '../../../mailer/application/ports/mailer.port';
import type {
  DeliveryData,
  DeliveryFact,
} from '../../domain/services/deliveries';
import {
  withDefaults,
  type NoticePreferences,
} from '../../domain/services/notices';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  CatererReceipt,
  WeddingCatererRepositoryPort,
} from '../ports/wedding-caterer-repository.port';
import type {
  DeliveryRow,
  WeddingDeliveryRepositoryPort,
} from '../ports/wedding-delivery-repository.port';
import type {
  NewNotice,
  PendingEmail,
  WeddingNoticeRepositoryPort,
  WeddingParties,
} from '../ports/wedding-notice-repository.port';
import { NoticesUseCases } from './notices.use-cases';
import type { WeddingActorResolver } from './wedding-actor.resolver';

// Aquí se prueba con todos los roles activos; los que hay hoy, en
// active-roles.spec.ts.
jest.mock('../../domain/services/active-roles', () => ({
  CATERER_ACCOUNTS: true,
  isActiveTeamRole: () => true,
  onlyRetiredRole: () => false,
}));

const W = 'w1';
const none = { read: false, write: false };
const full = { read: true, write: true };
const person = (
  userId: string,
  over: Partial<WeddingActor> = {},
): WeddingActor => ({
  userId,
  planner: none,
  venues: [],
  coupleWeddingIds: [],
  ...over,
});
const laura = person('laura', { planner: full });
const novia = person('novia', { coupleWeddingIds: [W] });
const gerente = person('gerente', {
  venues: [{ venueId: 'v1', role: 'MANAGER' }],
});
const cocina = person('cocina', {
  venues: [{ venueId: 'v1', role: 'STAFF' }],
});
const everyone = [
  laura,
  novia,
  gerente,
  cocina,
  person('admin', { planner: full }),
];

function setup(over: Partial<WeddingParties> = {}) {
  const parties: WeddingParties = {
    id: W,
    title: 'Ana & Luis',
    date: new Date('2027-06-26T00:00:00Z'),
    status: 'BOOKED',
    venue: { id: 'v1', name: 'El Olivar', email: 'gerente@x.test' },
    planners: ['laura'],
    couple: ['novia', 'novio'],
    venueMembers: [
      { id: 'gerente', email: 'gerente@x.test' },
      { id: 'cocina', email: 'cocina@x.test' },
    ],
    caterer: null,
    ...over,
  };
  const prefs = new Map<string, NoticePreferences>();
  const pushed: (NewNotice & { at: Date })[] = [];
  const last = new Map<string, Date>();
  let pending: PendingEmail[] = [];
  let note: { body: string; publishedAt: Date } | null = null;
  const markKeyRead = jest.fn(async () => undefined);
  const repo = {
    parties: async () => parties,
    admins: async () => ['admin'],
    venueMembers: async () => ['gerente'],
    push: async (rows: NewNotice[], at: Date) => {
      for (const r of rows) {
        pushed.push({ ...r, at });
        if (r.email)
          pending.push({
            id: `${r.userId}:${r.key}`,
            userId: r.userId,
            email: `${r.userId}@x.test`,
            audience: r.audience,
            weddingTitle: parties.title,
            path: r.path,
            happenedAt: at,
          });
      }
    },
    markKeyRead,
    preferences: async () => prefs,
    savePreferences: async (id: string, p: NoticePreferences) =>
      void prefs.set(id, p),
    pendingEmails: async (_since: Date, ids?: string[]) =>
      pending.filter((p) => !ids || ids.includes(p.userId)),
    lastEmailedAt: async () => last,
    claimEmails: async (ids: string[], at: Date) => {
      const mine = pending.filter((p) => ids.includes(p.id));
      pending = pending.filter((p) => !ids.includes(p.id));
      for (const p of mine) last.set(p.userId, at);
      return mine.length;
    },
    releaseEmails: jest.fn(async () => undefined),
    overduePayments: jest.fn(async () => [
      {
        id: 'p1',
        weddingId: W,
        concept: 'Señal',
        amountCents: 120000,
        dueDate: new Date('2027-05-01T00:00:00Z'),
      },
    ]),
    venueNote: async () => note,
    saveVenueNote: async (_w: string, _a: string, body: string, at: Date) =>
      void (note = { body, publishedAt: at }),
    removeVenueNote: async () => void (note = null),
  } as unknown as WeddingNoticeRepositoryPort;
  const data: DeliveryData = { guests: [], menus: [], tables: [] };
  const rows: Partial<DeliveryRow>[] = [];
  const deliveries = {
    rows: async () => rows,
    data: async () => new Map([[W, data]]),
    upcoming: async () => [
      { id: W, title: parties.title, date: parties.date, venueName: 'x' },
    ],
  } as unknown as WeddingDeliveryRepositoryPort;
  const send = jest.fn<Promise<void>, Parameters<MailerPort['send']>>(
    async () => undefined,
  );
  const receipts: Partial<CatererReceipt>[] = [];
  const uc = new NoticesUseCases(
    repo,
    deliveries,
    {
      receipts: async () => receipts,
    } as unknown as WeddingCatererRepositoryPort,
    {
      resolve: async (id: string) =>
        everyone.find((a) => a.userId === id) ?? person(id),
      findUser: async (id: string) => ({
        firstName: id,
        email: `${id}@x.test`,
      }),
    } as unknown as WeddingActorResolver,
    { send },
    {
      get: () => 'https://bodas.test/acceso',
    } as unknown as ConfigService,
  );
  const who = () => pushed.map((p) => p.userId).sort();
  const mailed = () => send.mock.calls.map(([m]) => m.to).sort();
  return { uc, receipts, pushed, prefs, rows, send, who, mailed, markKeyRead };
}

const sabores = {
  caterer: {
    id: 's1',
    members: [
      { id: 'rosa', email: 'rosa@x.test' },
      { id: 'gil', email: 'gil@x.test' },
    ],
  },
};
const NOON = new Date('2027-05-10T10:00:00Z');
const minutes = (d: Date, n: number) => new Date(d.getTime() + n * 60_000);

describe('NoticesUseCases', () => {
  it('una entrega de los novios llega a organización y finca, no al otro novio', async () => {
    const { uc, who, mailed, pushed } = setup();
    await uc.delivered(novia, W, 'MENUS', 0, NOON);
    expect(who()).toEqual(['cocina', 'gerente', 'laura']);
    expect(pushed[0].title).toBe('Ana & Luis entregaron los menús');
    // El correo del gerente es el de contacto de la finca: ya le llega ahí.
    expect(mailed()).toEqual(['cocina@x.test', 'laura@x.test']);
  });

  it('si nadie de la organización lleva la boda, avisa a los administradores', async () => {
    const { uc, who } = setup({ planners: [] });
    await uc.delivered(novia, W, 'MENUS', 0, NOON);
    expect(who()).toContain('admin');
  });

  it('un cambio sin nada entregado no avisa', async () => {
    const { uc, pushed } = setup();
    await uc.changed({ guest: 'Pedro' }, W, NOON);
    expect(pushed).toEqual([]);
  });

  it('un cambio tras entregar avisa a todos menos a quien lo hizo', async () => {
    const { uc, rows, who, pushed } = setup();
    const gone: DeliveryFact[] = [
      { key: 'g1', label: 'Pedro', value: 'Asiste' },
    ];
    rows.push({ weddingId: W, kind: 'GUESTS', snapshot: gone });
    await uc.changed({ actor: laura }, W, NOON);
    expect(who()).toEqual(['cocina', 'gerente', 'novia', 'novio']);
    expect(pushed[0].key).toBe(`changed:${W}`);
    expect(pushed[0].revision).toBeTruthy();
  });

  it('respeta lo que cada uno ha elegido', async () => {
    const { uc, prefs, who, mailed } = setup();
    const p = withDefaults();
    p.topics.DELIVERED = { inApp: false, email: false };
    prefs.set('laura', p);
    await uc.delivered(novia, W, 'MENUS', 0, NOON);
    expect(who()).not.toContain('laura');
    expect(mailed()).not.toContain('laura@x.test');
  });

  it('junta los emails seguidos y no cuenta detalles', async () => {
    const { uc, send } = setup({ venueMembers: [] });
    await uc.delivered(novia, W, 'MENUS', 0, NOON);
    await uc.delivered(novia, W, 'ALLERGIES', 0, minutes(NOON, 1));
    await uc.delivered(novia, W, 'TABLES', 0, minutes(NOON, 2));
    expect(send).toHaveBeenCalledTimes(1);
    await uc.flush(minutes(NOON, 11));
    expect(send).toHaveBeenCalledTimes(2);
    const [mail] = send.mock.calls[1];
    expect(mail.subject).toBe('Hay algo nuevo en Ana & Luis');
    expect(mail.text).toContain('https://bodas.test/avisos');
    expect(`${mail.text}${mail.html}`).not.toMatch(/mesas|alergias/i);
  });

  it('en modo diario espera a las 8:00 de España', async () => {
    const { uc, prefs, send } = setup({ venueMembers: [] });
    prefs.set('laura', { ...withDefaults(), emailMode: 'DAILY' });
    await uc.delivered(novia, W, 'MENUS', 0, NOON);
    await uc.flush(new Date('2027-05-11T05:59:00Z'));
    expect(send).not.toHaveBeenCalled();
    await uc.flush(new Date('2027-05-11T06:00:00Z'));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('el repaso de plazos y pagos va una vez al día, desde las 8:00', async () => {
    const { uc, rows, pushed } = setup();
    rows.push(
      ...(['GUESTS', 'MENUS', 'ALLERGIES', 'TABLES'] as const).map((kind) => ({
        weddingId: W,
        kind,
        dueDate: new Date('2027-05-12T00:00:00Z'),
        deliveredAt: kind === 'GUESTS' ? NOON : null,
      })),
    );
    await uc.tick(new Date('2027-05-10T05:00:00Z'));
    expect(pushed).toEqual([]);
    await uc.tick(NOON);
    const due = pushed.filter((p) => p.topic === 'DEADLINE');
    expect(due.map((p) => p.userId).sort()).toEqual([
      'laura',
      'novia',
      'novio',
    ]);
    expect(due[0].title).toBe('Entrega a la finca: vence en 2 días');
    expect(due[0].body).not.toMatch(/invitados/);
    expect(
      pushed.filter((p) => p.topic === 'PAYMENT').map((p) => p.userId),
    ).toEqual(['laura']);
    const before = pushed.length;
    await uc.tick(minutes(NOON, 5));
    expect(pushed).toHaveLength(before);
  });

  it('solo la gerencia de la finca publica el aviso fijado', async () => {
    const { uc, who } = setup();
    for (const a of [cocina, laura, novia])
      await expect(uc.publishVenueNote(a, W, 'Hola', NOON)).rejects.toThrow();
    const view = await uc.publishVenueNote(gerente, W, ' Hay obras ', NOON);
    expect(view.note?.body).toBe('Hay obras');
    expect(who()).toEqual(['laura', 'novia', 'novio']);
    expect((await uc.venueNote(novia, W)).canEdit).toBe(false);
    await expect(uc.venueNote(person('x'), W)).rejects.toThrow();
  });

  it('al guardar preferencias solo cambia los temas enviados', async () => {
    const { uc } = setup();
    const v = await uc.savePreferences(gerente, {
      topics: [{ topic: 'MESSAGE', inApp: false, email: true }],
      deadlineLead: 'TWO',
      emailMode: 'DAILY',
    });
    expect(v.topics.MESSAGE).toEqual({ inApp: false, email: true });
    expect(v.topics.CHANGED).toEqual({ inApp: true, email: true });
    expect(v.available).not.toContain('PAYMENT');
  });

  it('el catering recibe las entregas, con un solo email por persona', async () => {
    const { uc, prefs, pushed, mailed } = setup({
      ...sabores,
      venueMembers: [],
    });
    prefs.set('gil', { ...withDefaults(), emailMode: 'DAILY' });
    await uc.delivered(novia, W, 'MENUS', 0, NOON);
    const own = pushed.filter((p) => p.audience === 'CATERER');
    expect(own.map((p) => [p.userId, p.path, p.email])).toEqual([
      ['rosa', `/catering/bodas/${W}`, false],
      ['gil', `/catering/bodas/${W}`, true],
    ]);
    expect(mailed()).toEqual(['laura@x.test']);
    // El de Rosa lo manda el repaso del catering; el de Gil va en su resumen.
    expect(await uc.catererEmails(W, 'DELIVERED', NOON)).toEqual([
      'rosa@x.test',
    ]);
  });

  it('quien no quiere emails del catering no los recibe', async () => {
    const { uc, prefs } = setup(sabores);
    const p = withDefaults();
    p.topics.CHANGED = { inApp: true, email: false };
    prefs.set('rosa', p);
    expect(await uc.catererEmails(W, 'CHANGED', NOON)).toEqual(['gil@x.test']);
    // Quien también es de la finca ya tiene el aviso de la finca.
    const both = setup({
      ...sabores,
      venueMembers: [{ id: 'rosa', email: 'rosa@x.test' }],
    });
    expect(await both.uc.catererEmails(W, 'CHANGED', NOON)).toEqual([
      'gil@x.test',
    ]);
  });

  it('al catering se le avisa de lo que ha cambiado desde que él lo vio', async () => {
    const { uc, rows, receipts, pushed, markKeyRead } = setup(sabores);
    const pedro = [{ key: 'g1', label: 'Pedro', value: 'Asiste' }];
    rows.push({ weddingId: W, kind: 'GUESTS', snapshot: pedro });
    receipts.push({ supplierId: 's1', kind: 'GUESTS', snapshot: [] });
    await uc.changed({ actor: laura }, W, NOON);
    expect(pushed.some((p) => p.audience === 'VENUE')).toBe(true);
    expect(pushed.some((p) => p.audience === 'CATERER')).toBe(false);
    await uc.catererAcknowledged(W, 's1', 'GUESTS', NOON);
    expect(markKeyRead).toHaveBeenCalledTimes(2);
    receipts[0].snapshot = pedro;
    await uc.changed({ actor: laura }, W, NOON);
    expect(pushed.filter((p) => p.audience === 'CATERER')).toHaveLength(2);
    await uc.catererAcknowledged(W, 's1', 'GUESTS', NOON);
    expect(markKeyRead).toHaveBeenCalledTimes(3);
  });

  it('un catering no se entera de una boda sin confirmar', async () => {
    const { uc, who } = setup({ ...sabores, status: 'INQUIRY' });
    await uc.delivered(novia, W, 'MENUS', 0, NOON);
    expect(who()).not.toContain('rosa');
  });

  it('un catering nuevo se encuentra lo que ya estaba entregado', async () => {
    const { uc, rows, pushed } = setup(sabores);
    rows.push({ weddingId: W, kind: 'MENUS', snapshot: [] });
    await uc.catererAssigned(W, NOON);
    expect(pushed.map((p) => [p.userId, p.key])).toEqual([
      ['rosa', `delivered:${W}:MENUS`],
      ['gil', `delivered:${W}:MENUS`],
    ]);
  });

  it('un fallo al avisar no rompe lo que lo ha provocado', async () => {
    const { uc, send } = setup();
    send.mockRejectedValue(new Error('sin red'));
    await expect(
      uc.delivered(novia, W, 'MENUS', 0, NOON),
    ).resolves.toBeUndefined();
  });
});
