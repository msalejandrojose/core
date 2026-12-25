/* eslint-disable @typescript-eslint/require-await, @typescript-eslint/unbound-method -- dobles de prueba con jest.fn */
import type { FileViewTokenService } from '../../../storage/infrastructure/http/file-view-token.service';
import {
  canEditOperations,
  canSeeOperations,
  canSeeThread,
  dayStatus,
  normalizeNewThread,
  roleInThread,
} from '../../domain/services/operations';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  Staff,
  ThreadRow,
  WeddingOpsRepositoryPort,
} from '../ports/wedding-ops-repository.port';
import type {
  WeddingDetail,
  WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import type { WeddingVenueRepositoryPort } from '../ports/wedding-venue-repository.port';
import { MessagesUseCases } from './messages.use-cases';
import { OperationsUseCases } from './operations.use-cases';
import type { NoticesUseCases } from './notices.use-cases';

const W = { id: 'w1', venueId: 'v1' };
const NOW = new Date('2026-06-01T10:00:00Z');
const planner: WeddingActor = {
  userId: 'admin',
  planner: { read: true, write: true },
  venues: [],
  coupleWeddingIds: [],
};
const couple: WeddingActor = {
  userId: 'novia',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: ['w1'],
};
const manager: WeddingActor = {
  userId: 'gerente',
  planner: { read: false, write: false },
  venues: [{ venueId: 'v1', role: 'MANAGER' }],
  coupleWeddingIds: [],
};
const staffActor: WeddingActor = {
  ...manager,
  userId: 'camarero',
  venues: [{ venueId: 'v1', role: 'STAFF' }],
};
const other: WeddingActor = {
  ...manager,
  userId: 'otra',
  venues: [{ venueId: 'v2', role: 'MANAGER' }],
};

describe('reglas de operativa y mensajes', () => {
  it('estado de un día', () => {
    const inquiry = { id: 'a', title: 'A', status: 'INQUIRY' };
    const booked = { id: 'b', title: 'B', status: 'BOOKED' };
    expect(dayStatus([], null, NOW)).toBeNull();
    expect(dayStatus([inquiry], null, NOW)).toBe('HOLD');
    expect(dayStatus([inquiry, booked], null, NOW)).toBe('BOOKED');
    const block = {
      status: 'BLOCKED' as const,
      holdUntil: null,
      weddingId: null,
    };
    expect(dayStatus([inquiry], block, NOW)).toBe('BLOCKED');
    const expired = {
      status: 'HOLD' as const,
      holdUntil: new Date('2026-05-01'),
      weddingId: null,
    };
    expect(dayStatus([], expired, NOW)).toBeNull();
    expect(dayStatus([], { ...expired, holdUntil: null }, NOW)).toBe('HOLD');
  });

  it('personal y espacios: los ve la finca; los edita gerente u organizador', () => {
    expect(canSeeOperations(staffActor, W)).toBe(true);
    expect(canSeeOperations(couple, W)).toBe(false);
    expect(canSeeOperations(other, W)).toBe(false);
    expect(canEditOperations(manager, W)).toBe(true);
    expect(canEditOperations(staffActor, W)).toBe(false);
    expect(canEditOperations(planner, W)).toBe(true);
    expect(canEditOperations(planner, { id: 'w', venueId: null })).toBe(false);
  });

  it('cada parte ve los hilos en los que está', () => {
    const t = {
      weddingId: 'w1',
      venueId: 'v1',
      includesVenue: false,
      includesCouple: true,
    };
    expect(canSeeThread(planner, t)).toBe(true);
    expect(canSeeThread(couple, t)).toBe(true);
    expect(canSeeThread(staffActor, t)).toBe(false);
    expect(roleInThread(staffActor, { ...t, includesVenue: true })).toBe(
      'VENUE',
    );
    expect(canSeeThread(couple, { ...t, includesCouple: false })).toBe(false);
  });

  it('al abrir un hilo se ajustan las partes según quién lo abre', () => {
    const r1 = normalizeNewThread(manager, {
      wedding: W,
      venueId: null,
      includesVenue: false,
      includesCouple: true,
    });
    expect(r1).toEqual({
      ok: true,
      thread: {
        weddingId: 'w1',
        venueId: 'v1',
        includesVenue: true,
        includesCouple: false,
      },
    });
    const r2 = normalizeNewThread(couple, {
      wedding: W,
      venueId: null,
      includesVenue: true,
      includesCouple: false,
    });
    expect(r2.ok && r2.thread.includesCouple && !r2.thread.includesVenue).toBe(
      true,
    );
    expect(
      normalizeNewThread(other, {
        wedding: W,
        venueId: null,
        includesVenue: true,
        includesCouple: false,
      }).ok,
    ).toBe(false);
    expect(
      normalizeNewThread(planner, {
        wedding: null,
        venueId: 'v1',
        includesVenue: true,
        includesCouple: true,
      }).ok,
    ).toBe(false);
  });
});

function opsRepo(): jest.Mocked<WeddingOpsRepositoryPort> {
  return {
    weddingsBetween: jest.fn(async () => []),
    manualDaysBetween: jest.fn(async () => []),
    findManualDay: jest.fn(async () => null),
    saveManualDay: jest.fn(),
    clearManualDay: jest.fn(),
    listStaff: jest.fn(async () => []),
    findStaff: jest.fn(async () => null),
    createStaff: jest.fn(async () => 's1'),
    updateStaff: jest.fn(),
    deleteStaff: jest.fn(),
    assignments: jest.fn(async () => []),
    replaceAssignments: jest.fn(),
    shiftsOn: jest.fn(async () => []),
    spaceBookings: jest.fn(async () => []),
    replaceSpaceBookings: jest.fn(),
    spaceClashes: jest.fn(async () => []),
    listThreads: jest.fn(async () => []),
    findThread: jest.fn(async () => null),
    createThread: jest.fn(async () => 't1'),
    messages: jest.fn(async () => []),
    addMessage: jest.fn(async () => 'm1'),
    markRead: jest.fn(),
    unreadThreads: jest.fn(async () => 0),
    fileExists: jest.fn(async () => true),
  };
}

const wedding = {
  id: 'w1',
  title: 'Lucía & Marcos',
  date: new Date('2026-12-12T00:00:00Z'),
  venue: { id: 'v1', name: 'Finca El Olivar', city: null },
} as unknown as WeddingDetail;

function setup() {
  const ops = opsRepo();
  const weddings = {
    findById: jest.fn(async (id: string) => (id === 'w1' ? wedding : null)),
  } as unknown as jest.Mocked<WeddingRepositoryPort>;
  const venues = {
    findById: jest.fn(async (id: string) => (id === 'v1' ? { id } : null)),
    listSpaces: jest.fn(async () => [
      { id: 'jardin', name: 'Jardín de los olivos' },
      { id: 'salon', name: 'Salón principal' },
    ]),
  } as unknown as jest.Mocked<WeddingVenueRepositoryPort>;
  return {
    ops,
    uc: new OperationsUseCases(ops, weddings, venues),
    msg: new MessagesUseCases(
      ops,
      weddings,
      { issue: () => 'tok' } as unknown as FileViewTokenService,
      {
        message: jest.fn(),
        threadRead: jest.fn(),
      } as unknown as NoticesUseCases,
    ),
  };
}

const staffRow = (id: string): Staff => ({
  id,
  venueId: 'v1',
  userId: null,
  name: 'Laura Méndez',
  position: 'Coordinación',
  phone: null,
  email: null,
  isActive: true,
  upcomingAssignments: 0,
});

describe('OperationsUseCases', () => {
  it('el calendario solo devuelve días no libres', async () => {
    const { ops, uc } = setup();
    ops.weddingsBetween.mockResolvedValue([
      {
        id: 'w1',
        title: 'Lucía & Marcos',
        status: 'BOOKED',
        date: new Date('2026-12-12T00:00:00Z'),
      },
    ]);
    ops.manualDaysBetween.mockResolvedValue([
      {
        id: 'm1',
        date: new Date('2026-12-19T00:00:00Z'),
        status: 'HOLD',
        holdUntil: new Date('2026-05-01'),
        weddingId: null,
        notes: null,
      },
    ]);
    const cal = await uc.calendar(
      manager,
      'v1',
      { from: '2026-12-01', to: '2026-12-31' },
      NOW,
    );
    expect(cal.canEdit).toBe(true);
    expect(cal.days.map((d) => [d.date, d.status])).toEqual([
      ['2026-12-12', 'BOOKED'],
    ]);
  });

  it('no deja bloquear un día con boda confirmada ni tocar una pre-reserva de boda', async () => {
    const { ops, uc } = setup();
    ops.weddingsBetween.mockResolvedValue([
      { id: 'w1', title: 'A', status: 'BOOKED', date: new Date('2026-12-12') },
    ]);
    await expect(
      uc.setDay(manager, 'v1', '2026-12-12', { status: 'BLOCKED' }, NOW),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
    ops.findManualDay.mockResolvedValue({
      id: 'm',
      date: new Date('2026-12-13'),
      status: 'HOLD',
      holdUntil: null,
      weddingId: 'w9',
      notes: null,
    });
    await expect(
      uc.setDay(manager, 'v1', '2026-12-13', { status: 'AVAILABLE' }, NOW),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
    await expect(
      uc.setDay(staffActor, 'v1', '2026-12-14', { status: 'BLOCKED' }, NOW),
    ).rejects.toMatchObject({ code: 'WEDDING_FORBIDDEN' });
  });

  it('pre-reserva con caducidad', async () => {
    const { ops, uc } = setup();
    await uc.setDay(
      manager,
      'v1',
      '2026-12-20',
      { status: 'HOLD', holdUntil: '2026-07-01', notes: ' Visita ' },
      NOW,
    );
    expect(ops.saveManualDay).toHaveBeenCalledWith(
      'v1',
      new Date('2026-12-20T00:00:00Z'),
      {
        status: 'HOLD',
        holdUntil: new Date('2026-07-01T00:00:00Z'),
        notes: 'Visita',
      },
    );
    await expect(
      uc.setDay(manager, 'v1', '2026-02-30', { status: 'BLOCKED' }, NOW),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
  });

  it('el personal asignado tiene que ser de la finca y sin repetir', async () => {
    const { ops, uc } = setup();
    ops.listStaff.mockResolvedValue([staffRow('s1'), staffRow('s2')]);
    await expect(
      uc.setWeddingStaff(manager, 'w1', [{ staffId: 'zz' }]),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
    await expect(
      uc.setWeddingStaff(manager, 'w1', [{ staffId: 's1' }, { staffId: 's1' }]),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
    await uc.setWeddingStaff(manager, 'w1', [
      {
        staffId: 's1',
        role: ' Maître ',
        startsAt: '2026-12-12T10:00:00Z',
        endsAt: '2026-12-12T23:30:00Z',
      },
    ]);
    expect(ops.replaceAssignments).toHaveBeenCalledWith('w1', [
      {
        staffId: 's1',
        role: 'Maître',
        startsAt: new Date('2026-12-12T10:00:00Z'),
        endsAt: new Date('2026-12-12T23:30:00Z'),
      },
    ]);
    expect(ops.shiftsOn).toHaveBeenCalled();
    await expect(
      uc.setWeddingStaff(staffActor, 'w1', []),
    ).rejects.toMatchObject({ code: 'WEDDING_FORBIDDEN' });
    await expect(uc.weddingStaff(couple, 'w1')).rejects.toMatchObject({
      code: 'WEDDING_NOT_FOUND',
    });
  });

  it('espacios: sin solapes dentro de la boda ni con otras bodas', async () => {
    const { ops, uc } = setup();
    const b = (spaceId: string, from: string, to: string) => ({
      spaceId,
      purpose: 'Banquete',
      startsAt: `2026-12-12T${from}:00Z`,
      endsAt: `2026-12-12T${to}:00Z`,
    });
    await expect(
      uc.setWeddingSpaces(manager, 'w1', [
        b('salon', '15:00', '18:00'),
        b('salon', '17:00', '19:00'),
      ]),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
    await expect(
      uc.setWeddingSpaces(manager, 'w1', [b('otro', '15:00', '18:00')]),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
    await expect(
      uc.setWeddingSpaces(manager, 'w1', [b('salon', '18:00', '15:00')]),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
    ops.spaceClashes.mockResolvedValueOnce([
      {
        spaceId: 'salon',
        startsAt: new Date(),
        endsAt: new Date(),
        weddingTitle: 'Otra boda',
      },
    ]);
    await expect(
      uc.setWeddingSpaces(manager, 'w1', [b('salon', '15:00', '18:00')]),
    ).rejects.toThrow(/Otra boda/);
    await uc.setWeddingSpaces(manager, 'w1', [
      b('jardin', '12:30', '14:00'),
      b('salon', '15:00', '18:00'),
    ]);
    expect(ops.replaceSpaceBookings).toHaveBeenCalled();
  });

  it('personal: editar solo desde la finca que lo tiene', async () => {
    const { ops, uc } = setup();
    ops.findStaff.mockResolvedValue(staffRow('s1'));
    await expect(
      uc.updateStaff(other, 's1', { name: 'X' }),
    ).rejects.toMatchObject({ code: 'WEDDING_STAFF_NOT_FOUND' });
    await expect(
      uc.updateStaff(staffActor, 's1', { name: 'X' }),
    ).rejects.toMatchObject({ code: 'WEDDING_FORBIDDEN' });
    await uc.updateStaff(manager, 's1', { email: ' LAURA@x.es ' });
    expect(ops.updateStaff).toHaveBeenCalledWith('s1', { email: 'laura@x.es' });
  });
});

const threadRow = (patch: Partial<ThreadRow> = {}): ThreadRow => ({
  id: 't1',
  weddingId: 'w1',
  venueId: 'v1',
  wedding: { id: 'w1', title: 'Lucía & Marcos', date: null },
  venue: null,
  caterer: null,
  catererId: null,
  subject: null,
  includesVenue: true,
  includesCouple: false,
  lastMessageAt: null,
  createdAt: NOW,
  lastMessage: null,
  unread: 2,
  ...patch,
});

describe('MessagesUseCases', () => {
  it('la finca abre un hilo con el organizador sobre su boda', async () => {
    const { ops, msg } = setup();
    ops.findThread.mockResolvedValue(threadRow());
    const view = await msg.create(manager, {
      weddingId: 'w1',
      includesCouple: true,
      body: '  ¿A qué hora llega el autobús?  ',
    });
    expect(ops.createThread).toHaveBeenCalledWith({
      weddingId: 'w1',
      venueId: 'v1',
      includesVenue: true,
      includesCouple: false,
      subject: null,
    });
    expect(ops.addMessage).toHaveBeenCalledWith('t1', {
      authorId: 'gerente',
      authorRole: 'VENUE',
      body: '¿A qué hora llega el autobús?',
      fileId: null,
    });
    expect(view.myRole).toBe('VENUE');
    expect(view.thread.unread).toBe(0);
    expect(ops.markRead).toHaveBeenCalled();
  });

  it('no deja leer ni escribir en hilos ajenos', async () => {
    const { ops, msg } = setup();
    ops.findThread.mockResolvedValue(threadRow());
    await expect(msg.open(couple, 't1')).rejects.toMatchObject({
      code: 'WEDDING_THREAD_NOT_FOUND',
    });
    await expect(msg.post(other, 't1', { body: 'hola' })).rejects.toMatchObject(
      { code: 'WEDDING_THREAD_NOT_FOUND' },
    );
    await expect(
      msg.post(manager, 't1', { body: '   ' }),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
  });

  it('los novios solo ven sus hilos', async () => {
    const { ops, msg } = setup();
    await msg.list(couple, {});
    expect(ops.listThreads).toHaveBeenCalledWith('novia', {
      scope: {
        all: false,
        catererIds: [],
        venueIds: [],
        coupleWeddingIds: ['w1'],
        plannerWeddingIds: [],
      },
      weddingId: undefined,
      venueId: undefined,
    });
  });
});
