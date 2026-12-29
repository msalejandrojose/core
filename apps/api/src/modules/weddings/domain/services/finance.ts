// Fase 5: proveedores, presupuesto de la boda, pagos y facturación.
import {
  plannerCan,
  plannerMay,
  plannerSeesAll,
  venueRoleOf,
  type WeddingActor,
} from './wedding-actor';

export type QuoteStatus =
  | 'REQUESTED'
  | 'RECEIVED'
  | 'SHORTLISTED'
  | 'ACCEPTED'
  | 'REJECTED';
export type PaymentStatus = 'PENDING' | 'PAID' | 'OVERDUE' | 'CANCELLED';
export type InvoiceKind = 'COUPLE_PACK' | 'VENUE_COMMISSION';
export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PAID' | 'CANCELLED';

export const QUOTE_STATUSES: QuoteStatus[] = [
  'REQUESTED',
  'RECEIVED',
  'SHORTLISTED',
  'ACCEPTED',
  'REJECTED',
];
export const PAYMENT_STATUSES: PaymentStatus[] = [
  'PENDING',
  'PAID',
  'OVERDUE',
  'CANCELLED',
];
export const INVOICE_KINDS: InvoiceKind[] = ['COUPLE_PACK', 'VENUE_COMMISSION'];
export const INVOICE_STATUSES: InvoiceStatus[] = [
  'DRAFT',
  'ISSUED',
  'PAID',
  'CANCELLED',
];

/** IVA general en España, en puntos básicos. */
export const DEFAULT_VAT_BPS = 2100;

/** Categorías de proveedor por defecto (se crean la primera vez). */
export const DEFAULT_SUPPLIER_CATEGORIES: { code: string; name: string }[] = [
  { code: 'venue', name: 'Finca' },
  { code: 'catering', name: 'Catering' },
  { code: 'photo', name: 'Fotografía y vídeo' },
  { code: 'flowers', name: 'Flores y decoración' },
  { code: 'music', name: 'Música' },
  { code: 'transport', name: 'Transporte' },
  { code: 'attire', name: 'Vestido y traje' },
  { code: 'beauty', name: 'Peluquería y maquillaje' },
  { code: 'stationery', name: 'Papelería' },
  { code: 'cake', name: 'Tarta y dulces' },
  { code: 'other', name: 'Otros' },
];

// ── Permisos ─────────────────────────────────────────────────────────────

/** Catálogo de proveedores: solo el organizador. */
export function canSeeSuppliers(actor: WeddingActor): boolean {
  return plannerCan(actor, 'weddings', 'READ');
}
/** Dar de alta y editar proveedores: quien lleva el dinero (área finanzas). */
export function canEditSuppliers(actor: WeddingActor): boolean {
  return plannerCan(actor, 'finance', 'WRITE');
}

/** Presupuesto y pagos de una boda: organizador y novios; nunca la finca. */
export function canSeeBudget(actor: WeddingActor, weddingId: string): boolean {
  return (
    plannerCan(actor, 'finance', 'READ', weddingId) ||
    actor.coupleWeddingIds.includes(weddingId)
  );
}
/** Los pagos de la pareja, dentro del presupuesto. */
export function canSeePayments(
  actor: WeddingActor,
  weddingId: string,
): boolean {
  return (
    plannerMay(actor, 'payments', weddingId) ||
    actor.coupleWeddingIds.includes(weddingId)
  );
}
export function canDeletePayments(
  actor: WeddingActor,
  weddingId: string,
): boolean {
  return (
    plannerMay(actor, 'deletePayments', weddingId) &&
    canSeePayments(actor, weddingId)
  );
}
/** Añadir a su presupuesto: también la pareja, que solo cambia lo suyo. */
export function canAddToBudget(actor: WeddingActor, weddingId: string) {
  return (
    canEditBudget(actor, weddingId) ||
    actor.coupleWeddingIds.includes(weddingId)
  );
}
/** Cambiar o quitar algo del presupuesto: la pareja, lo que añadió ella. */
export function canChangeInBudget(
  actor: WeddingActor,
  weddingId: string,
  byCouple: boolean,
): boolean {
  return (
    canEditBudget(actor, weddingId) ||
    (byCouple && actor.coupleWeddingIds.includes(weddingId))
  );
}
export function canEditBudget(actor: WeddingActor, weddingId: string): boolean {
  return plannerCan(actor, 'finance', 'WRITE', weddingId);
}
/** Votar entre presupuestos: los novios, si la partida tiene la votación abierta. */
export function canVote(
  actor: WeddingActor,
  weddingId: string,
  votingOpen: boolean,
): boolean {
  return votingOpen && actor.coupleWeddingIds.includes(weddingId);
}
/** Marcar un pago como hecho: organizador o novios. */
export function canMarkPayment(
  actor: WeddingActor,
  weddingId: string,
): boolean {
  return (
    (plannerCan(actor, 'finance', 'WRITE', weddingId) &&
      plannerMay(actor, 'payments', weddingId)) ||
    actor.coupleWeddingIds.includes(weddingId)
  );
}

/**
 * Facturas: el organizador todas; el gerente de una finca, sus comisiones;
 * los novios, las de su pack.
 */
export function canSeeInvoice(
  actor: WeddingActor,
  inv: {
    kind: InvoiceKind;
    status: InvoiceStatus;
    weddingId: string | null;
    venueId: string | null;
  },
): boolean {
  if (
    plannerSeesInvoices(actor, inv.weddingId) &&
    (inv.kind !== 'VENUE_COMMISSION' || plannerSeesCommission(actor))
  )
    return true;
  if (inv.status === 'DRAFT') return false;
  if (inv.kind === 'VENUE_COMMISSION') {
    return (
      inv.venueId !== null && venueRoleOf(actor, inv.venueId) === 'MANAGER'
    );
  }
  return (
    inv.weddingId !== null && actor.coupleWeddingIds.includes(inv.weddingId)
  );
}
/**
 * El organizador con el área de finanzas: las de las bodas que lleva, y las
 * que no son de una boda (comisiones) solo si ve todas las bodas.
 */
export function plannerSeesInvoices(
  actor: WeddingActor,
  weddingId: string | null,
): boolean {
  if (weddingId) return plannerCan(actor, 'finance', 'READ', weddingId);
  return plannerCan(actor, 'finance', 'READ') && plannerSeesAll(actor);
}
/** Emitir y gestionar facturas: finanzas con escritura sobre todas las bodas. */
export function canManageInvoices(actor: WeddingActor): boolean {
  return plannerCan(actor, 'finance', 'WRITE') && plannerSeesAll(actor);
}

/** Emitir y anular, que tienen efecto fiscal; los borradores van aparte. */
export function canIssueInvoices(actor: WeddingActor): boolean {
  return canManageInvoices(actor) && plannerMay(actor, 'issueInvoices');
}
/** Lo que cobra Unaly a cada finca, en su ficha y en sus facturas. */
export function plannerSeesCommission(actor: WeddingActor): boolean {
  return plannerMay(actor, 'commission');
}

// ── Cálculos ─────────────────────────────────────────────────────────────

/** Redondeo a céntimo (half-up), sin flotantes raros en importes. */
export function bps(amountCents: number, basisPoints: number): number {
  return Math.round((amountCents * basisPoints) / 10_000);
}

export interface InvoiceAmounts {
  subtotalCents: number;
  vatCents: number;
  totalCents: number;
}

export function invoiceAmounts(
  subtotalCents: number,
  vatBps = DEFAULT_VAT_BPS,
): InvoiceAmounts {
  const vatCents = bps(subtotalCents, vatBps);
  return { subtotalCents, vatCents, totalCents: subtotalCents + vatCents };
}

/** Comisión de la finca: base × bps, más IVA. */
export function commissionAmounts(
  baseCents: number,
  commissionBps: number,
  vatBps = DEFAULT_VAT_BPS,
): InvoiceAmounts {
  return invoiceAmounts(bps(baseCents, commissionBps), vatBps);
}

/** Número de factura correlativo por año: "2026-0007". */
export function nextInvoiceNumber(
  year: number,
  lastNumber: string | null,
): string {
  const last = lastNumber?.startsWith(`${year}-`)
    ? Number(lastNumber.slice(5))
    : 0;
  return `${year}-${String(last + 1).padStart(4, '0')}`;
}

/** Un pago pendiente con fecha pasada se muestra como vencido. */
export function effectivePaymentStatus(
  p: { status: PaymentStatus; dueDate: Date | null },
  today: Date,
): PaymentStatus {
  if (p.status === 'PENDING' && p.dueDate && p.dueDate < today)
    return 'OVERDUE';
  return p.status;
}

export interface BudgetLine {
  estimatedCents: number;
  acceptedAmountCents: number | null;
  paidCents: number;
}

/** Totales: previsto, comprometido (lo aceptado o, si no, lo previsto) y pagado. */
export function budgetTotals(lines: BudgetLine[]) {
  const estimated = lines.reduce((n, l) => n + l.estimatedCents, 0);
  const committed = lines.reduce(
    (n, l) => n + (l.acceptedAmountCents ?? l.estimatedCents),
    0,
  );
  const accepted = lines.reduce((n, l) => n + (l.acceptedAmountCents ?? 0), 0);
  const paid = lines.reduce((n, l) => n + l.paidCents, 0);
  return {
    estimatedCents: estimated,
    committedCents: committed,
    acceptedCents: accepted,
    paidCents: paid,
  };
}
