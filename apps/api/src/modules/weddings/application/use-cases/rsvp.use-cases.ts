import { Inject, Injectable } from '@nestjs/common';
import {
  WeddingInvalidError,
  WeddingRsvpClosedError,
  WeddingRsvpNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  rsvpOpen,
  type GuestAgeGroup,
  type RsvpStatus,
} from '../../domain/services/guests';
import {
  WEDDING_GUEST_REPOSITORY,
  type AllergenRef,
  type GuestData,
  type WeddingGuestRepositoryPort,
} from '../ports/wedding-guest-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';

import { DeliveriesUseCases } from './deliveries.use-cases';

/** Lo que ve un invitado al abrir su enlace: sin datos internos de la boda. */
export interface RsvpView {
  wedding: {
    coupleNames: string;
    date: Date | null;
    venueName: string | null;
    venueCity: string | null;
    rsvpDeadline: Date | null;
  };
  group: {
    name: string;
    allowedPlusOnes: number;
    respondedAt: Date | null;
    responseNote: string | null;
  };
  guests: {
    id: string;
    firstName: string;
    lastName: string | null;
    ageGroup: GuestAgeGroup;
    isPlusOne: boolean;
    rsvpStatus: RsvpStatus;
    dietaryNotes: string | null;
    needsBus: boolean;
    allergenIds: string[];
  }[];
  allergens: AllergenRef[];
  isOpen: boolean;
}

export interface RsvpSubmitInput {
  guests: {
    id: string;
    attending: boolean;
    dietaryNotes?: string | null;
    needsBus?: boolean;
    allergenIds?: string[];
  }[];
  plusOnes?: {
    firstName: string;
    lastName?: string | null;
    ageGroup?: GuestAgeGroup;
    dietaryNotes?: string | null;
    needsBus?: boolean;
    allergenIds?: string[];
  }[];
  note?: string | null;
}

const clean = (v: string | null | undefined): string | null => {
  const t = v?.trim();
  return t ? t : null;
};

/**
 * Confirmación de asistencia desde la web pública, con el enlace del grupo.
 * Sin sesión: el token es la credencial, así que solo se exponen los datos
 * que el grupo necesita para responder.
 */
@Injectable()
export class RsvpUseCases {
  constructor(
    @Inject(WEDDING_GUEST_REPOSITORY)
    private readonly guests: WeddingGuestRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    private readonly deliveries: DeliveriesUseCases,
  ) {}

  async view(token: string): Promise<RsvpView> {
    const { group, wedding } = await this.load(token);
    if (!group.respondedAt) await this.guests.markOpened(group.id);
    const allergens = await this.guests.listAllergens();
    return {
      wedding: {
        coupleNames: `${wedding.partnerAName} y ${wedding.partnerBName}`,
        date: wedding.date,
        venueName: wedding.venue?.name ?? null,
        venueCity: wedding.venue?.city ?? null,
        rsvpDeadline: wedding.rsvpDeadline,
      },
      group: {
        name: group.name,
        allowedPlusOnes: group.allowedPlusOnes,
        respondedAt: group.respondedAt,
        responseNote: group.responseNote,
      },
      guests: group.guests.map((g) => ({
        id: g.id,
        firstName: g.firstName,
        lastName: g.lastName,
        ageGroup: g.ageGroup,
        isPlusOne: g.isPlusOne,
        rsvpStatus: g.rsvpStatus,
        dietaryNotes: g.dietaryNotes,
        needsBus: g.needsBus,
        allergenIds: g.allergens.map((a) => a.id),
      })),
      allergens,
      isOpen: rsvpOpen(wedding.rsvpDeadline),
    };
  }

  async submit(token: string, input: RsvpSubmitInput): Promise<RsvpView> {
    const { group, wedding } = await this.load(token);
    if (!rsvpOpen(wedding.rsvpDeadline)) {
      throw new WeddingRsvpClosedError(
        wedding.rsvpDeadline!.toISOString().slice(0, 10),
      );
    }
    const invited = group.guests.filter((g) => !g.isPlusOne);
    const byId = new Map(input.guests.map((g) => [g.id, g]));
    if (byId.size !== invited.length || invited.some((g) => !byId.has(g.id))) {
      throw new WeddingInvalidError('Responde por cada persona del grupo.');
    }
    const plusOnes = input.plusOnes ?? [];
    if (plusOnes.length > group.allowedPlusOnes) {
      throw new WeddingInvalidError(
        `Podéis añadir como mucho ${group.allowedPlusOnes} acompañante(s).`,
      );
    }
    const anyAttending = invited.some((g) => byId.get(g.id)!.attending);
    if (plusOnes.length && !anyAttending) {
      throw new WeddingInvalidError(
        'Los acompañantes van con alguien del grupo que asista.',
      );
    }
    const allergenIds = new Set(
      (await this.guests.listAllergens()).map((a) => a.id),
    );
    const validAllergens = (ids: string[] | undefined) =>
      (ids ?? []).filter((id) => allergenIds.has(id));

    const plusOneData: GuestData[] = plusOnes.map((p) => {
      const firstName = p.firstName.trim();
      if (!firstName) {
        throw new WeddingInvalidError('Escribe el nombre del acompañante.');
      }
      return {
        firstName,
        lastName: clean(p.lastName),
        email: null,
        phone: null,
        ageGroup: p.ageGroup ?? 'ADULT',
        isPlusOne: true,
        rsvpStatus: 'ATTENDING',
        dietaryNotes: clean(p.dietaryNotes),
        needsBus: p.needsBus ?? false,
        notes: null,
        allergenIds: validAllergens(p.allergenIds),
        menuId: null,
      };
    });

    await this.guests.applyRsvp(
      group.id,
      group.weddingId,
      invited.map((g) => {
        const a = byId.get(g.id)!;
        return {
          guestId: g.id,
          rsvpStatus: a.attending ? 'ATTENDING' : 'DECLINED',
          dietaryNotes: a.attending ? clean(a.dietaryNotes) : null,
          needsBus: a.attending && (a.needsBus ?? false),
          allergenIds: a.attending ? validAllergens(a.allergenIds) : [],
        };
      }),
      plusOneData,
      clean(input.note),
    );
    await this.deliveries.guestsChanged(group.weddingId);
    return this.view(token);
  }

  private async load(token: string) {
    const group = token ? await this.guests.findGroupByToken(token) : null;
    if (!group) throw new WeddingRsvpNotFoundError();
    const wedding = await this.weddings.findById(group.weddingId);
    if (!wedding || wedding.status === 'CANCELLED') {
      throw new WeddingRsvpNotFoundError();
    }
    return { group, wedding };
  }
}
