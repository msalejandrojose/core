import type { ResolvePermissionUseCase } from '../../../iam/application/use-cases/resolve-permission.use-case';
import {
  CATERER_ACCOUNTS,
  onlyRetiredRole,
} from '../../domain/services/active-roles';
import { profilesOf } from '../../domain/services/wedding-actor';
import type { WeddingCatererRepositoryPort } from '../ports/wedding-caterer-repository.port';
import type { WeddingLegalRepositoryPort } from '../ports/wedding-legal-repository.port';
import type { WeddingRepositoryPort } from '../ports/wedding-repository.port';
import type { WeddingTeamRepositoryPort } from '../ports/wedding-team-repository.port';
import type { WeddingVenueRepositoryPort } from '../ports/wedding-venue-repository.port';
import { TeamUseCases } from './team.use-cases';
import { WeddingActorResolver } from './wedding-actor.resolver';

/** Con permisos de IAM sobre bodas y, si se pide, en una finca o un catering. */
function resolver(
  roleCodes: string[],
  over: { venue?: true; cat?: true } = {},
) {
  return new WeddingActorResolver(
    {
      levelOf: () => Promise.resolve('WRITE'),
      blockedSpecials: () => Promise.resolve(new Set()),
    } as unknown as ResolvePermissionUseCase,
    {
      membershipsOf: () =>
        Promise.resolve(over.venue ? [{ venueId: 'v1', role: 'MANAGER' }] : []),
    } as unknown as WeddingVenueRepositoryPort,
    {
      coupleWeddingIdsOf: () => Promise.resolve([]),
    } as unknown as WeddingRepositoryPort,
    {} as never,
    {
      findMember: () => Promise.resolve({ roleCodes }),
      assignedWeddingIds: () => Promise.resolve([]),
    } as unknown as WeddingTeamRepositoryPort,
    {
      membershipsOf: () =>
        Promise.resolve(over.cat ? [{ id: 's1', name: 'Sabores' }] : []),
    } as unknown as WeddingCatererRepositoryPort,
    {
      pendingFor: () => Promise.resolve([]),
    } as unknown as WeddingLegalRepositoryPort,
  );
}

const profiles = async (...a: Parameters<typeof resolver>) =>
  profilesOf(await resolver(...a).resolve('u1'));

describe('Tres roles: administrador, finca y novios', () => {
  it('el administrador entra; coordinación, finanzas y colaborador, no', async () => {
    expect(await profiles(['organizador'])).toEqual(['PLANNER']);
    expect(await profiles(['admin'])).toEqual(['PLANNER']);
    for (const code of [
      'bodas-coordinacion',
      'bodas-finanzas',
      'bodas-colaborador',
    ])
      expect(await profiles([code])).toEqual([]);
  });

  it('un rol retirado no quita el acceso que venga de otro sitio', async () => {
    expect(await profiles(['bodas-finanzas', 'admin'])).toEqual(['PLANNER']);
    expect(await profiles(['bodas-finanzas'], { venue: true })).toEqual([
      'VENUE',
    ]);
    // Un rol a medida, creado en Ajustes avanzados, no es de los retirados.
    expect(onlyRetiredRole(['a-medida'])).toBe(false);
  });

  it('el catering no entra con su cuenta', async () => {
    expect(CATERER_ACCOUNTS).toBe(false);
    const actor = await resolver(['bodas-colaborador'], { cat: true }).resolve(
      'u1',
    );
    expect(actor.catererIds).toEqual([]);
    expect(profilesOf(actor)).toEqual([]);
  });

  it('no se puede invitar ni cambiar a nadie a un rol retirado', async () => {
    const uc = new TeamUseCases(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const admin = {
      userId: 'me',
      planner: { read: true, write: true },
      venues: [],
      coupleWeddingIds: [],
    };
    await expect(
      uc.invite(admin, {
        email: 'a@t.dev',
        firstName: null,
        lastName: null,
        role: 'bodas-finanzas',
      }),
    ).rejects.toThrow('ya no se usa');
    await expect(
      uc.changeRole(admin, 'u2', 'bodas-coordinacion'),
    ).rejects.toThrow('ya no se usa');
  });
});
