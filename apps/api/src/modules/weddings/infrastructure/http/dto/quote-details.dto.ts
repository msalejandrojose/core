import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_CENTS, MAX_GUESTS } from '../../../domain/services/offers';
import {
  EXTRA_STATES,
  MAX_EXTRAS,
  MAX_NOTES,
  MAX_READINGS_OPEN,
  MAX_TERMS,
  READING_PROBLEMS,
  READING_STATUSES,
  type ExtraState,
  type QuoteDetails,
  type ReadingProblem,
  type ReadingStatus,
} from '../../../domain/services/quote-details';
import type { QuoteReading } from '../../../application/ports/wedding-quote-reading-repository.port';

const number = { type: Number, nullable: true } as const;
const text = { type: String, nullable: true } as const;

export class QuoteSourceDto {
  @ApiProperty({ description: 'La frase del documento.' })
  @IsString()
  @MaxLength(300)
  quote!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(500) page!: number;
}

const source = {
  type: QuoteSourceDto,
  nullable: true,
  description: 'De dónde sale; `null` si lo ha apuntado la pareja.',
} as const;

export class QuoteExtraDto {
  @ApiProperty() @IsString() @MaxLength(60) name!: string;
  @ApiProperty({
    enum: EXTRA_STATES,
    description: 'UNPRICED: va aparte y no dice cuánto.',
  })
  @IsIn(EXTRA_STATES)
  state!: ExtraState;
  @ApiProperty(number)
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  cents!: number | null;
  @ApiProperty({ description: 'Se paga sí o sí.' })
  @IsBoolean()
  required!: boolean;
  @ApiProperty(source)
  @IsOptional()
  @ValidateNested()
  @Type(() => QuoteSourceDto)
  source!: QuoteSourceDto | null;
}

export class QuoteTermDto {
  @ApiProperty() @IsString() @MaxLength(60) label!: string;
  @ApiProperty({ ...text, description: '`null`: no lo dice.' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  text!: string | null;
  @ApiProperty({ ...text, description: 'Cómo preguntarlo.' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  question!: string | null;
  @ApiProperty(source)
  @IsOptional()
  @ValidateNested()
  @Type(() => QuoteSourceDto)
  source!: QuoteSourceDto | null;
}

export class QuoteNoteDto {
  @ApiProperty() @IsString() @MaxLength(200) text!: string;
  @ApiProperty(source)
  @IsOptional()
  @ValidateNested()
  @Type(() => QuoteSourceDto)
  source!: QuoteSourceDto | null;
}

export class QuoteWantsDto {
  @ApiProperty(number)
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(48)
  hours!: number | null;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(MAX_EXTRAS)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  extras!: string[];
}

/** Lo leído de un presupuesto, con los importes como están escritos. */
export class QuoteDetailsDto {
  @ApiProperty() @IsString() @MaxLength(160) name!: string;
  @ApiProperty({
    ...number,
    description: 'El precio escrito, sin lo que se pida aparte.',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  priceCents!: number | null;
  @ApiProperty(source)
  @IsOptional()
  @ValidateNested()
  @Type(() => QuoteSourceDto)
  priceSource!: QuoteSourceDto | null;

  @ApiProperty({
    type: Boolean,
    nullable: true,
    description: '`null`: no dice si lleva el IVA.',
  })
  @IsOptional()
  @IsBoolean()
  includesVat!: boolean | null;
  @ApiProperty(number)
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5000)
  vatBps!: number | null;
  @ApiProperty(source)
  @IsOptional()
  @ValidateNested()
  @Type(() => QuoteSourceDto)
  vatSource!: QuoteSourceDto | null;

  @ApiProperty(number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_GUESTS)
  guests!: number | null;
  @ApiProperty(number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  perGuestCents!: number | null;
  @ApiProperty(number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_GUESTS)
  minGuests!: number | null;
  @ApiProperty(source)
  @IsOptional()
  @ValidateNested()
  @Type(() => QuoteSourceDto)
  perGuestSource!: QuoteSourceDto | null;

  @ApiProperty(number)
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(48)
  hours!: number | null;
  @ApiProperty(source)
  @IsOptional()
  @ValidateNested()
  @Type(() => QuoteSourceDto)
  hoursSource!: QuoteSourceDto | null;
  @ApiProperty(number)
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  extraHourCents!: number | null;
  @ApiProperty(source)
  @IsOptional()
  @ValidateNested()
  @Type(() => QuoteSourceDto)
  extraHourSource!: QuoteSourceDto | null;

  @ApiProperty({ type: [QuoteExtraDto] })
  @IsArray()
  @ArrayMaxSize(MAX_EXTRAS)
  @ValidateNested({ each: true })
  @Type(() => QuoteExtraDto)
  extras!: QuoteExtraDto[];
  @ApiProperty({ type: [QuoteTermDto] })
  @IsArray()
  @ArrayMaxSize(MAX_TERMS)
  @ValidateNested({ each: true })
  @Type(() => QuoteTermDto)
  terms!: QuoteTermDto[];
  @ApiProperty({ type: [QuoteNoteDto], description: 'La letra pequeña.' })
  @IsArray()
  @ArrayMaxSize(MAX_NOTES)
  @ValidateNested({ each: true })
  @Type(() => QuoteNoteDto)
  notes!: QuoteNoteDto[];
  @ApiProperty({
    type: QuoteWantsDto,
    nullable: true,
    description: 'Lo que quieren además; ya va sumado en el precio.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => QuoteWantsDto)
  wants!: QuoteWantsDto | null;
}

/** Lo que no venga cuenta como que no lo dice. */
export const detailsOf = (d: QuoteDetailsDto): QuoteDetails => ({
  name: d.name,
  priceCents: d.priceCents ?? null,
  priceSource: d.priceSource ?? null,
  includesVat: d.includesVat ?? null,
  vatBps: d.vatBps ?? null,
  vatSource: d.vatSource ?? null,
  guests: d.guests ?? null,
  perGuestCents: d.perGuestCents ?? null,
  minGuests: d.minGuests ?? null,
  perGuestSource: d.perGuestSource ?? null,
  hours: d.hours ?? null,
  hoursSource: d.hoursSource ?? null,
  extraHourCents: d.extraHourCents ?? null,
  extraHourSource: d.extraHourSource ?? null,
  extras: d.extras.map((x) => ({
    name: x.name,
    state: x.state === 'PRICED' && x.cents == null ? 'UNPRICED' : x.state,
    cents: x.state === 'PRICED' ? (x.cents ?? null) : null,
    required: x.required,
    source: x.source ?? null,
  })),
  terms: d.terms.map((t) => ({
    label: t.label,
    text: t.text?.trim() || null,
    question: t.question ?? null,
    source: t.source ?? null,
  })),
  notes: d.notes.map((n) => ({ text: n.text, source: n.source ?? null })),
  wants: d.wants
    ? { hours: d.wants.hours ?? null, extras: d.wants.extras }
    : null,
});

export class QuoteReadingDto {
  @ApiProperty() id!: string;
  @ApiProperty() fileName!: string;
  @ApiProperty({ enum: READING_STATUSES }) status!: ReadingStatus;
  @ApiProperty({ enum: READING_PROBLEMS, nullable: true })
  problem!: ReadingProblem | null;
  @ApiProperty({ type: QuoteDetailsDto, nullable: true })
  details!: QuoteDetailsDto | null;

  static from(r: QuoteReading): QuoteReadingDto {
    return {
      id: r.id,
      fileName: r.file.originalName,
      status: r.status,
      problem: r.problem,
      details: r.details,
    };
  }
}

export class NewQuoteReadingsDto {
  @ApiProperty({ type: [String], description: 'Subidos con POST /files.' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_READINGS_OPEN)
  @IsUUID(undefined, { each: true })
  fileIds!: string[];
}

export class SavedReadingDto {
  @ApiProperty() quoteId!: string;
}
