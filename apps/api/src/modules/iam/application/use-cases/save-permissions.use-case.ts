import { Inject, Injectable } from '@nestjs/common';
import { ApiSectionNotFoundError } from '../../domain/errors/api-section-not-found.error';
import { RoleNotFoundError } from '../../domain/errors/role-not-found.error';
import { UserNotFoundError } from '../../domain/errors/user-not-found.error';
import {
  API_SECTION_REPOSITORY,
  type ApiSectionRepositoryPort,
} from '../ports/api-section-repository.port';
import {
  PERMISSION_REPOSITORY,
  type PermissionChange,
  type PermissionRepositoryPort,
  type UserPermissionChange,
} from '../ports/permission-repository.port';
import {
  ROLE_REPOSITORY,
  type RoleRepositoryPort,
} from '../ports/role-repository.port';
import {
  USER_REPOSITORY,
  type UserRepositoryPort,
} from '../ports/user-repository.port';

/** Guarda de una vez lo cambiado en la pantalla de permisos: todo o nada. */
@Injectable()
export class SavePermissionsUseCase {
  constructor(
    @Inject(ROLE_REPOSITORY) private readonly roles: RoleRepositoryPort,
    @Inject(USER_REPOSITORY) private readonly users: UserRepositoryPort,
    @Inject(API_SECTION_REPOSITORY)
    private readonly sections: ApiSectionRepositoryPort,
    @Inject(PERMISSION_REPOSITORY)
    private readonly permissions: PermissionRepositoryPort,
  ) {}

  async forRole(roleId: string, changes: PermissionChange[]): Promise<void> {
    if (!(await this.roles.findById(roleId)))
      throw new RoleNotFoundError(roleId);
    await this.permissions.saveRolePermissions(
      roleId,
      await this.checked(changes),
    );
  }

  async forUser(
    userId: string,
    changes: UserPermissionChange[],
  ): Promise<void> {
    if (!(await this.users.findById(userId)))
      throw new UserNotFoundError(userId);
    await this.permissions.saveUserPermissions(
      userId,
      await this.checked(changes),
    );
  }

  /** Sin repetir sección (vale el último) y todas existentes. */
  private async checked<T extends PermissionChange>(
    changes: T[],
  ): Promise<T[]> {
    const last = new Map(changes.map((c) => [c.sectionId, c]));
    for (const id of last.keys())
      if (!(await this.sections.findById(id)))
        throw new ApiSectionNotFoundError(id);
    return [...last.values()];
  }
}
