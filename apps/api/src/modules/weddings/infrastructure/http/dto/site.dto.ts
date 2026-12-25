import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import type {
  MySiteView,
  PublicSiteView,
} from '../../../application/use-cases/guest-site.use-cases';
import type { SiteSettingsView } from '../../../application/use-cases/site.use-cases';
import { GUEST_DIETS, type GuestDiet } from '../../../domain/services/diet';
import type {
  GuestAgeGroup,
  RsvpStatus,
} from '../../../domain/services/guests';
import {
  SITE_ACCESS,
  SITE_STYLES,
  type SiteAccess,
  type SiteStyle,
} from '../../../domain/services/site';
import { AllergenDto } from './guests.dto';
import { PortalContactDto, PortalMenuDto, PortalMomentDto } from './portal.dto';

const text = { type: String, nullable: true } as const;
const dayType = {
  type: String,
  format: 'date',
  nullable: true,
  example: '2027-06-01',
} as const;
const AGES = ['ADULT', 'CHILD', 'BABY'] as const;
const RSVP = ['PENDING', 'ATTENDING', 'DECLINED'] as const;
const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

export class SitePhotoDto {
  @ApiProperty() id!: string;
  @ApiProperty(text) caption!: string | null;
  @ApiProperty() width!: number;
  @ApiProperty() height!: number;
  @ApiProperty({ description: 'Caduca. Puede ser relativa a /v1.' })
  url!: string;
  @ApiProperty() thumbUrl!: string;
}

export class MenuPickingDto {
  @ApiProperty({ ...dayType, description: 'Último día, entero.' })
  until!: string | null;
  @ApiProperty() open!: boolean;
}

// ── Quien la monta ───────────────────────────────────────────────────────

export class SiteSettingsDto {
  @ApiProperty() canEdit!: boolean;
  @ApiProperty() isPublished!: boolean;
  @ApiProperty({ example: 'lucia-y-marcos' }) slug!: string;
  @ApiProperty() url!: string;
  @ApiProperty({ description: 'Se ve aunque no esté publicada.' })
  previewUrl!: string;
  @ApiProperty({ enum: SITE_ACCESS }) access!: SiteAccess;
  @ApiProperty({ enum: SITE_STYLES }) style!: SiteStyle;
  @ApiProperty(text) coverUrl!: string | null;
  @ApiProperty(text) venueText!: string | null;
  @ApiProperty() showSchedule!: boolean;
  @ApiProperty() showVenue!: boolean;
  @ApiProperty() showDishes!: boolean;
  @ApiProperty() showPhotos!: boolean;
  @ApiProperty() showInfo!: boolean;
  @ApiProperty() guestsPickMenu!: boolean;
  @ApiProperty(dayType) menuDeadline!: string | null;
  @ApiProperty({ type: MenuPickingDto }) picking!: MenuPickingDto;
  @ApiProperty({ type: [SitePhotoDto] }) photos!: SitePhotoDto[];
  @ApiProperty({ description: 'Invitados con cuenta.' }) accounts!: number;

  static from(v: SiteSettingsView): SiteSettingsDto {
    return { ...v, menuDeadline: day(v.menuDeadline) };
  }
}

/** Solo se cambia lo que se manda. */
export class UpdateSiteDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() published?: boolean;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  slug?: string;

  @ApiPropertyOptional({ enum: SITE_ACCESS })
  @IsOptional()
  @IsIn(SITE_ACCESS)
  access?: SiteAccess;

  @ApiPropertyOptional({ enum: SITE_STYLES })
  @IsOptional()
  @IsIn(SITE_STYLES)
  style?: SiteStyle;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  venueText?: string | null;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() showSchedule?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() showVenue?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() showDishes?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() showPhotos?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() showInfo?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() guestsPickMenu?: boolean;

  @ApiPropertyOptional(dayType)
  @IsOptional()
  @IsDateString()
  menuDeadline?: string | null;
}

export class UpdateSitePhotoDto {
  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(160)
  caption?: string | null;

  @ApiPropertyOptional({ description: 'Ponerla la primera, en grande.' })
  @IsOptional()
  @IsBoolean()
  first?: boolean;
}

export class SiteMenuRefDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class SiteChoiceDto {
  @ApiProperty() guestId!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ enum: RSVP }) rsvpStatus!: RsvpStatus;
  @ApiProperty(text) menuId!: string | null;
  @ApiProperty() hasAccount!: boolean;
}

export class SiteChoicesDto {
  @ApiProperty({ type: [SiteMenuRefDto] }) menus!: SiteMenuRefDto[];
  @ApiProperty({ type: [SiteChoiceDto] }) guests!: SiteChoiceDto[];
}

// ── Quien la visita ──────────────────────────────────────────────────────

export class PublicSiteVenueDto {
  @ApiProperty() name!: string;
  @ApiProperty(text) city!: string | null;
  @ApiProperty(text) address!: string | null;
  @ApiProperty(text) mapUrl!: string | null;
  @ApiProperty(text) text!: string | null;
}

export class PublicSiteDto {
  @ApiProperty() slug!: string;
  @ApiProperty({ enum: SITE_STYLES }) style!: SiteStyle;
  @ApiProperty({ enum: SITE_ACCESS }) access!: SiteAccess;
  @ApiProperty({ type: [String], example: ['Lucía', 'Marcos'] })
  partners!: string[];
  @ApiProperty({ description: 'Hay que entrar: lo demás viene vacío.' })
  locked!: boolean;
  @ApiProperty() isPreview!: boolean;
  @ApiProperty() signedIn!: boolean;
  @ApiProperty(dayType) date!: string | null;
  @ApiProperty() isOver!: boolean;
  @ApiProperty(text) coverUrl!: string | null;
  @ApiProperty({ type: PublicSiteVenueDto, nullable: true })
  venue!: PublicSiteVenueDto | null;
  @ApiProperty({ type: [PortalMomentDto] }) moments!: PortalMomentDto[];
  @ApiProperty(text) googleCalendarUrl!: string | null;
  @ApiProperty({ type: [PortalMenuDto] }) menus!: PortalMenuDto[];
  @ApiProperty({ type: [SitePhotoDto] }) photos!: SitePhotoDto[];
  @ApiProperty(text) dressCode!: string | null;
  @ApiProperty(text) transport!: string | null;
  @ApiProperty(text) lodging!: string | null;
  @ApiProperty(text) other!: string | null;

  static from(v: PublicSiteView): PublicSiteDto {
    return {
      ...v,
      date: day(v.date),
      moments: v.moments.map((m) => PortalMomentDto.from(m)),
    };
  }
}

export class MySiteGuestDto {
  @ApiProperty() id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty(text) lastName!: string | null;
  @ApiProperty({ enum: AGES }) ageGroup!: GuestAgeGroup;
  @ApiProperty({ enum: RSVP }) rsvpStatus!: RsvpStatus;
  @ApiProperty() needsBus!: boolean;
  @ApiProperty({ type: [String] }) allergenIds!: string[];
  @ApiProperty(text) dietaryNotes!: string | null;
  @ApiProperty({ enum: GUEST_DIETS, nullable: true }) diet!: GuestDiet | null;
  @ApiProperty(text) table!: string | null;
  @ApiProperty(text) menuId!: string | null;
  @ApiProperty({ type: [String], description: 'Entre cuáles puede elegir.' })
  optionIds!: string[];
}

export class MySiteMeDto {
  @ApiProperty() guestId!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() email!: string;
}

export class MySitePickingDto extends MenuPickingDto {
  @ApiProperty() enabled!: boolean;
}

export class MySiteDto {
  @ApiProperty() isPreview!: boolean;
  @ApiProperty({ type: MySiteMeDto, nullable: true }) me!: MySiteMeDto | null;
  @ApiProperty({ type: [MySiteGuestDto] }) guests!: MySiteGuestDto[];
  @ApiProperty() showMenu!: boolean;
  @ApiProperty() showTables!: boolean;
  @ApiProperty({ type: [PortalMenuDto] }) menus!: PortalMenuDto[];
  @ApiProperty({ type: [AllergenDto] }) allergens!: AllergenDto[];
  @ApiProperty({ type: MySitePickingDto }) picking!: MySitePickingDto;
  @ApiProperty(text) gifts!: string | null;
  @ApiProperty() hasGiftList!: boolean;
  @ApiProperty() hasMusic!: boolean;
  @ApiProperty({ type: PortalContactDto, nullable: true })
  contact!: PortalContactDto | null;
  @ApiProperty(text) rsvpUrl!: string | null;
  @ApiProperty() rsvpOpen!: boolean;
  @ApiProperty(text) albumUrl!: string | null;

  static from(v: MySiteView): MySiteDto {
    return { ...v, allergens: v.allergens.map((a) => AllergenDto.from(a)) };
  }
}

export class SiteInvitationInputDto {
  @ApiProperty({ description: 'El token del enlace de la invitación.' })
  @IsString()
  @MaxLength(64)
  token!: string;
}

export class SiteInvitationPersonDto {
  @ApiProperty() id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() hasAccount!: boolean;
}

export class SiteInvitationDto {
  @ApiProperty({ type: [SiteInvitationPersonDto] })
  people!: SiteInvitationPersonDto[];
}

export class SiteEmailDto {
  @ApiProperty({ example: 'carmen@correo.es' })
  @IsEmail({}, { message: 'Escribe un email válido.' })
  @MaxLength(255)
  email!: string;
}

export class SiteLoginDto extends SiteEmailDto {
  @ApiProperty()
  @IsString()
  @MaxLength(128)
  password!: string;
}

export class SiteRegisterDto extends SiteEmailDto {
  @ApiProperty() @IsString() @MaxLength(64) token!: string;
  @ApiProperty() @IsUUID() guestId!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8, { message: 'La contraseña necesita al menos 8 letras.' })
  @MaxLength(128)
  password!: string;
}

export class SiteResetDto {
  @ApiProperty() @IsString() @MaxLength(64) token!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8, { message: 'La contraseña necesita al menos 8 letras.' })
  @MaxLength(128)
  password!: string;
}

export class SiteMenuChoiceDto {
  @ApiProperty() @IsUUID() guestId!: string;
  @ApiProperty() @IsUUID() menuId!: string;
}

export class SiteSessionDto {
  @ApiProperty({ description: 'Va en la cabecera X-Guest-Session.' })
  session!: string;
}
