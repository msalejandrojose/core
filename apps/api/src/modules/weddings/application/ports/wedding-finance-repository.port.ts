import type {
  GuestPricing,
  QuotePricing,
} from '../../domain/services/couple-budget';
import type { QuoteDetails } from '../../domain/services/quote-details';
import type {
  InvoiceKind,
  InvoiceStatus,
  PaymentStatus,
  QuoteStatus,
} from '../../domain/services/finance';

export const WEDDING_FINANCE_REPOSITORY = Symbol('WEDDING_FINANCE_REPOSITORY');

export interface SupplierCategory {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
}

export interface Supplier {
  id: string;
  category: { id: string; code: string; name: string };
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  taxId: string | null;
  notes: string | null;
  rating: number | null;
  isActive: boolean;
  quotesCount: number;
  acceptedCount: number;
}

export interface SupplierData {
  categoryId: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  taxId: string | null;
  notes: string | null;
  rating: number | null;
  isActive: boolean;
}

export interface SupplierQuoteRef {
  id: string;
  title: string;
  amountCents: number;
  status: QuoteStatus;
  wedding: { id: string; title: string; date: Date | null };
  budgetItemName: string;
}

export interface QuoteVote {
  userId: string;
  name: string;
  comment: string | null;
}

export interface Quote {
  id: string;
  budgetItemId: string;
  supplier: { id: string; name: string } | null;
  title: string;
  amountCents: number;
  includesVat: boolean;
  /** Lo que se suma si no va incluido; 0 es sin IVA. */
  vatBps: number | null;
  status: QuoteStatus;
  highlights: { label: string; value: string }[];
  validUntil: Date | null;
  file: { id: string; originalName: string } | null;
  votes: QuoteVote[];
  /** Otras partidas que ya trae esta opción. */
  covers: string[];
  byCouple: boolean;
  /** El presupuesto que mandó la finca. */
  offerId: string | null;
  /** Está en la versión que ha elegido la pareja. */
  coupleChoice: boolean;
  /** Para calcularla con más o menos invitados; `null`, si no se sabe. */
  pricing: QuotePricing | null;
  /** Lo leído de su PDF. */
  details: QuoteDetails | null;
}

export interface QuoteData {
  supplierId: string | null;
  title: string;
  amountCents: number;
  includesVat: boolean;
  /** Lo que se suma si no va incluido; 0 es sin IVA. */
  vatBps: number | null;
  status: QuoteStatus;
  highlights: { label: string; value: string }[];
  validUntil: Date | null;
  fileId: string | null;
  covers: string[];
  byCouple: boolean;
  guestPricing?: GuestPricing | null;
  details?: QuoteDetails | null;
}

export interface BudgetItem {
  id: string;
  weddingId: string;
  category: { id: string; name: string } | null;
  name: string;
  estimatedCents: number;
  acceptedQuoteId: string | null;
  votingOpen: boolean;
  sortOrder: number;
  notes: string | null;
  isVenue: boolean;
  byCouple: boolean;
  quotes: Quote[];
}

export interface BudgetItemData {
  categoryId: string | null;
  name: string;
  estimatedCents: number;
  acceptedQuoteId: string | null;
  votingOpen: boolean;
  sortOrder: number;
  notes: string | null;
  isVenue: boolean;
  byCouple: boolean;
}

export interface Payment {
  id: string;
  weddingId: string;
  budgetItemId: string | null;
  quoteId: string | null;
  concept: string;
  amountCents: number;
  dueDate: Date | null;
  paidAt: Date | null;
  status: PaymentStatus;
  payer: string | null;
  byCouple: boolean;
}

export interface PaymentData {
  budgetItemId: string | null;
  quoteId: string | null;
  concept: string;
  amountCents: number;
  dueDate: Date | null;
  paidAt: Date | null;
  status: PaymentStatus;
  payer: string | null;
  byCouple: boolean;
}

export interface Pack {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priceCents: number;
  features: string[];
  isActive: boolean;
  sortOrder: number;
  weddingsCount: number;
}

export interface PackData {
  code: string;
  name: string;
  description: string | null;
  priceCents: number;
  features: string[];
  isActive: boolean;
  sortOrder: number;
}

export interface Invoice {
  id: string;
  number: string | null;
  kind: InvoiceKind;
  status: InvoiceStatus;
  wedding: { id: string; title: string; date: Date | null } | null;
  venue: { id: string; name: string } | null;
  pack: { id: string; name: string } | null;
  billToName: string;
  billToTaxId: string | null;
  billToAddress: string | null;
  concept: string;
  commissionBaseCents: number | null;
  commissionBps: number | null;
  subtotalCents: number;
  vatBps: number;
  vatCents: number;
  totalCents: number;
  issuedAt: Date | null;
  dueDate: Date | null;
  paidAt: Date | null;
  createdAt: Date;
}

export interface InvoiceData {
  kind: InvoiceKind;
  status: InvoiceStatus;
  weddingId: string | null;
  venueId: string | null;
  packId: string | null;
  billToName: string;
  billToTaxId: string | null;
  billToAddress: string | null;
  concept: string;
  commissionBaseCents: number | null;
  commissionBps: number | null;
  subtotalCents: number;
  vatBps: number;
  vatCents: number;
  totalCents: number;
  dueDate: Date | null;
  paidAt: Date | null;
}

export interface InvoiceFilter {
  kind?: InvoiceKind;
  status?: InvoiceStatus;
  weddingId?: string;
  /** null = todas; si no, solo comisiones de estas fincas o packs de estas bodas. */
  only?: { venueIds: string[]; weddingIds: string[] } | null;
}

export interface WeddingFinanceRepositoryPort {
  // Proveedores
  listCategories(): Promise<SupplierCategory[]>;
  createCategories(
    data: { code: string; name: string; sortOrder: number }[],
  ): Promise<void>;
  categoryExists(id: string): Promise<boolean>;
  listSuppliers(filter: {
    q?: string;
    categoryId?: string;
    isActive?: boolean;
  }): Promise<Supplier[]>;
  findSupplier(id: string): Promise<Supplier | null>;
  supplierQuotes(id: string): Promise<SupplierQuoteRef[]>;
  createSupplier(data: SupplierData): Promise<Supplier>;
  updateSupplier(id: string, data: Partial<SupplierData>): Promise<Supplier>;

  // Presupuesto
  listBudget(weddingId: string): Promise<BudgetItem[]>;
  findBudgetItem(id: string): Promise<BudgetItem | null>;
  createBudgetItem(
    weddingId: string,
    data: BudgetItemData,
  ): Promise<BudgetItem>;
  updateBudgetItem(
    id: string,
    data: Partial<BudgetItemData>,
  ): Promise<BudgetItem>;
  deleteBudgetItem(id: string): Promise<void>;
  findQuote(id: string): Promise<(Quote & { weddingId: string }) | null>;
  createQuote(budgetItemId: string, data: QuoteData): Promise<Quote>;
  updateQuote(id: string, data: Partial<QuoteData>): Promise<Quote>;
  deleteQuote(id: string): Promise<void>;
  /** Acepta el presupuesto: lo fija en la partida y descarta los demás. */
  acceptQuote(budgetItemId: string, quoteId: string): Promise<void>;
  /** Un voto por persona y partida: borra sus otros votos de la partida. */
  vote(
    budgetItemId: string,
    quoteId: string,
    userId: string,
    comment: string | null,
  ): Promise<void>;
  unvote(quoteId: string, userId: string): Promise<void>;

  // Pagos
  listPayments(weddingId: string): Promise<Payment[]>;
  findPayment(id: string): Promise<Payment | null>;
  createPayment(weddingId: string, data: PaymentData): Promise<Payment>;
  updatePayment(id: string, data: Partial<PaymentData>): Promise<Payment>;
  deletePayment(id: string): Promise<void>;

  // Packs
  listPacks(): Promise<Pack[]>;
  findPack(id: string): Promise<Pack | null>;
  packCodeTaken(code: string, exceptId?: string): Promise<boolean>;
  createPack(data: PackData): Promise<Pack>;
  updatePack(id: string, data: Partial<PackData>): Promise<Pack>;

  // Facturas
  listInvoices(filter: InvoiceFilter): Promise<Invoice[]>;
  findInvoice(id: string): Promise<Invoice | null>;
  createInvoice(data: InvoiceData): Promise<Invoice>;
  updateInvoice(id: string, data: Partial<InvoiceData>): Promise<Invoice>;
  /** Emite: asigna el siguiente número del año en una transacción. */
  issueInvoice(
    id: string,
    issuedAt: Date,
    numberFor: (last: string | null) => string,
  ): Promise<Invoice>;
  deleteInvoice(id: string): Promise<void>;
  /** Datos fiscales de la finca para la factura de comisión. */
  venueBilling(venueId: string): Promise<{
    id: string;
    name: string;
    legalName: string | null;
    taxId: string | null;
    address: string | null;
    commissionBps: number;
  } | null>;
}
