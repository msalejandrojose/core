import { Injectable } from '@nestjs/common';
import { CATERER_ACCOUNTS } from '../../domain/services/active-roles';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import { forgetPerson } from '../../domain/services/history-privacy';
import { FORGOTTEN_GIVER, giftKey } from '../../domain/services/gifts';
import { forgetIfUnwanted } from './prisma-wedding-music.repository';
import { rsvpKey } from '../../domain/services/notices';
import {
  EMPTY_SETTINGS,
  type LegalKind,
  type LegalSettings,
} from '../../domain/services/legal';
import { CATERING_CATEGORY } from '../../domain/services/caterer';
import type { PersistedFormSchema } from '../../../dynamic-forms/application/validators/field-spec';
import {
  answerText,
  KEYS,
  type SurveyAnswers,
} from '../../domain/services/surveys';
import { DIET_LABEL } from '../../domain/services/diet';
import type { DeliveryFact } from '../../domain/services/deliveries';
import type {
  AgreementParty,
  DataRequestData,
  DataRequestRow,
  ExportSheet,
  GuestDataSheet,
  GuestMatch,
  LegalAcceptanceData,
  LegalDocumentRow,
  RetentionWedding,
  WeddingLegalRepositoryPort,
} from '../../application/ports/wedding-legal-repository.port';
import { eraseOffers } from './prisma-wedding-offer.repository';

const documentSelect = {
  id: true,
  kind: true,
  version: true,
  source: true,
  text: true,
  publishedAt: true,
  effectiveAt: true,
  changeNote: true,
} satisfies Prisma.WeddingLegalDocumentSelect;

const retentionSelect = {
  id: true,
  title: true,
  date: true,
  status: true,
  venue: { select: { name: true } },
  deletedAt: true,
  deletedReason: true,
  dataErasedAt: true,
} satisfies Prisma.WeddingSelect;

/** Versiones que ya valen: las anunciadas esperan a su día. */
const inForceNow = (): Prisma.WeddingLegalDocumentWhereInput => ({
  publishedAt: { not: null },
  OR: [{ effectiveAt: null }, { effectiveAt: { lte: new Date() } }],
});

/** Con fallos repetidos no se insiste: que no tape a los demás. */
const NOTICE_ATTEMPTS = 5;

const requestInclude = {
  wedding: { select: { id: true, title: true } },
} satisfies Prisma.WeddingDataRequestInclude;

const toRetention = ({
  venue,
  ...w
}: Prisma.WeddingGetPayload<{
  select: typeof retentionSelect;
}>): RetentionWedding => ({ ...w, venueName: venue?.name ?? null });

const toRequest = (
  r: Prisma.WeddingDataRequestGetPayload<{ include: typeof requestInclude }>,
): DataRequestRow => ({
  id: r.id,
  kind: r.kind,
  status: r.status,
  name: r.name,
  email: r.email,
  message: r.message,
  wedding: r.wedding,
  guestId: r.guestId,
  dueDate: r.dueDate,
  createdAt: r.createdAt,
  resolvedAt: r.resolvedAt,
  resolution: r.resolution,
});

const partySelect = {
  id: true,
  name: true,
  email: true,
  agreements: {
    orderBy: { version: 'desc' as const },
    select: {
      version: true,
      sentAt: true,
      signedAt: true,
      signerName: true,
      file: { select: { id: true, originalName: true } },
    },
  },
} satisfies Prisma.WeddingVenueSelect;

const toParty = (
  type: AgreementParty['type'],
  p: Prisma.WeddingVenueGetPayload<{ select: typeof partySelect }>,
): AgreementParty => ({
  ...p,
  type,
  agreements: p.agreements.map((a) => ({
    ...a,
    file: a.file && { id: a.file.id, name: a.file.originalName },
  })),
});

const fullName = (g: { firstName: string | null; lastName: string | null }) =>
  [g.firstName, g.lastName].filter(Boolean).join(' ');

const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? '';
const moment = (d: Date | null) =>
  d
    ? d.toLocaleString('es-ES', {
        timeZone: 'Europe/Madrid',
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : '';
const euros = (cents: number | null) =>
  cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',');
const yes = (v: boolean) => (v ? 'Sí' : 'No');

/** Lo contestado, pregunta a pregunta; `hidden` tapa el mensaje a los novios. */
const surveyAnswers = (
  r: { answers: Prisma.JsonValue; schemaSnapshot: Prisma.JsonValue },
  hidden?: string,
): [string, string][] => {
  const answers = r.answers as SurveyAnswers;
  const { fields } = r.schemaSnapshot as unknown as PersistedFormSchema;
  return fields.flatMap((f): [string, string][] => {
    const answer = answerText(f, answers);
    if (!answer) return [];
    return [[f.label ?? f.key, (f.key === KEYS.message && hidden) || answer]];
  });
};

const RSVP = {
  PENDING: 'Sin responder',
  ATTENDING: 'Viene',
  DECLINED: 'No viene',
};
const AGE = { ADULT: 'Adulto', CHILD: 'Niño/a', BABY: 'Bebé' };

/** Personas con acceso a bodas: novios, fincas, caterings y equipo organizador. */
const PEOPLE: Prisma.UserWhereInput = {
  isActive: true,
  OR: [
    { weddingCouples: { some: { wedding: { deletedAt: null } } } },
    { weddingVenueMemberships: { some: { venue: { isActive: true } } } },
    {
      weddingSupplierMemberships: {
        some: {
          supplier: { isActive: true, category: { code: CATERING_CATEGORY } },
        },
      },
    },
    {
      userType: 'BACKOFFICE',
      weddingVenueMemberships: { none: {} },
      weddingSupplierMemberships: { none: {} },
      userRoles: { some: {} },
    },
  ],
};

@Injectable()
export class PrismaWeddingLegalRepository implements WeddingLegalRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  // ── Textos ─────────────────────────────────────────────────────────────

  async settings(): Promise<LegalSettings> {
    const r = await this.prisma.weddingLegalSettings.findUnique({
      where: { id: 1 },
      select: {
        ownerName: true,
        taxId: true,
        address: true,
        privacyEmail: true,
        jurisdiction: true,
        hosting: true,
        retentionDays: true,
        retentionSince: true,
      },
    });
    return r ?? { ...EMPTY_SETTINGS };
  }

  async saveSettings(data: LegalSettings): Promise<void> {
    await this.prisma.weddingLegalSettings.upsert({
      where: { id: 1 },
      create: { id: 1, ...data },
      update: data,
    });
  }

  documents(): Promise<LegalDocumentRow[]> {
    return this.prisma.weddingLegalDocument.findMany({
      select: documentSelect,
      orderBy: { version: 'desc' },
    });
  }

  latestPublished(kind: LegalKind): Promise<LegalDocumentRow | null> {
    return this.prisma.weddingLegalDocument.findFirst({
      where: { kind, ...inForceNow() },
      select: documentSelect,
      orderBy: { version: 'desc' },
    });
  }

  async upcoming(kind: LegalKind): Promise<LegalDocumentRow | null> {
    // Si después se ha publicado otra que ya vale, la anunciada no llega a valer.
    const last = await this.prisma.weddingLegalDocument.findFirst({
      where: { kind, publishedAt: { not: null } },
      select: documentSelect,
      orderBy: { version: 'desc' },
    });
    return last?.effectiveAt && last.effectiveAt > new Date() ? last : null;
  }

  async noticeTargets(documentId: string, limit: number) {
    const rows = await this.prisma.user.findMany({
      where: {
        AND: [
          PEOPLE,
          {
            weddingLegalNotices: {
              none: {
                documentId,
                OR: [
                  { sentAt: { not: null } },
                  { attempts: { gte: NOTICE_ATTEMPTS } },
                ],
              },
            },
          },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: { id: true, email: true },
    });
    return rows.map((u) => ({ userId: u.id, email: u.email }));
  }

  async markNotice(
    documentId: string,
    userId: string,
    sentAt: Date | null,
  ): Promise<void> {
    await this.prisma.weddingLegalNotice.upsert({
      where: { documentId_userId: { documentId, userId } },
      create: { documentId, userId, attempts: 1, sentAt },
      update: { attempts: { increment: 1 }, sentAt },
    });
  }

  noticesSent(where: { documentId?: string; since?: Date }): Promise<number> {
    return this.prisma.weddingLegalNotice.count({
      where: {
        documentId: where.documentId,
        sentAt: { not: null, gte: where.since },
      },
    });
  }

  async saveDraft(
    kind: LegalKind,
    version: number,
    source: string,
  ): Promise<void> {
    await this.prisma.weddingLegalDocument.upsert({
      where: { kind_version: { kind, version } },
      create: { kind, version, source },
      update: { source },
    });
  }

  async publish(data: {
    kind: LegalKind;
    version: number;
    source: string;
    text: string;
    publishedById: string;
    effectiveAt: Date | null;
    changeNote: string | null;
  }): Promise<void> {
    const { kind, version, ...rest } = data;
    const published = { ...rest, publishedAt: new Date() };
    await this.prisma.weddingLegalDocument.upsert({
      where: { kind_version: { kind, version } },
      create: { kind, version, ...published },
      update: published,
    });
  }

  // ── Aceptaciones ───────────────────────────────────────────────────────

  async pendingFor(
    userId: string,
    kinds: LegalKind[],
  ): Promise<LegalDocumentRow[]> {
    const rows = await this.prisma.weddingLegalDocument.findMany({
      where: { kind: { in: kinds }, ...inForceNow() },
      orderBy: { version: 'desc' },
      select: {
        id: true,
        kind: true,
        acceptances: { where: { userId }, select: { id: true } },
      },
    });
    // Solo cuenta la última versión de cada texto.
    const ids = kinds.flatMap((k) => {
      const last = rows.find((r) => r.kind === k);
      return last && !last.acceptances.length ? [last.id] : [];
    });
    if (!ids.length) return [];
    return this.prisma.weddingLegalDocument.findMany({
      where: { id: { in: ids } },
      select: documentSelect,
      orderBy: { kind: 'asc' },
    });
  }

  async accept(
    documentIds: string[],
    data: LegalAcceptanceData,
  ): Promise<void> {
    await this.prisma.weddingLegalAcceptance.createMany({
      data: documentIds.map((documentId) => ({ documentId, ...data })),
      skipDuplicates: true,
    });
  }

  async acceptanceCounts(documentIds: string[]) {
    const [people, accepted] = await Promise.all([
      this.prisma.user.count({ where: PEOPLE }),
      documentIds.length
        ? this.prisma.user.count({
            where: {
              AND: [
                PEOPLE,
                ...documentIds.map((documentId) => ({
                  weddingLegalAcceptances: { some: { documentId } },
                })),
              ],
            },
          })
        : Promise.resolve(0),
    ]);
    return { people, accepted };
  }

  // ── Acuerdos con fincas y caterings ────────────────────────────────────

  async agreementParties(): Promise<AgreementParty[]> {
    const [venues, caterers] = await Promise.all([
      this.prisma.weddingVenue.findMany({
        where: { isActive: true },
        select: partySelect,
      }),
      // Sin cuenta, el catering no guarda nada en Unaly: el acuerdo es de la finca.
      !CATERER_ACCOUNTS
        ? []
        : this.prisma.weddingSupplier.findMany({
            where: {
              isActive: true,
              category: { code: CATERING_CATEGORY },
              // Solo los que ya ven datos: tienen cuenta o llevan alguna boda.
              OR: [
                { members: { some: {} } },
                { cateredWeddings: { some: { deletedAt: null } } },
              ],
            },
            select: partySelect,
          }),
    ]);
    return [
      ...venues.map((v) => toParty('VENUE', v)),
      ...caterers.map((c) => toParty('CATERER', c)),
    ].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  async markAgreementSent(
    party: AgreementParty,
    version: number,
    at: Date,
  ): Promise<void> {
    await this.saveAgreement(party, version, { sentAt: at });
  }

  async signAgreement(
    party: AgreementParty,
    version: number,
    data: { signedAt: Date; signerName: string; fileId: string },
  ): Promise<void> {
    await this.saveAgreement(party, version, data);
  }

  private async saveAgreement(
    { id, type }: AgreementParty,
    version: number,
    data: {
      sentAt?: Date;
      signedAt?: Date;
      signerName?: string;
      fileId?: string;
    },
  ): Promise<void> {
    const venue = type === 'VENUE';
    await this.prisma.weddingProcessorAgreement.upsert({
      where: venue
        ? { venueId_version: { venueId: id, version } }
        : { supplierId_version: { supplierId: id, version } },
      create: {
        ...(venue ? { venueId: id } : { supplierId: id }),
        version,
        ...data,
      },
      update: data,
    });
  }

  async fileExists(fileId: string): Promise<boolean> {
    return (
      (await this.prisma.storedFile.count({
        where: { id: fileId, deletedAt: null, status: 'READY' },
      })) > 0
    );
  }

  // ── Papelera y borrado ─────────────────────────────────────────────────

  async retentionWeddings(today: Date): Promise<RetentionWedding[]> {
    const rows = await this.prisma.wedding.findMany({
      where: {
        OR: [
          { deletedAt: { not: null } },
          { date: { lt: today }, dataErasedAt: null },
        ],
      },
      orderBy: { date: 'asc' },
      select: retentionSelect,
    });
    return rows.map(toRetention);
  }

  async findTrashed(id: string): Promise<RetentionWedding | null> {
    const r = await this.prisma.wedding.findUnique({
      where: { id, deletedAt: { not: null } },
      select: retentionSelect,
    });
    return r ? toRetention(r) : null;
  }

  async setDeleted(
    id: string,
    data: { deletedAt: Date | null; reason: string | null },
  ): Promise<void> {
    await this.prisma.wedding.update({
      where: { id },
      data: { deletedAt: data.deletedAt, deletedReason: data.reason },
    });
  }

  async eraseWedding(
    id: string,
    opts: { all: boolean; at: Date },
  ): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        const weddingId = id;
        const where = { weddingId };
        const [docs, messages, quotes, payments, readings] = await Promise.all([
          tx.weddingDocument.findMany({
            where,
            select: {
              fileId: true,
              signatures: { select: { signedFileId: true } },
            },
          }),
          tx.weddingMessage.findMany({
            where: { thread: where, fileId: { not: null } },
            select: { fileId: true },
          }),
          tx.weddingQuote.findMany({
            where: { budgetItem: where, fileId: { not: null } },
            select: { fileId: true },
          }),
          tx.weddingPayment.findMany({
            where: { weddingId, receiptFileId: { not: null } },
            select: { receiptFileId: true },
          }),
          tx.weddingQuoteReading.findMany({
            where: { budgetItem: where },
            select: { fileId: true },
          }),
        ]);
        const files = new Set(
          [
            ...docs.flatMap((d) => [
              d.fileId,
              ...d.signatures.map((s) => s.signedFileId),
            ]),
            ...messages.map((m) => m.fileId),
            ...quotes.map((q) => q.fileId),
            ...payments.map((p) => p.receiptFileId),
            ...readings.map((r) => r.fileId),
          ].filter((f): f is string => f !== null),
        );

        // Lo que el asistente propuso sobre esta boda (lleva el texto).
        await tx.weddingAssistantDraft.deleteMany({
          where: { payload: { path: '$.weddingId', equals: id } },
        });
        await tx.weddingDocument.deleteMany({ where });
        await tx.weddingThread.deleteMany({ where });
        await tx.weddingReminder.deleteMany({ where });
        await tx.weddingDelivery.deleteMany({ where });
        await tx.weddingCatererReceipt.deleteMany({ where });
        await tx.weddingOnboarding.deleteMany({
          where: { view: 'COUPLE', scopeId: id },
        });
        await tx.weddingChange.deleteMany({ where });
        await tx.weddingNotice.deleteMany({ where });
        await tx.weddingVenueNote.deleteMany({ where });
        await tx.weddingAppointment.deleteMany({ where });
        await tx.weddingAgreement.deleteMany({ where });
        await eraseOffers(tx, where);
        // La reseña de la finca se queda: es pública y la quita la pareja.
        await tx.weddingSurveyResponse.deleteMany({ where });
        await tx.weddingSurveyMail.deleteMany({ where });
        await tx.weddingSurveySettings.deleteMany({ where });
        await tx.weddingGuestPortal.deleteMany({ where });
        await tx.weddingGiftContribution.deleteMany({ where });
        await tx.weddingGift.deleteMany({ where });
        await tx.weddingGiftList.deleteMany({ where });
        await tx.weddingSongVote.deleteMany({
          where: { song: { weddingId: id } },
        });
        await tx.weddingSong.deleteMany({ where });
        await tx.weddingMusicMoment.deleteMany({ where });
        await tx.weddingMusic.deleteMany({ where });
        await tx.weddingSitePhoto.deleteMany({ where });
        await tx.weddingSite.deleteMany({ where });
        await tx.weddingGuestAccount.deleteMany({ where });
        await tx.weddingDayEvent.deleteMany({ where });
        await tx.weddingDayLink.deleteMany({ where });
        await tx.weddingTimelineItem.deleteMany({ where });
        await tx.weddingTask.deleteMany({ where });
        await tx.weddingTaskPhase.deleteMany({ where });
        await tx.weddingPayment.deleteMany({ where });
        await tx.weddingBudgetVersion.deleteMany({ where });
        await tx.weddingBudgetItem.updateMany({
          where,
          data: { acceptedQuoteId: null },
        });
        await tx.weddingBudgetItem.deleteMany({ where });
        await tx.weddingInvitation.deleteMany({ where });
        await tx.weddingGuest.deleteMany({ where });
        await tx.weddingGuestGroup.deleteMany({ where });
        await tx.weddingTable.deleteMany({ where });
        await tx.weddingMenu.deleteMany({ where });
        await tx.weddingStaffAssignment.deleteMany({ where });
        await tx.weddingSpaceBooking.deleteMany({ where });
        // El álbum tiene su propio plazo, si queda algo en él.
        const album = opts.all
          ? null
          : await tx.weddingAlbum.findFirst({
              where: { weddingId, purgedAt: null, photos: { some: {} } },
              select: { id: true },
            });
        if (!album) {
          await tx.weddingAlbumGuest.deleteMany({
            where: { album: { weddingId } },
          });
          await tx.weddingAlbum.updateMany({
            where: { weddingId, purgedAt: null },
            data: { purgedAt: opts.at },
          });
          for (const f of await this.eraseCouple(tx, id)) files.add(f);
        }

        await tx.weddingFilePurge.createMany({
          data: [...files].map((fileId) => ({ fileId })),
          skipDuplicates: true,
        });

        if (opts.all) {
          await tx.weddingVenueAvailability.deleteMany({ where });
          await tx.wedding.delete({ where: { id } });
        } else {
          await tx.wedding.update({
            where: { id },
            data: {
              contactEmail: null,
              contactPhone: null,
              partnerALastName: null,
              partnerBLastName: null,
              partnerBEmail: null,
              partnerBPhone: null,
              leadSource: null,
              notes: null,
              publicSlug: null,
              dataErasedAt: opts.at,
            },
          });
        }
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
  }

  async eraseCoupleLeft(weddingId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const erased = await tx.wedding.count({
        where: { id: weddingId, dataErasedAt: { not: null } },
      });
      if (!erased) return;
      const files = await this.eraseCouple(tx, weddingId);
      await tx.weddingFilePurge.createMany({
        data: files.map((fileId) => ({ fileId })),
        skipDuplicates: true,
      });
    });
  }

  /**
   * Los novios de una boda y sus cuentas, si no tienen otra. Devuelve los
   * ficheros de esas cuentas, que hay que poner en la cola de borrado.
   */
  private async eraseCouple(
    tx: Prisma.TransactionClient,
    weddingId: string,
  ): Promise<string[]> {
    const where = { weddingId };
    const couple = await tx.weddingCouple.findMany({
      where,
      select: { userId: true },
    });
    await tx.weddingCouple.deleteMany({ where });
    const users = (
      await tx.user.findMany({
        where: {
          id: { in: couple.map((c) => c.userId) },
          userType: 'APP',
          weddingCouples: { none: {} },
          weddingVenueMemberships: { none: {} },
          weddingSupplierMemberships: { none: {} },
        },
        select: { id: true },
      })
    ).map((u) => u.id);
    if (!users.length) return [];
    const own = await tx.storedFile.findMany({
      where: { ownerUserId: { in: users } },
      select: { id: true },
    });
    await tx.user.deleteMany({ where: { id: { in: users } } });
    return own.map((f) => f.id);
  }

  purgeableFiles(limit: number) {
    return this.prisma.storedFile.findMany({
      where: { weddingFilePurge: { isNot: null }, ...UNUSED_FILE },
      select: { id: true, storageKey: true },
      take: limit,
    });
  }

  async queueFile(fileId: string): Promise<void> {
    await this.prisma.weddingFilePurge.createMany({
      data: [{ fileId }],
      skipDuplicates: true,
    });
  }

  async unqueueUsedFiles(): Promise<void> {
    await this.prisma.weddingFilePurge.deleteMany({
      where: { file: { NOT: UNUSED_FILE } },
    });
  }

  async deleteFile(id: string): Promise<void> {
    await this.prisma.storedFile.delete({ where: { id } });
  }

  async deleteAssistantChats(
    audiences: string[],
    before: Date,
  ): Promise<number> {
    const { count } = await this.prisma.aiConversation.deleteMany({
      where: {
        agent: { audience: { in: audiences } },
        updatedAt: { lt: before },
      },
    });
    return count;
  }

  async exportWedding(id: string) {
    const w = await this.prisma.wedding.findUniqueOrThrow({
      where: { id },
      include: {
        venue: { select: { name: true } },
        guests: {
          include: {
            group: true,
            menu: { select: { name: true } },
            table: { select: { name: true } },
            allergens: { include: { allergen: true } },
          },
          orderBy: [{ group: { name: 'asc' } }, { createdAt: 'asc' }],
        },
        tasks: { orderBy: [{ dueDate: 'asc' }, { sortOrder: 'asc' }] },
        timelineItems: { orderBy: { startsAt: 'asc' } },
        payments: { orderBy: { dueDate: 'asc' } },
        budgetItems: {
          include: {
            acceptedQuote: {
              include: { supplier: { select: { name: true } } },
            },
          },
          orderBy: { sortOrder: 'asc' },
        },
        surveyResponses: {
          include: { guest: { select: { firstName: true, lastName: true } } },
          orderBy: { createdAt: 'asc' },
        },
        review: true,
        venueOffers: { orderBy: { createdAt: 'asc' } },
        documents: {
          include: { file: { select: { originalName: true } } },
          orderBy: { createdAt: 'asc' },
        },
        threads: {
          include: {
            messages: {
              include: {
                author: { select: { firstName: true, lastName: true } },
                file: { select: { originalName: true } },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });
    const sheets: ExportSheet[] = [
      {
        name: 'Boda',
        rows: [
          ['Dato', 'Valor'],
          ['Boda', w.title],
          ['Fecha', day(w.date)],
          ['Finca', w.venue?.name ?? ''],
          [
            'Persona 1',
            fullName({
              firstName: w.partnerAName,
              lastName: w.partnerALastName,
            }),
          ],
          ['Email de la persona 1', w.contactEmail ?? ''],
          ['Teléfono de la persona 1', w.contactPhone ?? ''],
          [
            'Persona 2',
            fullName({
              firstName: w.partnerBName,
              lastName: w.partnerBLastName,
            }),
          ],
          ['Email de la persona 2', w.partnerBEmail ?? ''],
          ['Teléfono de la persona 2', w.partnerBPhone ?? ''],
          ['Presupuesto (€)', euros(w.budgetTargetCents)],
          ['Notas', w.notes ?? ''],
        ],
      },
      {
        name: 'Invitados',
        rows: [
          [
            'Grupo',
            'Nombre',
            'Edad',
            'Respuesta',
            'Alergias',
            'Alergia grave',
            'Dieta',
            'Embarazo',
            'Indicaciones',
            'Menú',
            'Mesa',
            'Autobús',
            'Email',
            'Teléfono',
            'Notas',
          ],
          ...w.guests.map((g) => [
            g.group.name,
            fullName(g),
            AGE[g.ageGroup],
            RSVP[g.rsvpStatus],
            g.allergens.map((a) => a.allergen.name).join(', '),
            yes(g.severeAllergy),
            g.diet ? DIET_LABEL[g.diet] : '',
            yes(g.isPregnant),
            g.dietaryNotes ?? '',
            g.menu?.name ?? '',
            g.table?.name ?? '',
            yes(g.needsBus),
            g.email ?? g.group.contactEmail ?? '',
            g.phone ?? g.group.contactPhone ?? '',
            g.notes ?? '',
          ]),
        ],
      },
      {
        name: 'Tareas',
        rows: [
          ['Tarea', 'Fecha', 'Hecha', 'Descripción'],
          ...w.tasks.map((t) => [
            t.title,
            day(t.dueDate),
            yes(t.status === 'DONE'),
            t.description ?? '',
          ]),
        ],
      },
      {
        name: 'Cronograma',
        rows: [
          ['Hora', 'Momento'],
          ...w.timelineItems.map((t) => [moment(t.startsAt), t.title]),
        ],
      },
      {
        name: 'Presupuesto',
        rows: [
          ['Partida', 'Estimado (€)', 'Elegido (€)', 'Proveedor'],
          ...w.budgetItems.map((b) => [
            b.name,
            euros(b.estimatedCents),
            euros(b.acceptedQuote?.amountCents ?? null),
            b.acceptedQuote?.supplier?.name ?? '',
          ]),
        ],
      },
      {
        name: 'Presupuesto firmado',
        rows: [
          ['Pareja', 'Total (€)', 'Señal (€)', 'Firmante', 'Correo', 'Firmado'],
          ...w.venueOffers.map((o) => [
            o.coupleNames,
            euros(o.totalCents),
            euros(o.depositCents),
            o.signerName ?? '',
            o.signerEmail ?? '',
            moment(o.signedAt),
          ]),
        ],
      },
      {
        name: 'Pagos',
        rows: [
          ['Concepto', 'Importe (€)', 'Vence', 'Pagado', 'Quién paga'],
          ...w.payments.map((p) => [
            p.concept,
            euros(p.amountCents),
            day(p.dueDate),
            day(p.paidAt),
            p.payer ?? '',
          ]),
        ],
      },
      {
        name: 'Mensajes',
        rows: [
          ['Conversación', 'Cuándo', 'De', 'Mensaje', 'Adjunto'],
          ...w.threads.flatMap((t) =>
            t.messages.map((m) => [
              t.subject ?? '',
              moment(m.createdAt),
              m.author ? fullName(m.author) : '',
              m.body,
              m.file?.originalName ?? '',
            ]),
          ),
        ],
      },
      {
        name: 'Encuestas',
        rows: [
          ['Quién', 'Pregunta', 'Respuesta', 'Cuándo'],
          ...w.surveyResponses.flatMap((r) =>
            // El mensaje es para los novios: aquí consta, pero no se lee.
            surveyAnswers(r, 'Mensaje privado para los novios').map(
              ([question, answer]) => [
                r.audience === 'COUPLE' ? 'Los novios' : 'Un invitado',
                question,
                answer,
                r.audience === 'COUPLE' ? moment(r.updatedAt) : '',
              ],
            ),
          ),
          ...(w.review
            ? [
                [
                  w.review.signature,
                  'Reseña de la finca',
                  `${w.review.rating} de 5. ${w.review.text}`,
                  moment(w.review.publishedAt),
                ],
              ]
            : []),
        ],
      },
      {
        name: 'Documentos',
        rows: [
          ['Título', 'Fichero', 'Subido'],
          ...w.documents.map((d) => [
            d.title,
            d.file.originalName,
            moment(d.createdAt),
          ]),
        ],
      },
    ];
    return { title: w.title, sheets };
  }

  // ── Peticiones de datos ────────────────────────────────────────────────

  async listRequests(limit: number): Promise<DataRequestRow[]> {
    const rows = await this.prisma.weddingDataRequest.findMany({
      include: requestInclude,
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
      take: limit,
    });
    return rows.map(toRequest);
  }

  async findRequest(id: string): Promise<DataRequestRow | null> {
    const r = await this.prisma.weddingDataRequest.findUnique({
      where: { id },
      include: requestInclude,
    });
    return r ? toRequest(r) : null;
  }

  async createRequest(data: DataRequestData): Promise<string> {
    const r = await this.prisma.weddingDataRequest.create({
      data,
      select: { id: true },
    });
    return r.id;
  }

  openRequestsOfWedding(
    weddingId: string,
    guestIds: string[],
  ): Promise<number> {
    return this.prisma.weddingDataRequest.count({
      where: { weddingId, guestId: { in: guestIds }, status: 'OPEN' },
    });
  }

  async resolveRequest(
    id: string,
    data: {
      status: 'DONE' | 'REJECTED';
      resolution: string;
      resolvedById: string;
      at: Date;
    },
  ): Promise<void> {
    const { at, ...rest } = data;
    await this.prisma.weddingDataRequest.update({
      where: { id },
      // Ya resuelta, lo que contaba en el mensaje no hace falta guardarlo.
      data: { ...rest, resolvedAt: at, message: null },
    });
  }

  async searchGuests(q: string, limit: number): Promise<GuestMatch[]> {
    const words = q.split(/\s+/).filter(Boolean).slice(0, 4);
    if (!words.length) return [];
    const rows = await this.prisma.weddingGuest.findMany({
      where: {
        AND: words.map((w) => ({
          OR: [
            { firstName: { contains: w } },
            { lastName: { contains: w } },
            { email: { contains: w } },
            { group: { contactEmail: { contains: w } } },
          ],
        })),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        wedding: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.map((g) => ({
      id: g.id,
      name: fullName(g),
      weddingId: g.wedding.id,
      weddingTitle: g.wedding.title,
    }));
  }

  async guestData(guestId: string): Promise<GuestDataSheet | null> {
    const g = await this.prisma.weddingGuest.findUnique({
      where: { id: guestId },
      include: {
        group: { include: { invitations: { orderBy: { createdAt: 'asc' } } } },
        wedding: { select: { title: true, date: true } },
        menu: { select: { name: true } },
        table: { select: { name: true } },
        allergens: { include: { allergen: true } },
        account: { select: { email: true, createdAt: true } },
        surveyResponse: true,
      },
    });
    if (!g) return null;
    const gifts = await this.prisma.weddingGiftContribution.count({
      where: { weddingId: g.weddingId, guestId },
    });
    const songs = await this.prisma.weddingSongVote.findMany({
      where: { groupId: g.groupId, OR: [{ guestId }, { guestId: null }] },
      orderBy: { createdAt: 'asc' },
      select: { note: true, song: { select: { title: true, artist: true } } },
    });
    const fields: [string, string | null | undefined][] = [
      ['Nombre', fullName(g)],
      ['Boda', g.wedding.title],
      ['Fecha de la boda', day(g.wedding.date)],
      ['Grupo', g.group.name],
      ['Edad', AGE[g.ageGroup]],
      ['Email', g.email],
      ['Teléfono', g.phone],
      ['Contacto del grupo', g.group.contactName],
      ['Email del grupo', g.group.contactEmail],
      ['Teléfono del grupo', g.group.contactPhone],
      ['Respuesta', RSVP[g.rsvpStatus]],
      ['Respondió el', moment(g.respondedAt)],
      ['Alergias', g.allergens.map((a) => a.allergen.name).join(', ')],
      ['Alergia grave', g.severeAllergy ? 'Sí' : null],
      ['Dieta', g.diet && DIET_LABEL[g.diet]],
      ['Embarazo', g.isPregnant ? 'Sí' : null],
      ['Intolerancias e indicaciones', g.dietaryNotes],
      [
        'Consentimiento para datos de salud',
        g.group.healthConsentAt ? moment(g.group.healthConsentAt) : 'No consta',
      ],
      ['Autobús', yes(g.needsBus)],
      ['Menú', g.menu?.name],
      ['Mesa', g.table?.name],
      ['Mensaje a los novios', g.group.responseNote],
      ['Notas', g.notes],
      ['Cuenta en la web de la boda', g.account?.email],
      ['Creó la cuenta el', moment(g.account?.createdAt ?? null)],
      // Quién regala y cuánto solo lo ven los novios, tampoco la organización.
      [
        'Regalos de la lista',
        gifts
          ? `Ha apuntado ${gifts}. El detalle lo tienen los novios y se ve en la web de la boda, con su cuenta`
          : null,
      ],
      [
        'Canciones que ha pedido su grupo',
        songs
          .map(({ note, song: s }) =>
            [
              [s.title, s.artist].filter(Boolean).join(', '),
              note && `«${note}»`,
            ]
              .filter(Boolean)
              .join(': '),
          )
          .join('; '),
      ],
      [
        'Invitaciones enviadas',
        g.group.invitations
          .filter((i) => i.sentAt)
          .map((i) => moment(i.sentAt))
          .join(', '),
      ],
      ...(g.surveyResponse ? surveyAnswers(g.surveyResponse) : []).map(
        ([question, answer]): [string, string] => [
          `Encuesta tras la boda: ${question}`,
          answer,
        ],
      ),
    ];
    return {
      guestId: g.id,
      weddingId: g.weddingId,
      name: fullName(g),
      fields: fields
        .filter((f): f is [string, string] => Boolean(f[1]))
        .map(([label, value]) => ({ label, value })),
    };
  }

  async eraseGuest(guestId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const g = await tx.weddingGuest.findUnique({
        where: { id: guestId },
        include: { group: true },
      });
      if (!g) return;
      const deliveries = await tx.weddingDelivery.findMany({
        where: { weddingId: g.weddingId },
        select: { id: true, snapshot: true },
      });
      const current = new Set(
        (
          await tx.weddingGuest.findMany({
            where: { weddingId: g.weddingId },
            select: { id: true },
          })
        ).map((x) => x.id),
      );
      // También lo de una ficha anterior suya, si la quitaron y la volvieron a
      // añadir: en la foto sigue con el identificador de antes.
      const without = (snapshot: Prisma.JsonValue) => {
        if (!Array.isArray(snapshot)) return null;
        const facts = snapshot as unknown as DeliveryFact[];
        const rest = facts.filter(
          (f) =>
            f.key !== guestId &&
            (current.has(f.key) ||
              f.label !== fullName(g) ||
              f.group !== g.group.name),
        );
        return rest.length === facts.length
          ? null
          : (rest as unknown as Prisma.InputJsonValue);
      };
      for (const d of deliveries) {
        const snapshot = without(d.snapshot);
        if (snapshot)
          await tx.weddingDelivery.update({
            where: { id: d.id },
            data: { snapshot },
          });
      }
      // Lo que ya había visto el catering se guarda aparte.
      const receipts = await tx.weddingCatererReceipt.findMany({
        where: { weddingId: g.weddingId },
      });
      for (const r of receipts) {
        const snapshot = without(r.snapshot);
        if (snapshot)
          await tx.weddingCatererReceipt.updateMany({
            where: {
              weddingId: r.weddingId,
              supplierId: r.supplierId,
              kind: r.kind,
            },
            data: { snapshot },
          });
      }
      await tx.weddingGuest.delete({ where: { id: guestId } });

      const left = await tx.weddingGuest.count({
        where: { groupId: g.groupId },
      });
      await this.forgetGifts(tx, g, !left);
      await this.forgetSongs(tx, g, !left);
      await this.forgetInHistory(
        tx,
        g.weddingId,
        fullName(g),
        left ? null : g.group.name,
      );
      if (!left) {
        await tx.weddingNotice.deleteMany({
          where: { weddingId: g.weddingId, key: rsvpKey(g.groupId) },
        });
        await tx.weddingGuestGroup.delete({ where: { id: g.groupId } });
        return;
      }
      // Si era el contacto del grupo, su email y su teléfono también se van.
      const contact = (g.group.contactName ?? '').trim().toLowerCase();
      const mine =
        (contact &&
          [fullName(g), g.firstName].some(
            (n) => n.toLowerCase() === contact,
          )) ||
        (g.email && g.email === g.group.contactEmail) ||
        (g.phone && g.phone === g.group.contactPhone);
      if (mine) {
        await tx.weddingGuestGroup.update({
          where: { id: g.groupId },
          data: { contactName: null, contactEmail: null, contactPhone: null },
        });
        await tx.weddingInvitation.updateMany({
          where: { groupId: g.groupId },
          data: { recipient: null },
        });
      }
    });
  }
  /** Lo que regaló sigue contando para los novios, pero sin decir de quién es. */
  private async forgetGifts(
    tx: Prisma.TransactionClient,
    g: { id: string; weddingId: string; groupId: string; firstName: string },
    wholeGroup: boolean,
  ): Promise<void> {
    const mine = await tx.weddingGiftContribution.findMany({
      where: {
        weddingId: g.weddingId,
        OR: [
          { guestId: g.id },
          wholeGroup
            ? { groupId: g.groupId }
            : { groupId: g.groupId, fromName: { contains: g.firstName } },
        ],
      },
      select: { id: true },
    });
    const ids = mine.map((c) => c.id);
    if (!ids.length) return;
    await tx.weddingGiftContribution.updateMany({
      where: { id: { in: ids } },
      data: { fromName: FORGOTTEN_GIVER, message: null, guestId: null },
    });
    await tx.weddingNotice.deleteMany({
      where: { weddingId: g.weddingId, key: { in: ids.map(giftKey) } },
    });
  }

  /**
   * Sus dedicatorias, y las que no se sabe quién del grupo escribió. Si el
   * grupo se va entero, también sus votos.
   */
  private async forgetSongs(
    tx: Prisma.TransactionClient,
    g: { id: string; groupId: string },
    wholeGroup: boolean,
  ): Promise<void> {
    if (!wholeGroup) {
      await tx.weddingSongVote.updateMany({
        where: {
          groupId: g.groupId,
          OR: [{ guestId: g.id }, { guestId: null }],
        },
        data: { note: null, guestId: null },
      });
      return;
    }
    const votes = await tx.weddingSongVote.findMany({
      where: { groupId: g.groupId },
      select: { songId: true },
    });
    await tx.weddingSongVote.deleteMany({ where: { groupId: g.groupId } });
    await forgetIfUnwanted(
      tx,
      votes.map((v) => v.songId),
    );
  }

  /** Quita a la persona (y a su grupo, si ya no queda) del historial. */
  private async forgetInHistory(
    tx: Prisma.TransactionClient,
    weddingId: string,
    name: string,
    group: string | null,
  ): Promise<void> {
    const [changes, guests] = await Promise.all([
      tx.weddingChange.findMany({
        where: { weddingId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          actorName: true,
          role: true,
          action: true,
          before: true,
          after: true,
        },
      }),
      tx.weddingGuest.findMany({
        where: { weddingId },
        select: { firstName: true, lastName: true },
      }),
    ]);
    for (const { id, ...data } of forgetPerson(
      changes,
      { name, group },
      guests.map(fullName),
    ))
      await tx.weddingChange.update({ where: { id }, data });
  }
}

/** Fichero que ya no usa nada de bodas. */
const UNUSED_FILE = {
  weddingVenueCovers: { none: {} },
  weddingQuotes: { none: {} },
  weddingPaymentReceipts: { none: {} },
  weddingDocuments: { none: {} },
  weddingSignedFiles: { none: {} },
  weddingMessageFiles: { none: {} },
  weddingInvoicePdfs: { none: {} },
  weddingAgreements: { none: {} },
  weddingSignedOffers: { none: {} },
  weddingQuoteReadings: { none: {} },
} satisfies Prisma.StoredFileWhereInput;
