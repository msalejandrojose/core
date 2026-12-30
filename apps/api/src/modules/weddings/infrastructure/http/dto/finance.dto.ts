import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type {
  Invoice,
  Pack,
  Payment,
  Quote,
  Supplier,
  SupplierCategory,
  SupplierQuoteRef,
} from '../../../application/ports/wedding-finance-repository.port';
import type {
  BudgetItemView,
  BudgetView,
} from '../../../application/use-cases/budget.use-cases';
import { totalWithVat } from '../../../domain/services/couple-budget';
import {
  INVOICE_KINDS,
  INVOICE_STATUSES,
  PAYMENT_STATUSES,
  QUOTE_STATUSES,
} from '../../../domain/services/finance';
import { MAX_CENTS, MAX_GUESTS } from '../../../domain/services/offers';
import { QuoteDetailsDto } from './quote-details.dto';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const iso = (d: Date | null) => (d ? d.toISOString() : null);
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
type QStatus = (typeof QUOTE_STATUSES)[number];
type PStatus = (typeof PAYMENT_STATUSES)[number];
type IKind = (typeof INVOICE_KINDS)[number];
type IStatus = (typeof INVOICE_STATUSES)[number];

class RefDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

// ── Proveedores ──────────────────────────────────────────────────────────

export class SupplierCategoryDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'photo' }) code!: string;
  @ApiProperty({ example: 'Fotografía y vídeo' }) name!: string;

  static from(c: SupplierCategory): SupplierCategoryDto {
    return { id: c.id, code: c.code, name: c.name };
  }
}

class SupplierCategoryRefDto extends RefDto {
  @ApiProperty({ example: 'catering' }) code!: string;
}

export class SupplierDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: SupplierCategoryRefDto })
  category!: SupplierCategoryRefDto;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) contactName!: string | null;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: String, nullable: true }) phone!: string | null;
  @ApiProperty({ type: String, nullable: true }) website!: string | null;
  @ApiProperty({ type: String, nullable: true }) taxId!: string | null;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Valoración interna 1-5.',
  })
  rating!: number | null;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() quotesCount!: number;
  @ApiProperty({
    description: 'Presupuestos aceptados (bodas que lo contrataron).',
  })
  acceptedCount!: number;

  static from(s: Supplier): SupplierDto {
    return { ...s };
  }
}

class SupplierQuoteWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) date!:
    | string
    | null;
}

export class SupplierQuoteRefDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() amountCents!: number;
  @ApiProperty({ enum: QUOTE_STATUSES }) status!: QStatus;
  @ApiProperty({ type: SupplierQuoteWeddingDto })
  wedding!: SupplierQuoteWeddingDto;
  @ApiProperty() budgetItemName!: string;

  static from(q: SupplierQuoteRef): SupplierQuoteRefDto {
    return { ...q, wedding: { ...q.wedding, date: day(q.wedding.date) } };
  }
}

export class SupplierDetailDto {
  @ApiProperty({ type: SupplierDto }) supplier!: SupplierDto;
  @ApiProperty({ type: [SupplierQuoteRefDto] }) quotes!: SupplierQuoteRefDto[];
}

export class SuppliersQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) q?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  isActive?: boolean;
}

export class SupplierInputDto {
  @ApiProperty() @IsUUID() categoryId!: string;
  @ApiProperty() @IsString() @MaxLength(160) name!: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  contactName?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsEmail({}, { message: 'Escribe un email válido.' })
  email?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  website?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  taxId?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string | null;
  @ApiPropertyOptional({ type: Number, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateSupplierDto extends PartialType(SupplierInputDto) {}

// ── Presupuesto ──────────────────────────────────────────────────────────

export class HighlightDto {
  @ApiProperty({ example: 'Horas' }) @IsString() @MaxLength(120) label!: string;
  @ApiProperty({ example: '10 h' }) @IsString() @MaxLength(200) value!: string;
}

export class QuoteVoteDto {
  @ApiProperty() userId!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) comment!: string | null;
}

export class GuestPricingDto {
  @ApiProperty({ description: 'Para cuántos es el precio.' })
  @IsInt()
  @Min(1)
  @Max(MAX_GUESTS)
  guests!: number;
  @ApiProperty({ description: 'De ese precio, lo que va por invitado.' })
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  perGuestCents!: number;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Los que cobra aunque vengan menos.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_GUESTS)
  minGuests!: number | null;
}

class PricingExtraDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() cents!: number;
  @ApiProperty() perGuest!: boolean;
}

export class QuotePricingDto {
  @ApiProperty() guests!: number;
  @ApiProperty() perGuestCents!: number;
  @ApiProperty({ type: Number, nullable: true }) minGuests!: number | null;
  @ApiProperty({ type: [PricingExtraDto] }) extras!: PricingExtraDto[];
}

class QuoteFileDto {
  @ApiProperty() id!: string;
  @ApiProperty() originalName!: string;
}

export class QuoteDto {
  @ApiProperty() id!: string;
  @ApiProperty() budgetItemId!: string;
  @ApiProperty({ type: RefDto, nullable: true }) supplier!: RefDto | null;
  @ApiProperty() title!: string;
  @ApiProperty() amountCents!: number;
  @ApiProperty() includesVat!: boolean;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'IVA que se suma si no va incluido, en puntos básicos.',
  })
  vatBps!: number | null;
  @ApiProperty({ description: 'Lo que cuesta, con el IVA sumado.' })
  totalCents!: number;
  @ApiProperty({ enum: QUOTE_STATUSES }) status!: QStatus;
  @ApiProperty({ type: [HighlightDto] }) highlights!: HighlightDto[];
  @ApiProperty({ type: String, format: 'date', nullable: true }) validUntil!:
    | string
    | null;
  @ApiProperty({ type: QuoteFileDto, nullable: true })
  file!: QuoteFileDto | null;
  @ApiProperty({ type: [QuoteVoteDto] }) votes!: QuoteVoteDto[];
  @ApiProperty({
    type: [String],
    description: 'Otras partidas que ya trae esta opción.',
  })
  covers!: string[];
  @ApiProperty({ description: 'La añadió la pareja.' }) byCouple!: boolean;
  @ApiProperty({ description: 'La mandó la finca.' }) fromVenue!: boolean;
  @ApiProperty({ description: 'En la versión que ha elegido la pareja.' })
  coupleChoice!: boolean;
  @ApiProperty({
    type: QuotePricingDto,
    nullable: true,
    description: 'Para calcularla con más o menos invitados.',
  })
  pricing!: QuotePricingDto | null;
  @ApiProperty({
    type: QuoteDetailsDto,
    nullable: true,
    description: 'Lo leído de su PDF.',
  })
  details!: QuoteDetailsDto | null;

  static from({ offerId, ...q }: Quote): QuoteDto {
    return {
      ...q,
      totalCents: totalWithVat(q),
      fromVenue: offerId !== null,
      validUntil: day(q.validUntil),
    };
  }
}

export class BudgetItemDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: RefDto, nullable: true }) category!: RefDto | null;
  @ApiProperty() name!: string;
  @ApiProperty() estimatedCents!: number;
  @ApiProperty({ type: String, nullable: true }) acceptedQuoteId!:
    | string
    | null;
  @ApiProperty({ type: Number, nullable: true }) acceptedAmountCents!:
    | number
    | null;
  @ApiProperty() paidCents!: number;
  @ApiProperty({ description: 'Los novios pueden votar.' })
  votingOpen!: boolean;
  @ApiProperty() canVote!: boolean;
  @ApiProperty({ type: String, nullable: true }) myVoteQuoteId!: string | null;
  @ApiProperty() sortOrder!: number;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
  @ApiProperty({ description: 'El lugar.' }) isVenue!: boolean;
  @ApiProperty({ description: 'La añadió la pareja.' }) byCouple!: boolean;
  @ApiProperty({ type: [QuoteDto] }) quotes!: QuoteDto[];

  static from(i: BudgetItemView): BudgetItemDto {
    return {
      id: i.id,
      category: i.category,
      name: i.name,
      estimatedCents: i.estimatedCents,
      acceptedQuoteId: i.acceptedQuoteId,
      acceptedAmountCents: i.acceptedAmountCents,
      paidCents: i.paidCents,
      votingOpen: i.votingOpen,
      canVote: i.canVote,
      myVoteQuoteId: i.myVoteQuoteId,
      sortOrder: i.sortOrder,
      notes: i.notes,
      isVenue: i.isVenue,
      byCouple: i.byCouple,
      quotes: i.quotes.map((q) => QuoteDto.from(q)),
    };
  }
}

export class PaymentDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: String, nullable: true }) budgetItemId!: string | null;
  @ApiProperty({ type: String, nullable: true }) quoteId!: string | null;
  @ApiProperty() concept!: string;
  @ApiProperty() amountCents!: number;
  @ApiProperty({ type: String, format: 'date', nullable: true }) dueDate!:
    | string
    | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) paidAt!:
    | string
    | null;
  @ApiProperty({
    enum: PAYMENT_STATUSES,
    description: 'OVERDUE = pendiente con fecha pasada.',
  })
  status!: PStatus;
  @ApiProperty({ type: String, nullable: true }) payer!: string | null;
  @ApiProperty({ description: 'Lo apuntó la pareja.' }) byCouple!: boolean;

  static from(p: Payment): PaymentDto {
    return {
      id: p.id,
      budgetItemId: p.budgetItemId,
      quoteId: p.quoteId,
      concept: p.concept,
      amountCents: p.amountCents,
      dueDate: day(p.dueDate),
      paidAt: iso(p.paidAt),
      status: p.status,
      payer: p.payer,
      byCouple: p.byCouple,
    };
  }
}

export class BudgetTotalsDto {
  @ApiProperty() estimatedCents!: number;
  @ApiProperty({ description: 'Aceptado o, si no hay, previsto.' })
  committedCents!: number;
  @ApiProperty() acceptedCents!: number;
  @ApiProperty() paidCents!: number;
  @ApiProperty() pendingCents!: number;
  @ApiProperty() overdueCents!: number;
}

export class BudgetDto {
  @ApiProperty() canEdit!: boolean;
  @ApiProperty() canMarkPayments!: boolean;
  @ApiProperty() canDeletePayments!: boolean;
  @ApiProperty({
    description: 'Si no, los pagos y lo pagado vienen vacíos aunque los haya.',
  })
  canSeePayments!: boolean;
  @ApiProperty({ type: Number, nullable: true }) targetCents!: number | null;
  @ApiProperty({ type: BudgetTotalsDto }) totals!: BudgetTotalsDto;
  @ApiProperty({ type: [BudgetItemDto] }) items!: BudgetItemDto[];
  @ApiProperty({ type: [PaymentDto] }) payments!: PaymentDto[];

  static from(v: BudgetView): BudgetDto {
    return {
      canEdit: v.canEdit,
      canMarkPayments: v.canMarkPayments,
      canDeletePayments: v.canDeletePayments,
      canSeePayments: v.canSeePayments,
      targetCents: v.targetCents,
      totals: v.totals,
      items: v.items.map((i) => BudgetItemDto.from(i)),
      payments: v.payments.map((p) => PaymentDto.from(p)),
    };
  }
}

export class BudgetItemInputDto {
  @ApiProperty() @IsString() @MaxLength(160) name!: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) estimatedCents?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() votingOpen?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string | null;
}

export class UpdateBudgetItemDto extends PartialType(BudgetItemInputDto) {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Elegir presupuesto (null = deshacer).',
  })
  @IsOptional()
  @IsUUID()
  acceptedQuoteId?: string | null;
}

export class QuoteInputDto {
  @ApiProperty() @IsString() @MaxLength(160) title!: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUUID()
  supplierId?: string | null;
  @ApiProperty() @IsInt() @Min(0) amountCents!: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() includesVat?: boolean;
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Si no va incluido: 2100, 1000, 400… 0 es sin IVA.',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5000)
  vatBps?: number | null;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(60)
  @IsUUID(undefined, { each: true })
  covers?: string[];
  @ApiPropertyOptional({ type: GuestPricingDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => GuestPricingDto)
  guestPricing?: GuestPricingDto | null;
  @ApiPropertyOptional({ enum: QUOTE_STATUSES })
  @IsOptional()
  @IsIn(QUOTE_STATUSES)
  status?: QStatus;
  @ApiPropertyOptional({ type: [HighlightDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => HighlightDto)
  highlights?: HighlightDto[];
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @Matches(DAY)
  validUntil?: string | null;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'PDF subido con POST /files.',
  })
  @IsOptional()
  @IsUUID()
  fileId?: string | null;
}

export class UpdateQuoteDto extends PartialType(QuoteInputDto) {}

export class VoteDto {
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string | null;
}

export class PaymentInputDto {
  @ApiProperty() @IsString() @MaxLength(200) concept!: string;
  @ApiProperty() @IsInt() @Min(1) amountCents!: number;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUUID()
  budgetItemId?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUUID()
  quoteId?: string | null;
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @Matches(DAY)
  dueDate?: string | null;
  @ApiPropertyOptional({ enum: PAYMENT_STATUSES })
  @IsOptional()
  @IsIn(PAYMENT_STATUSES)
  status?: PStatus;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Padres de Lucía',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  payer?: string | null;
}

export class UpdatePaymentDto extends PartialType(PaymentInputDto) {}

// ── Packs y facturas ─────────────────────────────────────────────────────

export class PackDto {
  @ApiProperty() id!: string;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ description: 'Sin IVA.' }) priceCents!: number;
  @ApiProperty({ type: [String] }) features!: string[];
  @ApiProperty() isActive!: boolean;
  @ApiProperty() sortOrder!: number;
  @ApiProperty() weddingsCount!: number;

  static from(p: Pack): PackDto {
    return { ...p };
  }
}

export class PackInputDto {
  @ApiProperty() @IsString() @MaxLength(120) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) code?: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string | null;
  @ApiProperty({ description: 'Sin IVA.' })
  @IsInt()
  @Min(0)
  priceCents!: number;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  features?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class UpdatePackDto extends PartialType(PackInputDto) {}

class InvoiceWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) date!:
    | string
    | null;
}

export class InvoiceDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: String, nullable: true, example: '2026-0007' }) number!:
    | string
    | null;
  @ApiProperty({ enum: INVOICE_KINDS }) kind!: IKind;
  @ApiProperty({ enum: INVOICE_STATUSES }) status!: IStatus;
  @ApiProperty({ type: InvoiceWeddingDto, nullable: true })
  wedding!: InvoiceWeddingDto | null;
  @ApiProperty({ type: RefDto, nullable: true }) venue!: RefDto | null;
  @ApiProperty({ type: RefDto, nullable: true }) pack!: RefDto | null;
  @ApiProperty() billToName!: string;
  @ApiProperty({ type: String, nullable: true }) billToTaxId!: string | null;
  @ApiProperty({ type: String, nullable: true }) billToAddress!: string | null;
  @ApiProperty() concept!: string;
  @ApiProperty({ type: Number, nullable: true }) commissionBaseCents!:
    | number
    | null;
  @ApiProperty({ type: Number, nullable: true }) commissionBps!: number | null;
  @ApiProperty() subtotalCents!: number;
  @ApiProperty() vatBps!: number;
  @ApiProperty() vatCents!: number;
  @ApiProperty() totalCents!: number;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  issuedAt!: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) dueDate!:
    | string
    | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) paidAt!:
    | string
    | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;

  static from(i: Invoice): InvoiceDto {
    return {
      ...i,
      wedding: i.wedding ? { ...i.wedding, date: day(i.wedding.date) } : null,
      issuedAt: iso(i.issuedAt),
      dueDate: day(i.dueDate),
      paidAt: iso(i.paidAt),
      createdAt: i.createdAt.toISOString(),
    };
  }
}

export class InvoicesQueryDto {
  @ApiPropertyOptional({ enum: INVOICE_KINDS })
  @IsOptional()
  @IsIn(INVOICE_KINDS)
  kind?: IKind;
  @ApiPropertyOptional({ enum: INVOICE_STATUSES })
  @IsOptional()
  @IsIn(INVOICE_STATUSES)
  status?: IStatus;
  @ApiPropertyOptional() @IsOptional() @IsUUID() weddingId?: string;
}

class BillToDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  billToName?: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  billToTaxId?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  billToAddress?: string | null;
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @Matches(DAY)
  dueDate?: string | null;
}

export class PackInvoiceDto extends BillToDto {
  @ApiPropertyOptional({ description: 'Por defecto, el pack de la boda.' })
  @IsOptional()
  @IsUUID()
  packId?: string;
}

export class CommissionInvoiceDto extends BillToDto {
  @ApiProperty({ description: 'Base de la comisión, sin IVA.' })
  @IsInt()
  @Min(1)
  baseCents!: number;
  @ApiPropertyOptional({
    description: 'Por defecto, la de la finca (800 = 8 %).',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  commissionBps?: number;
}

export class UpdateInvoiceDto extends BillToDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  concept?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) subtotalCents?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) baseCents?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  commissionBps?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  vatBps?: number;
}

export class MarkPaidDto {
  @ApiProperty() @IsBoolean() paid!: boolean;
}
