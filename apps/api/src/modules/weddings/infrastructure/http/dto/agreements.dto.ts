import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type {
  AgreementView,
  SupplierAgreement,
} from '../../../application/use-cases/agreements.use-cases';
import {
  AGREEMENT_ANSWERS,
  AGREEMENT_SECTIONS,
  AGREEMENT_STATES,
  MAX_AGREEMENT_ITEMS,
  MAX_ITEM_TEXT,
  type AgreementAnswer,
  type AgreementEventKind,
  type AgreementItemContent,
  type AgreementSection,
  type AgreementState,
} from '../../../domain/services/agreements';
import { MAX_CENTS } from '../../../domain/services/offers';

const text = { type: String, nullable: true } as const;
const cents = { type: Number, nullable: true } as const;
const dayType = { type: String, format: 'date', nullable: true } as const;
const when = { type: String, format: 'date-time', nullable: true } as const;
const EVENTS = ['SENT', 'CONFIRMED', 'ASKED', 'CHANGED'] as const;

const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const iso = (d: Date | null) => d?.toISOString() ?? null;

export class AgreementItemDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: AGREEMENT_SECTIONS }) section!: AgreementSection;
  @ApiProperty() text!: string;
  @ApiProperty(cents) amountCents!: number | null;
  @ApiProperty(dayType) dueDate!: string | null;
  @ApiProperty({ ...text, description: 'De dónde sale.' })
  source!: string | null;
  @ApiProperty({ description: 'Hablado, sin confirmar.' }) unclear!: boolean;
  @ApiProperty({ enum: AGREEMENT_ANSWERS, nullable: true })
  answer!: AgreementAnswer | null;
  @ApiProperty({ ...text, description: 'Qué pide cambiar el proveedor.' })
  answerNote!: string | null;
}

export class AgreementEventDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: EVENTS }) kind!: AgreementEventKind;
  @ApiProperty() who!: string;
  @ApiProperty(text) detail!: string | null;
  @ApiProperty({ format: 'date-time' }) at!: string;
}

export class WeddingAgreementDto {
  @ApiProperty() id!: string;
  @ApiProperty(text) quoteId!: string | null;
  @ApiProperty() name!: string;
  @ApiProperty(text) phone!: string | null;
  @ApiProperty({ ...cents, description: 'Con IVA.' })
  totalCents!: number | null;
  @ApiProperty({ enum: AGREEMENT_STATES }) state!: AgreementState;
  @ApiProperty() revision!: number;
  @ApiProperty({ description: 'La página del proveedor.' }) url!: string;
  @ApiProperty(when) openedAt!: string | null;
  @ApiProperty(text) confirmedBy!: string | null;
  @ApiProperty(when) confirmedAt!: string | null;
  @ApiProperty(text) supplierNote!: string | null;
  @ApiProperty({ type: [AgreementItemDto] }) items!: AgreementItemDto[];
  @ApiProperty({ type: [AgreementEventDto] }) events!: AgreementEventDto[];

  static from(a: AgreementView): WeddingAgreementDto {
    return {
      id: a.id,
      quoteId: a.quoteId,
      name: a.name,
      phone: a.phone,
      totalCents: a.totalCents,
      state: a.state,
      revision: a.revision,
      url: a.url,
      openedAt: iso(a.openedAt),
      confirmedBy: a.confirmedBy,
      confirmedAt: iso(a.confirmedAt),
      supplierNote: a.supplierNote,
      items: a.items.map((i) => ({
        id: i.id,
        section: i.section,
        text: i.text,
        amountCents: i.amountCents,
        dueDate: day(i.dueDate),
        source: i.source,
        unclear: i.unclear,
        answer: i.answer,
        answerNote: i.answerNote,
      })),
      events: a.events.map((e) => ({
        id: e.id,
        kind: e.kind,
        who: e.who,
        detail: e.detail,
        at: e.createdAt.toISOString(),
      })),
    };
  }
}

export class SaveAgreementDto {
  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(160)
  name?: string | null;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @ApiPropertyOptional({ ...cents, description: 'Con IVA.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  totalCents?: number | null;
}

export class NewAgreementDto extends SaveAgreementDto {
  @ApiPropertyOptional({
    ...text,
    description: 'La opción del presupuesto de la que sale.',
  })
  @IsOptional()
  @IsUUID()
  quoteId?: string | null;
}

export class SaveAgreementItemDto {
  @ApiProperty({ enum: AGREEMENT_SECTIONS })
  @IsIn(AGREEMENT_SECTIONS)
  section!: AgreementSection;

  @ApiProperty({ example: 'Cuatro horas de fiesta' })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_ITEM_TEXT)
  text!: string;

  @ApiPropertyOptional(cents)
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  amountCents?: number | null;

  @ApiPropertyOptional(dayType)
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  dueDate?: string | null;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(300)
  source?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  unclear?: boolean;

  static toContent(this: void, d: SaveAgreementItemDto): AgreementItemContent {
    return {
      section: d.section,
      text: d.text,
      amountCents: d.amountCents ?? null,
      dueDate: d.dueDate ? new Date(`${d.dueDate}T00:00:00Z`) : null,
      source: d.source ?? null,
      unclear: d.unclear ?? false,
    };
  }
}

export class SendAgreementDto {
  @ApiProperty({ description: 'La que tenían delante.' })
  @IsInt()
  @Min(1)
  revision!: number;
}

// ── El proveedor ─────────────────────────────────────────────────────────

export class SupplierAgreementDto {
  @ApiProperty() revision!: number;
  @ApiProperty({ enum: AGREEMENT_STATES }) state!: AgreementState;
  @ApiProperty() coupleNames!: string;
  @ApiProperty(dayType) date!: string | null;
  @ApiProperty() name!: string;
  @ApiProperty(cents) totalCents!: number | null;
  @ApiProperty({ type: [AgreementItemDto] }) items!: AgreementItemDto[];
  @ApiProperty() sentBy!: string;
  @ApiProperty({ format: 'date-time' }) sentAt!: string;
  @ApiProperty(text) confirmedBy!: string | null;
  @ApiProperty(when) confirmedAt!: string | null;
  @ApiProperty(text) supplierNote!: string | null;

  static from(a: SupplierAgreement): SupplierAgreementDto {
    return {
      ...a,
      date: day(a.date),
      sentAt: a.sentAt.toISOString(),
      confirmedAt: iso(a.confirmedAt),
    };
  }
}

export class AgreementAnswerDto {
  @ApiProperty() @IsUUID() itemId!: string;

  @ApiProperty({ enum: AGREEMENT_ANSWERS })
  @IsIn(AGREEMENT_ANSWERS)
  answer!: AgreementAnswer;

  @ApiPropertyOptional({ ...text, description: 'Qué cambiaría.' })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_ITEM_TEXT)
  note?: string | null;
}

export class AnswerAgreementDto {
  @ApiProperty({ description: 'La que tenía delante.' })
  @IsInt()
  @Min(1)
  revision!: number;

  @ApiProperty({ description: 'Quién contesta.' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ type: [AgreementAnswerDto] })
  @IsArray()
  @ArrayMaxSize(MAX_AGREEMENT_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => AgreementAnswerDto)
  answers!: AgreementAnswerDto[];

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(MAX_ITEM_TEXT)
  note?: string | null;
}
