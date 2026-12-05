import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  USER_REPOSITORY,
  type UserRepositoryPort,
} from '../../../iam/application/ports/user-repository.port';
import { ResolvePermissionUseCase } from '../../../iam/application/use-cases/resolve-permission.use-case';
import { User } from '../../../iam/domain/entities/user.entity';
import { WeddingUserTypeConflictError } from '../../domain/errors/wedding.errors';
import type { WeddingActor } from '../../domain/services/wedding-actor';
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

/**
 * Resuelve el perfil de un usuario en bodas (organizador, finca, novios) y
 * da de alta los usuarios que se invitan desde aquí (novios y equipo de la
 * finca). Usa los puertos de IAM: el usuario es el `User` común.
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
  ) {}

  async resolve(userId: string): Promise<WeddingActor> {
    const [read, write, venues, coupleWeddingIds] = await Promise.all([
      this.permissions.isAllowed(userId, WEDDINGS_SECTION, 'READ'),
      this.permissions.isAllowed(userId, WEDDINGS_SECTION, 'WRITE'),
      this.venues.membershipsOf(userId),
      this.weddings.coupleWeddingIdsOf(userId),
    ]);
    return { userId, planner: { read, write }, venues, coupleWeddingIds };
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
