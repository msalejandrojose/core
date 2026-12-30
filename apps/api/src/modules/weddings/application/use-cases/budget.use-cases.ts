import { Inject, Injectable } from '@nestjs/common';
import { FileViewTokenService } from '../../../storage/infrastructure/http/file-view-token.service';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  isCouple,
  MAX_COUPLE_ITEMS,
  MAX_COUPLE_PAYMENTS,
  MAX_COUPLE_QUOTES,
  MAX_FACTS,
  totalWithVat,
  type GuestPricing,
} from '../../domain/services/couple-budget';
import {
  budgetTotals,
  canAddToBudget,
  canChangeInBudget,
  canEditBudget,
  canEditSuppliers,
  canDeletePayments,
  canMarkPayment,
  canSeeBudget,
  canSeePayments,
  canSeeSuppliers,
  canVote,
  DEFAULT_SUPPLIER_CATEGORIES,
  DEFAULT_VAT_BPS,
  effectivePaymentStatus,
  type PaymentStatus,
  type QuoteStatus,
} from '../../domain/services/finance';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import {
  WEDDING_FINANCE_REPOSITORY,
  type BudgetItem,
  type BudgetItemData,
  type Payment,
  type PaymentData,
  type QuoteData,
  type Supplier,
  type SupplierCategory,
  type SupplierData,
  type SupplierQuoteRef,
  type WeddingFinanceRepositoryPort,
} from '../ports/wedding-finance-repository.port';
import {
  WEDDING_PLANNING_REPOSITORY,
  type WeddingPlanningRepositoryPort,
} from '../ports/wedding-planning-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';

export interface SupplierInput {
  categoryId: string;
  name: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  taxId?: string | null;
  notes?: string | null;
  rating?: number | null;
  isActive?: boolean;
}

export interface BudgetItemInput {
  name: string;
  categoryId?: string | null;
  estimatedCents?: number;
  votingOpen?: boolean;
  sortOrder?: number;
  notes?: string | null;
}

export interface QuoteInput {
  title: string;
  supplierId?: string | null;
  amountCents: number;
  includesVat?: boolean;
  vatBps?: number | null;
  covers?: string[];
  guestPricing?: GuestPricing | null;
  status?: QuoteStatus;
  highlights?: { label: string; value: string }[];
  validUntil?: string | null;
  fileId?: string | null;
}

export interface PaymentInput {
  concept: string;
  amountCents: number;
  budgetItemId?: string | null;
  quoteId?: string | null;
  dueDate?: string | null;
  status?: PaymentStatus;
  payer?: string | null;
}

export interface BudgetItemView extends BudgetItem {
  acceptedAmountCents: number | null;
  paidCents: number;
  canVote: boolean;
  /** Presupuesto que ha votado quien consulta en esta partida. */
  myVoteQuoteId: string | null;
}

export interface BudgetView {
  canEdit: boolean;
  canMarkPayments: boolean;
  canDeletePayments: boolean;
  /** Si no, los pagos y lo pagado vienen vacíos aunque los haya. */
  canSeePayments: boolean;
  targetCents: number | null;
  totals: {
    estimatedCents: number;
    committedCents: number;
    acceptedCents: number;
    paidCents: number;
    pendingCents: number;
    overdueCents: number;
  };
  items: BudgetItemView[];
  payments: Payment[];
}

const clean = (s: string | null | undefined) => {
  const t = s?.trim();
  return t ? t : null;
};

function parseDay(s: string | null | undefined): Date | null {
  if (!s) return null;
  const d = new Date(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime())) {
    throw new WeddingInvalidError('Fecha no válida.');
  }
  return d;
}

function todayUtc(): Date {
  const d = new Date();
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

@Injectable()
export class BudgetUseCases {
  constructor(
    @Inject(WEDDING_FINANCE_REPOSITORY)
    private readonly finance: WeddingFinanceRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_PLANNING_REPOSITORY)
    private readonly planning: WeddingPlanningRepositoryPort,
    private readonly viewTokens: FileViewTokenService,
  ) {}

  // ── Proveedores ────────────────────────────────────────────────────────

  async categories(actor: WeddingActor): Promise<SupplierCategory[]> {
    if (!canSeeSuppliers(actor))
      throw new WeddingForbiddenError('suppliers.read');
    let list = await this.finance.listCategories();
    if (!list.length) {
      await this.finance.createCategories(
        DEFAULT_SUPPLIER_CATEGORIES.map((c, i) => ({ ...c, sortOrder: i })),
      );
      list = await this.finance.listCategories();
    }
    return list;
  }

  async suppliers(
    actor: WeddingActor,
    filter: { q?: string; categoryId?: string; isActive?: boolean },
  ): Promise<Supplier[]> {
    if (!canSeeSuppliers(actor))
      throw new WeddingForbiddenError('suppliers.read');
    return this.finance.listSuppliers(filter);
  }

  async supplier(
    actor: WeddingActor,
    id: string,
  ): Promise<{ supplier: Supplier; quotes: SupplierQuoteRef[] }> {
    if (!canSeeSuppliers(actor))
      throw new WeddingForbiddenError('suppliers.read');
    const supplier = await this.finance.findSupplier(id);
    if (!supplier) throw new WeddingInvalidError('No existe ese proveedor.');
    return { supplier, quotes: await this.finance.supplierQuotes(id) };
  }

  async createSupplier(actor: WeddingActor, input: SupplierInput) {
    if (!canEditSuppliers(actor))
      throw new WeddingForbiddenError('suppliers.write');
    return this.finance.createSupplier(await this.supplierData(input));
  }

  async updateSupplier(
    actor: WeddingActor,
    id: string,
    input: Partial<SupplierInput>,
  ) {
    if (!canEditSuppliers(actor))
      throw new WeddingForbiddenError('suppliers.write');
    const current = await this.finance.findSupplier(id);
    if (!current) throw new WeddingInvalidError('No existe ese proveedor.');
    const data: Partial<SupplierData> = {};
    if (input.categoryId !== undefined) {
      if (!(await this.finance.categoryExists(input.categoryId))) {
        throw new WeddingInvalidError('No existe esa categoría.');
      }
      data.categoryId = input.categoryId;
    }
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name)
        throw new WeddingInvalidError('Escribe el nombre del proveedor.');
      data.name = name;
    }
    for (const k of [
      'contactName',
      'phone',
      'website',
      'taxId',
      'notes',
    ] as const) {
      if (input[k] !== undefined) data[k] = clean(input[k]);
    }
    if (input.email !== undefined)
      data.email = clean(input.email)?.toLowerCase() ?? null;
    if (input.rating !== undefined) data.rating = this.rating(input.rating);
    if (input.isActive !== undefined) data.isActive = input.isActive;
    return this.finance.updateSupplier(id, data);
  }

  // ── Presupuesto ────────────────────────────────────────────────────────

  async budget(actor: WeddingActor, weddingId: string): Promise<BudgetView> {
    const wedding = await this.visible(actor, weddingId);
    const sees = canSeePayments(actor, weddingId);
    const [items, payments] = await Promise.all([
      this.finance.listBudget(weddingId),
      sees ? this.finance.listPayments(weddingId) : [],
    ]);
    const today = todayUtc();
    const paidBy = new Map<string, number>();
    for (const p of payments) {
      if (p.status === 'PAID' && p.budgetItemId) {
        paidBy.set(
          p.budgetItemId,
          (paidBy.get(p.budgetItemId) ?? 0) + p.amountCents,
        );
      }
    }
    const views: BudgetItemView[] = items.map((i) => {
      const accepted = i.quotes.find((q) => q.id === i.acceptedQuoteId) ?? null;
      const mine = i.quotes.find((q) =>
        q.votes.some((v) => v.userId === actor.userId),
      );
      return {
        ...i,
        acceptedAmountCents: accepted && totalWithVat(accepted),
        paidCents: paidBy.get(i.id) ?? 0,
        canVote: canVote(actor, weddingId, i.votingOpen),
        myVoteQuoteId: mine?.id ?? null,
      };
    });
    const withStatus = payments.map((p) => ({
      ...p,
      status: effectivePaymentStatus(p, today),
    }));
    const totals = budgetTotals(views);
    const paidAll = withStatus
      .filter((p) => p.status === 'PAID')
      .reduce((n, p) => n + p.amountCents, 0);
    return {
      canEdit: canEditBudget(actor, weddingId),
      canMarkPayments: canMarkPayment(actor, weddingId),
      canDeletePayments: canDeletePayments(actor, weddingId),
      canSeePayments: sees,
      targetCents: wedding.budgetTargetCents,
      totals: {
        ...totals,
        paidCents: paidAll,
        pendingCents: withStatus
          .filter((p) => p.status === 'PENDING' || p.status === 'OVERDUE')
          .reduce((n, p) => n + p.amountCents, 0),
        overdueCents: withStatus
          .filter((p) => p.status === 'OVERDUE')
          .reduce((n, p) => n + p.amountCents, 0),
      },
      items: views,
      payments: withStatus,
    };
  }

  async createItem(
    actor: WeddingActor,
    weddingId: string,
    input: BudgetItemInput,
  ) {
    await this.visible(actor, weddingId);
    const byCouple = this.assertAdd(actor, weddingId);
    const name = input.name.trim();
    if (!name) throw new WeddingInvalidError('Ponle nombre a la partida.');
    if (input.categoryId) await this.assertCategory(input.categoryId);
    const count = (await this.finance.listBudget(weddingId)).length;
    if (byCouple && count >= MAX_COUPLE_ITEMS)
      throw new WeddingInvalidError('Ya tenéis demasiados gastos.');
    return this.finance.createBudgetItem(weddingId, {
      name,
      categoryId: input.categoryId ?? null,
      estimatedCents: this.cents(input.estimatedCents ?? 0),
      acceptedQuoteId: null,
      votingOpen: byCouple ? false : (input.votingOpen ?? false),
      sortOrder: input.sortOrder ?? count,
      notes: clean(input.notes),
      isVenue: false,
      byCouple,
    });
  }

  async updateItem(
    actor: WeddingActor,
    itemId: string,
    input: Partial<BudgetItemInput> & { acceptedQuoteId?: string | null },
  ) {
    const item = await this.item(actor, itemId);
    this.assertChange(actor, item);
    // Votar y contratar son cosa de la organización.
    if (input.votingOpen !== undefined || input.acceptedQuoteId !== undefined)
      this.assertEdit(actor, item.weddingId);
    const data: Partial<BudgetItemData> = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new WeddingInvalidError('Ponle nombre a la partida.');
      data.name = name;
    }
    if (input.categoryId !== undefined) {
      if (input.categoryId) await this.assertCategory(input.categoryId);
      data.categoryId = input.categoryId;
    }
    if (input.estimatedCents !== undefined)
      data.estimatedCents = this.cents(input.estimatedCents);
    if (input.votingOpen !== undefined) data.votingOpen = input.votingOpen;
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
    if (input.notes !== undefined) data.notes = clean(input.notes);
    if (input.acceptedQuoteId === null && item.acceptedQuoteId) {
      // Deshacer la elección: el presupuesto vuelve a "recibido".
      await this.finance.updateQuote(item.acceptedQuoteId, {
        status: 'RECEIVED',
      });
      data.acceptedQuoteId = null;
    } else if (input.acceptedQuoteId) {
      if (!item.quotes.some((q) => q.id === input.acceptedQuoteId)) {
        throw new WeddingInvalidError('Ese presupuesto no es de esta partida.');
      }
      await this.finance.acceptQuote(item.id, input.acceptedQuoteId);
    }
    return this.finance.updateBudgetItem(itemId, data);
  }

  async deleteItem(actor: WeddingActor, itemId: string) {
    const item = await this.item(actor, itemId);
    this.assertChange(actor, item);
    // Con algo de la organización dentro, no la quita la pareja.
    if (item.quotes.some((q) => !q.byCouple))
      this.assertEdit(actor, item.weddingId);
    await this.finance.deleteBudgetItem(itemId);
  }

  async createQuote(actor: WeddingActor, itemId: string, input: QuoteInput) {
    const item = await this.item(actor, itemId);
    const byCouple = this.assertAdd(actor, item.weddingId);
    if (
      byCouple &&
      item.quotes.filter((q) => q.byCouple).length >= MAX_COUPLE_QUOTES
    )
      throw new WeddingInvalidError('Ya tenéis demasiadas opciones aquí.');
    const data = await this.quoteData(actor, item, input, byCouple);
    const q = await this.finance.createQuote(item.id, data);
    if (data.status === 'ACCEPTED')
      await this.finance.acceptQuote(item.id, q.id);
    return q;
  }

  async updateQuote(
    actor: WeddingActor,
    quoteId: string,
    input: Partial<QuoteInput>,
  ) {
    const quote = await this.quote(actor, quoteId);
    this.assertChange(actor, quote);
    const planner = canEditBudget(actor, quote.weddingId);
    if (!planner && (input.supplierId || input.status))
      throw new WeddingForbiddenError('budget.write');
    // Lo que manda la finca lo cambia ella; aquí solo, qué trae ya.
    if (
      quote.offerId &&
      (
        [
          'title',
          'amountCents',
          'includesVat',
          'vatBps',
          'highlights',
          'guestPricing',
          'validUntil',
        ] as const
      ).some((k) => input[k] !== undefined)
    )
      throw new WeddingInvalidError(
        'Este presupuesto es de la finca: solo puede cambiarlo ella.',
      );
    const data: Partial<QuoteData> = {};
    if (input.title !== undefined) {
      const title = input.title.trim();
      if (!title) throw new WeddingInvalidError('Ponle título al presupuesto.');
      data.title = title;
    }
    if (input.supplierId !== undefined) {
      if (
        input.supplierId &&
        !(await this.finance.findSupplier(input.supplierId))
      ) {
        throw new WeddingInvalidError('No existe ese proveedor.');
      }
      data.supplierId = input.supplierId;
    }
    if (input.amountCents !== undefined)
      data.amountCents = this.cents(input.amountCents);
    if (input.includesVat !== undefined || input.vatBps !== undefined)
      Object.assign(
        data,
        this.vat(input.includesVat ?? quote.includesVat, input.vatBps),
      );
    if (input.guestPricing !== undefined)
      data.guestPricing = this.guestPricing(
        input.guestPricing,
        data.amountCents ?? quote.amountCents,
      );
    // Con otro precio, lo leído deja de ser lo que cuesta.
    if (
      quote.details &&
      (data.amountCents !== undefined || data.includesVat !== undefined)
    )
      data.details = {
        ...quote.details,
        priceCents: data.amountCents ?? quote.amountCents,
        priceSource: null,
        includesVat: data.includesVat ?? quote.includesVat,
        vatBps: data.includesVat === undefined ? quote.vatBps : data.vatBps!,
        vatSource: null,
        wants: null,
      };
    if (input.covers !== undefined)
      data.covers = await this.covers(quote, input.covers);
    if (input.highlights !== undefined)
      data.highlights = this.highlights(input.highlights);
    if (input.validUntil !== undefined)
      data.validUntil = parseDay(input.validUntil);
    if (input.fileId !== undefined) {
      if (input.fileId)
        await this.assertFile(input.fileId, planner ? undefined : actor.userId);
      data.fileId = input.fileId;
    }
    if (input.status !== undefined && input.status !== quote.status) {
      if (input.status === 'ACCEPTED') {
        await this.finance.acceptQuote(quote.budgetItemId, quote.id);
      } else {
        data.status = input.status;
        if (quote.status === 'ACCEPTED') {
          await this.finance.updateBudgetItem(quote.budgetItemId, {
            acceptedQuoteId: null,
          });
        }
      }
    }
    return this.finance.updateQuote(quoteId, data);
  }

  /** Una opción de su boda, para quien es de la pareja. */
  async coupleQuote(actor: WeddingActor, quoteId: string) {
    const quote = await this.quote(actor, quoteId);
    if (!isCouple(actor, quote.weddingId))
      throw new WeddingForbiddenError('budget.couple');
    return quote;
  }

  async deleteQuote(actor: WeddingActor, quoteId: string) {
    const quote = await this.quote(actor, quoteId);
    this.assertChange(actor, quote);
    await this.finance.deleteQuote(quoteId);
  }

  /** Voto de los novios por un presupuesto (uno por partida y persona). */
  async vote(
    actor: WeddingActor,
    quoteId: string,
    comment: string | null | undefined,
  ) {
    const quote = await this.quote(actor, quoteId);
    const item = (await this.finance.findBudgetItem(quote.budgetItemId))!;
    if (!canVote(actor, quote.weddingId, item.votingOpen)) {
      throw new WeddingForbiddenError('quotes.vote');
    }
    await this.finance.vote(
      item.id,
      quote.id,
      actor.userId,
      clean(comment)?.slice(0, 500) ?? null,
    );
    return this.budget(actor, quote.weddingId);
  }

  /** URL temporal para ver el PDF del presupuesto (quien ve el presupuesto). */
  async quoteFileUrl(actor: WeddingActor, quoteId: string): Promise<string> {
    const quote = await this.quote(actor, quoteId);
    if (!quote.file)
      throw new WeddingInvalidError('Este presupuesto no tiene fichero.');
    return `/files/view?token=${this.viewTokens.issue(quote.file.id, 600)}`;
  }

  async unvote(actor: WeddingActor, quoteId: string) {
    const quote = await this.quote(actor, quoteId);
    await this.finance.unvote(quote.id, actor.userId);
    return this.budget(actor, quote.weddingId);
  }

  // ── Pagos ──────────────────────────────────────────────────────────────

  async createPayment(
    actor: WeddingActor,
    weddingId: string,
    input: PaymentInput,
  ) {
    await this.visible(actor, weddingId);
    const byCouple = this.assertAdd(actor, weddingId);
    if (!canSeePayments(actor, weddingId))
      throw new WeddingForbiddenError('payments.write');
    if (
      byCouple &&
      (await this.finance.listPayments(weddingId)).length >= MAX_COUPLE_PAYMENTS
    )
      throw new WeddingInvalidError('Ya tenéis demasiados pagos.');
    const data = await this.paymentData(weddingId, input);
    return this.finance.createPayment(weddingId, { ...data, byCouple });
  }

  async updatePayment(
    actor: WeddingActor,
    paymentId: string,
    input: Partial<PaymentInput>,
  ) {
    const payment = await this.finance.findPayment(paymentId);
    if (!payment) throw new WeddingInvalidError('No existe ese pago.');
    await this.visible(actor, payment.weddingId);
    if (!canSeePayments(actor, payment.weddingId))
      throw new WeddingForbiddenError('payments.write');
    const onlyMark = Object.keys(input).every(
      (k) => k === 'status' || k === 'payer',
    );
    if (
      !canChangeInBudget(actor, payment.weddingId, payment.byCouple) &&
      !(onlyMark && canMarkPayment(actor, payment.weddingId))
    ) {
      throw new WeddingForbiddenError('payments.write');
    }
    const data: Partial<PaymentData> = {};
    if (input.concept !== undefined) {
      const concept = input.concept.trim();
      if (!concept)
        throw new WeddingInvalidError('Escribe el concepto del pago.');
      data.concept = concept;
    }
    if (input.amountCents !== undefined)
      data.amountCents = this.cents(input.amountCents, true);
    if (input.dueDate !== undefined) data.dueDate = parseDay(input.dueDate);
    if (input.payer !== undefined) data.payer = clean(input.payer);
    if (input.budgetItemId !== undefined || input.quoteId !== undefined) {
      const links = await this.paymentLinks(payment.weddingId, {
        budgetItemId:
          input.budgetItemId !== undefined
            ? input.budgetItemId
            : payment.budgetItemId,
        quoteId: input.quoteId !== undefined ? input.quoteId : payment.quoteId,
      });
      Object.assign(data, links);
    }
    if (input.status !== undefined) {
      // OVERDUE es solo de lectura: se guarda como pendiente.
      const status = input.status === 'OVERDUE' ? 'PENDING' : input.status;
      data.status = status;
      data.paidAt = status === 'PAID' ? (payment.paidAt ?? new Date()) : null;
    }
    return this.finance.updatePayment(paymentId, data);
  }

  async deletePayment(actor: WeddingActor, paymentId: string) {
    const payment = await this.finance.findPayment(paymentId);
    if (!payment) throw new WeddingInvalidError('No existe ese pago.');
    await this.visible(actor, payment.weddingId);
    const own = payment.byCouple && isCouple(actor, payment.weddingId);
    if (!own && !canEditBudget(actor, payment.weddingId))
      throw new WeddingForbiddenError('budget.write');
    if (!own && !canDeletePayments(actor, payment.weddingId))
      throw new WeddingForbiddenError('payments.delete');
    await this.finance.deletePayment(paymentId);
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private async visible(actor: WeddingActor, weddingId: string) {
    const wedding = await this.weddings.findById(weddingId);
    if (!wedding || !canSeeBudget(actor, weddingId))
      throw new WeddingNotFoundError(weddingId);
    return wedding;
  }

  private async item(actor: WeddingActor, itemId: string) {
    const item = await this.finance.findBudgetItem(itemId);
    if (!item) throw new WeddingInvalidError('No existe esa partida.');
    await this.visible(actor, item.weddingId);
    return item;
  }

  private async quote(actor: WeddingActor, quoteId: string) {
    const quote = await this.finance.findQuote(quoteId);
    if (!quote) throw new WeddingInvalidError('No existe ese presupuesto.');
    await this.visible(actor, quote.weddingId);
    return quote;
  }

  private assertEdit(actor: WeddingActor, weddingId: string) {
    if (!canEditBudget(actor, weddingId))
      throw new WeddingForbiddenError('budget.write');
  }

  /** Devuelve si lo añade la pareja. */
  private assertAdd(actor: WeddingActor, weddingId: string): boolean {
    if (!canAddToBudget(actor, weddingId))
      throw new WeddingForbiddenError('budget.write');
    return !canEditBudget(actor, weddingId);
  }

  private assertChange(
    actor: WeddingActor,
    what: { weddingId: string; byCouple: boolean },
  ) {
    if (!canChangeInBudget(actor, what.weddingId, what.byCouple))
      throw new WeddingForbiddenError('budget.write');
  }

  /** Con el IVA dentro no hay nada que sumar; fuera, siempre se dice cuánto. */
  private vat(includesVat: boolean, vatBps: number | null | undefined) {
    if (includesVat) return { includesVat, vatBps: null };
    const rate = vatBps ?? DEFAULT_VAT_BPS;
    if (!Number.isInteger(rate) || rate < 0 || rate > 5000)
      throw new WeddingInvalidError('Ese IVA no es válido.');
    return { includesVat, vatBps: rate };
  }

  private async covers(
    of: { weddingId: string; budgetItemId: string },
    ids: string[],
  ): Promise<string[]> {
    const own = await this.finance.listBudget(of.weddingId);
    return [...new Set(ids)].filter(
      (id) => id !== of.budgetItemId && own.some((i) => i.id === id),
    );
  }

  private async assertCategory(id: string) {
    if (!(await this.finance.categoryExists(id))) {
      throw new WeddingInvalidError('No existe esa categoría.');
    }
  }

  /** Con `owner`, solo un fichero que haya subido esa persona. */
  private async assertFile(fileId: string, owner?: string) {
    if (!(await this.planning.fileExists(fileId, owner))) {
      throw new WeddingInvalidError('No encontramos el fichero subido.');
    }
  }

  private cents(n: number, positive = false): number {
    if (!Number.isInteger(n) || n < (positive ? 1 : 0) || n > 1_000_000_000) {
      throw new WeddingInvalidError('Importe no válido.');
    }
    return n;
  }

  /** Si no cuadra con el total, al quitar invitados saldría un disparate. */
  private guestPricing(p: GuestPricing | null, amountCents: number) {
    if (!p) return null;
    if (p.guests * p.perGuestCents > amountCents)
      throw new WeddingInvalidError(
        'El precio por invitado no cuadra con el total.',
      );
    return {
      guests: p.guests,
      perGuestCents: p.perGuestCents,
      minGuests:
        p.minGuests !== null && p.minGuests <= p.guests ? p.minGuests : null,
    };
  }

  private rating(n: number | null): number | null {
    if (n === null) return null;
    if (!Number.isInteger(n) || n < 1 || n > 5)
      throw new WeddingInvalidError('La valoración va de 1 a 5.');
    return n;
  }

  private highlights(h: { label: string; value: string }[]) {
    return h
      .map((x) => ({
        label: x.label.trim().slice(0, 120),
        value: x.value.trim().slice(0, 200),
      }))
      .filter((x) => x.label && x.value)
      .slice(0, MAX_FACTS);
  }

  private async supplierData(input: SupplierInput): Promise<SupplierData> {
    await this.assertCategory(input.categoryId);
    const name = input.name.trim();
    if (!name)
      throw new WeddingInvalidError('Escribe el nombre del proveedor.');
    return {
      categoryId: input.categoryId,
      name,
      contactName: clean(input.contactName),
      email: clean(input.email)?.toLowerCase() ?? null,
      phone: clean(input.phone),
      website: clean(input.website),
      taxId: clean(input.taxId),
      notes: clean(input.notes),
      rating: this.rating(input.rating ?? null),
      isActive: input.isActive ?? true,
    };
  }

  private async quoteData(
    actor: WeddingActor,
    item: BudgetItem,
    input: QuoteInput,
    byCouple: boolean,
  ): Promise<QuoteData> {
    if (byCouple && (input.supplierId || input.status))
      throw new WeddingForbiddenError('budget.write');
    const title = input.title.trim();
    if (!title) throw new WeddingInvalidError('Ponle título al presupuesto.');
    if (
      input.supplierId &&
      !(await this.finance.findSupplier(input.supplierId))
    ) {
      throw new WeddingInvalidError('No existe ese proveedor.');
    }
    if (input.fileId)
      await this.assertFile(input.fileId, byCouple ? actor.userId : undefined);
    return {
      title,
      supplierId: input.supplierId ?? null,
      amountCents: this.cents(input.amountCents),
      ...this.vat(input.includesVat ?? true, input.vatBps),
      status: input.status ?? 'RECEIVED',
      highlights: this.highlights(input.highlights ?? []),
      validUntil: parseDay(input.validUntil),
      fileId: input.fileId ?? null,
      ...(input.guestPricing && {
        guestPricing: this.guestPricing(input.guestPricing, input.amountCents),
      }),
      covers: input.covers?.length
        ? await this.covers(
            { weddingId: item.weddingId, budgetItemId: item.id },
            input.covers,
          )
        : [],
      byCouple,
    };
  }

  private async paymentLinks(
    weddingId: string,
    links: { budgetItemId?: string | null; quoteId?: string | null },
  ) {
    let budgetItemId = links.budgetItemId ?? null;
    const quoteId = links.quoteId ?? null;
    if (quoteId) {
      const q = await this.finance.findQuote(quoteId);
      if (!q || q.weddingId !== weddingId) {
        throw new WeddingInvalidError('Ese presupuesto no es de esta boda.');
      }
      budgetItemId = q.budgetItemId;
    }
    if (budgetItemId) {
      const item = await this.finance.findBudgetItem(budgetItemId);
      if (!item || item.weddingId !== weddingId) {
        throw new WeddingInvalidError('Esa partida no es de esta boda.');
      }
    }
    return { budgetItemId, quoteId };
  }

  private async paymentData(
    weddingId: string,
    input: PaymentInput,
  ): Promise<Omit<PaymentData, 'byCouple'>> {
    const concept = input.concept.trim();
    if (!concept)
      throw new WeddingInvalidError('Escribe el concepto del pago.');
    const status =
      input.status === 'OVERDUE' ? 'PENDING' : (input.status ?? 'PENDING');
    return {
      concept,
      amountCents: this.cents(input.amountCents, true),
      dueDate: parseDay(input.dueDate),
      status,
      paidAt: status === 'PAID' ? new Date() : null,
      payer: clean(input.payer),
      ...(await this.paymentLinks(weddingId, input)),
    };
  }
}
