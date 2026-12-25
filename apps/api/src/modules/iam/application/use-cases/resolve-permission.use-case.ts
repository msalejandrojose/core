import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  PermissionLevels,
  type PermissionLevel,
} from '../../domain/entities/permission-level';
import type { ApiSection } from '../../domain/entities/api-section.entity';
import {
  API_SECTION_REPOSITORY,
  type ApiSectionRepositoryPort,
} from '../ports/api-section-repository.port';
import {
  PERMISSION_REPOSITORY,
  type PermissionRepositoryPort,
  type UserPermissionEntry,
} from '../ports/permission-repository.port';
import {
  ROLE_REPOSITORY,
  type RoleRepositoryPort,
} from '../ports/role-repository.port';

// El resolver es el corazón del módulo de autorización. Devuelve si un
// usuario tiene al menos el `required` nivel sobre `sectionCode`.
//
// Algoritmo (resumido):
//
//   1. Resolver `sectionCode` → ApiSection. Si no existe → DENY.
//   2. Construir `sectionPath = [section, parent, ..., root]`.
//   3. **Lo puesto en el usuario** (`user_api_section_permission`) manda sobre
//      sus roles. Cada fila acepta hasta `permissionLevel`, deniega lo que
//      pase de `maxLevel` y hereda lo de en medio; las de las secciones más
//      cercanas mandan sobre las de sus antecesoras. Si la más cercana fija
//      el nivel exacto no hace falta mirar más.
//   4. Lo que hereda: por cada rol directamente asignado al usuario,
//      construye su `roleChain = [role, parent, ..., root]`. Por cada r en
//      la cadena, busca permisos sobre cada s del sectionPath; el primer
//      match en (rol, sección) detiene el walk para ese roleChain. Si el
//      nivel encontrado es `NONE` → DENY inmediato. Si no, contribuye al
//      `bestLevel` (max sobre todos los roles directos del usuario).
//   5. Si no se encontró nivel alguno → DENY. En otro caso compara
//      `bestLevel` contra `required`.
//
// Permisos especiales (secciones con `requiredLevel`): un sí o no sobre un
// elemento de una sección. Hace falta el nivel en la sección madre y que nadie
// lo haya quitado (`blockedSpecials`). Nunca se hereda hacia ellos un nivel:
// lo que fije el usuario en la sección no reabre lo que su rol quitó.
//
// Semántica de seguridad por defecto: deny wins (NONE explícito en cualquier
// rol bloquea). Sin permisos = sin acceso.
@Injectable()
export class ResolvePermissionUseCase {
  private readonly logger = new Logger(ResolvePermissionUseCase.name);

  constructor(
    @Inject(ROLE_REPOSITORY) private readonly roles: RoleRepositoryPort,
    @Inject(API_SECTION_REPOSITORY)
    private readonly sections: ApiSectionRepositoryPort,
    @Inject(PERMISSION_REPOSITORY)
    private readonly permissions: PermissionRepositoryPort,
  ) {}

  async isAllowed(
    userId: string,
    sectionCode: string,
    required: PermissionLevel,
  ): Promise<boolean> {
    const level = await this.levelOf(userId, sectionCode);
    if (level === null) return false;
    return PermissionLevels.satisfies(level, required);
  }

  /**
   * Nivel efectivo del usuario sobre la sección con el mismo algoritmo que
   * `isAllowed`: `NONE` si hay un bloqueo explícito, `null` si no tiene
   * ningún permiso (o la sección no existe).
   */
  async levelOf(
    userId: string,
    sectionCode: string,
  ): Promise<PermissionLevel | null> {
    const section = await this.sections.findByCode(sectionCode);
    if (!section) {
      this.logger.warn(
        `Permission check for unknown section "${sectionCode}" — denied.`,
      );
      return null;
    }

    if (section.requiredLevel !== null) {
      const blocked = await this.blockedSpecials(userId, [sectionCode]);
      if (blocked.has(sectionCode)) return 'NONE';
    }

    // El especial depende de su sección, así que se mira desde la madre.
    const sectionPath = (
      await this.sections.findAncestorsIncludingSelf(section.id)
    ).filter((s) => s.requiredLevel === null);
    const level = await this.levelOnPath(userId, sectionPath);
    if (section.requiredLevel === null || level === null) return level;
    return PermissionLevels.satisfies(level, section.requiredLevel)
      ? level
      : 'NONE';
  }

  /**
   * De estos permisos especiales, los que alguien le ha quitado. Manda lo
   * suyo, si tiene algo puesto; si no, basta con que uno de sus roles diga
   * que no. Los que no existen todavía (seed sin correr) no bloquean: vale el
   * nivel de su sección, que siempre se comprueba aparte.
   */
  async blockedSpecials(
    userId: string,
    codes: readonly string[],
  ): Promise<Set<string>> {
    const specials = await this.sections.findByCodes([...codes]);
    if (!specials.length) return new Set();
    const ids = specials.map((s) => s.id);
    const [own, directRoles] = await Promise.all([
      this.permissions.findUserPermissionsForUser(userId, ids),
      this.roles.findRolesByUserId(userId),
    ]);
    const chains = await Promise.all(
      directRoles.map((r) => this.roles.findAncestorsIncludingSelf(r.id)),
    );
    const fromRoles = await this.permissions.findRolePermissionsForRoles(
      [...new Set(chains.flat().map((r) => r.id))],
      ids,
    );
    const blocked = specials.filter((s) => {
      const mine = own.find((p) => p.apiSectionId === s.id);
      if (mine) return mine.permissionLevel === 'NONE';
      return chains.some((chain) => {
        for (const r of chain) {
          const set = fromRoles.find(
            (p) => p.userRoleId === r.id && p.apiSectionId === s.id,
          );
          if (set) return set.permissionLevel === 'NONE';
        }
        return false;
      });
    });
    return new Set(blocked.map((s) => s.code));
  }

  private async levelOnPath(
    userId: string,
    sectionPath: ApiSection[],
  ): Promise<PermissionLevel | null> {
    const sectionIds = sectionPath.map((s) => s.id);

    // 1) User overrides
    const userPerms = await this.permissions.findUserPermissionsForUser(
      userId,
      sectionIds,
    );
    const own: UserPermissionEntry[] = [];
    let level: PermissionLevel | null | undefined;
    for (const s of sectionPath) {
      const p = userPerms.find((x) => x.apiSectionId === s.id);
      if (!p) continue;
      if (p.permissionLevel === p.maxLevel) {
        level = p.permissionLevel;
        break;
      }
      own.unshift(p);
    }

    // 2) Lo que hereda de sus roles, con lo suyo encima: de lejos a cerca.
    if (level === undefined)
      level = await this.levelFromRoles(userId, sectionPath);
    for (const p of own) {
      level = PermissionLevels.max(level, p.permissionLevel);
      if (p.maxLevel) level = PermissionLevels.min(level, p.maxLevel);
    }
    return level;
  }

  private async levelFromRoles(
    userId: string,
    sectionPath: ApiSection[],
  ): Promise<PermissionLevel | null> {
    const sectionIds = sectionPath.map((s) => s.id);
    const directRoles = await this.roles.findRolesByUserId(userId);
    if (directRoles.length === 0) return null;

    let bestLevel: PermissionLevel | null = null;

    for (const direct of directRoles) {
      const roleChain = await this.roles.findAncestorsIncludingSelf(direct.id);
      const roleIds = roleChain.map((r) => r.id);
      const rolePerms = await this.permissions.findRolePermissionsForRoles(
        roleIds,
        sectionIds,
      );

      // Index: roleId → (sectionId → level)
      const byRoleThenSection = new Map<string, Map<string, PermissionLevel>>();
      for (const rp of rolePerms) {
        let perRole = byRoleThenSection.get(rp.userRoleId);
        if (!perRole) {
          perRole = new Map();
          byRoleThenSection.set(rp.userRoleId, perRole);
        }
        perRole.set(rp.apiSectionId, rp.permissionLevel);
      }

      // Walk: por la cadena de roles, primer match en sectionPath gana.
      outer: for (const r of roleChain) {
        const perRole = byRoleThenSection.get(r.id);
        if (!perRole) continue;
        for (const s of sectionPath) {
          const level = perRole.get(s.id);
          if (level !== undefined) {
            if (level === 'NONE') return 'NONE'; // bloqueo explícito
            bestLevel = PermissionLevels.max(bestLevel, level);
            break outer;
          }
        }
      }
    }

    return bestLevel;
  }
}
