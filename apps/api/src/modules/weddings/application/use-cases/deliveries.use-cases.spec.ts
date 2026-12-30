/* eslint-disable @typescript-eslint/require-await -- dobles de prueba con jest.fn */
import type { ConfigService } from '@nestjs/config';
import type { MailerPort } from '../../../mailer/application/ports/mailer.port';
import type {
  DeliveryData,
  DeliveryFact,
  DeliveryGuest,
  DeliveryKind,
} from '../../domain/services/deliveries';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  DeliveryRow,
  WeddingDeliveryRepositoryPort,
} from '../ports/wedding-delivery-repository.port';
import type { WeddingRepositoryPort } from '../ports/wedding-repository.port';
import type { WeddingVenueRepositoryPort } from '../ports/wedding-venue-repository.port';
import { DeliveriesUseCases } from './deliveries.use-cases';
import type { HistoryUseCases } from './history.use-cases';
import type { NoticesUseCases } from './notices.use-cases';

const W = 'w1';
const NOW = new Date('2027-05-01T10:00:00Z');
const none = { read: false, write: false };
const couple: WeddingActor = {
  userId: 'novia',
  planner: none,
  venues: [],
  coupleWeddingIds: [W],
};
const planner: WeddingActor = {
  userId: 'org',
  planner: { read: true, write: true },
  venues: [],
  coupleWeddingIds: [],
};
const staff: WeddingActor = {
  userId: 'cocina',
  planner: none,
  venues: [{ venueId: 'v1', role: 'STAFF' }],
  coupleWeddingIds: [],
};
const manager: WeddingActor = {
  ...staff,
  venues: [{ venueId: 'v1', role: 'MANAGER' }],
};
const stranger: WeddingActor = { ...couple, coupleWeddingIds: ['otra'] };

const ana = (over: Partial<DeliveryGuest> = {}): DeliveryGuest => ({
  id: 'g1',
  firstName: 'Ana',
  lastName: null,
  groupName: 'Ana',
  ageGroup: 'ADULT',
  rsvpStatus: 'ATTENDING',
  dietaryNotes: null,
  diet: null,
  isPregnant: false,
  severeAllergy: false,
  allergens: [],
  menuId: null,
  tableId: null,
  ...over,
});

function setup(guests: DeliveryGuest[] = [ana()], status = 'BOOKED') {
  const data: DeliveryData = { guests, menus: [], tables: [] };
  const rows = new Map<DeliveryKind, DeliveryRow>();
  const row = (kind: DeliveryKind) => {
    if (!rows.has(kind))
      rows.set(kind, {
        weddingId: W,
        kind,
        dueDate: null,
        deliveredAt: null,
        deliveredBy: null,
        snapshot: null,
        acknowledgedAt: null,
        acknowledgedBy: null,
        changeNotifiedAt: null,
        notifiedRevision: null,
      });
    return rows.get(kind)!;
  };
  const wedding = {
    id: W,
    title: 'Ana & Luis',
    date: new Date('2027-06-26T00:00:00Z'),
    status,
    venue: { id: 'v1', name: 'Finca' },
    partnerAName: 'Ana',
    partnerBName: 'Luis',
    contactEmail: 'ana@example.com',
    contactPhone: '600 111 222',
    partnerBEmail: 'Luis@example.com',
    partnerBPhone: null,
  };
  const repo: WeddingDeliveryRepositoryPort = {
    rows: async () => [...rows.values()].map((r) => ({ ...r })),
    data: async () => new Map([[W, data]]),
    upcoming: async () => [
      { id: W, title: wedding.title, date: wedding.date, venueName: 'Finca' },
    ],
    setDueDate: async (_w, k, d) => void (row(k).dueDate = d),
    deliver: async (_w, k, by, snapshot: DeliveryFact[], at) => {
      const r = row(k);
      if (r.deliveredAt) return;
      r.snapshot ??= snapshot;
      Object.assign(r, { deliveredAt: at, deliveredBy: by });
    },
    reopen: async (_w, k) => void (row(k).deliveredAt = null),
    acknowledge: async (_w, k, by, snapshot, at) =>
      void Object.assign(row(k), {
        snapshot,
        acknowledgedAt: at,
        acknowledgedBy: by,
        changeNotifiedAt: null,
        notifiedRevision: null,
      }),
    claimChangeNotice: async (_w, k, last, n) => {
      if (row(k).changeNotifiedAt !== last) return false;
      Object.assign(row(k), {
        changeNotifiedAt: n.at,
        notifiedRevision: n.revision,
      });
      return true;
    },
    setChangeNotice: async (_w, k, n) =>
      void Object.assign(row(k), {
        changeNotifiedAt: n.at,
        notifiedRevision: n.revision,
      }),
    watched: async (k) => (row(k).snapshot ? [W] : []),
  };
  const send = jest.fn<Promise<void>, Parameters<MailerPort['send']>>(
    async () => undefined,
  );
  const record = jest.fn();
  const delivered = jest.fn();
  const acknowledged = jest.fn();
  const uc = new DeliveriesUseCases(
    repo,
    { findById: async () => wedding } as unknown as WeddingRepositoryPort,
    {
      findById: async () => ({ email: 'finca@example.com' }),
    } as unknown as WeddingVenueRepositoryPort,
    { send },
    {
      get: (k: string) =>
        k === 'MAGIC_LINK_BACKOFFICE_URL'
          ? 'https://bodas.test/acceso'
          : undefined,
    } as unknown as ConfigService,
    { record } as unknown as HistoryUseCases,
    { delivered, acknowledged } as unknown as NoticesUseCases,
  );
  const item = async (kind: DeliveryKind, actor = staff) =>
    (await uc.view(actor, W, NOW)).items.find((i) => i.kind === kind)!;
  return { uc, data, send, item, record, delivered, acknowledged };
}

describe('DeliveriesUseCases', () => {
  it('cada perfil puede lo suyo', async () => {
    const { uc } = setup();
    const can = async (a: WeddingActor) => {
      const v = await uc.view(a, W, NOW);
      return [v.canDeliver, v.canSetDeadlines, v.canAcknowledge];
    };
    expect(await can(couple)).toEqual([true, false, false]);
    expect(await can(planner)).toEqual([true, true, false]);
    expect(await can(manager)).toEqual([false, true, true]);
    expect(await can(staff)).toEqual([false, false, true]);
    await expect(uc.view(stranger, W, NOW)).rejects.toThrow();
    await expect(uc.deliver(staff, W, 'GUESTS', NOW)).rejects.toThrow();
    await expect(
      uc.acknowledge(planner, W, 'GUESTS', 'x', NOW),
    ).rejects.toThrow();
  });

  it('sin alergias se puede entregar; sin menús, no', async () => {
    const { uc, item } = setup();
    await uc.deliver(couple, W, 'ALLERGIES', NOW);
    expect((await item('ALLERGIES')).status).toBe('DELIVERED');
    await expect(uc.deliver(couple, W, 'MENUS', NOW)).rejects.toThrow(
      'Nadie tiene menú',
    );
  });

  it('entregar otra vez, o reabrir y entregar, no esconde un cambio', async () => {
    const { uc, data, item } = setup();
    await uc.deliver(couple, W, 'ALLERGIES', NOW);
    data.guests = [ana({ allergens: [{ name: 'Nueces' }] })];
    await uc.deliver(couple, W, 'ALLERGIES', NOW);
    expect((await item('ALLERGIES')).changes).toHaveLength(1);
    await uc.reopen(couple, W, 'ALLERGIES');
    await uc.deliver(couple, W, 'ALLERGIES', NOW);
    expect((await item('ALLERGIES')).status).toBe('CHANGED');
  });

  it('reabrir no esconde lo que la finca aún no ha visto, y lo puede ver', async () => {
    const { uc, data, item, send } = setup();
    await uc.deliver(couple, W, 'ALLERGIES', NOW);
    send.mockClear();
    await uc.reopen(couple, W, 'ALLERGIES');
    data.guests = [ana({ allergens: [{ name: 'Nueces' }] })];
    await uc.guestsChanged(W, NOW);
    expect(send).toHaveBeenCalledTimes(1);
    const open = await item('ALLERGIES');
    expect(open).toMatchObject({ status: 'TODO', reopened: true });
    expect(open.changes).toHaveLength(1);
    expect((await uc.overview(staff, 'VENUE', NOW))[0].items[2]).toMatchObject({
      reopened: true,
      changes: 1,
    });
    await uc.acknowledge(staff, W, 'ALLERGIES', open.revision, NOW);
    expect(await item('ALLERGIES')).toMatchObject({
      changes: [],
      acknowledgedBy: 'cocina',
    });
  });

  it('otra alergia con un aviso ya enviado se avisa al pasar una hora', async () => {
    const { uc, data, send } = setup();
    const later = (min: number) => new Date(NOW.getTime() + min * 60_000);
    await uc.deliver(couple, W, 'ALLERGIES', NOW);
    send.mockClear();
    data.guests = [ana({ allergens: [{ name: 'Apio' }] })];
    await uc.guestsChanged(W, NOW);
    data.guests = [ana({ allergens: [{ name: 'Apio' }, { name: 'Nueces' }] })];
    await uc.guestsChanged(W, later(5));
    expect(send).toHaveBeenCalledTimes(1);
    await uc.notifyPending(later(61));
    expect(send).toHaveBeenCalledTimes(2);
    await uc.notifyPending(later(130));
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('la finca solo da por visto lo que tiene delante', async () => {
    const { uc, data, item } = setup();
    await uc.deliver(couple, W, 'ALLERGIES', NOW);
    data.guests = [ana({ allergens: [{ name: 'Nueces' }] })];
    const seen = (await item('ALLERGIES')).revision;
    data.guests = [ana({ allergens: [{ name: 'Nueces' }, { name: 'Leche' }] })];
    await expect(
      uc.acknowledge(staff, W, 'ALLERGIES', seen, NOW),
    ).rejects.toThrow('Ha cambiado algo más');
    const fresh = (await item('ALLERGIES')).revision;
    await uc.acknowledge(staff, W, 'ALLERGIES', fresh, NOW);
    expect((await item('ALLERGIES')).status).toBe('DELIVERED');
  });

  it('un mismo cambio se avisa una vez, y sin datos de salud', async () => {
    const { uc, data, send, item } = setup();
    await uc.guestsChanged(W, NOW);
    await uc.deliver(couple, W, 'ALLERGIES', NOW);
    send.mockClear();
    await uc.guestsChanged(W, NOW);
    expect(send).not.toHaveBeenCalled();

    data.guests = [ana({ allergens: [{ name: 'Nueces' }] })];
    await uc.guestsChanged(W, NOW);
    await uc.guestsChanged(W, NOW);
    expect(send).toHaveBeenCalledTimes(1);
    const mail = send.mock.calls[0][0];
    expect(mail.text).toContain('https://bodas.test/bodas/w1/entregas');
    expect(JSON.stringify(mail)).not.toContain('Nueces');

    const { revision } = await item('ALLERGIES');
    await uc.acknowledge(staff, W, 'ALLERGIES', revision, NOW);
    data.guests = [ana()];
    await uc.guestsChanged(W, NOW);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('si el email falla no rompe nada y se vuelve a intentar', async () => {
    const { uc, data, send } = setup();
    await uc.deliver(couple, W, 'ALLERGIES', NOW);
    send.mockClear();
    data.guests = [ana({ dietaryNotes: 'Celíaca' })];
    send.mockRejectedValueOnce(new Error('sin correo'));
    await expect(uc.guestsChanged(W, NOW)).resolves.toBeUndefined();
    await uc.guestsChanged(W, NOW);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('al entregar avisa a la finca una vez, sin nombres ni alergias', async () => {
    const { uc, send } = setup([
      ana({ allergens: [{ name: 'Nueces' }] }),
      ana({ id: 'g2', firstName: 'Berta', rsvpStatus: 'PENDING' }),
    ]);
    await uc.deliver(couple, W, 'ALLERGIES', NOW);
    await uc.deliver(couple, W, 'ALLERGIES', NOW);
    expect(send).toHaveBeenCalledTimes(1);
    const mail = send.mock.calls[0][0];
    expect(mail.to).toBe('finca@example.com');
    expect(mail.subject).toBe('Entrega de alergias: Ana & Luis');
    expect(mail.text).toContain('Falta 1 persona por resolver.');
    expect(mail.text).toContain('https://bodas.test/bodas/w1/entregas');
    expect(JSON.stringify(mail)).not.toMatch(/Nueces|Berta/);

    await uc.reopen(couple, W, 'ALLERGIES');
    await uc.deliver(couple, W, 'ALLERGIES', NOW);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][0].subject).toContain('Actualización');
  });

  it('si no se puede avisar, la entrega vale igual', async () => {
    const { uc, send, item } = setup();
    send.mockRejectedValueOnce(new Error('sin correo'));
    await uc.deliver(couple, W, 'GUESTS', NOW);
    expect((await item('GUESTS')).status).toBe('DELIVERED');
  });

  it('la fecha límite no puede ser después de la boda', async () => {
    const { uc, item } = setup();
    await expect(
      uc.setDueDate(manager, W, 'TABLES', new Date('2027-06-27'), NOW),
    ).rejects.toThrow('antes de la boda');
    await expect(
      uc.setDueDate(manager, W, 'TABLES', new Date('2027-04-30'), NOW),
    ).rejects.toThrow('ya ha pasado');
    await uc.setDueDate(manager, W, 'TABLES', new Date('2027-05-01'), NOW);
    expect(await item('TABLES')).toMatchObject({
      dueDate: '2027-05-01',
      defaultDueDate: '2027-06-19',
      customDueDate: true,
      status: 'TODO',
    });
  });

  it('recuerda lo que vence, aparte de lo atrasado, y solo a quien entrega', async () => {
    const { uc } = setup();
    const now = new Date('2027-06-12T08:00:00Z');
    const until = new Date('2027-06-12T21:00:00Z');
    await uc.deliver(couple, W, 'GUESTS', now);
    expect(await uc.dueSoon(couple, until, now)).toMatchObject([
      { title: 'Entregar a la finca: menús y alergias', kind: 'DELIVERY' },
    ]);
    expect(await uc.dueSoon(staff, until, now)).toEqual([]);
    const late = new Date('2027-06-13T08:00:00Z');
    const week = new Date('2027-06-20T08:00:00Z');
    expect((await uc.dueSoon(couple, week, late)).map((i) => i.title)).toEqual([
      'Entregar a la finca: menús y alergias',
      'Entregar a la finca: mesas',
    ]);
  });

  it('pasada la boda no reclama nada', async () => {
    const { uc } = setup();
    const v = await uc.view(staff, W, new Date('2027-07-10T00:00:00Z'));
    expect(v.items.map((i) => i.status)).toEqual(Array(4).fill('TODO'));
  });

  it('una boda cancelada no se entrega', async () => {
    const { uc } = setup([ana()], 'CANCELLED');
    await expect(uc.deliver(couple, W, 'GUESTS', NOW)).rejects.toThrow(
      'cancelada',
    );
  });

  it('prepara el mensaje para los novios solo con lo que falta', async () => {
    const { uc } = setup();
    await uc.deliver(couple, W, 'GUESTS', NOW);
    const r = await uc.reminder(manager, W, NOW);
    expect(r.pending).toEqual(['MENUS', 'ALLERGIES', 'TABLES']);
    expect(r.text).toMatch(/^¡Hola, Ana y Luis!/);
    expect(r.text).toContain('· el plano de mesas, hasta el ');
    expect(r.text).not.toContain('la lista de invitados');
    expect(r.people[0].whatsapp).toBe('34600111222');
    const late = await uc.reminder(planner, W, new Date('2027-06-25T10:00Z'));
    expect(late.text).toContain('(era para el ');
    for (const a of [couple, staff])
      await expect(uc.reminder(a, W, NOW)).rejects.toThrow('permiso');
  });

  it('lo manda a los dos, con el texto que hayan dejado', async () => {
    const { uc, send, record } = setup();
    await uc.remind(planner, W, 'Hola, pareja.\n¿Cómo vais?');
    expect(send.mock.calls.map(([m]) => m.to)).toEqual([
      'ana@example.com',
      'luis@example.com',
    ]);
    expect(send.mock.calls[0][0].html).toContain('Hola, pareja.<br />¿Cómo');
    expect(record).toHaveBeenCalledTimes(1);
    await expect(uc.remind(planner, W, '  ')).rejects.toThrow('Escribe');
    await expect(uc.remind(couple, W, 'x')).rejects.toThrow('permiso');
  });
});
