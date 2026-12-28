// Quién entra en Unaly. Alejandro pidió (2026-12-28) quedarse de momento con
// tres roles: administrador, finca y novios.
//
// Coordinación, Finanzas, Colaborador y la cuenta del catering siguen en el
// código y en la base de datos, pero no se ofrecen ni dan acceso. Para volver a
// tener uno basta con ponerlo aquí: quien lo tenía lo recupera tal cual.

import { TEAM_ROLE_CODES, type TeamRoleCode } from './team';

/** Roles del equipo organizador que se ofrecen y dan acceso. */
export const ACTIVE_TEAM_ROLES: readonly TeamRoleCode[] = ['organizador'];

/**
 * ¿El catering entra con su propia cuenta? Si no, sigue siendo un proveedor
 * de la boda y lo suyo (menús, alergias, prueba de menú) lo lleva la finca.
 */
export const CATERER_ACCOUNTS: boolean = false;

export const isActiveTeamRole = (code: string): boolean =>
  (ACTIVE_TEAM_ROLES as readonly string[]).includes(code);

/** Roles del equipo que ya no dan acceso. */
export const RETIRED_TEAM_ROLES: readonly TeamRoleCode[] =
  TEAM_ROLE_CODES.filter((c) => !isActiveTeamRole(c));

/** Rol de la plataforma (core), que también administra las bodas. */
const PLATFORM_ADMIN = 'admin';

/** Solo le queda un rol retirado: no entra hasta que le den otro acceso. */
export function onlyRetiredRole(roleCodes: string[]): boolean {
  return (
    roleCodes.some((c) => (RETIRED_TEAM_ROLES as string[]).includes(c)) &&
    !roleCodes.some((c) => c === PLATFORM_ADMIN || isActiveTeamRole(c))
  );
}
