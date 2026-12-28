/* eslint-disable @typescript-eslint/require-await -- dobles de repositorio */
import type { MagicLinkUseCase } from '../../../iam/application/use-cases/magic-link.use-case';
import { WeddingForbiddenError } from '../../domain/errors/wedding.errors';
import { teamRole } from '../../domain/services/team';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type { WeddingCatererRepositoryPort } from '../ports/wedding-caterer-repository.port';
import type { WeddingRepositoryPort } from '../ports/wedding-repository.port';
import type {
  TeamMemberRow,
  WeddingTeamRepositoryPort,
} from '../ports/wedding-team-repository.port';
import type { WeddingVenueRepositoryPort } from '../ports/wedding-venue-repository.port';
import type { WeddingActorResolver } from './wedding-actor.resolver';
import { TeamUseCases, teamRoleOf } from './team.use-cases';
import type { HistoryUseCases } from './history.use-cases';

// Aquí se prueba con todos los roles activos; los que hay hoy, en
// active-roles.spec.ts.
jest.mock('../../domain/services/active-roles', () => ({
  CATERER_ACCOUNTS: true,
  isActiveTeamRole: () => true,
  onlyRetiredRole: () => false,
}));

const admin: WeddingActor = {
  userId: 'me',
  planner: { read: true, write: true },
  venues: [],
  coupleWeddingIds: [],
};
const coordRole = teamRole('bodas-coordinacion')!;
const coord: WeddingActor = {
  userId: 'c',
  planner: {
    read: true,
    write: true,
    areas: { ...coordRole.areas },
    onlyWeddingIds: [],
  },
  venues: [],
  coupleWeddingIds: [],
};

const row = (id: string, roleCodes: string[]): TeamMemberRow => ({
  id,
  email: `${id}@t.dev`,
  firstName: null,
  lastName: null,
  isActive: true,
  lastLoginAt: null,
  createdAt: new Date(),
  hasPassword: false,
  roleCodes,
});

function setup(opts: { venueMember?: boolean; catererMember?: boolean } = {}) {
  const rows = new Map<string, TeamMemberRow>([
    ['me', row('me', ['organizador'])],
    ['ana', row('ana', ['bodas-colaborador'])],
    ['root', row('root', ['admin'])],
  ]);
  const team = {
    listMembers: jest.fn(async () => [...rows.values()]),
    findMember: jest.fn(async (id: string) => rows.get(id) ?? null),
    weddingsOf: jest.fn(async () => new Map()),
    setTeamRole: jest.fn(async (id: string, code: string) => {
      rows.set(id, row(id, [code]));
    }),
    removeFromTeam: jest.fn(async () => undefined),
    addToWedding: jest.fn(async () => undefined),
    removeFromWedding: jest.fn(async () => undefined),
  };
  const actors = {
    findOrCreateUser: jest.fn(async (i: { email: string }) => ({
      id: 'new',
      email: i.email,
      isActive: true,
    })),
    findUser: jest.fn(async (id: string) => ({ id, email: `${id}@t.dev` })),
  };
  const venues = {
    membershipsOf: jest.fn(async () =>
      opts.venueMember ? [{ venueId: 'v1', role: 'STAFF' }] : [],
    ),
  };
  const caterers = {
    membershipsOf: jest.fn(async () =>
      opts.catererMember ? [{ id: 's1', name: 'Catering' }] : [],
    ),
  };
  const magicLink = { send: jest.fn(async () => 'https://x') };
  const uc = new TeamUseCases(
    team as unknown as WeddingTeamRepositoryPort,
    {} as WeddingRepositoryPort,
    venues as unknown as WeddingVenueRepositoryPort,
    actors as unknown as WeddingActorResolver,
    magicLink as unknown as MagicLinkUseCase,
    { record: jest.fn() } as unknown as HistoryUseCases,
    caterers as unknown as WeddingCatererRepositoryPort,
  );
  return { uc, team, magicLink, actors };
}

describe('TeamUseCases', () => {
  it('solo quien tiene el área de equipo lo ve', async () => {
    const { uc } = setup();
    await expect(uc.list(coord)).rejects.toBeInstanceOf(WeddingForbiddenError);
    const view = await uc.list(admin);
    expect(view.roles).toHaveLength(4);
    expect(view.members.find((m) => m.id === 'root')).toMatchObject({
      role: 'admin',
      editable: false,
    });
    expect(view.members.find((m) => m.id === 'me')?.editable).toBe(false);
    expect(view.members.find((m) => m.id === 'ana')).toMatchObject({
      editable: true,
      pending: true,
    });
  });

  it('invitar asigna el rol y manda el enlace', async () => {
    const { uc, team, magicLink } = setup();
    const m = await uc.invite(admin, {
      email: 'nuevo@t.dev',
      firstName: 'Nuevo',
      lastName: null,
      role: 'bodas-finanzas',
    });
    expect(team.setTeamRole).toHaveBeenCalledWith(
      'new',
      'bodas-finanzas',
      expect.arrayContaining(['organizador', 'bodas-colaborador']),
      'me',
    );
    expect(magicLink.send).toHaveBeenCalled();
    expect(m.role).toBe('bodas-finanzas');
  });

  it('no invita a quien ya entra como finca', async () => {
    const { uc } = setup({ venueMember: true });
    await expect(
      uc.invite(admin, {
        email: 'finca@t.dev',
        firstName: null,
        lastName: null,
        role: 'bodas-coordinacion',
      }),
    ).rejects.toThrow(/finca/);
  });

  it('no invita a quien ya entra como catering', async () => {
    const { uc, team } = setup({ catererMember: true });
    await expect(
      uc.invite(admin, {
        email: 'ana@catering.es',
        firstName: null,
        lastName: null,
        role: 'bodas-coordinacion',
      }),
    ).rejects.toThrow('catering');
    expect(team.setTeamRole).not.toHaveBeenCalled();
  });

  it('nadie cambia su propio acceso ni el del admin de la plataforma', async () => {
    const { uc } = setup();
    await expect(uc.changeRole(admin, 'me', 'bodas-finanzas')).rejects.toThrow(
      /propio/,
    );
    await expect(uc.remove(admin, 'root')).rejects.toThrow(/plataforma/);
    await expect(uc.changeRole(admin, 'ana', 'no-existe')).rejects.toThrow(
      /rol/,
    );
  });

  it('invitar no sirve para saltarse esas reglas', async () => {
    for (const id of ['me', 'root']) {
      const { uc, team, actors } = setup();
      actors.findOrCreateUser.mockResolvedValue({
        id,
        email: `${id}@t.dev`,
        isActive: true,
      });
      await expect(
        uc.invite(admin, {
          email: `${id}@t.dev`,
          firstName: null,
          lastName: null,
          role: 'bodas-colaborador',
        }),
      ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
      expect(team.setTeamRole).not.toHaveBeenCalled();
    }
  });

  it('el rol que se muestra es el de bodas, o el de plataforma si no tiene', () => {
    expect(teamRoleOf({ roleCodes: ['admin', 'bodas-finanzas'] })).toBe(
      'bodas-finanzas',
    );
    expect(teamRoleOf({ roleCodes: ['admin'] })).toBe('admin');
  });
});
