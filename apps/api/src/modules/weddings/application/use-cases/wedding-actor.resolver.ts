import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  USER_REPOSITORY,
  type UserRepositoryPort,
} from '../../../iam/application/ports/user-repository.port';
import { ResolvePermissionUseCase } from '../../../iam/application/use-cases/resolve-permission.use-case';
import { User } from '../../../iam/domain/entities/user.entity';
import {
  WeddingLegalPendingError,
  WeddingUserTypeConflictError,
} from '../../domain/errors/wedding.errors';
import {
  CATERER_ACCOUNTS,
  onlyRetiredRole,
} from '../../domain/services/active-roles';
import { ACCEPTED_KINDS } from '../../domain/services/legal';
import { profilesOf } from '../../domain/services/wedding-actor';
import type { PermissionLevel } from '../../../iam/domain/entities/permission-level';
import {
  ALL_WEDDINGS_SECTION,
  AREA_SECTIONS,
  PLANNER_AREAS,
} from '../../domain/services/team';
import {
  SPECIAL_RULES,
  WEDDING_SPECIAL_KEYS,
} from '../../domain/services/specials';
import type {
  AccessLevel,
  PlannerAccess,
  PlannerArea,
  WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_LEGAL_REPOSITORY,
  type WeddingLegalRepositoryPort,
} from '../ports/wedding-legal-repository.port';
import {
  WEDDING_TEAM_REPOSITORY,
  type WeddingTeamRepositoryPort,
} from '../ports/wedding-team-repository.port';
import {
  WEDDING_CATERER_REPOSITORY,
  type WeddingCatererRepositoryPort,
} from '../ports/wedding-caterer-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import {
  WEDDING_VENUE_REPOSITORY,
  type WeddingVenueRepositoryPort,
} from '../ports/wedding-venue-repository.port';

/** Sección de IAM que da el perfil de organizador. */
export const WEDDINGS_SECTION = 'weddings';
const AGENTS_SECTION = 'ai.agents';

/**
 * Resuelve el perfil de un usuario en bodas (organizador, finca, novios,
 * catering) y da de alta los usuarios que se invitan desde aquí (novios y
 * equipos de la finca y del catering). Usa los puertos de IAM: el usuario es el `User` común.
 */
@Injectable()
export class WeddingActorResolver {
  constructor(
    private readonly permissions: ResolvePermissionUseCase,
    @Inject(WEDDING_VENUE_REPOSITORY)
    private readonly venues: WeddingVenueRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(USER_REPOSITORY) private readonly users: UserRepositoryPort,
    @Inject(WEDDING_TEAM_REPOSITORY)
    private readonly team: WeddingTeamRepositoryPort,
    @Inject(WEDDING_CATERER_REPOSITORY)
    private readonly caterers: WeddingCatererRepositoryPort,
    @Inject(WEDDING_LEGAL_REPOSITORY)
    private readonly legal: WeddingLegalRepositoryPort,
  ) {}

  /**
   * Nadie usa bodas sin aceptar las condiciones y la privacidad vigentes.
   * `allowPending` es para lo que hace falta antes: saber quién es y aceptar.
   */
  async resolve(
    userId: string,
    opts: { allowPending?: boolean } = {},
  ): Promise<WeddingActor> {
    const [actor, pending] = await Promise.all([
      this.actorOf(userId),
      opts.allowPending
        ? Promise.resolve([])
        : this.legal.pendingFor(userId, ACCEPTED_KINDS),
    ]);
    if (pending.length && profilesOf(actor).length)
      throw new WeddingLegalPendingError(pending.map((d) => d.kind));
    return actor;
  }

  private async actorOf(userId: string): Promise<WeddingActor> {
    const [planner, venues, coupleWeddingIds, caterers] = await Promise.all([
      this.plannerAccess(userId),
      this.venues.membershipsOf(userId),
      this.weddings.coupleWeddingIdsOf(userId),
      CATERER_ACCOUNTS ? this.caterers.membershipsOf(userId) : [],
    ]);
    return {
      userId,
      planner,
      venues,
      coupleWeddingIds,
      catererIds: caterers.map((c) => c.id),
    };
  }

  /**
   * Niveles del organizador por área (subsecciones de `weddings`) y, si su
   * rol no ve todas las bodas, las que lleva. Quien no lee `weddings` no es
   * organizador y no se mira nada más.
   */
  private async plannerAccess(userId: string): Promise<PlannerAccess> {
    const base = access(
      await this.permissions.levelOf(userId, WEDDINGS_SECTION),
    );
    if (base === 'NONE') return { read: false, write: false };
    // Un rol que ya no se usa conserva sus permisos de IAM, pero no da acceso.
    const member = await this.team.findMember(userId);
    if (member && onlyRetiredRole(member.roleCodes))
      return { read: false, write: false };
    const others = PLANNER_AREAS.filter((a) => a !== 'weddings');
    const [levels, all, blocked] = await Promise.all([
      Promise.all(
        others.map((a) => this.permissions.levelOf(userId, AREA_SECTIONS[a])),
      ),
      this.permissions.levelOf(userId, ALL_WEDDINGS_SECTION),
      this.permissions.blockedSpecials(
        userId,
        WEDDING_SPECIAL_KEYS.map((k) => SPECIAL_RULES[k].code),
      ),
    ]);
    // `null` en una subsección solo pasa si aún no existe (seed sin correr):
    // entonces hereda de `weddings`, como haría IAM.
    const areas: Partial<Record<PlannerArea, AccessLevel>> = { weddings: base };
    others.forEach(
      (a, i) => (areas[a] = levels[i] === null ? base : access(levels[i])),
    );
    const seesAll = all === null || access(all) !== 'NONE';
    return {
      read: true,
      write: base === 'WRITE',
      areas,
      blocked: WEDDING_SPECIAL_KEYS.filter((k) =>
        blocked.has(SPECIAL_RULES[k].code),
      ),
      ...(seesAll
        ? {}
        : { onlyWeddingIds: await this.team.assignedWeddingIds(userId) }),
    };
  }

  /** Configurar los agentes de IA es de quien lleva la plataforma. */
  async managesAgents(userId: string): Promise<boolean> {
    return (
      access(await this.permissions.levelOf(userId, AGENTS_SECTION)) === 'WRITE'
    );
  }

  findUser(userId: string): Promise<User | null> {
    return this.users.findById(userId);
  }

  /**
   * Devuelve el usuario con ese email o lo crea sin contraseña (entrará con
   * enlace por email). Si ya existe con otro tipo de cuenta, falla: un novio
   * no puede ser a la vez usuario del backoffice con el mismo email.
   */
  async findOrCreateUser(input: {
    email: string;
    userType: 'APP' | 'BACKOFFICE';
    firstName: string | null;
    lastName: string | null;
  }): Promise<User> {
    const email = input.email.trim().toLowerCase();
    const existing = await this.users.findByEmail(email);
    if (existing) {
      if (existing.userType !== input.userType) {
        throw new WeddingUserTypeConflictError(email);
      }
      return existing;
    }
    const now = new Date();
    return this.users.create(
      new User(
        randomUUID(),
        email,
        null,
        input.firstName,
        input.lastName,
        input.userType,
        true,
        null,
        now,
        now,
      ),
    );
  }
}

/** Niveles de IAM → los tres que usa bodas (borrar y admin cuentan como escribir). */
function access(level: PermissionLevel | null): AccessLevel {
  if (level === null || level === 'NONE') return 'NONE';
  return level === 'READ' ? 'READ' : 'WRITE';
}
