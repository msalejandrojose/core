import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type {
  CoupleBudgetView,
  SavedOffer,
} from '../../../application/use-cases/couple-budget.use-cases';
import {
  LINE_STATES,
  MAX_LEFT_OUT,
  type LineState,
} from '../../../domain/services/couple-budget';
import {
  MAX_CENTS,
  MAX_GUESTS,
  OFFER_ANSWERS,
  OFFER_STATES,
  type OfferAnswer,
  type OfferState,
} from '../../../domain/services/offers';
import { BudgetDto } from './finance.dto';
import { OfferLineDto } from './offers.dto';

const text = { type: String, nullable: true } as const;
const cents = { type: Number, nullable: true } as const;
const dayType = { type: String, format: 'date', nullable: true } as const;

const guests = {
  type: Number,
  nullable: true,
  description: 'Para cuántos; `null`, los que dice cada presupuesto.',
} as const;
const leftOut = {
  type: String,
  isArray: true,
  description: 'Extras de la finca que no quieren, como «opción:extra».',
} as const;

export class VersionLineDto {
  @ApiProperty() budgetItemId!: string;
  @ApiProperty({
    enum: LINE_STATES,
    description:
      'COVERED: ya va con otra opción. NONE: van sin esto. OPEN: por decidir.',
  })
  state!: LineState;
  @ApiProperty(text) quoteId!: string | null;
  @ApiProperty({ ...text, description: 'La partida cuya opción ya lo trae.' })
  coveredBy!: string | null;
  @ApiProperty() amountCents!: number;
}

export class BudgetVersionDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ description: 'La que han elegido.' }) chosen!: boolean;
  @ApiProperty() totalCents!: number;
  @ApiProperty(guests) guests!: number | null;
  @ApiProperty(leftOut) leftOut!: string[];
  @ApiProperty({ type: [VersionLineDto] }) lines!: VersionLineDto[];
}

class CurrentBudgetDto {
  @ApiProperty(text) versionId!: string | null;
  @ApiProperty(guests) guests!: number | null;
  @ApiProperty(leftOut) leftOut!: string[];
  @ApiProperty({ type: [VersionLineDto] }) lines!: VersionLineDto[];
}

class PayerDto {
  @ApiProperty(text) name!: string | null;
  @ApiProperty() amountCents!: number;
}

class MoneySummaryDto {
  @ApiProperty() costCents!: number;
  @ApiProperty() paidCents!: number;
  @ApiProperty() toPayCents!: number;
  @ApiProperty({ type: [PayerDto] }) payers!: PayerDto[];
  @ApiProperty({ description: 'El dinero que les han dado y ha llegado.' })
  giftsCents!: number;
  @ApiProperty() giftsCount!: number;
}

export class SavedOfferDto {
  @ApiProperty() quoteId!: string;
  @ApiProperty() revision!: number;
  @ApiProperty({ enum: OFFER_STATES }) state!: OfferState;
  @ApiProperty() venueName!: string;
  @ApiProperty(text) venuePhone!: string | null;
  @ApiProperty(dayType) date!: string | null;
  @ApiProperty() guests!: number;
  @ApiProperty({ type: [OfferLineDto] }) lines!: OfferLineDto[];
  @ApiProperty() discountCents!: number;
  @ApiProperty() totalCents!: number;
  @ApiProperty({ format: 'date' }) validUntil!: string;
  @ApiProperty() asksSignature!: boolean;
  @ApiProperty(cents) depositCents!: number | null;
  @ApiProperty({ description: 'Su página, para firmar o bajar el PDF.' })
  url!: string;

  static from({ quoteId, offer: o, state, url }: SavedOffer): SavedOfferDto {
    return {
      quoteId,
      revision: o.revision,
      state,
      venueName: o.venue.name,
      venuePhone: o.venue.phone,
      date: o.date,
      guests: o.guests,
      lines: o.lines,
      discountCents: o.discountCents,
      totalCents: o.totalCents,
      validUntil: o.validUntil,
      asksSignature: o.asksSignature,
      depositCents: o.depositCents,
      url,
    };
  }
}

export class CoupleBudgetDto {
  @ApiProperty({ type: BudgetDto }) budget!: BudgetDto;
  @ApiProperty({ type: [BudgetVersionDto] }) versions!: BudgetVersionDto[];
  @ApiProperty({
    type: CurrentBudgetDto,
    description: 'La elegida o, sin ninguna, lo que ya está claro.',
  })
  current!: CurrentBudgetDto;
  @ApiProperty({ type: MoneySummaryDto }) summary!: MoneySummaryDto;
  @ApiProperty({ type: [SavedOfferDto] }) offers!: SavedOfferDto[];
  @ApiProperty({ description: 'Se pueden subir PDF para que los lea la IA.' })
  canRead!: boolean;

  static from(v: CoupleBudgetView): CoupleBudgetDto {
    return {
      budget: BudgetDto.from(v.budget),
      versions: v.versions,
      current: v.current,
      summary: v.summary,
      offers: v.offers.map((o) => SavedOfferDto.from(o)),
      canRead: v.canRead,
    };
  }
}

export class NewBudgetVersionDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: CoupleBudgetDto }) view!: CoupleBudgetDto;
}

export class VersionPickDto {
  @ApiProperty() @IsUUID() budgetItemId!: string;
  @ApiProperty({ ...text, description: '`null`: van sin esto.' })
  @IsOptional()
  @IsUUID()
  quoteId!: string | null;
}

export class SaveBudgetVersionDto {
  @ApiProperty({ example: 'El barato con el DJ bueno' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @ApiProperty({
    type: [VersionPickDto],
    description: 'Lo que no venga queda por decidir.',
  })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => VersionPickDto)
  picks!: VersionPickDto[];

  @ApiPropertyOptional({
    ...guests,
    description: 'Sin esto, se queda como estaba.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_GUESTS)
  guests?: number | null;

  @ApiPropertyOptional(leftOut)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_LEFT_OUT)
  @IsString({ each: true })
  @MaxLength(250, { each: true })
  leftOut?: string[];
}

export class BudgetTargetDto {
  @ApiPropertyOptional(cents)
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  targetCents?: number | null;
}

export class SaveOfferDto {
  @ApiProperty({ description: 'Código del enlace de la finca.' })
  @IsString()
  @MaxLength(100)
  token!: string;

  @ApiPropertyOptional({ description: 'Solo la primera vez.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  partnerAName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  partnerBName?: string;
}

export class SavedOfferRefDto {
  @ApiProperty() weddingId!: string;
  @ApiProperty() quoteId!: string;
}

export class AnswerOfferDto {
  @ApiProperty({ enum: OFFER_ANSWERS })
  @IsIn(OFFER_ANSWERS)
  answer!: OfferAnswer;

  @ApiProperty({ description: 'La que tenían delante.' })
  @IsInt()
  @Min(1)
  revision!: number;
}
