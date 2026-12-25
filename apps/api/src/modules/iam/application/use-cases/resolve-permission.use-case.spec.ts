import { ApiSection } from '../../domain/entities/api-section.entity';
import { Role } from '../../domain/entities/role.entity';
import { type PermissionLevel } from '../../domain/entities/permission-level';
import type { ApiSectionRepositoryPort } from '../ports/api-section-repository.port';
import type {
  PermissionRepositoryPort,
  RolePermissionEntry,
  UserPermissionEntry,
} from '../ports/permission-repository.port';
import type { RoleRepositoryPort } from '../ports/role-repository.port';
import { ResolvePermissionUseCase } from './resolve-permission.use-case';

// Helpers
function makeSection(
  id: string,
  code: string,
  parentId: string | null = null,
): ApiSection {
  return new ApiSection(id, code, code, null, parentId, new Date(), new Date());
}
function makeRole(
  id: string,
  code: string,
  parentId: string | null = null,
): Role {
  return new Role(
    id,
    code,
    code,
    null,
    'SHARED',
    parentId,
    new Date(),
    new Date(),
  );
}

// Mock factory
function buildMocks(): {
  roles: jest.Mocked<RoleRepositoryPort>;
  sections: jest.Mocked<ApiSectionRepositoryPort>;
  permissions: jest.Mocked<PermissionRepositoryPort>;
} {
  return {
    roles: {
      findById: jest.fn(),
      findByCode: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      isInUse: jest.fn(),
      assignToUser: jest.fn(),
      unassignFromUser: jest.fn(),
      isAssignedToUser: jest.fn(),
      findRolesByUserId: jest.fn(),
      findAncestorsIncludingSelf: jest.fn(),
    },
    sections: {
      findById: jest.fn(),
      findByCode: jest.fn(),
      findByCodes: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      isInUse: jest.fn(),
      findAncestorsIncludingSelf: jest.fn(),
    },
    permissions: {
      upsertRolePermission: jest.fn(),
      deleteRolePermission: jest.fn(),
      listRolePermissions: jest.fn(),
      findRolePermissionsForRoles: jest.fn(),
      upsertUserPermission: jest.fn(),
      deleteUserPermission: jest.fn(),
      listUserPermissions: jest.fn(),
      findUserPermissionsForUser: jest.fn(),
    },
  };
}

describe('ResolvePermissionUseCase', () => {
  const userId = 'user-1';

  function rolePerm(
    userRoleId: string,
    apiSectionId: string,
    permissionLevel: PermissionLevel,
  ): RolePermissionEntry {
    return { userRoleId, apiSectionId, permissionLevel };
  }

  function userPerm(
    apiSectionId: string,
    permissionLevel: PermissionLevel,
    maxLevel: PermissionLevel | null = permissionLevel,
  ): UserPermissionEntry {
    return { userId, apiSectionId, permissionLevel, maxLevel };
  }

  it('niega si la sección no existe', async () => {
    const m = buildMocks();
    m.sections.findByCode.mockResolvedValue(null);
    const sut = new ResolvePermissionUseCase(
      m.roles,
      m.sections,
      m.permissions,
    );
    expect(await sut.isAllowed(userId, 'ghost', 'READ')).toBe(false);
  });

  it('niega si el usuario no tiene roles y no hay override', async () => {
    const m = buildMocks();
    const root = makeSection('s-root', 'root');
    m.sections.findByCode.mockResolvedValue(root);
    m.sections.findAncestorsIncludingSelf.mockResolvedValue([root]);
    m.permissions.findUserPermissionsForUser.mockResolvedValue([]);
    m.roles.findRolesByUserId.mockResolvedValue([]);
    const sut = new ResolvePermissionUseCase(
      m.roles,
      m.sections,
      m.permissions,
    );
    expect(await sut.isAllowed(userId, 'root', 'READ')).toBe(false);
  });

  it('override de usuario directo permite cuando satisface', async () => {
    const m = buildMocks();
    const sec = makeSection('s', 'users');
    m.sections.findByCode.mockResolvedValue(sec);
    m.sections.findAncestorsIncludingSelf.mockResolvedValue([sec]);
    m.permissions.findUserPermissionsForUser.mockResolvedValue([
      userPerm('s', 'WRITE'),
    ]);
    const sut = new ResolvePermissionUseCase(
      m.roles,
      m.sections,
      m.permissions,
    );
    expect(await sut.isAllowed(userId, 'users', 'READ')).toBe(true);
    expect(await sut.isAllowed(userId, 'users', 'WRITE')).toBe(true);
    expect(await sut.isAllowed(userId, 'users', 'DELETE')).toBe(false);
  });

  it('override de usuario NONE bloquea aunque haya permisos por rol', async () => {
    const m = buildMocks();
    const sec = makeSection('s', 'users');
    m.sections.findByCode.mockResolvedValue(sec);
    m.sections.findAncestorsIncludingSelf.mockResolvedValue([sec]);
    m.permissions.findUserPermissionsForUser.mockResolvedValue([
      userPerm('s', 'NONE'),
    ]);
    // No deberían consultarse roles, pero por si lo hace:
    m.roles.findRolesByUserId.mockResolvedValue([makeRole('r', 'admin')]);
    m.roles.findAncestorsIncludingSelf.mockResolvedValue([
      makeRole('r', 'admin'),
    ]);
    m.permissions.findRolePermissionsForRoles.mockResolvedValue([
      rolePerm('r', 's', 'ADMIN'),
    ]);
    const sut = new ResolvePermissionUseCase(
      m.roles,
      m.sections,
      m.permissions,
    );
    expect(await sut.isAllowed(userId, 'users', 'READ')).toBe(false);
  });

  it('override de usuario sobre ANCESTRO aplica si no hay match más específico', async () => {
    const m = buildMocks();
    const parent = makeSection('parent', 'users');
    const child = makeSection('child', 'users.create', 'parent');
    m.sections.findByCode.mockResolvedValue(child);
    m.sections.findAncestorsIncludingSelf.mockResolvedValue([child, parent]);
    m.permissions.findUserPermissionsForUser.mockResolvedValue([
      userPerm('parent', 'WRITE'),
    ]);
    const sut = new ResolvePermissionUseCase(
      m.roles,
      m.sections,
      m.permissions,
    );
    expect(await sut.isAllowed(userId, 'users.create', 'WRITE')).toBe(true);
  });

  it('match más específico gana sobre ancestro', async () => {
    const m = buildMocks();
    const parent = makeSection('parent', 'users');
    const child = makeSection('child', 'users.create', 'parent');
    m.sections.findByCode.mockResolvedValue(child);
    m.sections.findAncestorsIncludingSelf.mockResolvedValue([child, parent]);
    // El padre permite WRITE, pero el hijo dice NONE. NONE en el hijo bloquea.
    m.permissions.findUserPermissionsForUser.mockResolvedValue([
      userPerm('child', 'NONE'),
      userPerm('parent', 'WRITE'),
    ]);
    const sut = new ResolvePermissionUseCase(
      m.roles,
      m.sections,
      m.permissions,
    );
    expect(await sut.isAllowed(userId, 'users.create', 'READ')).toBe(false);
  });

  describe('aceptar, heredar o denegar por separado', () => {
    async function levelWith(
      user: UserPermissionEntry[],
      fromRole: PermissionLevel | null,
    ) {
      const m = buildMocks();
      const child = makeSection('child', 'users.payments', 'parent');
      m.sections.findByCode.mockResolvedValue(child);
      m.sections.findAncestorsIncludingSelf.mockResolvedValue([
        child,
        makeSection('parent', 'users'),
      ]);
      m.permissions.findUserPermissionsForUser.mockResolvedValue(user);
      const role = makeRole('r', 'rol');
      m.roles.findRolesByUserId.mockResolvedValue([role]);
      m.roles.findAncestorsIncludingSelf.mockResolvedValue([role]);
      m.permissions.findRolePermissionsForRoles.mockResolvedValue(
        fromRole ? [rolePerm('r', 'parent', fromRole)] : [],
      );
      return new ResolvePermissionUseCase(
        m.roles,
        m.sections,
        m.permissions,
      ).levelOf(userId, 'users.payments');
    }

    it('denegar editar deja ver según el rol', async () => {
      const user = [userPerm('child', 'NONE', 'READ')];
      expect(await levelWith(user, 'DELETE')).toBe('READ');
      expect(await levelWith(user, 'NONE')).toBe('NONE');
      expect(await levelWith(user, null)).not.toBe('READ');
    });

    it('aceptar ver no quita lo que dé el rol', async () => {
      const user = [userPerm('child', 'READ', null)];
      expect(await levelWith(user, 'WRITE')).toBe('WRITE');
      expect(await levelWith(user, 'NONE')).toBe('READ');
      expect(await levelWith(user, null)).toBe('READ');
    });

    it('lo que hereda lo toma de la sección de arriba, si allí hay algo', async () => {
      const denied = userPerm('parent', 'NONE', 'NONE');
      expect(
        await levelWith([denied, userPerm('child', 'READ', null)], 'DELETE'),
      ).toBe('READ');
      expect(
        await levelWith(
          [
            userPerm('parent', 'WRITE', null),
            userPerm('child', 'NONE', 'WRITE'),
          ],
          'DELETE',
        ),
      ).toBe('WRITE');
    });
  });

  it('rol con permiso directo permite si satisface el nivel', async () => {
    const m = buildMocks();
    const sec = makeSection('s', 'users');
    m.sections.findByCode.mockResolvedValue(sec);
    m.sections.findAncestorsIncludingSelf.mockResolvedValue([sec]);
    m.permissions.findUserPermissionsForUser.mockResolvedValue([]);
    const role = makeRole('r', 'editor');
    m.roles.findRolesByUserId.mockResolvedValue([role]);
    m.roles.findAncestorsIncludingSelf.mockResolvedValue([role]);
    m.permissions.findRolePermissionsForRoles.mockResolvedValue([
      rolePerm('r', 's', 'WRITE'),
    ]);
    const sut = new ResolvePermissionUseCase(
      m.roles,
      m.sections,
      m.permissions,
    );
    expect(await sut.isAllowed(userId, 'users', 'WRITE')).toBe(true);
    expect(await sut.isAllowed(userId, 'users', 'DELETE')).toBe(false);
  });

  it('rol NONE bloquea siempre (deny wins)', async () => {
    const m = buildMocks();
    const sec = makeSection('s', 'users');
    m.sections.findByCode.mockResolvedValue(sec);
    m.sections.findAncestorsIncludingSelf.mockResolvedValue([sec]);
    m.permissions.findUserPermissionsForUser.mockResolvedValue([]);
    const role = makeRole('r', 'blocked');
    m.roles.findRolesByUserId.mockResolvedValue([role]);
    m.roles.findAncestorsIncludingSelf.mockResolvedValue([role]);
    m.permissions.findRolePermissionsForRoles.mockResolvedValue([
      rolePerm('r', 's', 'NONE'),
    ]);
    const sut = new ResolvePermissionUseCase(
      m.roles,
      m.sections,
      m.permissions,
    );
    expect(await sut.isAllowed(userId, 'users', 'READ')).toBe(false);
  });

  it('herencia entre roles: si el rol padre tiene permiso, lo usa el hijo', async () => {
    const m = buildMocks();
    const sec = makeSection('s', 'users');
    m.sections.findByCode.mockResolvedValue(sec);
    m.sections.findAncestorsIncludingSelf.mockResolvedValue([sec]);
    m.permissions.findUserPermissionsForUser.mockResolvedValue([]);
    const child = makeRole('r-child', 'editor', 'r-parent');
    const parent = makeRole('r-parent', 'manager');
    m.roles.findRolesByUserId.mockResolvedValue([child]);
    m.roles.findAncestorsIncludingSelf.mockResolvedValue([child, parent]);
    m.permissions.findRolePermissionsForRoles.mockResolvedValue([
      rolePerm('r-parent', 's', 'ADMIN'),
    ]);
    const sut = new ResolvePermissionUseCase(
      m.roles,
      m.sections,
      m.permissions,
    );
    expect(await sut.isAllowed(userId, 'users', 'ADMIN')).toBe(true);
  });

  it('herencia entre secciones: rol con permiso en padre se aplica al hijo', async () => {
    const m = buildMocks();
    const parent = makeSection('s-parent', 'iam');
    const child = makeSection('s-child', 'iam.users', 's-parent');
    m.sections.findByCode.mockResolvedValue(child);
    m.sections.findAncestorsIncludingSelf.mockResolvedValue([child, parent]);
    m.permissions.findUserPermissionsForUser.mockResolvedValue([]);
    const role = makeRole('r', 'admin');
    m.roles.findRolesByUserId.mockResolvedValue([role]);
    m.roles.findAncestorsIncludingSelf.mockResolvedValue([role]);
    m.permissions.findRolePermissionsForRoles.mockResolvedValue([
      rolePerm('r', 's-parent', 'ADMIN'),
    ]);
    const sut = new ResolvePermissionUseCase(
      m.roles,
      m.sections,
      m.permissions,
    );
    expect(await sut.isAllowed(userId, 'iam.users', 'DELETE')).toBe(true);
  });

  it('múltiples roles: el mejor nivel gana', async () => {
    const m = buildMocks();
    const sec = makeSection('s', 'users');
    m.sections.findByCode.mockResolvedValue(sec);
    m.sections.findAncestorsIncludingSelf.mockResolvedValue([sec]);
    m.permissions.findUserPermissionsForUser.mockResolvedValue([]);
    const r1 = makeRole('r1', 'reader');
    const r2 = makeRole('r2', 'writer');
    m.roles.findRolesByUserId.mockResolvedValue([r1, r2]);
    // El walk va rol-a-rol con su propia cadena. Cada rol consulta sus perms.
    m.roles.findAncestorsIncludingSelf
      .mockImplementationOnce(async () => [r1])
      .mockImplementationOnce(async () => [r2]);
    m.permissions.findRolePermissionsForRoles
      .mockImplementationOnce(async () => [rolePerm('r1', 's', 'READ')])
      .mockImplementationOnce(async () => [rolePerm('r2', 's', 'DELETE')]);
    const sut = new ResolvePermissionUseCase(
      m.roles,
      m.sections,
      m.permissions,
    );
    expect(await sut.isAllowed(userId, 'users', 'DELETE')).toBe(true);
  });

  it('múltiples roles: NONE en uno bloquea aunque otro permita', async () => {
    const m = buildMocks();
    const sec = makeSection('s', 'users');
    m.sections.findByCode.mockResolvedValue(sec);
    m.sections.findAncestorsIncludingSelf.mockResolvedValue([sec]);
    m.permissions.findUserPermissionsForUser.mockResolvedValue([]);
    const r1 = makeRole('r1', 'blocked');
    const r2 = makeRole('r2', 'allowed');
    m.roles.findRolesByUserId.mockResolvedValue([r1, r2]);
    m.roles.findAncestorsIncludingSelf
      .mockImplementationOnce(async () => [r1])
      .mockImplementationOnce(async () => [r2]);
    m.permissions.findRolePermissionsForRoles
      .mockImplementationOnce(async () => [rolePerm('r1', 's', 'NONE')])
      .mockImplementationOnce(async () => [rolePerm('r2', 's', 'ADMIN')]);
    const sut = new ResolvePermissionUseCase(
      m.roles,
      m.sections,
      m.permissions,
    );
    expect(await sut.isAllowed(userId, 'users', 'READ')).toBe(false);
  });

  describe('permisos especiales', () => {
    const section = makeSection('s', 'guests');
    const special = new ApiSection(
      'x',
      'guests.diets',
      'Alergias',
      null,
      's',
      new Date(),
      new Date(),
      'READ',
    );
    const r1 = makeRole('r1', 'uno', 'r0');
    const r0 = makeRole('r0', 'padre');
    const r2 = makeRole('r2', 'dos');

    function setup(o: {
      roles?: Role[];
      role?: RolePermissionEntry[];
      user?: UserPermissionEntry[];
      code?: string;
    }) {
      const m = buildMocks();
      const byId = (ids: string[]) => (p: { apiSectionId: string }) =>
        ids.includes(p.apiSectionId);
      m.sections.findByCode.mockResolvedValue(special);
      m.sections.findByCodes.mockResolvedValue([special]);
      m.sections.findAncestorsIncludingSelf.mockResolvedValue([
        special,
        section,
      ]);
      m.roles.findRolesByUserId.mockResolvedValue(o.roles ?? [r1]);
      m.roles.findAncestorsIncludingSelf.mockImplementation((id) =>
        Promise.resolve(id === 'r1' ? [r1, r0] : [r2]),
      );
      m.permissions.findUserPermissionsForUser.mockImplementation((_u, ids) =>
        Promise.resolve((o.user ?? []).filter(byId(ids))),
      );
      m.permissions.findRolePermissionsForRoles.mockImplementation((rs, ids) =>
        Promise.resolve(
          (o.role ?? []).filter(
            (p) => rs.includes(p.userRoleId) && byId(ids)(p),
          ),
        ),
      );
      return new ResolvePermissionUseCase(m.roles, m.sections, m.permissions);
    }
    const can = (o: Parameters<typeof setup>[0]) =>
      setup(o).isAllowed(userId, 'guests.diets', 'READ');

    it('sin nada puesto va con su sección', async () => {
      expect(await can({ role: [rolePerm('r1', 's', 'READ')] })).toBe(true);
      expect(await can({ role: [rolePerm('r1', 's', 'NONE')] })).toBe(false);
      expect(await can({})).toBe(false);
    });

    it('el no de un rol manda sobre la sección que fije el usuario', async () => {
      const role = [rolePerm('r1', 's', 'READ'), rolePerm('r1', 'x', 'NONE')];
      expect(await can({ role })).toBe(false);
      expect(await can({ role, user: [userPerm('s', 'WRITE')] })).toBe(false);
      expect(await can({ role, user: [userPerm('x', 'READ')] })).toBe(true);
    });

    it('denegado al usuario, aunque el rol lo permita', async () => {
      const role = [rolePerm('r1', 's', 'WRITE')];
      expect(await can({ role, user: [userPerm('x', 'NONE')] })).toBe(false);
    });

    it('permitirlo no da la sección', async () => {
      expect(await can({ user: [userPerm('x', 'READ')] })).toBe(false);
    });

    it('hereda del rol padre, que el hijo puede reabrir; con varios, el no gana', async () => {
      const base = [rolePerm('r1', 's', 'READ'), rolePerm('r0', 'x', 'NONE')];
      expect(await can({ role: base })).toBe(false);
      expect(await can({ role: [...base, rolePerm('r1', 'x', 'READ')] })).toBe(
        true,
      );
      expect(
        await can({
          roles: [r1, r2],
          role: [
            rolePerm('r1', 's', 'READ'),
            rolePerm('r2', 's', 'READ'),
            rolePerm('r2', 'x', 'NONE'),
          ],
        }),
      ).toBe(false);
    });

    it('si aún no existe, no bloquea', async () => {
      const m = buildMocks();
      m.sections.findByCodes.mockResolvedValue([]);
      const sut = new ResolvePermissionUseCase(
        m.roles,
        m.sections,
        m.permissions,
      );
      expect(await sut.blockedSpecials(userId, ['nuevo'])).toEqual(new Set());
    });
  });
});
