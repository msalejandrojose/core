import type { PermissionLevel } from '../entities/permission-level';

/**
 * Permisos especiales: elementos dentro de una sección que se pueden quitar
 * sin quitar la sección. Los guarda cada seed como secciones hijas con
 * `requiredLevel`.
 */
export interface SpecialPermission {
  code: string;
  name: string;
  /** Sección de la que cuelga y nivel que hace falta en ella. */
  section: string;
  level: PermissionLevel;
}

export const ASSIGN_ROLES = 'iam.users.assign_roles';
export const DEACTIVATE_USERS = 'iam.users.deactivate';

export const IAM_SPECIALS: SpecialPermission[] = [
  {
    code: ASSIGN_ROLES,
    name: 'Dar y quitar roles',
    section: 'iam.users',
    level: 'WRITE',
  },
  {
    code: DEACTIVATE_USERS,
    name: 'Desactivar cuentas',
    section: 'iam.users',
    level: 'DELETE',
  },
];
