/* eslint-disable @typescript-eslint/require-await -- dobles de prueba */
import type { VenueFacts } from '../../domain/services/onboarding';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  OnboardingKey,
  OnboardingRow,
  WeddingOnboardingRepositoryPort,
} from '../ports/wedding-onboarding-repository.port';
import type { WeddingRepositoryPort } from '../ports/wedding-repository.port';
import { OnboardingUseCases } from './onboarding.use-cases';
import type { WeddingActorResolver } from './wedding-actor.resolver';

const NOW = new Date('2027-01-10T10:00:00.000Z');
const later = (days: number) => new Date(NOW.getTime() + days * 86_400_000);
const EMPTY: VenueFacts = {
  hasContact: false,
  spaces: 0,
  markedDates: 0,
  menus: 0,
  members: 1,
};
const READY: VenueFacts = {
  hasContact: true,
  spaces: 1,
  markedDates: 1,
  menus: 1,
  members: 2,
};

const manager = (id: string, ...venueIds: string[]): WeddingActor => ({
  userId: id,
  planner: { read: false, write: false },
  venues: venueIds.map((venueId) => ({ venueId, role: 'MANAGER' as const })),
  coupleWeddingIds: [],
});

function setup(facts: Record<string, VenueFacts>) {
  const rows = new Map<string, OnboardingRow>();
  const k = (x: OnboardingKey) => `${x.view}/${x.scopeId}/${x.userId}`;
  const repo: Partial<WeddingOnboardingRepositoryPort> = {
    find: async (key) => rows.get(k(key)) ?? null,
    skippedIn: async (view, scopeId) =>
      [...rows]
        .filter(([key]) => key.startsWith(`${view}/${scopeId}/`))
        .flatMap(([, r]) => r.skipped),
    save: async (key, data) => {
      const row = {
        seen: [],
        skipped: [],
        startedAt: NOW,
        hiddenAt: null,
        closedAt: null,
        ...rows.get(k(key)),
        ...data,
      };
      rows.set(k(key), row);
      return row;
    },
    venueFacts: async (id) => facts[id],
  };
  const uc = new OnboardingUseCases(
    repo as WeddingOnboardingRepositoryPort,
    {} as WeddingRepositoryPort,
    {} as WeddingActorResolver,
  );
  return { uc, rows, facts };
}

describe('OnboardingUseCases', () => {
  it('quien llega a una finca ya montada no ve los pasos', async () => {
    const { uc, rows } = setup({ v1: READY });
    expect(await uc.guide(manager('u', 'v1'), 'VENUE', NOW)).toBeNull();
    expect(rows.size).toBe(0);
  });

  it('el equipo de sala no los ve: no puede cambiar la ficha', async () => {
    const { uc } = setup({ v1: EMPTY });
    const staff = manager('u', 'v1');
    staff.venues[0].role = 'STAFF';
    expect(await uc.guide(staff, 'VENUE', NOW)).toBeNull();
  });

  it('a los tres días pasan a una tira', async () => {
    const { uc } = setup({ v1: EMPTY });
    const a = manager('u', 'v1');
    expect((await uc.guide(a, 'VENUE', NOW))?.compact).toBe(false);
    expect((await uc.guide(a, 'VENUE', later(2)))?.compact).toBe(false);
    expect((await uc.guide(a, 'VENUE', later(3)))?.compact).toBe(true);
  });

  it('al terminar salen una última vez y, al cerrarlos, nunca más', async () => {
    const { uc, facts } = setup({ v1: EMPTY });
    const a = manager('u', 'v1');
    await uc.guide(a, 'VENUE', NOW);
    facts.v1 = READY;
    expect((await uc.guide(a, 'VENUE', NOW))?.finished).toBe(true);
    const input = { view: 'VENUE' as const, scopeId: 'v1' };
    expect(await uc.change(a, { ...input, closed: true }, NOW)).toBeNull();
    facts.v1 = EMPTY;
    expect(await uc.guide(a, 'VENUE', NOW)).toBeNull();
  });

  it('ocultos siguen contando, y si los termina así ya no vuelven', async () => {
    const { uc, facts } = setup({ v1: EMPTY });
    const a = manager('u', 'v1');
    const g = await uc.change(
      a,
      { view: 'VENUE', scopeId: 'v1', hidden: true },
      NOW,
    );
    expect(g).toMatchObject({ hidden: true, done: 0, total: 5 });
    facts.v1 = READY;
    expect(await uc.guide(a, 'VENUE', NOW)).toBeNull();
  });

  it('lo que salta una persona vale para el resto de su finca', async () => {
    const { uc } = setup({ v1: EMPTY });
    await uc.change(
      manager('u', 'v1'),
      { view: 'VENUE', scopeId: 'v1', skip: 'carta' },
      NOW,
    );
    expect((await uc.guide(manager('z', 'v1'), 'VENUE', NOW))?.done).toBe(1);
  });

  it('con dos fincas, primero la que tiene algo pendiente', async () => {
    const { uc } = setup({ v1: READY, v2: EMPTY });
    const g = await uc.guide(manager('u', 'v1', 'v2'), 'VENUE', NOW);
    expect(g?.scopeId).toBe('v2');
  });

  it('no deja tocar los de otra finca ni marcar a mano lo que se marca solo', async () => {
    const { uc } = setup({ v1: EMPTY, v2: EMPTY });
    const a = manager('u', 'v1');
    await expect(
      uc.change(a, { view: 'VENUE', scopeId: 'v2', hidden: true }),
    ).rejects.toMatchObject({ code: 'WEDDING_FORBIDDEN' });
    await expect(
      uc.change(a, { view: 'VENUE', scopeId: 'v1', seen: 'espacios' }),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
    await expect(
      uc.change(a, { view: 'VENUE', scopeId: 'v1', skip: 'ficha' }),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
  });
});
