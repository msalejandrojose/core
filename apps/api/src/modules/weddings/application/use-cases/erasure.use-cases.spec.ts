import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  PersonRecord,
  WeddingErasureRepositoryPort,
} from '../ports/wedding-erasure-repository.port';
import { ErasureUseCases } from './erasure.use-cases';

const admin: WeddingActor = {
  userId: 'admin',
  planner: { read: true, write: true },
  venues: [],
  coupleWeddingIds: [],
};
const couple: WeddingActor = {
  ...admin,
  userId: 'novia',
  planner: { read: false, write: false },
  coupleWeddingIds: ['w1'],
};
const at = new Date('2027-01-01');
const account = { id: 'u1', name: 'Ana', createdAt: at, block: null };
const nothing: PersonRecord = {
  leads: [],
  visits: 0,
  offers: 0,
  account: null,
};

function setup(person: Partial<PersonRecord> = {}, weddings = 0) {
  const repo = {
    findPerson: jest.fn(() => Promise.resolve({ ...nothing, ...person })),
    erasePerson: jest.fn(() => Promise.resolve()),
    eraseAccount: jest.fn(() => Promise.resolve(true)),
    venues: jest.fn(() =>
      Promise.resolve([
        { id: 'v1', name: 'Finca', isActive: true, weddings, members: 1 },
      ]),
    ),
    eraseVenue: jest.fn(() => Promise.resolve(true)),
  };
  return {
    repo,
    uc: new ErasureUseCases(repo satisfies WeddingErasureRepositoryPort),
  };
}

describe('ErasureUseCases', () => {
  it('solo el administrador busca y borra', async () => {
    const { uc, repo } = setup({ account });
    for (const p of [
      uc.findPerson(couple, 'a@b.es'),
      uc.erasePerson(couple, 'a@b.es'),
      uc.venues(couple),
      uc.eraseVenue(couple, 'v1'),
    ])
      await expect(p).rejects.toMatchObject({ code: 'WEDDING_FORBIDDEN' });
    expect(repo.eraseAccount).not.toHaveBeenCalled();
    expect(repo.eraseVenue).not.toHaveBeenCalled();
  });

  it('borra los contactos y la cuenta de un email, se escriba como se escriba', async () => {
    const { uc, repo } = setup({
      leads: [{ id: 'l1', name: null, createdAt: at }],
      account,
    });
    await uc.erasePerson(admin, ' Ana@Example.com ');
    expect(repo.erasePerson).toHaveBeenCalledWith('ana@example.com', ['l1']);
    expect(repo.eraseAccount).toHaveBeenCalledWith('u1');
  });

  it('la cuenta con boda no se toca, pero sí sus contactos', async () => {
    const block = { reason: 'COUPLE' as const, name: 'Ana y Leo' };
    const { uc, repo } = setup({
      leads: [{ id: 'l1', name: null, createdAt: at }],
      account: { ...account, block },
    });
    await uc.erasePerson(admin, 'ana@example.com');
    expect(repo.erasePerson).toHaveBeenCalled();
    expect(repo.eraseAccount).not.toHaveBeenCalled();
    await expect(
      setup({ account: { ...account, block } }).uc.erasePerson(admin, 'a@b.es'),
    ).rejects.toThrow(/Ana y Leo/);
  });

  it('nadie borra su propia cuenta', async () => {
    const { uc, repo } = setup({ account: { ...account, id: 'admin' } });
    await expect(uc.erasePerson(admin, 'a@b.es')).rejects.toThrow(/tu propia/);
    expect(repo.eraseAccount).not.toHaveBeenCalled();
  });

  it('una finca con bodas con datos no se borra', async () => {
    const busy = setup({}, 2);
    await expect(busy.uc.eraseVenue(admin, 'v1')).rejects.toThrow(/bodas/);
    expect(busy.repo.eraseVenue).not.toHaveBeenCalled();
    const free = setup();
    await free.uc.eraseVenue(admin, 'v1');
    expect(free.repo.eraseVenue).toHaveBeenCalledWith('v1');
  });
});
