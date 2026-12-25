/* eslint-disable @typescript-eslint/require-await -- dobles de prueba con jest.fn */
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  ChangeFilter,
  ChangeRow,
  WeddingHistoryRepositoryPort,
} from '../ports/wedding-history-repository.port';
import type { WeddingRepositoryPort } from '../ports/wedding-repository.port';
import { HistoryUseCases } from './history.use-cases';
import type { NoticesUseCases } from './notices.use-cases';
import type { WeddingActorResolver } from './wedding-actor.resolver';

const none = { read: false, write: false };
const couple: WeddingActor = {
  userId: 'novia',
  planner: none,
  venues: [],
  coupleWeddingIds: ['w1'],
};
const venue: WeddingActor = {
  ...couple,
  userId: 'finca',
  venues: [{ venueId: 'v1', role: 'STAFF' }],
  coupleWeddingIds: [],
};

const row = (id: string): ChangeRow => ({
  id,
  actorName: 'Pedro; el "primo"',
  role: 'GUEST',
  section: 'DIET',
  kind: 'CHANGE',
  action: 'cambió su dieta',
  before: null,
  after: '=1+1',
  createdAt: new Date('2027-05-01T10:00:00Z'),
});

function setup(rows: ChangeRow[] = []) {
  const add = jest.fn<
    Promise<void>,
    Parameters<WeddingHistoryRepositoryPort['add']>
  >(async () => undefined);
  const list = jest.fn(
    async (_f: ChangeFilter, p: { cursor: string | null; limit: number }) => {
      const from = p.cursor ? rows.findIndex((r) => r.id === p.cursor) + 1 : 0;
      return rows.slice(from, from + p.limit);
    },
  );
  const changed = jest.fn(async () => undefined);
  const uc = new HistoryUseCases(
    { add, list } as unknown as WeddingHistoryRepositoryPort,
    {
      findById: async () => ({ id: 'w1', venue: { id: 'v1' } }),
    } as unknown as WeddingRepositoryPort,
    {
      findUser: async () => ({ firstName: 'Lucía', email: 'l@x.test' }),
    } as unknown as WeddingActorResolver,
    { changed } as unknown as NoticesUseCases,
  );
  return { uc, add, list, changed };
}

describe('HistoryUseCases', () => {
  it('apunta quién y con qué perfil, y repasa lo entregado si toca', async () => {
    const { uc, add, changed } = setup();
    await uc.record({ actor: couple }, 'w1', [
      { section: 'SEATING', action: 'movió a Pedro de mesa' },
    ]);
    expect(add.mock.calls[0][1]).toEqual({
      userId: 'novia',
      name: 'Lucía',
      role: 'COUPLE',
    });
    expect(changed).toHaveBeenCalledTimes(1);
    await uc.record({ actor: couple }, 'w1', [
      { section: 'WEDDING', action: 'cambió la fecha' },
    ]);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('si no se puede guardar, el cambio sigue adelante', async () => {
    const { uc, add } = setup();
    add.mockRejectedValue(new Error('sin base de datos'));
    await expect(
      uc.record({ guest: 'Pedro' }, 'w1', [{ section: 'DIET', action: 'x' }]),
    ).resolves.toBeUndefined();
  });

  it('pagina y no deja pedir secciones que no ve', async () => {
    const { uc, list } = setup([row('a'), row('b'), row('c')]);
    const page = await uc.list(couple, 'w1', { limit: 2 });
    expect(page.items.map((r) => r.id)).toEqual(['a', 'b']);
    expect(page.nextCursor).toBe('b');
    const rest = await uc.list(couple, 'w1', { limit: 2, cursor: 'b' });
    expect(rest.nextCursor).toBeNull();
    await uc.list(venue, 'w1', { section: 'ACCESS' });
    expect(list.mock.lastCall![0].sections).toEqual([]);
  });

  it('exporta todo en CSV y lo deja apuntado', async () => {
    const { uc, add } = setup([row('a')]);
    const lines = (await uc.exportCsv(couple, 'w1')).split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('"Pedro; el ""primo"""');
    expect(lines[1]).toContain("'=1+1");
    expect(add.mock.calls[0][2][0].kind).toBe('DOWNLOAD');
  });
});
