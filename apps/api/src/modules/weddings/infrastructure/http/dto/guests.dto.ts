import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  Equals,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  dietText,
  GUEST_DIETS,
  type GuestDiet,
} from '../../../domain/services/diet';
import { MAX_MESSAGE } from '../../../domain/services/guests';
import type {
  AllergenRef,
  Guest,
  GuestGroup,
  GuestSummary,
} from '../../../application/ports/wedding-guest-repository.port';
import type {
  GuestListView,
  SendResult,
} from '../../../application/use-cases/guests.use-cases';
import type { RsvpView } from '../../../application/use-cases/rsvp.use-cases';
import { RsvpMusicDto } from './music.dto';
import { PortalInfoDto } from './portal.dto';

const AGE_GROUPS = ['ADULT', 'CHILD', 'BABY'] as const;
const RSVP = ['PENDING', 'ATTENDING', 'DECLINED'] as const;
const SIDES = ['PARTNER_A', 'PARTNER_B', 'BOTH'] as const;
const CHANNELS = ['WHATSAPP', 'EMAIL', 'SMS', 'PAPER'] as const;
const INVITATION_STATUSES = [
  'DRAFT',
  'SENT',
  'DELIVERED',
  'OPENED',
  'RESPONDED',
  'FAILED',
] as const;

const emptyToNull = ({ value }: { value: unknown }) =>
  value === '' ? null : value;
const iso = (d: Date | null) => (d ? d.toISOString() : null);
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

// ── Respuestas ───────────────────────────────────────────────────────────

export class AllergenDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'gluten' }) code!: string;
  @ApiProperty({ example: 'Gluten' }) name!: string;

  static from(a: AllergenRef): AllergenDto {
    return { id: a.id, code: a.code, name: a.name };
  }
}

export class GuestDto {
  @ApiProperty() id!: string;
  @ApiProperty() groupId!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty({ type: String, nullable: true }) lastName!: string | null;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: String, nullable: true }) phone!: string | null;
  @ApiProperty({ enum: AGE_GROUPS }) ageGroup!: (typeof AGE_GROUPS)[number];
  @ApiProperty({
    description: 'Acompañante añadido por el grupo al responder.',
  })
  isPlusOne!: boolean;
  @ApiProperty({ enum: RSVP }) rsvpStatus!: (typeof RSVP)[number];
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  respondedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) dietaryNotes!: string | null;
  @ApiProperty({ enum: GUEST_DIETS, nullable: true }) diet!: GuestDiet | null;
  @ApiProperty() isPregnant!: boolean;
  @ApiProperty() severeAllergy!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Alergias, dieta, embarazo e indicaciones, en una línea.',
  })
  dietSummary!: string | null;
  @ApiProperty({
    description:
      'Sus alergias o su dieta las apuntó otra persona y no las ha confirmado.',
  })
  dietToConfirm!: boolean;
  @ApiProperty() needsBus!: boolean;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
  @ApiProperty({ type: [AllergenDto] }) allergens!: AllergenDto[];
  @ApiProperty({ type: String, nullable: true }) menuId!: string | null;
  @ApiProperty({ type: String, nullable: true }) tableId!: string | null;
  @ApiProperty({ type: Number, nullable: true }) seatNumber!: number | null;

  static from(g: Guest): GuestDto {
    return {
      id: g.id,
      groupId: g.groupId,
      firstName: g.firstName,
      lastName: g.lastName,
      email: g.email,
      phone: g.phone,
      ageGroup: g.ageGroup,
      isPlusOne: g.isPlusOne,
      rsvpStatus: g.rsvpStatus,
      respondedAt: iso(g.respondedAt),
      dietaryNotes: g.dietaryNotes,
      diet: g.diet,
      isPregnant: g.isPregnant,
      severeAllergy: g.severeAllergy,
      dietSummary: dietText(g),
      dietToConfirm: g.healthNotedAt !== null,
      needsBus: g.needsBus,
      notes: g.notes,
      allergens: g.allergens.map((x) => AllergenDto.from(x)),
      menuId: g.menuId,
      tableId: g.tableId,
      seatNumber: g.seatNumber,
    };
  }
}

export class InvitationRefDto {
  @ApiProperty({ enum: CHANNELS }) channel!: (typeof CHANNELS)[number];
  @ApiProperty({ enum: INVITATION_STATUSES })
  status!: (typeof INVITATION_STATUSES)[number];
  @ApiProperty() isReminder!: boolean;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  sentAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  openedAt!: string | null;
}

export class GuestGroupDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'Familia García' }) name!: string;
  @ApiProperty({ enum: SIDES }) side!: (typeof SIDES)[number];
  @ApiProperty({ type: String, nullable: true }) contactName!: string | null;
  @ApiProperty({ type: String, nullable: true }) contactEmail!: string | null;
  @ApiProperty({ type: String, nullable: true }) contactPhone!: string | null;
  @ApiProperty() allowedPlusOnes!: number;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  respondedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) responseNote!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Enlace de confirmación del grupo. null para la finca.',
  })
  rsvpUrl!: string | null;
  @ApiProperty({ type: InvitationRefDto, nullable: true })
  lastInvitation!: InvitationRefDto | null;
  @ApiProperty() invitationsSent!: number;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  detailsSentAt!: string | null;
  @ApiProperty({ type: [GuestDto] }) guests!: GuestDto[];

  static from(g: GuestGroup & { rsvpUrl: string | null }): GuestGroupDto {
    return {
      id: g.id,
      name: g.name,
      side: g.side,
      contactName: g.contactName,
      contactEmail: g.contactEmail,
      contactPhone: g.contactPhone,
      allowedPlusOnes: g.allowedPlusOnes,
      respondedAt: iso(g.respondedAt),
      responseNote: g.responseNote,
      rsvpUrl: g.rsvpUrl,
      detailsSentAt: iso(g.detailsSentAt),
      lastInvitation: g.lastInvitation
        ? {
            ...g.lastInvitation,
            sentAt: iso(g.lastInvitation.sentAt),
            openedAt: iso(g.lastInvitation.openedAt),
          }
        : null,
      invitationsSent: g.invitationsSent,
      guests: g.guests.map((x) => GuestDto.from(x)),
    };
  }
}

export class GuestSummaryDto {
  @ApiProperty() groups!: number;
  @ApiProperty() guests!: number;
  @ApiProperty() attending!: number;
  @ApiProperty() declined!: number;
  @ApiProperty() pending!: number;
  @ApiProperty({ description: 'Adultos que no han dicho que no.' })
  adults!: number;
  @ApiProperty() children!: number;
  @ApiProperty() babies!: number;
  @ApiProperty({ description: 'Confirmados que van en el autobús.' })
  needsBus!: number;
  @ApiProperty({ description: 'Con alergias o adaptaciones de menú.' })
  withDiet!: number;
  @ApiProperty({
    description: 'De esos, sin confirmar por el propio invitado.',
  })
  dietToConfirm!: number;
  @ApiProperty() groupsInvited!: number;
  @ApiProperty() groupsOpened!: number;
  @ApiProperty() groupsResponded!: number;

  static from(s: GuestSummary): GuestSummaryDto {
    return { ...s };
  }
}

export class GuestListDto {
  @ApiProperty({ description: 'Puede editar la lista y enviar invitaciones.' })
  canEdit!: boolean;
  @ApiProperty({ description: 'Puede enviar invitaciones.' }) canSend!: boolean;
  @ApiProperty() canDelete!: boolean;
  @ApiProperty({
    description:
      'Si no, los teléfonos y correos vienen vacíos aunque los haya.',
  })
  canSeeContacts!: boolean;
  @ApiProperty({
    description: 'Si no, las alergias y dietas vienen vacías aunque las haya.',
  })
  canSeeDiets!: boolean;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  rsvpDeadline!: string | null;
  @ApiProperty({ type: GuestSummaryDto }) summary!: GuestSummaryDto;
  @ApiProperty({ type: [GuestGroupDto] }) groups!: GuestGroupDto[];

  static from(v: GuestListView): GuestListDto {
    return {
      canEdit: v.canEdit,
      canSend: v.canSend,
      canDelete: v.canDelete,
      canSeeContacts: v.canSeeContacts,
      canSeeDiets: v.canSeeDiets,
      rsvpDeadline: day(v.rsvpDeadline),
      summary: GuestSummaryDto.from(v.summary),
      groups: v.groups.map((x) => GuestGroupDto.from(x)),
    };
  }
}

export class ImportResultDto {
  @ApiProperty() groups!: number;
  @ApiProperty() guests!: number;
}

export class SendResultDto {
  @ApiProperty() groupId!: string;
  @ApiProperty() groupName!: string;
  @ApiProperty({ enum: ['SENT', 'SKIPPED', 'FAILED'] })
  result!: 'SENT' | 'SKIPPED' | 'FAILED';
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'WhatsApp: enlace wa.me con el mensaje escrito.',
  })
  whatsappUrl!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Con `prepare`: el mensaje de este grupo.',
  })
  text!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Con `prepare`: el mensaje con `{nombres}` y `{enlace}` sin rellenar.',
  })
  template!: string | null;

  static from(r: SendResult): SendResultDto {
    return { ...r };
  }
}

// ── Peticiones ───────────────────────────────────────────────────────────

export class GuestInputDto {
  @ApiProperty({ example: 'Ana' })
  @IsString()
  @MaxLength(100)
  firstName!: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'García' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  lastName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(emptyToNull)
  @IsEmail({}, { message: 'Escribe un email válido.' })
  email?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @ApiPropertyOptional({ enum: AGE_GROUPS })
  @IsOptional()
  @IsIn(AGE_GROUPS)
  ageGroup?: (typeof AGE_GROUPS)[number];

  @ApiPropertyOptional({
    enum: RSVP,
    description: 'Para apuntar a mano una respuesta (p. ej. por teléfono).',
  })
  @IsOptional()
  @IsIn(RSVP)
  rsvpStatus?: (typeof RSVP)[number];

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  dietaryNotes?: string | null;

  @ApiPropertyOptional({ enum: GUEST_DIETS, nullable: true })
  @IsOptional()
  @IsIn(GUEST_DIETS)
  diet?: GuestDiet | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPregnant?: boolean;

  @ApiPropertyOptional({ description: 'Alguna de sus alergias es grave.' })
  @IsOptional()
  @IsBoolean()
  severeAllergy?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  needsBus?: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  allergenIds?: string[];

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Menú de la boda asignado.',
  })
  @IsOptional()
  @IsUUID()
  menuId?: string | null;
}

export class UpdateGuestDto extends PartialType(GuestInputDto) {}

export class GuestGroupInputDto {
  @ApiProperty({ example: 'Familia García' })
  @IsString()
  @MaxLength(160)
  name!: string;

  @ApiPropertyOptional({ enum: SIDES })
  @IsOptional()
  @IsIn(SIDES)
  side?: (typeof SIDES)[number];

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  contactName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(emptyToNull)
  @IsEmail({}, { message: 'Escribe un email válido.' })
  contactEmail?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  contactPhone?: string | null;

  @ApiPropertyOptional({ description: 'Acompañantes que pueden añadir.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  allowedPlusOnes?: number;

  @ApiPropertyOptional({ type: [GuestInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => GuestInputDto)
  guests?: GuestInputDto[];
}

export class UpdateGuestGroupDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional({ enum: SIDES })
  @IsOptional()
  @IsIn(SIDES)
  side?: (typeof SIDES)[number];

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  contactName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(emptyToNull)
  @IsEmail({}, { message: 'Escribe un email válido.' })
  contactEmail?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  contactPhone?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  allowedPlusOnes?: number;
}

export class SheetGroupDto extends GuestGroupInputDto {
  @ApiProperty({ type: [GuestInputDto] })
  declare guests: GuestInputDto[];

  @ApiProperty({
    type: [GuestGroupInputDto],
    nullable: true,
    description:
      'Si es demasiado grande para una sola invitación, el mismo grupo repartido. Se manda uno u otro.',
  })
  split!: GuestGroupInputDto[] | null;
}

export class GuestSheetDto {
  @ApiProperty({ type: [SheetGroupDto] }) groups!: SheetGroupDto[];
  @ApiProperty({
    type: [GuestGroupInputDto],
    description:
      'Se llaman igual que alguien de la boda: solo se añaden si se pide.',
  })
  existing!: GuestGroupInputDto[];

  @ApiProperty({
    type: [String],
    description: 'Están en la boda y no salen en el archivo. No se borran.',
  })
  missing!: string[];
  @ApiProperty({ type: [String] }) warnings!: string[];
  @ApiProperty({
    type: [String],
    description: 'Columnas del archivo que no se han usado.',
  })
  ignored!: string[];
}

export class ImportGuestsDto {
  @ApiProperty({ type: [GuestGroupInputDto] })
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => GuestGroupInputDto)
  groups!: GuestGroupInputDto[];
}

export class SendInvitationsDto {
  @ApiProperty({ enum: ['EMAIL', 'WHATSAPP'] })
  @IsIn(['EMAIL', 'WHATSAPP'])
  channel!: 'EMAIL' | 'WHATSAPP';

  @ApiPropertyOptional({
    type: [String],
    description: 'Grupos a los que enviar. Vacío = todos.',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  groupIds?: string[];

  @ApiPropertyOptional({
    description: 'Recordatorio: solo a los grupos que no han respondido.',
  })
  @IsOptional()
  @IsBoolean()
  reminder?: boolean;

  @ApiPropertyOptional({
    description:
      'Los detalles de la boda: solo a los grupos en los que viene alguien.',
  })
  @IsOptional()
  @IsBoolean()
  details?: boolean;

  @ApiPropertyOptional({
    description:
      'Pedir que confirmen las alergias y dietas que apuntó otra persona.',
  })
  @IsOptional()
  @IsBoolean()
  diets?: boolean;

  @ApiPropertyOptional({
    description: 'Devuelve los mensajes escritos sin enviar ni apuntar nada.',
  })
  @IsOptional()
  @IsBoolean()
  prepare?: boolean;

  @ApiPropertyOptional({
    maxLength: MAX_MESSAGE,
    description:
      'Mensaje cambiado a mano. `{nombres}` y `{enlace}` se rellenan en cada grupo.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_MESSAGE)
  message?: string;

  @ApiPropertyOptional({
    description:
      'Ya lo ha mandado quien lo copió: solo se apunta como enviado por WhatsApp.',
  })
  @IsOptional()
  @IsBoolean()
  copied?: boolean;
}

// ── RSVP público ─────────────────────────────────────────────────────────

export class RsvpWeddingDto {
  @ApiProperty({ example: 'Lucía y Marcos' }) coupleNames!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  date!: string | null;
  @ApiProperty({ type: String, nullable: true }) venueName!: string | null;
  @ApiProperty({ type: String, nullable: true }) venueCity!: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  rsvpDeadline!: string | null;
}

export class RsvpGroupDto {
  @ApiProperty() name!: string;
  @ApiProperty() allowedPlusOnes!: number;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  respondedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) responseNote!: string | null;
  @ApiProperty({
    description: 'Ya consintió que se guarden sus alergias y dietas.',
  })
  healthConsent!: boolean;
}

export class RsvpGuestDto {
  @ApiProperty() id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty({ type: String, nullable: true }) lastName!: string | null;
  @ApiProperty({ enum: AGE_GROUPS }) ageGroup!: (typeof AGE_GROUPS)[number];
  @ApiProperty() isPlusOne!: boolean;
  @ApiProperty({ enum: RSVP }) rsvpStatus!: (typeof RSVP)[number];
  @ApiProperty({ type: String, nullable: true }) dietaryNotes!: string | null;
  @ApiProperty({ enum: GUEST_DIETS, nullable: true }) diet!: GuestDiet | null;
  @ApiProperty() isPregnant!: boolean;
  @ApiProperty() severeAllergy!: boolean;
  @ApiProperty({
    description: 'Lo apuntó otra persona y falta que lo confirmen.',
  })
  healthPending!: boolean;
  @ApiProperty() needsBus!: boolean;
  @ApiProperty({ type: [String] }) allergenIds!: string[];
}

export class RsvpSiteDto {
  @ApiProperty() url!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Para crear su cuenta con esta invitación.',
  })
  accountUrl!: string | null;
}

export class RsvpViewDto {
  @ApiProperty({ type: RsvpWeddingDto }) wedding!: RsvpWeddingDto;
  @ApiProperty({ type: RsvpGroupDto }) group!: RsvpGroupDto;
  @ApiProperty({ type: [RsvpGuestDto] }) guests!: RsvpGuestDto[];
  @ApiProperty({ type: [AllergenDto] }) allergens!: AllergenDto[];
  @ApiProperty({ description: 'false si el plazo para responder terminó.' })
  isOpen!: boolean;
  @ApiProperty({ description: 'Se devuelve al enviar la respuesta.' })
  version!: string;
  @ApiProperty({ description: 'La boda ya ha pasado.' }) isOver!: boolean;
  @ApiProperty({ description: 'Es el ejemplo para los novios.' })
  isPreview!: boolean;
  @ApiProperty({
    type: PortalInfoDto,
    nullable: true,
    description: 'null si nadie del grupo viene o la boda ya ha pasado.',
  })
  info!: PortalInfoDto | null;
  @ApiProperty({
    type: RsvpSiteDto,
    nullable: true,
    description: 'La web de la boda, si está publicada.',
  })
  site!: RsvpSiteDto | null;
  @ApiProperty({
    type: RsvpMusicDto,
    nullable: true,
    description: 'Para pedir canciones; null si ahora no puede.',
  })
  music!: RsvpMusicDto | null;

  static from(v: RsvpView): RsvpViewDto {
    return {
      wedding: {
        ...v.wedding,
        date: day(v.wedding.date),
        rsvpDeadline: day(v.wedding.rsvpDeadline),
      },
      group: { ...v.group, respondedAt: iso(v.group.respondedAt) },
      guests: v.guests,
      allergens: v.allergens.map((x) => AllergenDto.from(x)),
      isOpen: v.isOpen,
      version: v.version,
      isOver: v.isOver,
      isPreview: v.isPreview,
      info: v.info && PortalInfoDto.from(v.info),
      site: v.site,
      music: v.music,
    };
  }
}

export class RsvpGuestAnswerDto {
  @ApiProperty()
  @IsUUID()
  id!: string;

  @ApiProperty()
  @IsBoolean()
  attending!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  dietaryNotes?: string | null;

  @ApiPropertyOptional({ enum: GUEST_DIETS, nullable: true })
  @IsOptional()
  @IsIn(GUEST_DIETS)
  diet?: GuestDiet | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPregnant?: boolean;

  @ApiPropertyOptional({ description: 'Alguna de sus alergias es grave.' })
  @IsOptional()
  @IsBoolean()
  severeAllergy?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  needsBus?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  allergenIds?: string[];
}

export class RsvpPlusOneDto {
  @ApiPropertyOptional({
    description:
      'El acompañante de la respuesta anterior: conserva su menú y su mesa.',
  })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(100)
  firstName!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  lastName?: string | null;

  @ApiPropertyOptional({ enum: AGE_GROUPS })
  @IsOptional()
  @IsIn(AGE_GROUPS)
  ageGroup?: (typeof AGE_GROUPS)[number];

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  dietaryNotes?: string | null;

  @ApiPropertyOptional({ enum: GUEST_DIETS, nullable: true })
  @IsOptional()
  @IsIn(GUEST_DIETS)
  diet?: GuestDiet | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPregnant?: boolean;

  @ApiPropertyOptional({ description: 'Alguna de sus alergias es grave.' })
  @IsOptional()
  @IsBoolean()
  severeAllergy?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  needsBus?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  allergenIds?: string[];
}

export class RsvpConfirmDietsDto {
  @ApiProperty({
    description:
      'La de la vista que han leído. Si ha cambiado desde entonces, 409.',
  })
  @IsString()
  @MaxLength(64)
  version!: string;

  @ApiProperty({ description: 'Permiso para guardar estos datos de salud.' })
  @Equals(true, {
    message: 'Para guardarlo necesitamos vuestro consentimiento.',
  })
  healthConsent!: boolean;
}

export class RsvpSubmitDto {
  @ApiProperty({ type: [RsvpGuestAnswerDto] })
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => RsvpGuestAnswerDto)
  guests!: RsvpGuestAnswerDto[];

  @ApiPropertyOptional({ type: [RsvpPlusOneDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => RsvpPlusOneDto)
  plusOnes?: RsvpPlusOneDto[];

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string | null;

  @ApiPropertyOptional({
    description:
      'Obligatorio en `true` si alguien indica alergias, dieta o embarazo.',
  })
  @IsOptional()
  @IsBoolean()
  healthConsent?: boolean;

  @ApiPropertyOptional({
    description:
      'La de la vista cargada. Si el grupo ha cambiado desde entonces, 409.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  version?: string;
}
