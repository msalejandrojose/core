import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type {
  Caterer,
  CatererMember,
  CatererReceipt,
  CatererRef,
  CatererWedding,
  WeddingCatererRepositoryPort,
} from '../../application/ports/wedding-caterer-repository.port';
import type { ChangeNotice } from '../../application/ports/wedding-delivery-repository.port';
import {
  CATERER_WEDDING_STATUSES,
  CATERING_CATEGORY,
} from '../../domain/services/caterer';
import type {
  DeliveryFact,
  DeliveryKind,
} from '../../domain/services/deliveries';

const weddingSelect = {
  id: true,
  title: true,
  date: true,
  status: true,
  venue: { select: { name: true, address: true, city: true } },
  caterer: { select: { id: true, name: true } },
} satisfies Prisma.WeddingSelect;

/** Un proveedor desactivado o de otra categoría no da acceso a nada. */
const activeCaterer = {
  isActive: true,
  category: { code: CATERING_CATEGORY },
} satisfies Prisma.WeddingSupplierWhereInput;

@Injectable()
export class PrismaWeddingCatererRepository implements WeddingCatererRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async membershipsOf(userId: string): Promise<CatererRef[]> {
    return this.prisma.weddingSupplier.findMany({
      where: { ...activeCaterer, members: { some: { userId } } },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  async find(supplierId: string): Promise<Caterer | null> {
    const s = await this.prisma.weddingSupplier.findUnique({
      where: { id: supplierId },
      select: {
        id: true,
        name: true,
        isActive: true,
        category: { select: { code: true } },
      },
    });
    if (!s) return null;
    const { category, ...rest } = s;
    return { ...rest, isCatering: category.code === CATERING_CATEGORY };
  }

  async listMembers(supplierId: string): Promise<CatererMember[]> {
    const rows = await this.prisma.weddingSupplierMember.findMany({
      where: { supplierId },
      orderBy: { createdAt: 'asc' },
      select: {
        userId: true,
        createdAt: true,
        user: {
          select: {
            email: true,
            firstName: true,
            lastName: true,
            lastLoginAt: true,
          },
        },
      },
    });
    return rows.map(({ user, ...m }) => ({ ...m, ...user }));
  }

  async addMember(supplierId: string, userId: string): Promise<void> {
    await this.prisma.weddingSupplierMember.createMany({
      data: [{ supplierId, userId }],
      skipDuplicates: true,
    });
  }

  async removeMember(supplierId: string, userId: string): Promise<void> {
    await this.prisma.weddingSupplierMember.deleteMany({
      where: { supplierId, userId },
    });
  }

  async memberEmails(supplierId: string): Promise<string[]> {
    const rows = await this.prisma.weddingSupplierMember.findMany({
      where: { supplierId, user: { isActive: true } },
      select: { user: { select: { email: true } } },
    });
    return rows.map((r) => r.user.email);
  }

  async weddings(
    supplierIds: string[],
    from: Date,
    limit: number,
  ): Promise<CatererWedding[]> {
    return this.prisma.wedding.findMany({
      where: {
        catererId: { in: supplierIds },
        deletedAt: null,
        status: { in: CATERER_WEDDING_STATUSES },
        OR: [{ date: null }, { date: { gte: from } }],
      },
      orderBy: [{ date: { sort: 'asc', nulls: 'last' } }, { title: 'asc' }],
      take: limit,
      select: weddingSelect,
    });
  }

  async findWedding(id: string): Promise<CatererWedding | null> {
    return this.prisma.wedding.findUnique({
      where: { id, deletedAt: null },
      select: weddingSelect,
    });
  }

  async receipts(weddingIds: string[]): Promise<CatererReceipt[]> {
    const rows = await this.prisma.weddingCatererReceipt.findMany({
      where: { weddingId: { in: weddingIds } },
      include: { seenBy: { select: { firstName: true, email: true } } },
    });
    return rows.map(({ seenBy, ...r }) => ({
      weddingId: r.weddingId,
      supplierId: r.supplierId,
      kind: r.kind,
      snapshot: r.snapshot as unknown as DeliveryFact[] | null,
      seenAt: r.seenAt,
      notifiedAt: r.notifiedAt,
      notifiedRevision: r.notifiedRevision,
      seenBy: seenBy ? seenBy.firstName || seenBy.email : null,
    }));
  }

  async acknowledge(
    weddingId: string,
    supplierId: string,
    kind: DeliveryKind,
    by: string,
    snapshot: DeliveryFact[],
    at: Date,
  ): Promise<void> {
    await this.ensureRow(weddingId, supplierId, kind);
    await this.prisma.weddingCatererReceipt.updateMany({
      where: { weddingId, supplierId, kind },
      data: {
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
        seenAt: at,
        seenById: by,
        notifiedAt: null,
        notifiedRevision: null,
      },
    });
  }

  async clearReceipts(weddingId: string): Promise<void> {
    await this.prisma.weddingCatererReceipt.deleteMany({
      where: { weddingId },
    });
  }

  async watched(from: Date): Promise<CatererWedding[]> {
    return this.prisma.wedding.findMany({
      where: {
        status: 'BOOKED',
        deletedAt: null,
        date: { gte: from },
        caterer: activeCaterer,
        deliveries: { some: { snapshot: { not: Prisma.DbNull } } },
      },
      select: weddingSelect,
    });
  }

  async claimNotice(
    weddingId: string,
    supplierId: string,
    kind: DeliveryKind,
    last: Date | null,
    notice: ChangeNotice,
  ): Promise<boolean> {
    await this.ensureRow(weddingId, supplierId, kind);
    const { count } = await this.prisma.weddingCatererReceipt.updateMany({
      where: { weddingId, supplierId, kind, notifiedAt: last },
      data: { notifiedAt: notice.at, notifiedRevision: notice.revision },
    });
    return count > 0;
  }

  async setNotice(
    weddingId: string,
    supplierId: string,
    kind: DeliveryKind,
    notice: ChangeNotice,
  ): Promise<void> {
    await this.prisma.weddingCatererReceipt.updateMany({
      where: { weddingId, supplierId, kind },
      data: { notifiedAt: notice.at, notifiedRevision: notice.revision },
    });
  }

  /** `upsert` falla si dos peticiones crean la fila a la vez; esto no. */
  private async ensureRow(
    weddingId: string,
    supplierId: string,
    kind: DeliveryKind,
  ): Promise<void> {
    await this.prisma.weddingCatererReceipt.createMany({
      data: [{ weddingId, supplierId, kind }],
      skipDuplicates: true,
    });
  }
}
