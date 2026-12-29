import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import type {
  Offer,
  OfferCode,
  OfferContent,
  OfferDateStatus,
  OfferListItem,
  OfferPricing,
  OfferPricingData,
  OfferSaveResult,
  OfferSignature,
  OfferVenue,
  WeddingOfferRepositoryPort,
} from '../../application/ports/wedding-offer-repository.port';
import {
  DEFAULT_VALIDITY_DAYS,
  type OfferAnswer,
  type OfferEventKind,
  type OfferLine,
} from '../../domain/services/offers';
import { offerFacts } from '../../domain/services/couple-budget';

type Tx = Prisma.TransactionClient;

const venueSelect = {
  id: true,
  name: true,
  legalName: true,
  taxId: true,
  address: true,
  city: true,
  phone: true,
  email: true,
} satisfies Prisma.WeddingVenueSelect;

const event = {
  select: { kind: true, text: true, createdAt: true },
  orderBy: { createdAt: 'desc' as const },
};

const include = {
  venue: { select: venueSelect },
  signedFile: { select: { id: true, storageKey: true } },
  events: event,
} satisfies Prisma.WeddingVenueOfferInclude;

type Row = Prisma.WeddingVenueOfferGetPayload<{ include: typeof include }>;

const LIST_LIMIT = 500;
/** Bodas que ocupan la fecha: una solicitud todavía no. */
const OCCUPYING = ['BOOKED', 'CELEBRATED', 'CLOSED'] as const;

const toDay = (d: Date) => d.toISOString().slice(0, 10);
const day = (d: Date | null) => (d ? toDay(d) : null);

@Injectable()
export class PrismaWeddingOfferRepository implements WeddingOfferRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  // ── Precios y condiciones ──────────────────────────────────────────────

  venue(venueId: string): Promise<OfferVenue | null> {
    return this.prisma.weddingVenue.findUnique({
      where: { id: venueId },
      select: venueSelect,
    });
  }

  async pricing(venueId: string): Promise<OfferPricing> {
    const [spaces, menus, extras, terms] = await Promise.all([
      this.prisma.weddingVenueSpace.findMany({
        where: { venueId, isActive: true },
        select: { id: true, name: true, priceCents: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.weddingMenu.findMany({
        // Solo la carta: los de una boda son copias suyas.
        where: { venueId, weddingId: null, isActive: true, kind: 'ADULT' },
        select: {
          id: true,
          name: true,
          pricePerPersonCents: true,
          minGuests: true,
          description: true,
          dishes: {
            select: { dish: { select: { name: true } } },
            orderBy: { sortOrder: 'asc' },
          },
        },
        orderBy: [{ pricePerPersonCents: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.weddingVenueExtra.findMany({
        where: { venueId },
        select: { id: true, name: true, priceCents: true, perGuest: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.weddingVenueOfferTerms.findUnique({ where: { venueId } }),
    ]);
    return {
      spaces,
      menus: menus.map((m) => ({
        id: m.id,
        name: m.name,
        priceCents: m.pricePerPersonCents,
        minGuests: m.minGuests,
        detail:
          [m.description?.trim(), m.dishes.map((d) => d.dish.name).join(', ')]
            .filter(Boolean)
            .join('\n') || null,
      })),
      extras,
      terms: {
        validityDays: terms?.validityDays ?? DEFAULT_VALIDITY_DAYS,
        asksSignature: terms?.asksSignature ?? false,
        depositCents: terms?.depositCents ?? null,
        cancellationText: terms?.cancellationText ?? null,
        paymentText: terms?.paymentText ?? null,
      },
    };
  }

  async savePricing(venueId: string, data: OfferPricingData): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      for (const s of data.spaces)
        await tx.weddingVenueSpace.updateMany({
          where: { id: s.id, venueId },
          data: { priceCents: s.priceCents },
        });
      for (const m of data.menus)
        await tx.weddingMenu.updateMany({
          where: { id: m.id, venueId, weddingId: null },
          data: { minGuests: m.minGuests },
        });
      const kept = data.extras.flatMap((e) => e.id ?? []);
      await tx.weddingVenueExtra.deleteMany({
        where: { venueId, id: { notIn: kept } },
      });
      for (const [sortOrder, { id, ...e }] of data.extras.entries()) {
        const { count } = id
          ? await tx.weddingVenueExtra.updateMany({
              where: { id, venueId },
              data: { ...e, sortOrder },
            })
          : { count: 0 };
        if (!count)
          await tx.weddingVenueExtra.create({
            data: { ...e, venueId, sortOrder },
          });
      }
      await tx.weddingVenueOfferTerms.upsert({
        where: { venueId },
        create: { venueId, ...data.terms },
        update: data.terms,
      });
    });
  }

  // ── La fecha ───────────────────────────────────────────────────────────

  dateStatus(
    venueId: string,
    date: string,
    exceptOfferId: string | null,
    now: Date,
  ): Promise<OfferDateStatus> {
    return this.dateIn(this.prisma, venueId, date, exceptOfferId, now);
  }

  private async dateIn(
    tx: Tx,
    venueId: string,
    date: string,
    exceptOfferId: string | null,
    now: Date,
  ): Promise<OfferDateStatus> {
    const [weddings, days] = await Promise.all([
      tx.wedding.count({
        where: {
          venueId,
          date: new Date(date),
          deletedAt: null,
          status: { in: [...OCCUPYING] },
        },
      }),
      tx.weddingVenueAvailability.findMany({
        where: { venueId, spaceId: null, date: new Date(date) },
        select: { status: true, holdUntil: true, offerId: true },
      }),
    ]);
    if (weddings) return 'BOOKED';
    const others = days.filter(
      (d) => !exceptOfferId || d.offerId !== exceptOfferId,
    );
    if (others.some((d) => d.status === 'BOOKED')) return 'BOOKED';
    if (others.some((d) => d.status === 'BLOCKED')) return 'BLOCKED';
    return others.some(
      (d) => d.status === 'HOLD' && (!d.holdUntil || d.holdUntil > now),
    )
      ? 'HELD'
      : 'FREE';
  }

  /** De una en una por finca: nadie más mira ni cambia la fecha entre medias. */
  private async lockVenue(tx: Tx, venueId: string): Promise<void> {
    await tx.$queryRaw`SELECT id FROM wedding_venue WHERE id = ${venueId} FOR UPDATE`;
  }

  /** Ocupa la fecha para el presupuesto; antes hay que saber que está libre. */
  private async take(
    tx: Tx,
    offer: { id: string; venueId: string; coupleNames: string },
    date: string,
    holdUntil: Date | null,
  ): Promise<void> {
    // Lo que queda en ese día ya no ocupa: reservas caducadas o «libre».
    await tx.weddingVenueAvailability.deleteMany({
      where: { venueId: offer.venueId, spaceId: null, date: new Date(date) },
    });
    await tx.weddingVenueAvailability.create({
      data: {
        venueId: offer.venueId,
        date: new Date(date),
        status: holdUntil ? 'HOLD' : 'BOOKED',
        holdUntil,
        offerId: offer.id,
        notes: `Presupuesto de ${offer.coupleNames}`,
      },
    });
  }

  // ── Presupuestos ───────────────────────────────────────────────────────

  async list(venueId: string, toldOnly: boolean): Promise<OfferListItem[]> {
    const rows = await this.prisma.weddingVenueOffer.findMany({
      where: { venueId, ...(toldOnly ? { toldAt: { not: null } } : {}) },
      select: {
        id: true,
        coupleNames: true,
        date: true,
        guests: true,
        totalCents: true,
        status: true,
        validUntil: true,
        viewedAt: true,
        interestedAt: true,
        acceptedAt: true,
        declinedAt: true,
        weddingId: true,
        events: { ...event, take: 1 },
      },
      orderBy: { updatedAt: 'desc' },
      take: LIST_LIMIT,
    });
    return rows.map(({ events, ...r }) => ({
      ...r,
      date: day(r.date),
      validUntil: toDay(r.validUntil),
      lastEvent: events[0] ?? null,
    }));
  }

  async find(id: string): Promise<Offer | null> {
    const r = await this.prisma.weddingVenueOffer.findUnique({
      where: { id },
      include,
    });
    return r && toOffer(r);
  }

  async findByToken(token: string): Promise<Offer | null> {
    const r = await this.prisma.weddingVenueOffer.findUnique({
      where: { token },
      include,
    });
    return r && toOffer(r);
  }

  async create(
    venueId: string,
    token: string,
    content: OfferContent,
  ): Promise<string> {
    const { id } = await this.prisma.weddingVenueOffer.create({
      data: {
        ...toData(content),
        venueId,
        token,
        events: { create: { kind: 'CREATED' } },
      },
      select: { id: true },
    });
    return id;
  }

  save(
    offer: Pick<Offer, 'id' | 'revision' | 'venueId'>,
    content: OfferContent,
    opts: {
      status: 'DRAFT' | 'SENT';
      event: OfferEventKind | null;
      holdUntil: Date | null;
      keepsAnswer?: boolean;
      now: Date;
    },
  ): Promise<OfferSaveResult> {
    const { id, venueId } = offer;
    return this.prisma.$transaction(async (tx) => {
      await this.lockVenue(tx, venueId);
      if (
        opts.holdUntil &&
        content.date &&
        (await this.dateIn(tx, venueId, content.date, id, opts.now)) !== 'FREE'
      )
        return 'DATE_TAKEN';
      const { count } = await tx.weddingVenueOffer.updateMany({
        where: {
          id,
          revision: offer.revision,
          status: { in: ['DRAFT', 'SENT'] },
          weddingId: null,
        },
        data: {
          ...toData(content),
          revision: { increment: 1 },
          status: opts.status,
          ...(opts.status === 'SENT' ? { sentAt: opts.now } : {}),
          ...(opts.keepsAnswer
            ? {}
            : {
                viewedAt: null,
                interestedAt: null,
                acceptedAt: null,
                declinedAt: null,
              }),
          // Lo que se le pasó a la organización era lo de antes.
          toldAt: null,
        },
      });
      if (!count) return 'STALE';
      await tx.weddingQuote.updateMany({
        where: { offerId: id },
        data: savedQuote(content),
      });
      await tx.weddingVenueOfferCode.deleteMany({ where: { offerId: id } });
      await tx.weddingVenueAvailability.deleteMany({ where: { offerId: id } });
      if (opts.holdUntil && content.date)
        await this.take(
          tx,
          { id, venueId, coupleNames: content.coupleNames },
          content.date,
          opts.holdUntil,
        );
      if (opts.event)
        await tx.weddingVenueOfferEvent.create({
          data: { offerId: id, kind: opts.event },
        });
      return 'OK';
    });
  }

  remove(id: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const where = {
        id,
        status: { in: ['DRAFT', 'SENT'] },
        weddingId: null,
      } satisfies Prisma.WeddingVenueOfferWhereInput;
      // Antes que el presupuesto: al borrarlo, el día se quedaría sin dueño.
      await tx.weddingVenueAvailability.deleteMany({
        where: { offer: where, weddingId: null },
      });
      const { count } = await tx.weddingVenueOffer.deleteMany({ where });
      return count > 0;
    });
  }

  async emailed(id: string, email: string, at: Date): Promise<void> {
    await this.prisma.weddingVenueOffer.update({
      where: { id },
      data: {
        contactEmail: email,
        events: { create: { kind: 'SENT', text: 'EMAIL', createdAt: at } },
      },
    });
  }

  async event(
    id: string,
    kind: OfferEventKind,
    text: string | null,
  ): Promise<void> {
    // Por `update`: así sube también en la lista de la finca.
    await this.prisma.weddingVenueOffer.update({
      where: { id },
      data: { updatedAt: new Date(), events: { create: { kind, text } } },
    });
  }

  markFirst(
    id: string,
    what: 'viewedAt' | 'interestedAt' | 'toldAt',
    at: Date,
  ): Promise<boolean> {
    const kind = {
      viewedAt: 'VIEWED',
      interestedAt: 'INTERESTED',
      toldAt: 'ORGANIZATION_TOLD',
    } as const;
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.weddingVenueOffer.updateMany({
        where: { id, [what]: null },
        data: { [what]: at },
      });
      if (count)
        await tx.weddingVenueOfferEvent.create({
          data: { offerId: id, kind: kind[what], createdAt: at },
        });
      return count > 0;
    });
  }

  answer(
    offer: Pick<Offer, 'id' | 'revision'>,
    answer: OfferAnswer,
    at: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.weddingVenueOffer.updateMany({
        where: {
          id: offer.id,
          revision: offer.revision,
          status: 'SENT',
          weddingId: null,
        },
        data: {
          acceptedAt: answer === 'ACCEPTED' ? at : null,
          declinedAt: answer === 'DECLINED' ? at : null,
          // Lo que se le pasó a la organización ya no vale.
          ...(answer === 'DECLINED' ? { toldAt: null } : {}),
        },
      });
      if (count)
        await tx.weddingVenueOfferEvent.create({
          data: { offerId: offer.id, kind: answer, createdAt: at },
        });
      return count > 0;
    });
  }

  async savedIn(id: string) {
    const q = await this.prisma.weddingQuote.findUnique({
      where: { offerId: id },
      select: { id: true, budgetItem: { select: { weddingId: true } } },
    });
    return q && { quoteId: q.id, weddingId: q.budgetItem.weddingId };
  }

  async setDepositPaid(id: string, at: Date | null): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.weddingVenueOffer.update({
        where: { id },
        data: { depositPaidAt: at },
      });
      await tx.weddingVenueOfferEvent.deleteMany({
        where: { offerId: id, kind: 'DEPOSIT_PAID' },
      });
      if (at)
        await tx.weddingVenueOfferEvent.create({
          data: { offerId: id, kind: 'DEPOSIT_PAID', createdAt: at },
        });
    });
  }

  countMessages(id: string): Promise<number> {
    return this.prisma.weddingVenueOfferEvent.count({
      where: { offerId: id, kind: 'MESSAGE' },
    });
  }

  // ── Firma ──────────────────────────────────────────────────────────────

  code(offerId: string): Promise<OfferCode | null> {
    return this.prisma.weddingVenueOfferCode.findUnique({
      where: { offerId },
      omit: { offerId: true },
    });
  }

  async saveCode(offerId: string, code: OfferCode): Promise<void> {
    await this.prisma.weddingVenueOfferCode.upsert({
      where: { offerId },
      create: { offerId, ...code },
      update: code,
    });
  }

  async useAttempt(offerId: string, max: number): Promise<boolean> {
    const { count } = await this.prisma.weddingVenueOfferCode.updateMany({
      where: { offerId, attempts: { lt: max } },
      data: { attempts: { increment: 1 } },
    });
    return count > 0;
  }

  sign(
    offer: Pick<Offer, 'id' | 'revision' | 'venueId' | 'date' | 'coupleNames'>,
    s: OfferSignature & { fileId: string; hash: string },
  ): Promise<OfferSaveResult> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockVenue(tx, offer.venueId);
      const { id, venueId, date } = offer;
      if (!date || (await this.dateIn(tx, venueId, date, id, s.at)) !== 'FREE')
        return 'DATE_TAKEN';
      const { count } = await tx.weddingVenueOffer.updateMany({
        where: { id, revision: offer.revision, status: 'SENT' },
        data: {
          status: 'SIGNED',
          signedAt: s.at,
          signerName: s.name,
          signerIdNumber: s.idNumber,
          signerEmail: s.email,
          signerIp: s.ip,
          signerUserAgent: s.userAgent,
          signedFileId: s.fileId,
          signedHash: s.hash,
        },
      });
      if (!count) return 'STALE';
      await tx.weddingVenueOfferCode.deleteMany({ where: { offerId: id } });
      await tx.weddingVenueAvailability.deleteMany({ where: { offerId: id } });
      await this.take(tx, offer, date, null);
      await tx.weddingVenueOfferEvent.create({
        data: { offerId: id, kind: 'SIGNED', createdAt: s.at },
      });
      return 'OK';
    });
  }

  cancel(id: string, at: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.weddingVenueOffer.updateMany({
        where: { id, status: 'SIGNED', weddingId: null },
        data: { status: 'CANCELLED', cancelledAt: at },
      });
      if (!count) return false;
      await tx.weddingVenueAvailability.deleteMany({
        where: { offerId: id, weddingId: null },
      });
      await tx.weddingVenueOfferEvent.create({
        data: { offerId: id, kind: 'CANCELLED', createdAt: at },
      });
      return true;
    });
  }

  async managers(venueId: string): Promise<string[]> {
    const rows = await this.prisma.weddingVenueMember.findMany({
      where: { venueId, role: 'MANAGER', user: { isActive: true } },
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
  }

  // ── Borrado ────────────────────────────────────────────────────────────

  async forgetUnsigned(before: Date): Promise<number> {
    const { count } = await this.prisma.weddingVenueOffer.deleteMany({
      where: {
        // Los que ya son una boda se borran con los datos de la boda.
        weddingId: null,
        OR: [
          { status: 'SENT', validUntil: { lt: before } },
          {
            status: 'DRAFT',
            validUntil: { lt: before },
            updatedAt: { lt: before },
          },
        ],
      },
    });
    return count;
  }

  async signedWithoutWedding() {
    const rows = await this.prisma.weddingVenueOffer.findMany({
      where: { status: { in: ['SIGNED', 'CANCELLED'] }, weddingId: null },
      select: { id: true, date: true, cancelledAt: true },
    });
    return rows.map((r) => ({ ...r, date: day(r.date) }));
  }

  async erase(id: string): Promise<void> {
    await this.prisma.$transaction((tx) => eraseOffers(tx, { id }));
  }
}

/** Borra los presupuestos y deja sus PDF firmados en la cola de borrado. */
export async function eraseOffers(
  tx: Tx,
  where: Prisma.WeddingVenueOfferWhereInput,
): Promise<void> {
  const rows = await tx.weddingVenueOffer.findMany({
    where,
    select: { id: true, signedFileId: true },
  });
  if (!rows.length) return;
  const offerId = { in: rows.map((r) => r.id) };
  // La nota del día lleva el nombre de la pareja.
  await tx.weddingVenueAvailability.updateMany({
    where: { offerId },
    data: { notes: null },
  });
  await tx.weddingVenueOffer.deleteMany({ where: { id: offerId } });
  await tx.weddingFilePurge.createMany({
    data: rows.flatMap((r) =>
      r.signedFileId ? [{ fileId: r.signedFileId }] : [],
    ),
    skipDuplicates: true,
  });
}

/** Lo que la pareja ve del presupuesto entre sus opciones. */
export const savedQuote = (
  o: Pick<
    OfferContent,
    'totalCents' | 'validUntil' | 'guests' | 'lines' | 'depositCents'
  >,
) => ({
  amountCents: o.totalCents,
  // Las fincas presupuestan con el IVA dentro.
  includesVat: true,
  vatBps: null,
  validUntil: new Date(o.validUntil),
  highlights: offerFacts(o) as unknown as Prisma.InputJsonValue,
});

function toData(c: OfferContent) {
  return {
    ...c,
    date: c.date ? new Date(c.date) : null,
    validUntil: new Date(c.validUntil),
    lines: c.lines as unknown as Prisma.InputJsonValue,
  };
}

function toOffer(r: Row): Offer {
  return {
    id: r.id,
    venueId: r.venueId,
    venue: r.venue,
    status: r.status,
    token: r.token,
    coupleNames: r.coupleNames,
    contactEmail: r.contactEmail,
    date: day(r.date),
    guests: r.guests,
    lines: r.lines as unknown as OfferLine[],
    discountCents: r.discountCents,
    totalCents: r.totalCents,
    validUntil: toDay(r.validUntil),
    asksSignature: r.asksSignature,
    holdsDate: r.holdsDate,
    depositCents: r.depositCents,
    cancellationText: r.cancellationText,
    paymentText: r.paymentText,
    revision: r.revision,
    sentAt: r.sentAt,
    viewedAt: r.viewedAt,
    interestedAt: r.interestedAt,
    acceptedAt: r.acceptedAt,
    declinedAt: r.declinedAt,
    signature: r.signedAt && {
      at: r.signedAt,
      name: r.signerName ?? '',
      idNumber: r.signerIdNumber ?? '',
      email: r.signerEmail ?? '',
      ip: r.signerIp,
      userAgent: r.signerUserAgent,
    },
    signedFile: r.signedFile,
    signedHash: r.signedHash,
    depositPaidAt: r.depositPaidAt,
    toldAt: r.toldAt,
    cancelledAt: r.cancelledAt,
    weddingId: r.weddingId,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    events: r.events,
  };
}
