import { type PermissionLevel } from '../../domain/entities/permission-level';

export const PERMISSION_REPOSITORY = Symbol('IAM_PERMISSION_REPOSITORY');

export interface RolePermissionEntry {
  userRoleId: string;
  apiSectionId: string;
  permissionLevel: PermissionLevel;
}

export interface UserPermissionEntry {
  userId: string;
  apiSectionId: string;
  /** Hasta aquí, aceptado. */
  permissionLevel: PermissionLevel;
  /** Por encima de aquí, denegado; `null`, nada denegado. En medio, hereda. */
  maxLevel: PermissionLevel | null;
}

/** Un cambio al guardar la pantalla: `null` quita el propio y vuelve a heredar. */
export interface PermissionChange {
  sectionId: string;
  level: PermissionLevel | null;
}

export interface UserPermissionChange extends PermissionChange {
  maxLevel: PermissionLevel | null;
}

export interface PermissionRepositoryPort {
  // ---- Role permissions ----
  upsertRolePermission(
    roleId: string,
    sectionId: string,
    level: PermissionLevel,
  ): Promise<void>;
  /** Todos o ninguno. */
  saveRolePermissions(
    roleId: string,
    changes: PermissionChange[],
  ): Promise<void>;
  deleteRolePermission(roleId: string, sectionId: string): Promise<void>;
  listRolePermissions(roleId: string): Promise<RolePermissionEntry[]>;
  // Para el resolver: trae las permissions de un set de roles para un set de
  // secciones en una sola query.
  findRolePermissionsForRoles(
    roleIds: string[],
    sectionIds: string[],
  ): Promise<RolePermissionEntry[]>;

  // ---- User overrides ----
  /** Fija el nivel exacto: ni más ni menos. */
  upsertUserPermission(
    userId: string,
    sectionId: string,
    level: PermissionLevel,
  ): Promise<void>;
  /** Todos o ninguno. */
  saveUserPermissions(
    userId: string,
    changes: UserPermissionChange[],
  ): Promise<void>;
  deleteUserPermission(userId: string, sectionId: string): Promise<void>;
  listUserPermissions(userId: string): Promise<UserPermissionEntry[]>;
  findUserPermissionsForUser(
    userId: string,
    sectionIds: string[],
  ): Promise<UserPermissionEntry[]>;
}
