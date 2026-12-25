import { Inject, Injectable } from '@nestjs/common';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  canIssueInvoices,
  canManageInvoices,
  canSeeInvoice,
  plannerSeesCommission,
  plannerSeesInvoices,
  commissionAmounts,
  DEFAULT_VAT_BPS,
  invoiceAmounts,
  nextInvoiceNumber,
  type InvoiceKind,
  type InvoiceStatus,
} from '../../domain/services/finance';
import {
  plannerCan,
  slugify,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_FINANCE_REPOSITORY,
  type Invoice,
  type InvoiceData,
  type Pack,
  type PackData,
  type WeddingFinanceRepositoryPort,
} from '../ports/wedding-finance-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';

export interface PackInput {
  name: string;
  code?: string;
  description?: string | null;
  priceCents: number;
  features?: string[];
  isActive?: boolean;
  sortOrder?: number;
}

export interface BillTo {
  billToName?: string;
  billToTaxId?: string | null;
  billToAddress?: string | null;
}

export interface PackInvoiceInput extends BillTo {
  /** Por defecto, el pack de la boda. */
  packId?: string;
  dueDate?: string | null;
}

export interface CommissionInvoiceInput extends BillTo {
  /** Base sobre la que se aplica la comisión (sin IVA). */
  baseCents: number;
  /** Por defecto, la comisión pactada con la finca. */
  commissionBps?: number;
  dueDate?: string | null;
}

export interface InvoiceDraftInput extends BillTo {
  concept?: string;
  dueDate?: string | null;
  /** Solo packs: importe sin IVA. */
  subtotalCents?: number;
  /** Solo comisiones. */
  baseCents?: number;
  commissionBps?: number;
  vatBps?: number;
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

function int(n: number, min: number, max: number, what: string): number {
  if (!Number.isInteger(n) || n < min || n > max)
    throw new WeddingInvalidError(`${what} no válido.`);
  return n;
}

@Injectable()
export class BillingUseCases {
  constructor(
    @Inject(WEDDING_FINANCE_REPOSITORY)
    private readonly finance: WeddingFinanceRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
  ) {}

  // ── Packs ──────────────────────────────────────────────────────────────

  async packs(actor: WeddingActor): Promise<Pack[]> {
    if (!plannerCan(actor, 'weddings', 'READ'))
      throw new WeddingForbiddenError('packs.read');
    return this.finance.listPacks();
  }

  async createPack(actor: WeddingActor, input: PackInput) {
    this.assertManage(actor);
    const data = this.packData(input);
    if (await this.finance.packCodeTaken(data.code)) {
      throw new WeddingInvalidError('Ya hay un pack con ese código.');
    }
    return this.finance.createPack(data);
  }

  async updatePack(actor: WeddingActor, id: string, input: Partial<PackInput>) {
    this.assertManage(actor);
    const current = await this.finance.findPack(id);
    if (!current) throw new WeddingInvalidError('No existe ese pack.');
    const data: Partial<PackData> = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new WeddingInvalidError('Ponle nombre al pack.');
      data.name = name;
    }
    if (input.code !== undefined) {
      const code = slugify(input.code);
      if (!code) throw new WeddingInvalidError('Código no válido.');
      if (await this.finance.packCodeTaken(code, id)) {
        throw new WeddingInvalidError('Ya hay un pack con ese código.');
      }
      data.code = code;
    }
    if (input.description !== undefined)
      data.description = clean(input.description);
    if (input.priceCents !== undefined)
      data.priceCents = int(input.priceCents, 0, 100_000_000, 'Precio');
    if (input.features !== undefined)
      data.features = this.features(input.features);
    if (input.isActive !== undefined) data.isActive = input.isActive;
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
    return this.finance.updatePack(id, data);
  }

  // ── Facturas ───────────────────────────────────────────────────────────

  async list(
    actor: WeddingActor,
    filter: { kind?: InvoiceKind; status?: InvoiceStatus; weddingId?: string },
  ): Promise<Invoice[]> {
    if (plannerSeesInvoices(actor, null) && plannerSeesCommission(actor))
      return this.finance.listInvoices({ ...filter, only: null });
    if (plannerCan(actor, 'finance', 'READ')) {
      // Solo las bodas que lleva (y, si además es finca o novio, las suyas).
      const all = await this.finance.listInvoices({ ...filter, only: null });
      return all.filter((inv) =>
        canSeeInvoice(actor, {
          kind: inv.kind,
          status: inv.status,
          weddingId: inv.wedding?.id ?? null,
          venueId: inv.venue?.id ?? null,
        }),
      );
    }
    const venueIds = actor.venues
      .filter((v) => v.role === 'MANAGER')
      .map((v) => v.venueId);
    const weddingIds = actor.coupleWeddingIds;
    if (!venueIds.length && !weddingIds.length) return [];
    return this.finance.listInvoices({
      ...filter,
      only: { venueIds, weddingIds },
    });
  }

  async get(actor: WeddingActor, id: string): Promise<Invoice> {
    const inv = await this.finance.findInvoice(id);
    if (
      !inv ||
      !canSeeInvoice(actor, {
        kind: inv.kind,
        status: inv.status,
        weddingId: inv.wedding?.id ?? null,
        venueId: inv.venue?.id ?? null,
      })
    ) {
      throw new WeddingInvalidError('No existe esa factura.');
    }
    return inv;
  }

  /** Borrador de la factura del pack a los novios. */
  async createPackInvoice(
    actor: WeddingActor,
    weddingId: string,
    input: PackInvoiceInput,
  ) {
    this.assertManage(actor);
    const wedding = await this.weddings.findById(weddingId);
    if (!wedding) throw new WeddingNotFoundError(weddingId);
    const packId = input.packId ?? wedding.pack?.id;
    if (!packId)
      throw new WeddingInvalidError('La boda no tiene pack: elige uno.');
    const pack = await this.finance.findPack(packId);
    if (!pack) throw new WeddingInvalidError('No existe ese pack.');
    const data: InvoiceData = {
      kind: 'COUPLE_PACK',
      status: 'DRAFT',
      weddingId,
      venueId: null,
      packId: pack.id,
      billToName:
        clean(input.billToName) ??
        `${wedding.partnerAName} y ${wedding.partnerBName}`,
      billToTaxId: clean(input.billToTaxId),
      billToAddress: clean(input.billToAddress),
      concept: `${pack.name} · boda ${wedding.title}`,
      commissionBaseCents: null,
      commissionBps: null,
      ...invoiceAmounts(pack.priceCents),
      vatBps: DEFAULT_VAT_BPS,
      dueDate: parseDay(input.dueDate),
      paidAt: null,
    };
    return this.finance.createInvoice(data);
  }

  /** Borrador de la comisión que se cobra a la finca por la boda. */
  async createCommissionInvoice(
    actor: WeddingActor,
    weddingId: string,
    input: CommissionInvoiceInput,
  ) {
    this.assertManage(actor);
    if (!plannerSeesCommission(actor))
      throw new WeddingForbiddenError('billing.commission');
    const wedding = await this.weddings.findById(weddingId);
    if (!wedding) throw new WeddingNotFoundError(weddingId);
    if (!wedding.venue)
      throw new WeddingInvalidError('La boda no tiene finca.');
    const venue = (await this.finance.venueBilling(wedding.venue.id))!;
    const base = int(input.baseCents, 1, 1_000_000_000, 'Importe');
    const rate = int(
      input.commissionBps ?? venue.commissionBps,
      0,
      10_000,
      'Porcentaje',
    );
    const data: InvoiceData = {
      kind: 'VENUE_COMMISSION',
      status: 'DRAFT',
      weddingId,
      venueId: venue.id,
      packId: null,
      billToName: clean(input.billToName) ?? venue.legalName ?? venue.name,
      billToTaxId:
        input.billToTaxId !== undefined
          ? clean(input.billToTaxId)
          : venue.taxId,
      billToAddress:
        input.billToAddress !== undefined
          ? clean(input.billToAddress)
          : venue.address,
      concept: `Comisión ${(rate / 100).toLocaleString('es-ES')} % · boda ${wedding.title}`,
      commissionBaseCents: base,
      commissionBps: rate,
      ...commissionAmounts(base, rate),
      vatBps: DEFAULT_VAT_BPS,
      dueDate: parseDay(input.dueDate),
      paidAt: null,
    };
    return this.finance.createInvoice(data);
  }

  async updateDraft(actor: WeddingActor, id: string, input: InvoiceDraftInput) {
    this.assertManage(actor);
    const inv = await this.get(actor, id);
    if (inv.status !== 'DRAFT') {
      throw new WeddingInvalidError(
        'Una factura emitida no se puede cambiar: anúlala y haz otra.',
      );
    }
    const data: Partial<InvoiceData> = {};
    if (input.billToName !== undefined) {
      const name = input.billToName.trim();
      if (!name)
        throw new WeddingInvalidError(
          'Escribe a nombre de quién va la factura.',
        );
      data.billToName = name;
    }
    if (input.billToTaxId !== undefined)
      data.billToTaxId = clean(input.billToTaxId);
    if (input.billToAddress !== undefined)
      data.billToAddress = clean(input.billToAddress);
    if (input.concept !== undefined) {
      const concept = input.concept.trim();
      if (!concept) throw new WeddingInvalidError('Escribe el concepto.');
      data.concept = concept;
    }
    if (input.dueDate !== undefined) data.dueDate = parseDay(input.dueDate);
    const vat =
      input.vatBps !== undefined
        ? int(input.vatBps, 0, 10_000, 'IVA')
        : inv.vatBps;
    if (inv.kind === 'VENUE_COMMISSION') {
      const base =
        input.baseCents !== undefined
          ? int(input.baseCents, 1, 1_000_000_000, 'Importe')
          : inv.commissionBaseCents!;
      const rate =
        input.commissionBps !== undefined
          ? int(input.commissionBps, 0, 10_000, 'Porcentaje')
          : inv.commissionBps!;
      Object.assign(
        data,
        { commissionBaseCents: base, commissionBps: rate, vatBps: vat },
        commissionAmounts(base, rate, vat),
      );
    } else {
      const sub =
        input.subtotalCents !== undefined
          ? int(input.subtotalCents, 0, 1_000_000_000, 'Importe')
          : inv.subtotalCents;
      Object.assign(data, { vatBps: vat }, invoiceAmounts(sub, vat));
    }
    return this.finance.updateInvoice(id, data);
  }

  /** Emite: número correlativo del año y datos congelados. */
  async issue(actor: WeddingActor, id: string) {
    this.assertIssue(actor);
    const inv = await this.get(actor, id);
    if (inv.status !== 'DRAFT')
      throw new WeddingInvalidError('Ya está emitida.');
    const now = new Date();
    return this.finance.issueInvoice(id, now, (last) =>
      nextInvoiceNumber(now.getUTCFullYear(), last),
    );
  }

  async markPaid(actor: WeddingActor, id: string, paid: boolean) {
    this.assertManage(actor);
    const inv = await this.get(actor, id);
    if (inv.status === 'DRAFT' || inv.status === 'CANCELLED') {
      throw new WeddingInvalidError('Solo se cobran facturas emitidas.');
    }
    return this.finance.updateInvoice(id, {
      status: paid ? 'PAID' : 'ISSUED',
      paidAt: paid ? new Date() : null,
    });
  }

  /** Anula una emitida (se conserva el número) o borra un borrador. */
  async cancel(actor: WeddingActor, id: string): Promise<Invoice | null> {
    this.assertManage(actor);
    const inv = await this.get(actor, id);
    if (inv.status === 'DRAFT') {
      await this.finance.deleteInvoice(id);
      return null;
    }
    this.assertIssue(actor);
    if (inv.status === 'CANCELLED') return inv;
    return this.finance.updateInvoice(id, { status: 'CANCELLED' });
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private assertManage(actor: WeddingActor) {
    if (!canManageInvoices(actor))
      throw new WeddingForbiddenError('billing.write');
  }

  private assertIssue(actor: WeddingActor) {
    if (!canIssueInvoices(actor))
      throw new WeddingForbiddenError('billing.issue');
  }

  private features(f: string[]) {
    return f
      .map((x) => x.trim().slice(0, 200))
      .filter(Boolean)
      .slice(0, 30);
  }

  private packData(input: PackInput): PackData {
    const name = input.name.trim();
    if (!name) throw new WeddingInvalidError('Ponle nombre al pack.');
    const code = slugify(input.code ?? name);
    if (!code) throw new WeddingInvalidError('Código no válido.');
    return {
      code,
      name,
      description: clean(input.description),
      priceCents: int(input.priceCents, 0, 100_000_000, 'Precio'),
      features: this.features(input.features ?? []),
      isActive: input.isActive ?? true,
      sortOrder: input.sortOrder ?? 0,
    };
  }
}
