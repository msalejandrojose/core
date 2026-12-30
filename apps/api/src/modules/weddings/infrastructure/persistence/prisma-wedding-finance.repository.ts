import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import {
  offerPricing,
  type GuestPricing,
  type QuotePricing,
} from '../../domain/services/couple-budget';
import type { OfferLine } from '../../domain/services/offers';
import type { QuoteDetails } from '../../domain/services/quote-details';
import type {
  BudgetItem,
  BudgetItemData,
  Invoice,
  InvoiceData,
  InvoiceFilter,
  Pack,
  PackData,
  Payment,
  PaymentData,
  Quote,
  QuoteData,
  Supplier,
  SupplierData,
  WeddingFinanceRepositoryPort,
} from '../../application/ports/wedding-finance-repository.port';

const supplierInclude = {
  category: { select: { id: true, code: true, name: true } },
  _count: { select: { quotes: true } },
  quotes: { where: { status: 'ACCEPTED' }, select: { id: true } },
} satisfies Prisma.WeddingSupplierInclude;

const quoteInclude = {
  supplier: { select: { id: true, name: true } },
  file: { select: { id: true, originalName: true } },
  votes: {
    include: {
      user: {
        select: { id: true, email: true, firstName: true, lastName: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  },
  picks: {
    where: { version: { chosenAt: { not: null } } },
    select: { versionId: true },
  },
  offer: { select: { guests: true, lines: true } },
} satisfies Prisma.WeddingQuoteInclude;

const itemInclude = {
  category: { select: { id: true, name: true } },
  quotes: { include: quoteInclude, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.WeddingBudgetItemInclude;

const invoiceInclude = {
  wedding: { select: { id: true, title: true, date: true } },
  venue: { select: { id: true, name: true } },
  pack: { select: { id: true, name: true } },
} satisfies Prisma.WeddingInvoiceInclude;

type SupplierRow = Prisma.WeddingSupplierGetPayload<{
  include: typeof supplierInclude;
}>;
type QuoteRow = Prisma.WeddingQuoteGetPayload<{ include: typeof quoteInclude }>;
type ItemRow = Prisma.WeddingBudgetItemGetPayload<{
  include: typeof itemInclude;
}>;
type PaymentRow = Prisma.WeddingPaymentGetPayload<object>;
type InvoiceRow = Prisma.WeddingInvoiceGetPayload<{
  include: typeof invoiceInclude;
}>;
type PackRow = Prisma.WeddingPackGetPayload<{
  include: { _count: { select: { weddings: true } } };
}>;

const toSupplier = (r: SupplierRow): Supplier => ({
  id: r.id,
  category: r.category,
  name: r.name,
  contactName: r.contactName,
  email: r.email,
  phone: r.phone,
  website: r.website,
  taxId: r.taxId,
  notes: r.notes,
  rating: r.rating,
  isActive: r.isActive,
  quotesCount: r._count.quotes,
  acceptedCount: r.quotes.length,
});

function highlightsOf(
  v: Prisma.JsonValue | null,
): { label: string; value: string }[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is { label: string; value: string } => {
      const o = x as Record<string, unknown> | null;
      return !!o && typeof o.label === 'string' && typeof o.value === 'string';
    })
    .map((x) => ({ label: x.label, value: x.value }));
}

/** El mínimo de cada menú, que no va en el presupuesto de la finca. */
type Minimums = ReadonlyMap<string, number>;

const menusOf = (r: QuoteRow) =>
  ((r.offer?.lines ?? []) as unknown as OfferLine[])
    .filter((l) => l.kind === 'MENU')
    .flatMap((l) => l.refId ?? []);

function pricingOf(r: QuoteRow, minimums: Minimums): QuotePricing | null {
  if (r.offer) {
    const min = Math.max(0, ...menusOf(r).map((id) => minimums.get(id) ?? 0));
    return offerPricing(
      {
        guests: r.offer.guests,
        lines: r.offer.lines as unknown as OfferLine[],
      },
      min || null,
    );
  }
  const own = r.guestPricing as unknown as GuestPricing | null;
  return own && { ...own, extras: [] };
}

const toQuote = (r: QuoteRow, minimums: Minimums = new Map()): Quote => ({
  id: r.id,
  budgetItemId: r.budgetItemId,
  supplier: r.supplier,
  title: r.title,
  amountCents: r.amountCents,
  includesVat: r.includesVat,
  vatBps: r.vatBps,
  status: r.status,
  highlights: highlightsOf(r.highlights),
  validUntil: r.validUntil,
  file: r.file,
  votes: r.votes.map((v) => ({
    userId: v.userId,
    name:
      [v.user.firstName, v.user.lastName].filter(Boolean).join(' ') ||
      v.user.email,
    comment: v.comment,
  })),
  covers: Array.isArray(r.covers)
    ? r.covers.filter((c): c is string => typeof c === 'string')
    : [],
  byCouple: r.byCouple,
  offerId: r.offerId,
  coupleChoice: r.picks.length > 0,
  pricing: pricingOf(r, minimums),
  details: r.details as unknown as QuoteDetails | null,
});

/** En JSON, «nada» no es lo mismo que no tocarlo. */
const quoteJson = (d: Partial<QuoteData>) => {
  const json = (v: unknown) =>
    v === undefined
      ? undefined
      : v === null
        ? Prisma.DbNull
        : (v as Prisma.InputJsonValue);
  return { guestPricing: json(d.guestPricing), details: json(d.details) };
};

const toItem = (r: ItemRow, minimums?: Minimums): BudgetItem => ({
  id: r.id,
  weddingId: r.weddingId,
  category: r.category,
  name: r.name,
  estimatedCents: r.estimatedCents,
  acceptedQuoteId: r.acceptedQuoteId,
  votingOpen: r.votingOpen,
  sortOrder: r.sortOrder,
  notes: r.notes,
  isVenue: r.isVenue,
  byCouple: r.byCouple,
  quotes: r.quotes.map((q) => toQuote(q, minimums)),
});

const toPayment = (r: PaymentRow): Payment => ({
  id: r.id,
  weddingId: r.weddingId,
  budgetItemId: r.budgetItemId,
  quoteId: r.quoteId,
  concept: r.concept,
  amountCents: r.amountCents,
  dueDate: r.dueDate,
  paidAt: r.paidAt,
  status: r.status,
  payer: r.payer,
  byCouple: r.byCouple,
});

const toPack = (r: PackRow): Pack => ({
  id: r.id,
  code: r.code,
  name: r.name,
  description: r.description,
  priceCents: r.priceCents,
  features: Array.isArray(r.features)
    ? r.features.filter((f): f is string => typeof f === 'string')
    : [],
  isActive: r.isActive,
  sortOrder: r.sortOrder,
  weddingsCount: r._count.weddings,
});

const toInvoice = (r: InvoiceRow): Invoice => ({
  id: r.id,
  number: r.number,
  kind: r.kind,
  status: r.status,
  wedding: r.wedding,
  venue: r.venue,
  pack: r.pack,
  billToName: r.billToName,
  billToTaxId: r.billToTaxId,
  billToAddress: r.billToAddress,
  concept: r.concept,
  commissionBaseCents: r.commissionBaseCents,
  commissionBps: r.commissionBps,
  subtotalCents: r.subtotalCents,
  vatBps: r.vatBps,
  vatCents: r.vatCents,
  totalCents: r.totalCents,
  issuedAt: r.issuedAt,
  dueDate: r.dueDate,
  paidAt: r.paidAt,
  createdAt: r.createdAt,
});

const packInclude = { _count: { select: { weddings: true } } } as const;

@Injectable()
export class PrismaWeddingFinanceRepository implements WeddingFinanceRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  // ── Proveedores ────────────────────────────────────────────────────────

  async listCategories() {
    return this.prisma.weddingSupplierCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async createCategories(
    data: { code: string; name: string; sortOrder: number }[],
  ) {
    await this.prisma.weddingSupplierCategory.createMany({
      data,
      skipDuplicates: true,
    });
  }

  async categoryExists(id: string) {
    return (
      (await this.prisma.weddingSupplierCategory.count({ where: { id } })) > 0
    );
  }

  async listSuppliers(filter: {
    q?: string;
    categoryId?: string;
    isActive?: boolean;
  }) {
    const q = filter.q?.trim();
    const rows = await this.prisma.weddingSupplier.findMany({
      where: {
        ...(filter.categoryId ? { categoryId: filter.categoryId } : {}),
        ...(filter.isActive !== undefined ? { isActive: filter.isActive } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q } },
                { contactName: { contains: q } },
                { email: { contains: q } },
              ],
            }
          : {}),
      },
      include: supplierInclude,
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      take: 500,
    });
    return rows.map(toSupplier);
  }

  async findSupplier(id: string) {
    const r = await this.prisma.weddingSupplier.findUnique({
      where: { id },
      include: supplierInclude,
    });
    return r ? toSupplier(r) : null;
  }

  async supplierQuotes(id: string) {
    const rows = await this.prisma.weddingQuote.findMany({
      where: { supplierId: id },
      select: {
        id: true,
        title: true,
        amountCents: true,
        status: true,
        budgetItem: {
          select: {
            name: true,
            wedding: { select: { id: true, title: true, date: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      amountCents: r.amountCents,
      status: r.status,
      wedding: r.budgetItem.wedding,
      budgetItemName: r.budgetItem.name,
    }));
  }

  async createSupplier(data: SupplierData) {
    return toSupplier(
      await this.prisma.weddingSupplier.create({
        data,
        include: supplierInclude,
      }),
    );
  }

  async updateSupplier(id: string, data: Partial<SupplierData>) {
    return toSupplier(
      await this.prisma.weddingSupplier.update({
        where: { id },
        data,
        include: supplierInclude,
      }),
    );
  }

  // ── Presupuesto ────────────────────────────────────────────────────────

  async listBudget(weddingId: string) {
    const rows = await this.prisma.weddingBudgetItem.findMany({
      where: { weddingId },
      include: itemInclude,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    const menus = await this.prisma.weddingMenu.findMany({
      where: {
        id: { in: rows.flatMap((r) => r.quotes.flatMap(menusOf)) },
        minGuests: { not: null },
      },
      select: { id: true, minGuests: true },
    });
    const minimums = new Map(menus.map((m) => [m.id, m.minGuests!]));
    return rows.map((r) => toItem(r, minimums));
  }

  async findBudgetItem(id: string) {
    const r = await this.prisma.weddingBudgetItem.findUnique({
      where: { id },
      include: itemInclude,
    });
    return r ? toItem(r) : null;
  }

  async createBudgetItem(weddingId: string, data: BudgetItemData) {
    return toItem(
      await this.prisma.weddingBudgetItem.create({
        data: { weddingId, ...data },
        include: itemInclude,
      }),
    );
  }

  async updateBudgetItem(id: string, data: Partial<BudgetItemData>) {
    return toItem(
      await this.prisma.weddingBudgetItem.update({
        where: { id },
        data,
        include: itemInclude,
      }),
    );
  }

  async deleteBudgetItem(id: string) {
    await this.prisma.weddingBudgetItem.delete({ where: { id } });
  }

  async findQuote(id: string) {
    const r = await this.prisma.weddingQuote.findUnique({
      where: { id },
      include: { ...quoteInclude, budgetItem: { select: { weddingId: true } } },
    });
    return r ? { ...toQuote(r), weddingId: r.budgetItem.weddingId } : null;
  }

  async createQuote(budgetItemId: string, data: QuoteData) {
    return toQuote(
      await this.prisma.weddingQuote.create({
        data: { budgetItemId, ...data, ...quoteJson(data) },
        include: quoteInclude,
      }),
    );
  }

  async updateQuote(id: string, data: Partial<QuoteData>) {
    return toQuote(
      await this.prisma.weddingQuote.update({
        where: { id },
        data: { ...data, ...quoteJson(data) },
        include: quoteInclude,
      }),
    );
  }

  async deleteQuote(id: string) {
    await this.prisma.weddingQuote.delete({ where: { id } });
  }

  async acceptQuote(budgetItemId: string, quoteId: string) {
    await this.prisma.$transaction([
      this.prisma.weddingQuote.updateMany({
        where: {
          budgetItemId,
          id: { not: quoteId },
          status: { in: ['RECEIVED', 'SHORTLISTED', 'ACCEPTED'] },
        },
        data: { status: 'REJECTED' },
      }),
      this.prisma.weddingQuote.update({
        where: { id: quoteId },
        data: { status: 'ACCEPTED' },
      }),
      this.prisma.weddingBudgetItem.update({
        where: { id: budgetItemId },
        data: { acceptedQuoteId: quoteId, votingOpen: false },
      }),
    ]);
  }

  async vote(
    budgetItemId: string,
    quoteId: string,
    userId: string,
    comment: string | null,
  ) {
    await this.prisma.$transaction([
      this.prisma.weddingQuoteVote.deleteMany({
        where: { userId, quote: { budgetItemId } },
      }),
      this.prisma.weddingQuoteVote.create({
        data: { quoteId, userId, comment },
      }),
    ]);
  }

  async unvote(quoteId: string, userId: string) {
    await this.prisma.weddingQuoteVote.deleteMany({
      where: { quoteId, userId },
    });
  }

  // ── Pagos ──────────────────────────────────────────────────────────────

  async listPayments(weddingId: string) {
    const rows = await this.prisma.weddingPayment.findMany({
      where: { weddingId },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toPayment);
  }

  async findPayment(id: string) {
    const r = await this.prisma.weddingPayment.findUnique({ where: { id } });
    return r ? toPayment(r) : null;
  }

  async createPayment(weddingId: string, data: PaymentData) {
    return toPayment(
      await this.prisma.weddingPayment.create({ data: { weddingId, ...data } }),
    );
  }

  async updatePayment(id: string, data: Partial<PaymentData>) {
    return toPayment(
      await this.prisma.weddingPayment.update({ where: { id }, data }),
    );
  }

  async deletePayment(id: string) {
    await this.prisma.weddingPayment.delete({ where: { id } });
  }

  // ── Packs ──────────────────────────────────────────────────────────────

  async listPacks() {
    const rows = await this.prisma.weddingPack.findMany({
      include: packInclude,
      orderBy: [{ sortOrder: 'asc' }, { priceCents: 'asc' }],
    });
    return rows.map(toPack);
  }

  async findPack(id: string) {
    const r = await this.prisma.weddingPack.findUnique({
      where: { id },
      include: packInclude,
    });
    return r ? toPack(r) : null;
  }

  async packCodeTaken(code: string, exceptId?: string) {
    const n = await this.prisma.weddingPack.count({
      where: { code, ...(exceptId ? { id: { not: exceptId } } : {}) },
    });
    return n > 0;
  }

  async createPack(data: PackData) {
    return toPack(
      await this.prisma.weddingPack.create({ data, include: packInclude }),
    );
  }

  async updatePack(id: string, data: Partial<PackData>) {
    return toPack(
      await this.prisma.weddingPack.update({
        where: { id },
        data,
        include: packInclude,
      }),
    );
  }

  // ── Facturas ───────────────────────────────────────────────────────────

  async listInvoices(filter: InvoiceFilter) {
    const where: Prisma.WeddingInvoiceWhereInput = {
      ...(filter.kind ? { kind: filter.kind } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.weddingId ? { weddingId: filter.weddingId } : {}),
    };
    if (filter.only) {
      where.status =
        filter.status && filter.status !== 'DRAFT'
          ? filter.status
          : { not: 'DRAFT' };
      where.OR = [
        ...(filter.only.venueIds.length
          ? [
              {
                kind: 'VENUE_COMMISSION' as const,
                venueId: { in: filter.only.venueIds },
              },
            ]
          : []),
        ...(filter.only.weddingIds.length
          ? [
              {
                kind: 'COUPLE_PACK' as const,
                weddingId: { in: filter.only.weddingIds },
              },
            ]
          : []),
      ];
    }
    const rows = await this.prisma.weddingInvoice.findMany({
      where,
      include: invoiceInclude,
      orderBy: [{ issuedAt: 'desc' }, { createdAt: 'desc' }],
      take: 500,
    });
    return rows.map(toInvoice);
  }

  async findInvoice(id: string) {
    const r = await this.prisma.weddingInvoice.findUnique({
      where: { id },
      include: invoiceInclude,
    });
    return r ? toInvoice(r) : null;
  }

  async createInvoice(data: InvoiceData) {
    return toInvoice(
      await this.prisma.weddingInvoice.create({
        data,
        include: invoiceInclude,
      }),
    );
  }

  async updateInvoice(id: string, data: Partial<InvoiceData>) {
    return toInvoice(
      await this.prisma.weddingInvoice.update({
        where: { id },
        data,
        include: invoiceInclude,
      }),
    );
  }

  async issueInvoice(
    id: string,
    issuedAt: Date,
    numberFor: (last: string | null) => string,
  ) {
    const year = issuedAt.getUTCFullYear();
    const r = await this.prisma.$transaction(
      async (tx) => {
        const last = await tx.weddingInvoice.findFirst({
          where: { number: { startsWith: `${year}-` } },
          orderBy: { number: 'desc' },
          select: { number: true },
        });
        return tx.weddingInvoice.update({
          where: { id },
          data: {
            status: 'ISSUED',
            issuedAt,
            number: numberFor(last?.number ?? null),
          },
          include: invoiceInclude,
        });
      },
      { isolationLevel: 'Serializable' },
    );
    return toInvoice(r);
  }

  async deleteInvoice(id: string) {
    await this.prisma.weddingInvoice.delete({ where: { id } });
  }

  async venueBilling(venueId: string) {
    return this.prisma.weddingVenue.findUnique({
      where: { id: venueId },
      select: {
        id: true,
        name: true,
        legalName: true,
        taxId: true,
        address: true,
        commissionBps: true,
      },
    });
  }
}
