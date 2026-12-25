import { Inject, Injectable } from '@nestjs/common';
import { MagicLinkUseCase } from '../../../iam/application/use-cases/magic-link.use-case';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingVenueNotFoundError,
  WeddingVenueSpaceNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  canEditVenue,
  canSeeVenue,
  plannerCan,
  plannerMay,
  venueRoleOf,
  slugify,
  type VenueMemberRole,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_VENUE_REPOSITORY,
  type DayAvailability,
  type VenueDetail,
  type VenueListItem,
  type VenueMember,
  type VenueSpace,
  type VenueSpaceWriteData,
  type VenueWriteData,
  type WeddingVenueRepositoryPort,
} from '../ports/wedding-venue-repository.port';
import { WeddingActorResolver } from './wedding-actor.resolver';

export type VenueInput = Omit<VenueWriteData, 'slug'>;

export interface VenueMemberInput {
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: VenueMemberRole;
}

export interface VenueAvailabilityItem {
  venueId: string;
  name: string;
  city: string | null;
  maxCapacity: number | null;
  status: DayAvailability;
}

/** Alta y gestión de fincas, sus espacios y su equipo con acceso. */
/** Lo que se enseña: sin la comisión a quien no la puede ver. */
export type Shown<T extends VenueListItem> = Omit<T, 'commissionBps'> & {
  commissionBps: number | null;
};

@Injectable()
export class VenuesUseCases {
  constructor(
    @Inject(WEDDING_VENUE_REPOSITORY)
    private readonly venues: WeddingVenueRepositoryPort,
    private readonly actors: WeddingActorResolver,
    private readonly magicLink: MagicLinkUseCase,
  ) {}

  // ── Fincas ─────────────────────────────────────────────────────────────

  async list(
    actor: WeddingActor,
    filter: { q?: string; isActive?: boolean },
  ): Promise<Shown<VenueListItem>[]> {
    if (plannerCan(actor, 'venues', 'READ'))
      return (await this.venues.list(filter)).map((v) => this.shown(actor, v));
    if (!actor.venues.length) return [];
    return this.venues.list({
      ...filter,
      venueIds: actor.venues.map((v) => v.venueId),
    });
  }

  async get(actor: WeddingActor, id: string): Promise<Shown<VenueDetail>> {
    return this.shown(actor, await this.visible(actor, id));
  }

  private shown<T extends VenueListItem>(actor: WeddingActor, v: T): Shown<T> {
    const sees =
      plannerMay(actor, 'commission') || venueRoleOf(actor, v.id) !== null;
    return sees ? v : { ...v, commissionBps: null };
  }

  private async visible(actor: WeddingActor, id: string): Promise<VenueDetail> {
    if (!canSeeVenue(actor, id)) throw new WeddingVenueNotFoundError(id);
    const venue = await this.venues.findById(id);
    if (!venue) throw new WeddingVenueNotFoundError(id);
    return venue;
  }

  async create(
    actor: WeddingActor,
    input: VenueInput,
  ): Promise<Shown<VenueDetail>> {
    if (!plannerCan(actor, 'venues', 'WRITE'))
      throw new WeddingForbiddenError('venue.create');
    const data = this.clean(input);
    const id = await this.venues.create({
      ...data,
      slug: await this.uniqueSlug(data.name),
    });
    return this.get(actor, id);
  }

  async update(
    actor: WeddingActor,
    id: string,
    input: Partial<VenueInput>,
  ): Promise<Shown<VenueDetail>> {
    const current = await this.visible(actor, id);
    if (!canEditVenue(actor, id))
      throw new WeddingForbiddenError('venue.update');
    const data = this.clean({
      name: input.name ?? current.name,
      legalName:
        input.legalName !== undefined ? input.legalName : current.legalName,
      taxId: input.taxId !== undefined ? input.taxId : current.taxId,
      email: input.email !== undefined ? input.email : current.email,
      phone: input.phone !== undefined ? input.phone : current.phone,
      address: input.address !== undefined ? input.address : current.address,
      city: input.city !== undefined ? input.city : current.city,
      description:
        input.description !== undefined
          ? input.description
          : current.description,
      maxCapacity:
        input.maxCapacity !== undefined
          ? input.maxCapacity
          : current.maxCapacity,
      commissionBps: input.commissionBps ?? current.commissionBps,
      isActive: input.isActive ?? current.isActive,
    });
    // La comisión y dar de baja la finca son cosa del organizador.
    if (!plannerCan(actor, 'venues', 'WRITE')) {
      data.commissionBps = current.commissionBps;
      data.isActive = current.isActive;
    } else if (!plannerMay(actor, 'commission')) {
      data.commissionBps = current.commissionBps;
    }
    const slug =
      data.name === current.name
        ? current.slug
        : await this.uniqueSlug(data.name, id);
    await this.venues.update(id, { ...data, slug });
    return this.get(actor, id);
  }

  /** Estado de todas las fincas activas para una fecha (alta de boda). */
  async availability(
    actor: WeddingActor,
    date: Date,
    exceptWeddingId?: string,
  ): Promise<VenueAvailabilityItem[]> {
    // Al dar de alta o mover una boda se elige finca por fecha.
    if (
      !plannerCan(actor, 'weddings', 'WRITE') &&
      !plannerCan(actor, 'venues', 'READ')
    )
      throw new WeddingForbiddenError('venue.availability');
    const [venues, status] = await Promise.all([
      this.venues.list({ isActive: true }),
      this.venues.availabilityOn(date, exceptWeddingId),
    ]);
    return venues.map((v) => ({
      venueId: v.id,
      name: v.name,
      city: v.city,
      maxCapacity: v.maxCapacity,
      status: status.get(v.id) ?? 'FREE',
    }));
  }

  // ── Espacios ───────────────────────────────────────────────────────────

  async listSpaces(
    actor: WeddingActor,
    venueId: string,
  ): Promise<VenueSpace[]> {
    await this.get(actor, venueId);
    return this.venues.listSpaces(venueId);
  }

  async createSpace(
    actor: WeddingActor,
    venueId: string,
    input: VenueSpaceWriteData,
  ): Promise<VenueSpace> {
    await this.assertCanEdit(actor, venueId);
    const id = await this.venues.createSpace(venueId, this.cleanSpace(input));
    return (await this.venues.findSpace(id))!;
  }

  async updateSpace(
    actor: WeddingActor,
    venueId: string,
    spaceId: string,
    input: Partial<VenueSpaceWriteData>,
  ): Promise<VenueSpace> {
    await this.assertCanEdit(actor, venueId);
    const current = await this.assertSpace(venueId, spaceId);
    const merged: VenueSpaceWriteData = {
      name: input.name ?? current.name,
      description:
        input.description !== undefined
          ? input.description
          : current.description,
      isIndoor: input.isIndoor ?? current.isIndoor,
      seatedCapacity:
        input.seatedCapacity !== undefined
          ? input.seatedCapacity
          : current.seatedCapacity,
      standingCapacity:
        input.standingCapacity !== undefined
          ? input.standingCapacity
          : current.standingCapacity,
      sortOrder: input.sortOrder ?? current.sortOrder,
      isActive: input.isActive ?? current.isActive,
    };
    await this.venues.updateSpace(spaceId, this.cleanSpace(merged));
    return (await this.venues.findSpace(spaceId))!;
  }

  async deleteSpace(
    actor: WeddingActor,
    venueId: string,
    spaceId: string,
  ): Promise<'deleted' | 'deactivated'> {
    await this.assertCanEdit(actor, venueId);
    await this.assertSpace(venueId, spaceId);
    return this.venues.deleteSpace(spaceId);
  }

  // ── Equipo de la finca ─────────────────────────────────────────────────

  async listMembers(
    actor: WeddingActor,
    venueId: string,
  ): Promise<VenueMember[]> {
    await this.assertCanEdit(actor, venueId);
    return this.venues.listMembers(venueId);
  }

  /**
   * Da acceso a una persona de la finca. Si no tiene cuenta se crea (sin
   * contraseña) y recibe un email con un enlace para entrar.
   */
  async inviteMember(
    actor: WeddingActor,
    venueId: string,
    input: VenueMemberInput,
  ): Promise<VenueMember[]> {
    const venue = await this.assertCanEdit(actor, venueId);
    const user = await this.actors.findOrCreateUser({
      email: input.email,
      userType: 'BACKOFFICE',
      firstName: input.firstName?.trim() || null,
      lastName: input.lastName?.trim() || null,
    });
    await this.venues.upsertMember(venueId, user.id, input.role);
    await this.magicLink.send(user, {
      subject: `Acceso al portal de ${venue.name}`,
      title: `Ya tienes acceso a ${venue.name}`,
      intro: `Te han dado acceso al portal de la finca ${venue.name}, donde verás sus bodas, espacios y fechas. Entra con este enlace; después podrás pedir otro desde la pantalla de acceso cuando lo necesites.`,
      cta: 'Entrar al portal',
    });
    return this.venues.listMembers(venueId);
  }

  async removeMember(
    actor: WeddingActor,
    venueId: string,
    userId: string,
  ): Promise<void> {
    await this.assertCanEdit(actor, venueId);
    if (userId === actor.userId && !plannerCan(actor, 'venues', 'WRITE')) {
      throw new WeddingInvalidError('No puedes quitarte el acceso a ti mismo.');
    }
    await this.venues.removeMember(venueId, userId);
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private async assertCanEdit(actor: WeddingActor, venueId: string) {
    const venue = await this.get(actor, venueId);
    if (!canEditVenue(actor, venueId))
      throw new WeddingForbiddenError('venue.update');
    return venue;
  }

  private async assertSpace(venueId: string, spaceId: string) {
    const space = await this.venues.findSpace(spaceId);
    if (!space || space.venueId !== venueId) {
      throw new WeddingVenueSpaceNotFoundError(spaceId);
    }
    return space;
  }

  private async uniqueSlug(name: string, exceptId?: string): Promise<string> {
    const base = slugify(name) || 'finca';
    let slug = base;
    for (let i = 2; await this.venues.slugExists(slug, exceptId); i += 1) {
      slug = `${base}-${i}`;
    }
    return slug;
  }

  private clean(input: VenueInput): VenueInput {
    const name = input.name.trim();
    if (!name) throw new WeddingInvalidError('La finca necesita un nombre.');
    const text = (v: string | null) => (v?.trim() ? v.trim() : null);
    return {
      ...input,
      name,
      legalName: text(input.legalName),
      taxId: text(input.taxId),
      email: text(input.email)?.toLowerCase() ?? null,
      phone: text(input.phone),
      address: text(input.address),
      city: text(input.city),
      description: text(input.description),
    };
  }

  private cleanSpace(input: VenueSpaceWriteData): VenueSpaceWriteData {
    const name = input.name.trim();
    if (!name) throw new WeddingInvalidError('El espacio necesita un nombre.');
    return {
      ...input,
      name,
      description: input.description?.trim() || null,
    };
  }
}
