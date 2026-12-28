import { Inject, Injectable } from '@nestjs/common';
import { MagicLinkUseCase } from '../../../iam/application/use-cases/magic-link.use-case';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import { isActiveTeamRole } from '../../domain/services/active-roles';
import {
  isTeamRole,
  personName,
  teamRole,
  TEAM_ROLE_CODES,
  TEAM_ROLES,
  type TeamRoleCode,
  type TeamRoleDef,
} from '../../domain/services/team';
import {
  plannerCan,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_CATERER_REPOSITORY,
  type WeddingCatererRepositoryPort,
} from '../ports/wedding-caterer-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import {
  WEDDING_TEAM_REPOSITORY,
  type TeamMemberRow,
  type TeamWedding,
  type WeddingTeamRepositoryPort,
} from '../ports/wedding-team-repository.port';
import {
  WEDDING_VENUE_REPOSITORY,
  type WeddingVenueRepositoryPort,
} from '../ports/wedding-venue-repository.port';
import { HistoryUseCases } from './history.use-cases';
import { WeddingActorResolver } from './wedding-actor.resolver';

/** Rol de la plataforma (core) que también ve el equipo, sin poder cambiarlo aquí. */
export const PLATFORM_ADMIN_ROLE = 'admin';

export interface TeamMember {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  name: string;
  isActive: boolean;
  lastLoginAt: Date | null;
  /** Nunca ha entrado con el enlace y no tiene contraseña: invitación pendiente. */
  pending: boolean;
  /** Rol de bodas, o `admin` si su acceso viene de la plataforma. */
  role: TeamRoleCode | typeof PLATFORM_ADMIN_ROLE;
  /** Se le puede cambiar el rol o quitar desde aquí. */
  editable: boolean;
  weddings: TeamWedding[];
}

export interface TeamView {
  roles: (TeamRoleDef & { active: boolean })[];
  members: TeamMember[];
  canManage: boolean;
}

export interface InviteTeamInput {
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: TeamRoleCode;
}

/**
 * Equipo de la empresa organizadora: quién trabaja, con qué rol y qué bodas
 * lleva. Ver y gestionar el equipo es el área `team` (Administrador).
 */
@Injectable()
export class TeamUseCases {
  constructor(
    @Inject(WEDDING_TEAM_REPOSITORY)
    private readonly team: WeddingTeamRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_VENUE_REPOSITORY)
    private readonly venues: WeddingVenueRepositoryPort,
    private readonly actors: WeddingActorResolver,
    private readonly magicLink: MagicLinkUseCase,
    private readonly history: HistoryUseCases,
    @Inject(WEDDING_CATERER_REPOSITORY)
    private readonly caterers: WeddingCatererRepositoryPort,
  ) {}

  async list(actor: WeddingActor): Promise<TeamView> {
    this.assert(actor, 'READ');
    const rows = await this.team.listMembers([
      ...TEAM_ROLE_CODES,
      PLATFORM_ADMIN_ROLE,
    ]);
    const weddings = await this.team.weddingsOf(rows.map((r) => r.id));
    return {
      roles: TEAM_ROLES.map((r) => ({
        ...r,
        active: isActiveTeamRole(r.code),
      })),
      members: rows.map((r) => this.view(actor, r, weddings.get(r.id) ?? [])),
      canManage: plannerCan(actor, 'team', 'WRITE'),
    };
  }

  async get(actor: WeddingActor, userId: string): Promise<TeamMember> {
    this.assert(actor, 'READ');
    const row = await this.member(userId);
    const weddings = await this.team.weddingsOf([userId]);
    return this.view(actor, row, weddings.get(userId) ?? []);
  }

  /**
   * Da acceso a una persona. Si no tiene cuenta se crea sin contraseña y le
   * llega un enlace por email; si ya es del equipo, solo cambia su rol.
   */
  async invite(
    actor: WeddingActor,
    input: InviteTeamInput,
  ): Promise<TeamMember> {
    this.assert(actor, 'WRITE');
    const role = this.offered(input.role);
    const user = await this.actors.findOrCreateUser({
      email: input.email,
      userType: 'BACKOFFICE',
      firstName: input.firstName?.trim() || null,
      lastName: input.lastName?.trim() || null,
    });
    if (!user.isActive)
      throw new WeddingInvalidError(
        'Esa cuenta está desactivada. Reactívala en Ajustes avanzados › Usuarios.',
      );
    // Invitar a quien ya está cambia su rol: mismas reglas que `changeRole`.
    const current = await this.team.findMember(user.id);
    if (user.id === actor.userId || (current && inTeam(current)))
      await this.editable(actor, user.id);
    if ((await this.venues.membershipsOf(user.id)).length)
      throw new WeddingInvalidError(
        'Ese email ya entra como equipo de una finca. Usa otro para el equipo organizador.',
      );
    if ((await this.caterers.membershipsOf(user.id)).length)
      throw new WeddingInvalidError(
        'Ese email ya entra como equipo de un catering. Usa otro para el equipo organizador.',
      );
    await this.team.setTeamRole(
      user.id,
      role.code,
      [...TEAM_ROLE_CODES],
      actor.userId,
    );
    await this.sendInvite(user.id, role);
    return this.get(actor, user.id);
  }

  async resend(actor: WeddingActor, userId: string): Promise<void> {
    this.assert(actor, 'WRITE');
    const row = await this.member(userId);
    const code = teamRoleOf(row);
    if (code !== PLATFORM_ADMIN_ROLE) this.offered(code);
    await this.sendInvite(
      userId,
      code === PLATFORM_ADMIN_ROLE ? null : this.role(code),
    );
  }

  async changeRole(
    actor: WeddingActor,
    userId: string,
    roleCode: string,
  ): Promise<TeamMember> {
    this.assert(actor, 'WRITE');
    const role = this.offered(roleCode);
    const row = await this.editable(actor, userId);
    if (teamRoleOf(row) !== role.code)
      await this.team.setTeamRole(
        userId,
        role.code,
        [...TEAM_ROLE_CODES],
        actor.userId,
      );
    return this.get(actor, userId);
  }

  /** Le quita el acceso al equipo (la cuenta sigue, sin roles de bodas). */
  async remove(actor: WeddingActor, userId: string): Promise<void> {
    this.assert(actor, 'WRITE');
    await this.editable(actor, userId);
    await this.team.removeFromTeam(userId, [...TEAM_ROLE_CODES]);
  }

  /** Pone a la persona en el equipo de una boda (para los roles que solo ven las suyas). */
  async addToWedding(
    actor: WeddingActor,
    userId: string,
    weddingId: string,
  ): Promise<TeamMember> {
    this.assert(actor, 'WRITE');
    const person = await this.member(userId);
    if (!(await this.weddings.findById(weddingId)))
      throw new WeddingNotFoundError(weddingId);
    await this.team.addToWedding(weddingId, userId);
    await this.history.record({ actor }, weddingId, [
      {
        section: 'ACCESS',
        action: `añadió a ${personName(person)} al equipo de la boda`,
      },
    ]);
    return this.get(actor, userId);
  }

  async removeFromWedding(
    actor: WeddingActor,
    userId: string,
    weddingId: string,
  ): Promise<TeamMember> {
    this.assert(actor, 'WRITE');
    const person = await this.member(userId);
    await this.team.removeFromWedding(weddingId, userId);
    await this.history.record({ actor }, weddingId, [
      {
        section: 'ACCESS',
        action: `quitó a ${personName(person)} del equipo de la boda`,
      },
    ]);
    return this.get(actor, userId);
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private assert(actor: WeddingActor, need: 'READ' | 'WRITE') {
    if (!plannerCan(actor, 'team', need))
      throw new WeddingForbiddenError(
        need === 'READ' ? 'team.read' : 'team.write',
      );
  }

  private role(code: string): TeamRoleDef {
    const role = isTeamRole(code) ? teamRole(code) : undefined;
    if (!role) throw new WeddingInvalidError('Ese rol no existe.');
    return role;
  }

  /** Un rol que se puede dar hoy: los retirados siguen existiendo sin acceso. */
  private offered(code: string): TeamRoleDef {
    const role = this.role(code);
    if (!isActiveTeamRole(role.code))
      throw new WeddingInvalidError(
        `El rol ${role.name} ya no se usa: da acceso como administrador o quítalo del equipo.`,
      );
    return role;
  }

  private async member(userId: string): Promise<TeamMemberRow> {
    const row = await this.team.findMember(userId);
    if (!row || !inTeam(row))
      throw new WeddingInvalidError('Esa persona no está en el equipo.');
    return row;
  }

  private async editable(actor: WeddingActor, userId: string) {
    if (userId === actor.userId)
      throw new WeddingInvalidError(
        'No puedes cambiar tu propio acceso: pídeselo a otra persona administradora.',
      );
    const row = await this.member(userId);
    if (teamRoleOf(row) === PLATFORM_ADMIN_ROLE)
      throw new WeddingInvalidError(
        'Su acceso viene de la plataforma: se cambia en Ajustes avanzados › Usuarios.',
      );
    return row;
  }

  private view(
    actor: WeddingActor,
    r: TeamMemberRow,
    weddings: TeamWedding[],
  ): TeamMember {
    const role = teamRoleOf(r);
    return {
      id: r.id,
      email: r.email,
      firstName: r.firstName,
      lastName: r.lastName,
      name: personName(r),
      isActive: r.isActive,
      lastLoginAt: r.lastLoginAt,
      pending: r.lastLoginAt === null && !r.hasPassword,
      role,
      editable:
        plannerCan(actor, 'team', 'WRITE') &&
        r.id !== actor.userId &&
        role !== PLATFORM_ADMIN_ROLE,
      weddings,
    };
  }

  private async sendInvite(userId: string, role: TeamRoleDef | null) {
    const user = await this.actors.findUser(userId);
    if (!user) return;
    await this.magicLink.send(user, {
      subject: 'Tu acceso al equipo de Unaly',
      title: 'Ya formas parte del equipo',
      intro: `Te han dado acceso al backoffice de Unaly${role ? ` con el rol ${role.name}` : ''}. Entra con este enlace; después podrás pedir otro desde la pantalla de acceso cuando lo necesites.`,
      cta: 'Entrar en Unaly',
    });
  }
}

/** Rol con el que aparece: el primero de bodas que tenga, o el de plataforma. */
export function teamRoleOf(
  r: Pick<TeamMemberRow, 'roleCodes'>,
): TeamRoleCode | typeof PLATFORM_ADMIN_ROLE {
  const own = TEAM_ROLE_CODES.find((c) => r.roleCodes.includes(c));
  return own ?? PLATFORM_ADMIN_ROLE;
}

function inTeam(r: Pick<TeamMemberRow, 'roleCodes'>): boolean {
  return r.roleCodes.some((c) => isTeamRole(c) || c === PLATFORM_ADMIN_ROLE);
}
