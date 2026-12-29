import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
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
import type { CoupleOfferView } from '../../../application/use-cases/couple-offer.use-cases';
import type {
  OfferListView,
  OfferView,
  PricingView,
} from '../../../application/use-cases/offers.use-cases';
import {
  MAX_CENTS,
  MAX_FREE_LINES,
  MAX_GUESTS,
  maskEmail,
  maskId,
  OFFER_EVENTS,
  OFFER_LINE_KINDS,
  OFFER_STATES,
  SIGNATURE_NEEDS,
  type OfferEventKind,
  type OfferLine,
  type OfferLineKind,
  type OfferState,
  type SignatureNeed,
} from '../../../domain/services/offers';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_STATUS = ['FREE', 'BOOKED', 'HELD', 'BLOCKED'] as const;
const text = { type: String, nullable: true } as const;
const amount = { type: Number, nullable: true } as const;
const dayType = { type: String, format: 'date', nullable: true } as const;
const momentType = {
  type: String,
  format: 'date-time',
  nullable: true,
} as const;
const iso = (d: Date | null) => d?.toISOString() ?? null;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// ── Precios y condiciones ────────────────────────────────────────────────

export class OfferTermsDto {
  @ApiProperty() @IsInt() @Min(1) @Max(365) validityDays!: number;
  @ApiProperty() @IsBoolean() asksSignature!: boolean;
  @ApiProperty(amount)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  depositCents!: number | null;
  @ApiProperty(text)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  cancellationText!: string | null;
  @ApiProperty(text)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  paymentText!: string | null;
}

class PricedSpaceDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty(amount) priceCents!: number | null;
}

class PricedMenuDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty(amount) priceCents!: number | null;
  @ApiProperty(amount) minGuests!: number | null;
}

class PricedExtraDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() priceCents!: number;
  @ApiProperty() perGuest!: boolean;
}

export class OfferPricingDto {
  @ApiProperty({ type: [PricedSpaceDto] }) spaces!: PricedSpaceDto[];
  @ApiProperty({ type: [PricedMenuDto] }) menus!: PricedMenuDto[];
  @ApiProperty({ type: [PricedExtraDto] }) extras!: PricedExtraDto[];
  @ApiProperty({ type: OfferTermsDto }) terms!: OfferTermsDto;
  @ApiProperty({
    enum: SIGNATURE_NEEDS,
    isArray: true,
    description: 'Lo que falta para poder pedir firma.',
  })
  needs!: SignatureNeed[];

  static from(p: PricingView): OfferPricingDto {
    return {
      ...p,
      menus: p.menus.map(({ id, name, priceCents, minGuests }) => ({
        id,
        name,
        priceCents,
        minGuests,
      })),
    };
  }
}

class SaveSpacePriceDto {
  @ApiProperty() @IsUUID() id!: string;
  @ApiProperty(amount)
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  priceCents!: number | null;
}

class SaveMenuMinimumDto {
  @ApiProperty() @IsUUID() id!: string;
  @ApiProperty(amount)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_GUESTS)
  minGuests!: number | null;
}

class SaveExtraDto {
  @ApiProperty({ ...text, description: 'null si es nuevo.' })
  @IsOptional()
  @IsUUID()
  id!: string | null;
  @ApiProperty() @IsString() @MaxLength(120) name!: string;
  @ApiProperty() @IsInt() @Min(0) @Max(MAX_CENTS) priceCents!: number;
  @ApiProperty() @IsBoolean() perGuest!: boolean;
}

export class SaveOfferPricingDto {
  @ApiProperty({ type: [SaveSpacePriceDto] })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SaveSpacePriceDto)
  spaces!: SaveSpacePriceDto[];

  @ApiProperty({ type: [SaveMenuMinimumDto] })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SaveMenuMinimumDto)
  menus!: SaveMenuMinimumDto[];

  @ApiProperty({ type: [SaveExtraDto] })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SaveExtraDto)
  extras!: SaveExtraDto[];

  @ApiProperty({ type: OfferTermsDto })
  @ValidateNested()
  @Type(() => OfferTermsDto)
  terms!: OfferTermsDto;
}

// ── Hacer uno ────────────────────────────────────────────────────────────

class FreeLineDto {
  @ApiProperty() @IsString() @MaxLength(120) name!: string;
  @ApiProperty() @IsInt() @Min(0) @Max(MAX_CENTS) amountCents!: number;
  @ApiPropertyOptional({ description: 'El importe es por invitado.' })
  @IsOptional()
  @IsBoolean()
  perGuest?: boolean;
  @ApiPropertyOptional({ ...text, description: 'Qué incluye.' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  detail?: string | null;
}

export class OfferInputDto {
  @ApiProperty({ example: 'Berta y Gael' })
  @IsString()
  @MaxLength(160)
  coupleNames!: string;
  @ApiProperty(dayType) @IsOptional() @Matches(DAY) date!: string | null;
  @ApiProperty() @IsInt() @Min(1) @Max(MAX_GUESTS) guests!: number;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID(undefined, { each: true })
  spaceIds!: string[];
  @ApiProperty(text) @IsOptional() @IsUUID() menuId!: string | null;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID(undefined, { each: true })
  extraIds!: string[];
  @ApiProperty({ type: [FreeLineDto] })
  @IsArray()
  @ArrayMaxSize(MAX_FREE_LINES)
  @ValidateNested({ each: true })
  @Type(() => FreeLineDto)
  freeLines!: FreeLineDto[];
  @ApiProperty() @IsInt() @Min(0) @Max(MAX_CENTS) discountCents!: number;
  @ApiProperty({ format: 'date' }) @Matches(DAY) validUntil!: string;
  @ApiProperty() @IsBoolean() asksSignature!: boolean;
  @ApiProperty() @IsBoolean() holdsDate!: boolean;
  @ApiProperty(amount)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  depositCents!: number | null;
}

export class CreateOfferDto extends OfferInputDto {
  @ApiProperty() @IsUUID() venueId!: string;
}

/** Con la versión que tenía delante: si ha cambiado, no se pisa. */
export class OfferRevisionDto {
  @ApiProperty() @IsInt() @Min(1) revision!: number;
}

export class UpdateOfferDto extends OfferInputDto {
  @ApiProperty() @IsInt() @Min(1) revision!: number;
}

export class EmailOfferDto {
  @ApiProperty()
  @Transform(trim)
  @IsEmail()
  @MaxLength(255)
  email!: string;
}

export class AskSignatureDto extends OfferRevisionDto {
  @ApiProperty(amount)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  depositCents!: number | null;
}

export class OfferDepositDto {
  @ApiProperty() @IsBoolean() paid!: boolean;
}

export class OffersQueryDto {
  @ApiProperty() @IsUUID() venueId!: string;
}

export class OfferDateQueryDto extends OffersQueryDto {
  @ApiProperty({ format: 'date' }) @Matches(DAY) date!: string;
  @ApiPropertyOptional({ description: 'Sin contar este presupuesto.' })
  @IsOptional()
  @IsUUID()
  exceptId?: string;
}

export class OfferDateDto {
  @ApiProperty({ enum: DATE_STATUS }) status!: (typeof DATE_STATUS)[number];
}

// ── Verlos ───────────────────────────────────────────────────────────────

class OfferEventDto {
  @ApiProperty({ enum: OFFER_EVENTS }) kind!: OfferEventKind;
  @ApiProperty({
    ...text,
    description: 'El mensaje de la pareja, o EMAIL si se mandó por correo.',
  })
  text!: string | null;
  @ApiProperty({ format: 'date-time' }) at!: string;
}

const toEvent = (e: {
  kind: OfferEventKind;
  text: string | null;
  createdAt: Date;
}): OfferEventDto => ({
  kind: e.kind,
  text: e.text,
  at: e.createdAt.toISOString(),
});

export class OfferLineDto {
  @ApiProperty({ enum: OFFER_LINE_KINDS }) kind!: OfferLineKind;
  @ApiProperty(text) refId!: string | null;
  @ApiProperty() name!: string;
  @ApiProperty() unitCents!: number;
  @ApiProperty() perGuest!: boolean;
  @ApiProperty() quantity!: number;
  @ApiProperty() totalCents!: number;
  @ApiProperty({ ...text, description: 'Los platos del menú, o qué incluye.' })
  detail!: string | null;
}

export class OfferListItemDto {
  @ApiProperty() id!: string;
  @ApiProperty() coupleNames!: string;
  @ApiProperty(dayType) date!: string | null;
  @ApiProperty() guests!: number;
  @ApiProperty() totalCents!: number;
  @ApiProperty({ enum: OFFER_STATES }) state!: OfferState;
  @ApiProperty({ format: 'date' }) validUntil!: string;
  @ApiProperty({ type: OfferEventDto, nullable: true })
  lastEvent!: OfferEventDto | null;

  static from(o: OfferListView): OfferListItemDto {
    return {
      id: o.id,
      coupleNames: o.coupleNames,
      date: o.date,
      guests: o.guests,
      totalCents: o.totalCents,
      state: o.state,
      validUntil: o.validUntil,
      lastEvent: o.lastEvent && toEvent(o.lastEvent),
    };
  }
}

class OfferSignatureDto {
  @ApiProperty({ format: 'date-time' }) at!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ description: 'Solo el final. Entero, en el PDF.' })
  idNumber!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ ...text, description: 'SHA-256 del PDF firmado.' })
  hash!: string | null;
}

class OfferVenueDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class OfferDto {
  @ApiProperty() id!: string;
  @ApiProperty() revision!: number;
  @ApiProperty({ type: OfferVenueDto }) venue!: OfferVenueDto;
  @ApiProperty({ enum: OFFER_STATES }) state!: OfferState;
  @ApiProperty() coupleNames!: string;
  @ApiProperty(text) contactEmail!: string | null;
  @ApiProperty(dayType) date!: string | null;
  @ApiProperty() guests!: number;
  @ApiProperty({ type: [OfferLineDto] }) lines!: OfferLineDto[];
  @ApiProperty() discountCents!: number;
  @ApiProperty() totalCents!: number;
  @ApiProperty({ format: 'date' }) validUntil!: string;
  @ApiProperty() asksSignature!: boolean;
  @ApiProperty() holdsDate!: boolean;
  @ApiProperty(amount) depositCents!: number | null;
  @ApiProperty({ description: 'La página de la pareja.' }) url!: string;
  @ApiProperty({ type: OfferSignatureDto, nullable: true })
  signature!: OfferSignatureDto | null;
  @ApiProperty(momentType) depositPaidAt!: string | null;
  @ApiProperty(momentType) toldAt!: string | null;
  @ApiProperty(text) weddingId!: string | null;
  @ApiProperty({ type: [OfferEventDto] }) events!: OfferEventDto[];
  @ApiProperty() canManage!: boolean;
  @ApiProperty() canCreateWedding!: boolean;

  static from(o: OfferView): OfferDto {
    return {
      id: o.id,
      revision: o.revision,
      venue: { id: o.venue.id, name: o.venue.name },
      state: o.state,
      coupleNames: o.coupleNames,
      contactEmail: o.signature?.email ?? o.contactEmail,
      date: o.date,
      guests: o.guests,
      lines: o.lines,
      discountCents: o.discountCents,
      totalCents: o.totalCents,
      validUntil: o.validUntil,
      asksSignature: o.asksSignature,
      holdsDate: o.holdsDate,
      depositCents: o.depositCents,
      url: o.url,
      signature: o.signature && {
        at: o.signature.at.toISOString(),
        name: o.signature.name,
        idNumber: maskId(o.signature.idNumber),
        email: o.signature.email,
        hash: o.signedHash,
      },
      depositPaidAt: iso(o.depositPaidAt),
      toldAt: iso(o.toldAt),
      weddingId: o.weddingId,
      events: o.events.map(toEvent),
      canManage: o.canManage,
      canCreateWedding: o.canCreateWedding,
    };
  }
}

// ── La pareja ────────────────────────────────────────────────────────────

class CoupleOfferLineDto {
  @ApiProperty({ enum: OFFER_LINE_KINDS }) kind!: OfferLineKind;
  @ApiProperty() name!: string;
  @ApiProperty() unitCents!: number;
  @ApiProperty() perGuest!: boolean;
  @ApiProperty() quantity!: number;
  @ApiProperty() totalCents!: number;
  @ApiProperty(text) detail!: string | null;

  static from(l: OfferLine): CoupleOfferLineDto {
    return {
      kind: l.kind,
      name: l.name,
      unitCents: l.unitCents,
      perGuest: l.perGuest,
      quantity: l.quantity,
      totalCents: l.totalCents,
      detail: l.detail,
    };
  }
}

class CoupleOfferSignatureDto {
  @ApiProperty() name!: string;
  @ApiProperty({ example: 'b•••@ejemplo.com' }) email!: string;
  @ApiProperty() canDownload!: boolean;
}

export class CoupleOfferDto {
  @ApiProperty() revision!: number;
  @ApiProperty({ enum: OFFER_STATES }) state!: OfferState;
  @ApiProperty() preview!: boolean;
  @ApiProperty() venueName!: string;
  @ApiProperty(text) venuePhone!: string | null;
  @ApiProperty() coupleNames!: string;
  @ApiProperty(dayType) date!: string | null;
  @ApiProperty() guests!: number;
  @ApiProperty({ type: [CoupleOfferLineDto] }) lines!: CoupleOfferLineDto[];
  @ApiProperty() discountCents!: number;
  @ApiProperty() totalCents!: number;
  @ApiProperty({ format: 'date' }) validUntil!: string;
  @ApiProperty() asksSignature!: boolean;
  @ApiProperty(amount) depositCents!: number | null;
  @ApiProperty(text) cancellationText!: string | null;
  @ApiProperty(text) paymentText!: string | null;
  @ApiProperty({ type: CoupleOfferSignatureDto, nullable: true })
  signature!: CoupleOfferSignatureDto | null;

  static from(v: CoupleOfferView): CoupleOfferDto {
    const o = v.offer;
    return {
      revision: o.revision,
      state: v.state,
      preview: v.preview,
      venueName: o.venue.name,
      venuePhone: o.venue.phone,
      coupleNames: o.coupleNames,
      date: o.date,
      guests: o.guests,
      lines: o.lines.map((l) => CoupleOfferLineDto.from(l)),
      discountCents: o.discountCents,
      totalCents: o.totalCents,
      validUntil: o.validUntil,
      asksSignature: o.asksSignature,
      depositCents: o.depositCents,
      cancellationText: o.cancellationText,
      paymentText: o.paymentText,
      signature: o.signature && {
        name: o.signature.name,
        email: maskEmail(o.signature.email),
        canDownload: v.canDownloadSigned,
      },
    };
  }
}

export class OfferAccountDto {
  @ApiProperty()
  @IsEmail({}, { message: 'Revisad el correo: no parece correcto.' })
  @MaxLength(255)
  email!: string;
}

export class CoupleMessageDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(2000) text!: string;
}

export class SignOfferCodeDto extends OfferRevisionDto {
  @ApiProperty() @IsString() @MaxLength(160) name!: string;
  @ApiProperty({ description: 'DNI, NIE o pasaporte.' })
  @IsString()
  @MaxLength(30)
  idNumber!: string;
  @ApiProperty()
  @Transform(trim)
  @IsEmail()
  @MaxLength(255)
  email!: string;
}

export class SignOfferDto extends OfferRevisionDto {
  @ApiProperty({ example: '481905' }) @Matches(/^\d{6}$/) code!: string;
}
