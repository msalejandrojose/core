import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type {
  Agreement,
  AgreementData,
  NewAgreementEvent,
  OutChange,
  WeddingAgreementRepositoryPort,
} from '../../application/ports/wedding-agreement-repository.port';
import type {
  AgreementItemContent,
  AgreementSnapshot,
} from '../../domain/services/agreements';

const include = {
  items: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
  events: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] },
} satisfies Prisma.WeddingAgreementInclude;

type Row = Prisma.WeddingAgreementGetPayload<{ include: typeof include }>;

const toAgreement = (r: Row): Agreement => ({
  ...r,
  events: r.events.map((e) => ({
    ...e,
    snapshot: e.snapshot as unknown as AgreementSnapshot | null,
  })),
});

const eventRow = (
  agreementId: string,
  revision: number,
  e: NewAgreementEvent,
): Prisma.WeddingAgreementEventUncheckedCreateInput => ({
  agreementId,
  revision,
  kind: e.kind,
  who: e.who.slice(0, 160),
  detail: e.detail ?? null,
  ...(e.snapshot && {
    snapshot: e.snapshot as unknown as Prisma.InputJsonValue,
  }),
});

@Injectable()
export class PrismaWeddingAgreementRepository implements WeddingAgreementRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async list(weddingId: string): Promise<Agreement[]> {
    const rows = await this.prisma.weddingAgreement.findMany({
      where: { weddingId },
      include,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toAgreement);
  }

  private async one(
    where: Prisma.WeddingAgreementWhereInput,
  ): Promise<Agreement | null> {
    const r = await this.prisma.weddingAgreement.findFirst({ where, include });
    return r && toAgreement(r);
  }

  find(id: string) {
    return this.one({ id });
  }

  findByToken(token: string) {
    return this.one({ token, wedding: { deletedAt: null } });
  }

  findByQuote(quoteId: string) {
    return this.one({ quoteId });
  }

  async create(
    weddingId: string,
    data: AgreementData & {
      quoteId: string | null;
      token: string;
      items: AgreementItemContent[];
    },
  ): Promise<string> {
    const { items, ...rest } = data;
    const { id } = await this.prisma.weddingAgreement.create({
      data: {
        weddingId,
        ...rest,
        items: { create: items.map((i, sortOrder) => ({ ...i, sortOrder })) },
      },
      select: { id: true },
    });
    return id;
  }

  /** Cambia algo y, si el proveedor ya lo tenía, abre otra revisión. */
  private async change(
    id: string,
    out: OutChange,
    run: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await run(tx);
      if (!out) return;
      // Varios cambios seguidos son la misma revisión: aún no se ha mandado.
      const a = await tx.weddingAgreement.findUniqueOrThrow({
        where: { id },
        select: { revision: true, sentRevision: true },
      });
      const revision =
        a.sentRevision === a.revision ? a.revision + 1 : a.revision;
      await tx.weddingAgreement.update({
        where: { id },
        data: { revision },
      });
      await tx.weddingAgreementEvent.create({
        data: eventRow(id, revision, { kind: 'CHANGED', ...out }),
      });
    });
  }

  save(id: string, data: Partial<AgreementData>, out: OutChange) {
    return this.change(id, out, (tx) =>
      tx.weddingAgreement.update({ where: { id }, data }),
    );
  }

  async remove(id: string): Promise<void> {
    await this.prisma.weddingAgreement.deleteMany({ where: { id } });
  }

  addItem(id: string, item: AgreementItemContent, out: OutChange) {
    return this.change(id, out, async (tx) => {
      const last = await tx.weddingAgreementItem.aggregate({
        where: { agreementId: id },
        _max: { sortOrder: true },
      });
      await tx.weddingAgreementItem.create({
        data: {
          agreementId: id,
          ...item,
          sortOrder: (last._max.sortOrder ?? -1) + 1,
        },
      });
    });
  }

  saveItem(
    id: string,
    itemId: string,
    item: AgreementItemContent,
    out: OutChange,
  ) {
    return this.change(id, out, (tx) =>
      tx.weddingAgreementItem.updateMany({
        where: { id: itemId, agreementId: id },
        data: { ...item, answer: null, answerNote: null },
      }),
    );
  }

  removeItem(id: string, itemId: string, out: OutChange) {
    return this.change(id, out, (tx) =>
      tx.weddingAgreementItem.deleteMany({
        where: { id: itemId, agreementId: id },
      }),
    );
  }

  send(
    id: string,
    revision: number,
    event: NewAgreementEvent,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.weddingAgreement.updateMany({
        where: { id, revision },
        data: { sentRevision: revision, openedAt: null, supplierNote: null },
      });
      if (!count) return false;
      // Lo que ya dio por bueno se queda; lo que pedía cambiar, a contestar.
      await tx.weddingAgreementItem.updateMany({
        where: { agreementId: id, answer: 'CHANGE' },
        data: { answer: null, answerNote: null },
      });
      await tx.weddingAgreementEvent.create({
        data: eventRow(id, revision, event),
      });
      return true;
    });
  }

  async markOpened(id: string, at: Date): Promise<void> {
    await this.prisma.weddingAgreement.updateMany({
      where: { id, openedAt: null },
      data: { openedAt: at },
    });
  }

  answer(
    id: string,
    input: Parameters<WeddingAgreementRepositoryPort['answer']>[1],
  ): Promise<boolean> {
    const { revision, confirmed } = input;
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.weddingAgreement.updateMany({
        where: {
          id,
          revision,
          sentRevision: revision,
          OR: [
            { confirmedRevision: null },
            { confirmedRevision: { not: revision } },
          ],
        },
        data: {
          supplierNote: input.supplierNote,
          ...(confirmed && {
            confirmedRevision: revision,
            confirmedAt: confirmed.at,
            confirmedBy: confirmed.by,
          }),
        },
      });
      if (!count) return false;
      for (const a of input.answers)
        await tx.weddingAgreementItem.updateMany({
          where: { id: a.itemId, agreementId: id },
          data: {
            answer: a.answer,
            answerNote: a.note,
            // Con el sí de los dos ya está claro.
            ...(confirmed && { unclear: false }),
          },
        });
      await tx.weddingAgreementEvent.create({
        data: eventRow(id, revision, input.event),
      });
      return true;
    });
  }
}
