import type { AgendaHour } from '../../domain/services/appointments';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import { AppointmentsUseCases } from './appointments.use-cases';

// Aquí se prueba con todos los roles activos; los que hay hoy, en
// active-roles.spec.ts.
jest.mock('../../domain/services/active-roles', () => ({
  CATERER_ACCOUNTS: true,
  isActiveTeamRole: () => true,
  onlyRetiredRole: () => false,
}));

type Deps = ConstructorParameters<typeof AppointmentsUseCases>;

// Viernes 1 de enero de 2027, 10:00 en España.
const NOW = new Date('2027-01-01T09:00:00Z');
const actor = (over: Partial<WeddingActor>): WeddingActor => ({
  userId: 'u1',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: [],
  catererIds: [],
  ...over,
});
const couple = actor({ coupleWeddingIds: ['w1'] });
const venue = actor({ venues: [{ venueId: 'v1', role: 'MANAGER' }] });
const caterer = actor({ catererIds: ['s1'] });

/** Atiende los sábados de 11 a 13, una hora cada cita. */
const SATURDAYS: AgendaHour[] = [
  { weekday: 6, startMinute: 660, endMinute: 780, slotMinutes: 60 },
];

function setup(
  wedding: Record<string, unknown> = {},
  hours: AgendaHour[] = SATURDAYS,
) {
  const w = {
    id: 'w1',
    title: 'Lucía & Marcos',
    status: 'BOOKED',
    date: new Date('2027-01-16'),
    venue: { id: 'v1', name: 'El Olivar', city: null },
    caterer: null,
    ...wedding,
  };
  const repo = {
    hours: jest.fn(() => Promise.resolve(hours)),
    taken: jest.fn(() => Promise.resolve([])),
    busyDays: jest.fn(() => Promise.resolve([])),
    create: jest.fn<Promise<string>, [{ status: string }]>(() =>
      Promise.resolve('a1'),
    ),
    find: jest.fn(() => {
      const d = repo.create.mock.calls[0][0] as unknown as Record<
        string,
        unknown
      >;
      return Promise.resolve({
        ...d,
        id: 'a1',
        venue: { id: 'v1', name: 'El Olivar' },
        supplier: null,
        wedding: { id: 'w1', title: w.title, venueId: 'v1', catererId: null },
      });
    }),
  };
  const uc = new AppointmentsUseCases(
    repo as unknown as Deps[0],
    { findById: () => Promise.resolve(w) } as unknown as Deps[1],
    {} as Deps[2],
    {} as Deps[3],
    { record: jest.fn() } as unknown as Deps[4],
    { appointment: jest.fn() } as unknown as Deps[5],
    {} as Deps[6],
    {} as Deps[7],
  );
  return { uc, repo };
}

const ask = (startsAt: string) => ({
  kind: 'TASTING' as const,
  weddingId: 'w1',
  startsAt: new Date(startsAt),
  people: 2,
});

describe('AppointmentsUseCases.options', () => {
  it('ofrece los huecos libres solo hasta la víspera de la boda', async () => {
    const out = await setup().uc.options(couple, 'w1', NOW);
    expect(out.map((o) => o.kind)).toEqual(['TASTING', 'VISIT']);
    // Con 24 h de margen y sin el sábado 16, que es la boda.
    expect(out[0].slots.map((s) => s.startsAt.toISOString())).toEqual([
      '2027-01-02T10:00:00.000Z',
      '2027-01-02T11:00:00.000Z',
      '2027-01-09T10:00:00.000Z',
      '2027-01-09T11:00:00.000Z',
    ]);
  });

  it('dice por qué no hay huecos', async () => {
    const noHours = await setup({}, []).uc.options(couple, 'w1', NOW);
    expect(noHours[0].problem).toContain('El Olivar no tiene horas libres');
    const noVenue = await setup({ venue: null }).uc.options(couple, 'w1', NOW);
    expect(noVenue[1].problem).toBe('La boda todavía no tiene finca.');
    const over = await setup({ status: 'CELEBRATED' }).uc.options(
      couple,
      'w1',
      NOW,
    );
    expect(over[0].problem).toBe('La boda ya se ha celebrado.');
  });

  it('el catering solo ve las pruebas de menú y la finca, sus visitas', async () => {
    const { uc } = setup({ caterer: { id: 's1', name: 'Sabores' } });
    const kinds = async (a: WeddingActor) =>
      (await uc.options(a, 'w1', NOW)).map((o) => o.kind);
    expect(await kinds(caterer)).toEqual(['TASTING']);
    expect(await kinds(venue)).toEqual(['VISIT']);
  });

  it('a quien no es de la boda no le cuenta nada', async () => {
    for (const w of [{}, { venue: null }, { status: 'CANCELLED' }])
      await expect(
        setup(w).uc.options(actor({}), 'w1', NOW),
      ).rejects.toMatchObject({ code: 'WEDDING_NOT_FOUND' });
  });
});

describe('AppointmentsUseCases.request', () => {
  it('la pareja la pide y la finca la deja confirmada', async () => {
    const a = setup();
    await a.uc.request(couple, ask('2027-01-09T10:00:00Z'), NOW);
    expect(a.repo.create.mock.calls[0][0].status).toBe('REQUESTED');
    const b = setup();
    await b.uc.request(venue, ask('2027-01-09T10:00:00Z'), NOW);
    expect(b.repo.create.mock.calls[0][0].status).toBe('CONFIRMED');
  });

  it('no deja pedirla el día de la boda ni fuera de los huecos', async () => {
    const { uc, repo } = setup();
    await expect(
      uc.request(couple, ask('2027-01-16T10:00:00Z'), NOW),
    ).rejects.toThrow('antes del día de la boda');
    await expect(
      uc.request(couple, ask('2027-01-09T15:00:00Z'), NOW),
    ).rejects.toThrow('ya no está libre');
    expect(repo.create).not.toHaveBeenCalled();
  });
});
