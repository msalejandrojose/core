import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type {
  ContributionView,
  GiftListView,
} from '../../../application/use-cases/gifts.use-cases';
import type { GuestGiftList } from '../../../application/use-cases/guest-gifts.use-cases';
import {
  GIFT_KINDS,
  GIFT_METHODS,
  MAX_PRICE_CENTS,
  RECEIVED_METHODS,
  type GiftKind,
  type GiftListMissing,
  type GiftMethod,
  type ReceivedMethod,
} from '../../../domain/services/gifts';
import { SITE_STYLES, type SiteStyle } from '../../../domain/services/site';

const text = { type: String, nullable: true } as const;
const cents = { type: Number, nullable: true } as const;
const MISSING = ['GIFTS', 'ACCOUNT'] as const;

// ── Los novios ───────────────────────────────────────────────────────────

export class GiftDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: GIFT_KINDS }) kind!: GiftKind;
  @ApiProperty() name!: string;
  @ApiProperty(text) note!: string | null;
  @ApiProperty({ ...cents, description: 'Entre varios, `null`: sin límite.' })
  priceCents!: number | null;
  @ApiProperty(text) shopUrl!: string | null;
  @ApiProperty(text) photoUrl!: string | null;
  @ApiProperty({ description: 'Con lo que está por comprobar.' })
  raisedCents!: number;
  @ApiProperty(cents) remainingCents!: number | null;
  @ApiProperty() taken!: boolean;
  @ApiProperty(text) takenBy!: string | null;
  @ApiProperty({ description: 'Alguien ya lo ha elegido.' }) given!: boolean;
}

export class GiftContributionDto {
  @ApiProperty() id!: string;
  @ApiProperty({ ...text, description: '`null` si lo apuntaron ellos.' })
  giftId!: string | null;
  @ApiProperty(text) groupId!: string | null;
  @ApiProperty({
    description: 'El de la lista o lo que sea; vacío si es dinero.',
  })
  giftName!: string;
  @ApiProperty() fromName!: string;
  @ApiProperty(text) message!: string | null;
  @ApiProperty({ ...cents, description: '`null` en los objetos.' })
  amountCents!: number | null;
  @ApiProperty({ enum: RECEIVED_METHODS, nullable: true })
  method!: ReceivedMethod | null;
  @ApiProperty({ description: 'Falta verlo en el banco.' }) pending!: boolean;
  @ApiProperty() asked!: boolean;
  @ApiProperty() thanked!: boolean;
  @ApiProperty() createdAt!: string;
  @ApiProperty({ ...text, description: 'WhatsApp ya escrito.' })
  askUrl!: string | null;
  @ApiProperty(text) thankUrl!: string | null;

  static from(v: ContributionView): GiftContributionDto {
    return { ...v, createdAt: v.createdAt.toISOString() };
  }
}

export class GiftGiverDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class GiftListDto {
  @ApiProperty(text) intro!: string | null;
  @ApiProperty(text) accountHolder!: string | null;
  @ApiProperty(text) iban!: string | null;
  @ApiProperty() acceptsBizum!: boolean;
  @ApiProperty(text) bizumPhone!: string | null;
  @ApiProperty() showProgress!: boolean;
  @ApiProperty({ description: 'Los invitados la ven en la web.' })
  isVisible!: boolean;
  @ApiProperty({ enum: MISSING, nullable: true })
  missing!: GiftListMissing | null;
  @ApiProperty() isSitePublished!: boolean;
  @ApiProperty() previewUrl!: string;
  @ApiProperty() receivedCents!: number;
  @ApiProperty() pendingCents!: number;
  @ApiProperty({ type: [GiftDto] }) gifts!: GiftDto[];
  @ApiProperty({ type: [GiftContributionDto] })
  contributions!: GiftContributionDto[];
  @ApiProperty({
    type: [GiftGiverDto],
    description: 'Grupos de invitados sin nada apuntado.',
  })
  without!: GiftGiverDto[];

  static from(v: GiftListView): GiftListDto {
    return {
      ...v,
      contributions: v.contributions.map((c) => GiftContributionDto.from(c)),
    };
  }
}

export class NewGiftDto {
  @ApiProperty({ description: 'El que se acaba de añadir.' }) id!: string;
  @ApiProperty({ type: GiftListDto }) list!: GiftListDto;
}

/** Solo se cambia lo que se manda; vacío se borra. */
export class UpdateGiftListDto {
  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  intro?: string | null;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(160)
  accountHolder?: string | null;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(60)
  iban?: string | null;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() acceptsBizum?: boolean;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(30)
  bizumPhone?: string | null;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() showProgress?: boolean;
}

export class SaveGiftDto {
  @ApiProperty({ enum: GIFT_KINDS }) @IsIn(GIFT_KINDS) kind!: GiftKind;

  @ApiProperty() @IsString() @MinLength(1) @MaxLength(120) name!: string;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string | null;

  @ApiPropertyOptional(cents)
  @IsOptional()
  @IsInt()
  @Min(100)
  @Max(MAX_PRICE_CENTS)
  priceCents?: number | null;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(900)
  shopUrl?: string | null;
}

/** Lo que apuntan los novios: dinero, un regalo o las dos cosas. */
export class NoteGiftDto {
  @ApiProperty({ example: 'Tíos de Valencia' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  fromName!: string;

  @ApiPropertyOptional({ ...text, description: 'Su grupo de invitados.' })
  @IsOptional()
  @IsUUID()
  groupId?: string | null;

  @ApiPropertyOptional(cents)
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_PRICE_CENTS)
  amountCents?: number | null;

  @ApiPropertyOptional({ enum: RECEIVED_METHODS, nullable: true })
  @IsOptional()
  @IsIn(RECEIVED_METHODS)
  method?: ReceivedMethod | null;

  @ApiPropertyOptional({ ...text, example: 'Vajilla' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  thing?: string | null;

  @ApiPropertyOptional({ ...text, description: 'Una nota para ellos.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string | null;
}

export class MarkContributionDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() received?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() asked?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() thanked?: boolean;
}

// ── El invitado ──────────────────────────────────────────────────────────

export class GuestGiftDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: GIFT_KINDS }) kind!: GiftKind;
  @ApiProperty() name!: string;
  @ApiProperty(text) note!: string | null;
  @ApiProperty(cents) priceCents!: number | null;
  @ApiProperty(cents) remainingCents!: number | null;
  @ApiProperty(text) shopUrl!: string | null;
  @ApiProperty(text) photoUrl!: string | null;
  @ApiProperty() taken!: boolean;
  @ApiProperty() mine!: boolean;
}

export class GuestContributionDto {
  @ApiProperty() id!: string;
  @ApiProperty() giftId!: string;
  @ApiProperty() giftName!: string;
  @ApiProperty(cents) amountCents!: number | null;
  @ApiProperty() received!: boolean;
  @ApiProperty({ description: 'Los novios no lo encuentran en su banco.' })
  asked!: boolean;
}

export class GuestGiftAccountDto {
  @ApiProperty() holder!: string;
  @ApiProperty(text) iban!: string | null;
  @ApiProperty(text) bizumPhone!: string | null;
}

export class GuestGiftsDto {
  @ApiProperty(text) intro!: string | null;
  @ApiProperty({ type: GuestGiftAccountDto, nullable: true })
  account!: GuestGiftAccountDto | null;
  @ApiProperty() fromName!: string;
  @ApiProperty({ type: [GuestGiftDto] }) gifts!: GuestGiftDto[];
  @ApiProperty({ type: [GuestContributionDto] }) mine!: GuestContributionDto[];
}

export class GuestGiftListDto implements GuestGiftList {
  @ApiProperty() isPreview!: boolean;
  @ApiProperty({ enum: SITE_STYLES }) style!: SiteStyle;
  @ApiProperty({ type: [String] }) partners!: [string, string];
  @ApiProperty({ type: GuestGiftsDto, nullable: true })
  list!: GuestGiftsDto | null;
}

export class GiveGiftDto {
  @ApiProperty({ example: 'Carmen y Antonio' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  fromName!: string;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string | null;

  @ApiPropertyOptional({ description: 'Solo si es entre varios.' })
  @IsOptional()
  @IsInt()
  amountCents?: number;

  @ApiPropertyOptional({ enum: GIFT_METHODS })
  @IsOptional()
  @IsIn(GIFT_METHODS)
  method?: GiftMethod;
}

export class CheckGiftDto {
  @ApiProperty() @IsInt() amountCents!: number;
}

export class GiftProblemDto {
  @ApiProperty({ ...text, description: '`null` si puede ponerla.' })
  problem!: string | null;
}

export class CancelGiftDto {
  @ApiProperty() @IsUUID() id!: string;
}
