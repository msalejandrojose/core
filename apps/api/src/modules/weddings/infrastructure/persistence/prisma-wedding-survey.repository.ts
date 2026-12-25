import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type { PersistedFormSchema } from '../../../dynamic-forms/application/validators/field-spec';
import type {
  PastWedding,
  Review,
  ReviewData,
  Survey,
  SurveyChoices,
  SurveyMail,
  SurveyResponse,
  WeddingSurveyRepositoryPort,
} from '../../application/ports/wedding-survey-repository.port';
import type {
  SurveyAnswers,
  SurveyAudience,
  SurveyGroup,
  WithdrawalReason,
} from '../../domain/services/surveys';
import type { WeddingScope } from '../../domain/services/wedding-actor';

const taken = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

const past = {
  id: true,
  title: true,
  partnerAName: true,
  partnerBName: true,
  date: true,
  status: true,
  dataErasedAt: true,
  venue: { select: { id: true, name: true } },
  surveySettings: { select: { handledAt: true } },
} satisfies Prisma.WeddingSelect;

const toPast = ({
  surveySettings,
  date,
  ...w
}: Prisma.WeddingGetPayload<{ select: typeof past }>): PastWedding => ({
  ...w,
  // Todas las consultas piden bodas con fecha.
  date: date!,
  handledAt: surveySettings?.handledAt ?? null,
});

const withGuest = {
  guest: { select: { firstName: true, lastName: true } },
} satisfies Prisma.WeddingSurveyResponseInclude;

const toResponse = (
  r: Prisma.WeddingSurveyResponseGetPayload<{ include: typeof withGuest }>,
): SurveyResponse => ({
  id: r.id,
  weddingId: r.weddingId,
  audience: r.audience,
  guestName: r.guest
    ? [r.guest.firstName, r.guest.lastName].filter(Boolean).join(' ')
    : null,
  answers: r.answers as SurveyAnswers,
  schema: r.schemaSnapshot as unknown as PersistedFormSchema,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});

/** Celebradas de verdad: ni consultas ni canceladas. */
const HELD: Prisma.WeddingWhereInput = {
  deletedAt: null,
  status: { notIn: ['INQUIRY', 'CANCELLED'] },
};

@Injectable()
export class PrismaWeddingSurveyRepository implements WeddingSurveyRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async survey(audience: SurveyAudience): Promise<Survey> {
    const { form, ...row } = await this.prisma.weddingSurvey.findUniqueOrThrow({
      where: { audience },
      select: {
        audience: true,
        formId: true,
        firstDay: true,
        reminderDay: true,
        form: { select: { schema: true } },
      },
    });
    return { ...row, schema: form.schema as unknown as PersistedFormSchema };
  }

  async savePlan(
    audience: SurveyAudience,
    plan: { firstDay: number; reminderDay: number | null },
  ): Promise<void> {
    await this.prisma.weddingSurvey.update({ where: { audience }, data: plan });
  }

  async choices(weddingId: string): Promise<SurveyChoices> {
    const row = await this.prisma.weddingSurveySettings.findUnique({
      where: { weddingId },
      select: { askGuests: true, askMessage: true },
    });
    return row ?? { askGuests: true, askMessage: true };
  }

  async saveChoices(
    weddingId: string,
    data: Partial<SurveyChoices>,
  ): Promise<void> {
    await this.prisma.weddingSurveySettings.upsert({
      where: { weddingId },
      create: { weddingId, ...data },
      update: data,
    });
  }

  async setHandled(weddingId: string, userId: string, at: Date): Promise<void> {
    const data = { handledAt: at, handledById: userId };
    await this.prisma.weddingSurveySettings.upsert({
      where: { weddingId },
      create: { weddingId, ...data },
      update: data,
    });
  }

  async findResponse(respondentId: string): Promise<SurveyResponse | null> {
    const row = await this.prisma.weddingSurveyResponse.findUnique({
      where: { respondentId },
      include: withGuest,
    });
    return row && toResponse(row);
  }

  async saveResponse(data: {
    weddingId: string;
    guestId: string | null;
    answers: SurveyAnswers;
    schema: PersistedFormSchema;
  }): Promise<void> {
    const { weddingId, guestId } = data;
    const respondentId = guestId ?? weddingId;
    const content = {
      answers: data.answers as Prisma.InputJsonValue,
      schemaSnapshot: data.schema as unknown as Prisma.InputJsonValue,
    };
    const save = () =>
      this.prisma.weddingSurveyResponse.upsert({
        where: { respondentId },
        create: {
          weddingId,
          guestId,
          respondentId,
          audience: guestId ? 'GUESTS' : 'COUPLE',
          ...content,
        },
        update: content,
      });
    try {
      await save();
    } catch (e) {
      // Los dos novios a la vez, o dos toques en «Enviar».
      if (!taken(e)) throw e;
      await save();
    }
  }

  async responses(
    weddingIds: string[],
    audience: SurveyAudience,
  ): Promise<SurveyResponse[]> {
    if (!weddingIds.length) return [];
    const rows = await this.prisma.weddingSurveyResponse.findMany({
      where: { weddingId: { in: weddingIds }, audience },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      include: withGuest,
    });
    return rows.map(toResponse);
  }

  findGuest(id: string) {
    return this.prisma.weddingGuest.findFirst({
      where: { id, wedding: { deletedAt: null } },
      select: { id: true, firstName: true, weddingId: true },
    });
  }

  // ── Correos ────────────────────────────────────────────────────────────

  async weddingsBetween(from: Date, to: Date): Promise<PastWedding[]> {
    const rows = await this.prisma.wedding.findMany({
      where: { ...HELD, dataErasedAt: null, date: { gte: from, lte: to } },
      orderBy: { date: 'asc' },
      select: past,
    });
    return rows.map(toPast);
  }

  groups(weddingId: string): Promise<SurveyGroup[]> {
    return this.prisma.weddingGuestGroup.findMany({
      where: { weddingId },
      orderBy: { createdAt: 'asc' },
      select: {
        contactName: true,
        contactEmail: true,
        guests: {
          where: { rsvpStatus: 'ATTENDING', ageGroup: 'ADULT' },
          orderBy: { createdAt: 'asc' },
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
    });
  }

  couple(weddingId: string) {
    return this.prisma.user.findMany({
      where: { isActive: true, weddingCouples: { some: { weddingId } } },
      select: { id: true, email: true, firstName: true },
    });
  }

  async respondents(weddingId: string): Promise<Set<string>> {
    const rows = await this.prisma.weddingSurveyResponse.findMany({
      where: { weddingId },
      select: { respondentId: true },
    });
    return new Set(rows.map((r) => r.respondentId));
  }

  mails(weddingId: string): Promise<SurveyMail[]> {
    return this.prisma.weddingSurveyMail.findMany({
      where: { weddingId },
      select: {
        recipientId: true,
        isReminder: true,
        attempts: true,
        sentAt: true,
      },
    });
  }

  async claimMail(
    mail: {
      weddingId: string;
      recipientId: string;
      guestId: string | null;
      isReminder: boolean;
    },
    previousAttempts: number,
  ): Promise<boolean> {
    const { weddingId, recipientId, isReminder } = mail;
    const { count } = previousAttempts
      ? await this.prisma.weddingSurveyMail.updateMany({
          where: {
            weddingId,
            recipientId,
            isReminder,
            sentAt: null,
            attempts: previousAttempts,
          },
          data: { attempts: previousAttempts + 1 },
        })
      : await this.prisma.weddingSurveyMail.createMany({
          data: mail,
          skipDuplicates: true,
        });
    return count > 0;
  }

  async mailSent(
    weddingId: string,
    recipientId: string,
    isReminder: boolean,
    at: Date,
  ): Promise<void> {
    await this.prisma.weddingSurveyMail.updateMany({
      where: { weddingId, recipientId, isReminder },
      data: { sentAt: at },
    });
  }

  // ── Organización ───────────────────────────────────────────────────────

  async pastWeddings(
    scope: WeddingScope,
    before: Date,
    { page, limit }: { page: number; limit: number },
  ): Promise<{ items: PastWedding[]; total: number }> {
    const where: Prisma.WeddingWhereInput = {
      ...HELD,
      date: { lt: before },
      ...(scope.all ? {} : { id: { in: scope.weddingIds } }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.wedding.findMany({
        where,
        orderBy: [{ date: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: past,
      }),
      this.prisma.wedding.count({ where }),
    ]);
    return { items: rows.map(toPast), total };
  }

  async pastWedding(id: string): Promise<PastWedding | null> {
    const row = await this.prisma.wedding.findFirst({
      where: { id, deletedAt: null, date: { not: null } },
      select: past,
    });
    return row && toPast(row);
  }

  // ── Reseñas ────────────────────────────────────────────────────────────

  venue(by: { id: string } | { slug: string }) {
    return this.prisma.weddingVenue.findFirst({
      where: 'slug' in by ? { ...by, isActive: true } : by,
      select: { id: true, name: true, slug: true, city: true },
    });
  }

  async venueWeddings(venueId: string, before: Date): Promise<PastWedding[]> {
    const rows = await this.prisma.wedding.findMany({
      where: { ...HELD, dataErasedAt: null, venueId, date: { lt: before } },
      orderBy: { date: 'desc' },
      select: past,
    });
    return rows.map(toPast);
  }

  reviewsOfWeddings(weddingIds: string[]): Promise<Review[]> {
    return this.prisma.weddingReview.findMany({
      where: { weddingId: { in: weddingIds } },
    });
  }

  findReview(id: string): Promise<Review | null> {
    return this.prisma.weddingReview.findFirst({
      where: { id, wedding: { deletedAt: null } },
    });
  }

  venueReviews(venueId: string): Promise<Review[]> {
    return this.prisma.weddingReview.findMany({
      where: { venueId, withdrawnAt: null, wedding: { deletedAt: null } },
      orderBy: [{ weddingDate: 'desc' }, { publishedAt: 'desc' }],
    });
  }

  async saveReview(data: ReviewData): Promise<Review> {
    const { weddingId } = data;
    const save = () =>
      this.prisma.weddingReview.upsert({
        where: { weddingId },
        create: data,
        update: data,
      });
    try {
      return await save();
    } catch (e) {
      if (!taken(e)) throw e;
      return save();
    }
  }

  async deleteReview(id: string): Promise<void> {
    await this.prisma.weddingReview.deleteMany({ where: { id } });
  }

  async setReply(
    id: string,
    reply: string | null,
    at: Date | null,
  ): Promise<void> {
    await this.prisma.weddingReview.updateMany({
      where: { id },
      data: { reply, repliedAt: at },
    });
  }

  async setWithdrawn(
    id: string,
    data: {
      at: Date;
      byId: string;
      reason: WithdrawalReason;
      note: string | null;
    } | null,
  ): Promise<void> {
    await this.prisma.weddingReview.updateMany({
      where: { id },
      data: {
        withdrawnAt: data?.at ?? null,
        withdrawnById: data?.byId ?? null,
        withdrawnReason: data?.reason ?? null,
        withdrawnNote: data?.note ?? null,
      },
    });
  }
}
