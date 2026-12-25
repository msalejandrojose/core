import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type { Prisma } from '../../../../generated/prisma/client';
import type {
  AssistantPayment,
  AssistantWedding,
  AssistantWeddingDetail,
  AutoItem,
  DraftRow,
  MessageDraftPayload,
  ReminderData,
  ReminderDraftPayload,
  ReminderRow,
  ReminderVisibility,
  VenueDay,
  WeddingAssistantRepositoryPort,
} from '../../application/ports/wedding-assistant-repository.port';
import type { WeddingScope } from '../../domain/services/wedding-actor';

const person = {
  select: { id: true, email: true, firstName: true, lastName: true },
};

const reminderInclude = {
  createdBy: person,
  assignee: person,
  wedding: {
    select: {
      id: true,
      title: true,
      venueId: true,
      venue: { select: { name: true } },
    },
  },
} satisfies Prisma.WeddingReminderInclude;

type ReminderRecord = Prisma.WeddingReminderGetPayload<{
  include: typeof reminderInclude;
}>;

function toReminder(r: ReminderRecord): ReminderRow {
  return {
    id: r.id,
    title: r.title,
    dueAt: r.dueAt,
    audience: r.audience,
    origin: r.origin,
    createdById: r.createdById,
    createdBy: r.createdBy,
    assigneeId: r.assigneeId,
    assignee: r.assignee,
    doneAt: r.doneAt,
    wedding: r.wedding
      ? {
          id: r.wedding.id,
          title: r.wedding.title,
          venueId: r.wedding.venueId,
          venueName: r.wedding.venue?.name ?? null,
        }
      : null,
  };
}

function scopeWhere(scope: WeddingScope): Prisma.WeddingWhereInput {
  // Las bodas de la papelera no las ve nadie.
  if (scope.all) return { deletedAt: null };
  return {
    deletedAt: null,
    OR: [
      ...(scope.venueIds.length ? [{ venueId: { in: scope.venueIds } }] : []),
      ...(scope.weddingIds.length ? [{ id: { in: scope.weddingIds } }] : []),
    ],
  };
}

type DraftRecord = Prisma.WeddingAssistantDraftGetPayload<object>;

function toDraft(d: DraftRecord): DraftRow {
  return {
    id: d.id,
    userId: d.userId,
    conversationId: d.conversationId,
    agentCode: d.agentCode,
    kind: d.kind,
    payload: d.payload as unknown as MessageDraftPayload | ReminderDraftPayload,
    status: d.status,
    resultId: d.resultId,
    createdAt: d.createdAt,
    resolvedAt: d.resolvedAt,
  };
}

const UPCOMING = { not: 'CANCELLED' } as const;

@Injectable()
export class PrismaWeddingAssistantRepository implements WeddingAssistantRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  // ── Recordatorios ──────────────────────────────────────────────────────

  async listReminders(v: ReminderVisibility): Promise<ReminderRow[]> {
    const or: Prisma.WeddingReminderWhereInput[] = [
      {
        createdById: v.userId,
        OR: [{ weddingId: null }, { wedding: { deletedAt: null } }],
      },
    ];
    if (v.coupleWeddingIds.length) {
      or.push({
        audience: 'COUPLE',
        weddingId: { in: v.coupleWeddingIds },
        OR: [{ assigneeId: null }, { assigneeId: v.userId }],
      });
    }
    if (v.venueIds.length) {
      or.push({
        audience: 'VENUE',
        wedding: { venueId: { in: v.venueIds }, deletedAt: null },
      });
    }
    const rows = await this.prisma.weddingReminder.findMany({
      where: { OR: or },
      include: reminderInclude,
      orderBy: { dueAt: 'asc' },
      take: 500,
    });
    return rows.map(toReminder);
  }

  async findReminder(id: string): Promise<ReminderRow | null> {
    const r = await this.prisma.weddingReminder.findUnique({
      where: { id },
      include: reminderInclude,
    });
    return r ? toReminder(r) : null;
  }

  async createReminder(data: ReminderData): Promise<string> {
    const r = await this.prisma.weddingReminder.create({
      data,
      select: { id: true },
    });
    return r.id;
  }

  async setReminderDone(
    id: string,
    doneAt: Date | null,
    doneById: string | null,
  ): Promise<void> {
    await this.prisma.weddingReminder.update({
      where: { id },
      data: { doneAt, doneById },
    });
  }

  async updateReminder(
    id: string,
    data: { title?: string; dueAt?: Date },
  ): Promise<void> {
    await this.prisma.weddingReminder.update({ where: { id }, data });
  }

  async deleteReminder(id: string): Promise<void> {
    await this.prisma.weddingReminder.delete({ where: { id } });
  }

  async autoItems(
    scope: WeddingScope,
    opts: { amounts: boolean; signerId: string | null; now: Date; until: Date },
  ): Promise<AutoItem[]> {
    const visible = { ...scopeWhere(scope), status: UPCOMING };
    const out: AutoItem[] = [];

    if (opts.amounts) {
      const payments = await this.prisma.weddingPayment.findMany({
        where: {
          status: { in: ['PENDING', 'OVERDUE'] },
          dueDate: { not: null, lte: opts.until },
          wedding: visible,
        },
        select: {
          id: true,
          concept: true,
          amountCents: true,
          dueDate: true,
          wedding: { select: { id: true, title: true } },
        },
        orderBy: { dueDate: 'asc' },
        take: 100,
      });
      for (const p of payments) {
        const euros = new Intl.NumberFormat('es-ES', {
          style: 'currency',
          currency: 'EUR',
          maximumFractionDigits: 0,
        }).format(p.amountCents / 100);
        out.push({
          key: `payment:${p.id}`,
          kind: 'PAYMENT',
          title: `${p.concept} · ${euros}`,
          // Vence ese día a las 10:00 (hora de Madrid, aprox. en UTC).
          dueAt: new Date(p.dueDate!.getTime() + 9 * 3600_000),
          wedding: p.wedding,
        });
      }
    }

    const signatures = await this.prisma.weddingDocumentSignature.findMany({
      where: {
        status: 'PENDING',
        ...(opts.signerId ? { userId: opts.signerId } : {}),
        document: { wedding: visible },
      },
      select: {
        id: true,
        user: person,
        document: {
          select: {
            title: true,
            createdAt: true,
            wedding: { select: { id: true, title: true } },
          },
        },
      },
      take: 100,
    });
    for (const s of signatures) {
      const who = opts.signerId ? '' : ` · ${s.user.firstName ?? s.user.email}`;
      out.push({
        key: `signature:${s.id}`,
        kind: 'SIGNATURE',
        title: `Firmar «${s.document.title}»${who}`,
        dueAt: opts.now,
        wedding: s.document.wedding,
      });
    }

    const rsvp = await this.prisma.wedding.findMany({
      where: {
        ...visible,
        rsvpDeadline: {
          gte: new Date(opts.now.toISOString().slice(0, 10)),
          lte: opts.until,
        },
        guests: { some: { rsvpStatus: 'PENDING' } },
      },
      select: {
        id: true,
        title: true,
        rsvpDeadline: true,
        _count: { select: { guests: { where: { rsvpStatus: 'PENDING' } } } },
      },
      take: 50,
    });
    for (const w of rsvp) {
      const n = w._count.guests;
      out.push({
        key: `rsvp:${w.id}`,
        kind: 'RSVP',
        title: `${n} invitado${n === 1 ? '' : 's'} sin confirmar`,
        dueAt: new Date(w.rsvpDeadline!.getTime() + 9 * 3600_000),
        wedding: { id: w.id, title: w.title },
      });
    }
    return out;
  }

  // ── Lecturas para el asistente ─────────────────────────────────────────

  async weddings(
    scope: WeddingScope,
    filter: { q?: string; from?: Date; to?: Date; limit: number },
  ): Promise<AssistantWedding[]> {
    const q = filter.q?.trim();
    const rows = await this.prisma.wedding.findMany({
      where: {
        AND: [
          scopeWhere(scope),
          { status: UPCOMING },
          filter.from || filter.to
            ? { date: { gte: filter.from, lte: filter.to } }
            : {},
          q
            ? {
                OR: [
                  { title: { contains: q } },
                  { partnerAName: { contains: q } },
                  { partnerBName: { contains: q } },
                  { venue: { name: { contains: q } } },
                ],
              }
            : {},
        ],
      },
      select: {
        id: true,
        title: true,
        date: true,
        status: true,
        estimatedGuests: true,
        venue: { select: { id: true, name: true } },
      },
      orderBy: [{ date: 'asc' }],
      take: filter.limit,
    });
    return this.withGuestCounts(rows);
  }

  private async withGuestCounts<
    T extends {
      id: string;
      title: string;
      date: Date | null;
      status: string;
      estimatedGuests: number | null;
      venue: { id: string; name: string } | null;
    },
  >(rows: T[]): Promise<AssistantWedding[]> {
    if (!rows.length) return [];
    const counts = await this.prisma.weddingGuest.groupBy({
      by: ['weddingId', 'rsvpStatus'],
      where: { weddingId: { in: rows.map((r) => r.id) } },
      _count: { _all: true },
    });
    return rows.map((r) => {
      const mine = counts.filter((c) => c.weddingId === r.id);
      const n = (s: string) =>
        mine.find((c) => c.rsvpStatus === s)?._count._all ?? 0;
      return {
        id: r.id,
        title: r.title,
        date: r.date,
        status: r.status,
        venue: r.venue,
        estimatedGuests: r.estimatedGuests,
        guests: {
          total: mine.reduce((acc, c) => acc + c._count._all, 0),
          attending: n('ATTENDING'),
          pending: n('PENDING'),
        },
      };
    });
  }

  async weddingDetail(id: string): Promise<AssistantWeddingDetail | null> {
    const w = await this.prisma.wedding.findUnique({
      where: { id, deletedAt: null },
      select: {
        id: true,
        title: true,
        date: true,
        status: true,
        estimatedGuests: true,
        rsvpDeadline: true,
        venue: { select: { id: true, name: true } },
        coordinator: person,
        tasks: {
          where: { status: { not: 'DONE' } },
          select: {
            title: true,
            responsible: true,
            status: true,
            dueDate: true,
            visibleToCouple: true,
          },
          orderBy: [{ dueDate: 'asc' }, { sortOrder: 'asc' }],
          take: 40,
        },
        timelineItems: {
          select: { title: true, startsAt: true, visibleToCouple: true },
          orderBy: { startsAt: 'asc' },
          take: 30,
        },
        payments: {
          where: { status: { in: ['PENDING', 'OVERDUE'] } },
          select: {
            concept: true,
            amountCents: true,
            dueDate: true,
            status: true,
            payer: true,
          },
          orderBy: { dueDate: 'asc' },
          take: 30,
        },
        documents: {
          select: {
            title: true,
            signatures: {
              where: { status: 'PENDING' },
              select: { user: person },
            },
          },
        },
      },
    });
    if (!w) return null;
    const [base] = await this.withGuestCounts([w]);
    const [declined, children, dietaryNotes, allergens, menus] =
      await Promise.all([
        this.prisma.weddingGuest.count({
          where: { weddingId: id, rsvpStatus: 'DECLINED' },
        }),
        this.prisma.weddingGuest.count({
          where: {
            weddingId: id,
            rsvpStatus: { not: 'DECLINED' },
            ageGroup: { not: 'ADULT' },
          },
        }),
        this.prisma.weddingGuest.count({
          where: {
            weddingId: id,
            rsvpStatus: { not: 'DECLINED' },
            OR: [
              { dietaryNotes: { not: null } },
              { diet: { not: null } },
              { isPregnant: true },
              { severeAllergy: true },
            ],
          },
        }),
        this.prisma.weddingGuestAllergen.findMany({
          where: {
            guest: { weddingId: id, rsvpStatus: { not: 'DECLINED' } },
          },
          select: { allergen: { select: { name: true } } },
        }),
        this.prisma.weddingGuest.findMany({
          where: {
            weddingId: id,
            rsvpStatus: { not: 'DECLINED' },
            menuId: { not: null },
          },
          select: { menu: { select: { name: true } } },
        }),
      ]);
    const tally = (names: string[]) => {
      const m = new Map<string, number>();
      for (const n of names) m.set(n, (m.get(n) ?? 0) + 1);
      return [...m.entries()].map(([name, count]) => ({ name, count }));
    };
    return {
      ...base,
      rsvpDeadline: w.rsvpDeadline,
      coordinator: w.coordinator,
      guestsDeclined: declined,
      children,
      dietaryNotes,
      allergens: tally(allergens.map((a) => a.allergen.name)),
      menus: tally(menus.map((g) => g.menu!.name)),
      tasks: w.tasks,
      timeline: w.timelineItems,
      payments: w.payments,
      pendingSignatures: w.documents.flatMap((d) =>
        d.signatures.map((s) => ({ document: d.title, signer: s.user })),
      ),
    };
  }

  async payments(
    scope: WeddingScope,
    filter: { from?: Date; to: Date; weddingId?: string },
  ): Promise<AssistantPayment[]> {
    const rows = await this.prisma.weddingPayment.findMany({
      where: {
        status: { in: ['PENDING', 'OVERDUE'] },
        dueDate: { gte: filter.from, lte: filter.to },
        wedding: {
          ...scopeWhere(scope),
          status: UPCOMING,
          ...(filter.weddingId ? { id: filter.weddingId } : {}),
        },
      },
      select: {
        concept: true,
        amountCents: true,
        dueDate: true,
        status: true,
        payer: true,
        wedding: { select: { id: true, title: true } },
      },
      orderBy: { dueDate: 'asc' },
      take: 100,
    });
    return rows;
  }

  async venueDays(venueIds: string[] | null, date: Date): Promise<VenueDay[]> {
    const venues = await this.prisma.weddingVenue.findMany({
      where: {
        isActive: true,
        ...(venueIds ? { id: { in: venueIds } } : {}),
      },
      select: {
        id: true,
        name: true,
        city: true,
        maxCapacity: true,
        weddings: {
          where: { date, deletedAt: null, status: UPCOMING },
          select: { id: true, title: true, status: true },
          take: 1,
        },
        availability: {
          where: { date, spaceId: null },
          select: { status: true, holdUntil: true },
          take: 1,
        },
      },
      orderBy: { name: 'asc' },
      take: 100,
    });
    return venues.map((v) => ({
      venue: {
        id: v.id,
        name: v.name,
        city: v.city,
        maxCapacity: v.maxCapacity,
      },
      wedding: v.weddings[0] ?? null,
      manual: v.availability[0] ?? null,
    }));
  }

  // ── Borradores ─────────────────────────────────────────────────────────

  async createDraft(data: {
    userId: string;
    conversationId: string | null;
    agentCode: string;
    kind: 'MESSAGE' | 'REMINDER';
    payload: MessageDraftPayload | ReminderDraftPayload;
  }): Promise<DraftRow> {
    const d = await this.prisma.weddingAssistantDraft.create({
      data: {
        ...data,
        payload: data.payload as unknown as Prisma.InputJsonValue,
      },
    });
    return toDraft(d);
  }

  async findDraft(id: string): Promise<DraftRow | null> {
    const d = await this.prisma.weddingAssistantDraft.findUnique({
      where: { id },
    });
    return d ? toDraft(d) : null;
  }

  async listDrafts(
    userId: string,
    conversationId: string,
  ): Promise<DraftRow[]> {
    const rows = await this.prisma.weddingAssistantDraft.findMany({
      where: { userId, conversationId },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    return rows.map(toDraft);
  }

  async resolveDraft(
    id: string,
    status: 'DONE' | 'DISCARDED',
    resultId: string | null,
    payload?: MessageDraftPayload | ReminderDraftPayload,
  ): Promise<DraftRow> {
    const d = await this.prisma.weddingAssistantDraft.update({
      where: { id },
      data: {
        status,
        resultId,
        resolvedAt: new Date(),
        ...(payload
          ? { payload: payload as unknown as Prisma.InputJsonValue }
          : {}),
      },
    });
    return toDraft(d);
  }
}
