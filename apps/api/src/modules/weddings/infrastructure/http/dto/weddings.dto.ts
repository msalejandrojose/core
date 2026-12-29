import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import type { WeddingSpecial } from '../../../domain/services/specials';
import {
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
} from 'class-validator';
import type {
  WeddingDetail,
  WeddingListItem,
  WeddingPack,
  WeddingPerson,
} from '../../../application/ports/wedding-repository.port';
import type { LegalGate } from '../../../application/use-cases/legal.use-cases';
import type { WeddingContext } from '../../../application/use-cases/weddings.use-cases';
import { WEDDING_STATUSES } from '../../../domain/services/wedding-actor';
import { LegalGateDto } from './legal.dto';
import { dateOnly } from './venues.dto';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PROFILES = ['PLANNER', 'VENUE', 'COUPLE', 'CATERER'] as const;

const emptyToNull = ({ value }: { value: unknown }) =>
  value === '' ? null : value;

// ── Respuestas ───────────────────────────────────────────────────────────

export class WeddingPersonDto {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ type: String, nullable: true }) firstName!: string | null;
  @ApiProperty({ type: String, nullable: true }) lastName!: string | null;

  static from(p: WeddingPerson): WeddingPersonDto {
    return {
      id: p.id,
      email: p.email,
      firstName: p.firstName,
      lastName: p.lastName,
    };
  }
}

export class WeddingVenueRefDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) city!: string | null;
}

export class WeddingListItemDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'Lucía & Marcos' }) title!: string;
  @ApiProperty() partnerAName!: string;
  @ApiProperty() partnerBName!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) date!:
    | string
    | null;
  @ApiProperty({ enum: WEDDING_STATUSES })
  status!: (typeof WEDDING_STATUSES)[number];
  @ApiProperty({ type: WeddingVenueRefDto, nullable: true })
  venue!: WeddingVenueRefDto | null;
  @ApiProperty({ type: WeddingPersonDto, nullable: true })
  coordinator!: WeddingPersonDto | null;
  @ApiProperty({ type: Number, nullable: true }) estimatedGuests!:
    | number
    | null;
  @ApiProperty() guestsTotal!: number;
  @ApiProperty() guestsAttending!: number;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Presupuesto de la pareja en céntimos. null para la finca.',
  })
  budgetTargetCents!: number | null;
  @ApiProperty() tasksTotal!: number;
  @ApiProperty() tasksDone!: number;
  @ApiProperty({ description: 'Sin hacer y con la fecha límite pasada.' })
  tasksLate!: number;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;

  static from(w: WeddingListItem): WeddingListItemDto {
    return {
      id: w.id,
      title: w.title,
      partnerAName: w.partnerAName,
      partnerBName: w.partnerBName,
      date: dateOnly(w.date),
      status: w.status,
      venue: w.venue,
      coordinator: w.coordinator ? WeddingPersonDto.from(w.coordinator) : null,
      estimatedGuests: w.estimatedGuests,
      guestsTotal: w.guestsTotal,
      guestsAttending: w.guestsAttending,
      budgetTargetCents: w.budgetTargetCents,
      tasksTotal: w.tasksTotal,
      tasksDone: w.tasksDone,
      tasksLate: w.tasksLate,
      createdAt: w.createdAt,
    };
  }
}

export class WeddingPackRefDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() priceCents!: number;
}

export class WeddingCatererRefDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class WeddingCoupleMemberDto extends WeddingPersonDto {
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastLoginAt!: Date | null;
}

export class WeddingSpaceBookingDto {
  @ApiProperty() id!: string;
  @ApiProperty() spaceId!: string;
  @ApiProperty() spaceName!: string;
  @ApiProperty() purpose!: string;
  @ApiProperty({ type: String, format: 'date-time' }) startsAt!: Date;
  @ApiProperty({ type: String, format: 'date-time' }) endsAt!: Date;
}

export class WeddingVenueHoldDto {
  @ApiProperty({ enum: ['HOLD', 'BOOKED'] }) status!: 'HOLD' | 'BOOKED';
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  holdUntil!: Date | null;
}

export class WeddingDetailDto extends WeddingListItemDto {
  @ApiProperty({ type: String, nullable: true }) contactEmail!: string | null;
  @ApiProperty({ type: String, nullable: true }) contactPhone!: string | null;
  @ApiProperty({ type: String, nullable: true }) partnerALastName!:
    | string
    | null;
  @ApiProperty({ type: String, nullable: true }) partnerBLastName!:
    | string
    | null;
  @ApiProperty({ type: String, nullable: true }) partnerBEmail!: string | null;
  @ApiProperty({ type: String, nullable: true }) partnerBPhone!: string | null;
  @ApiProperty({ type: String, nullable: true }) leadSource!: string | null;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) rsvpDeadline!:
    | string
    | null;
  @ApiProperty({ type: String, nullable: true }) publicSlug!: string | null;
  @ApiProperty({ type: WeddingPackRefDto, nullable: true })
  pack!: WeddingPackRefDto | null;
  @ApiProperty({ type: [WeddingCoupleMemberDto] })
  couple!: WeddingCoupleMemberDto[];
  @ApiProperty({ type: WeddingCatererRefDto, nullable: true })
  caterer!: WeddingCatererRefDto | null;
  @ApiProperty() guestsDeclined!: number;
  @ApiProperty() guestsPending!: number;
  @ApiProperty({ type: [WeddingSpaceBookingDto] })
  spaceBookings!: WeddingSpaceBookingDto[];
  @ApiProperty({ type: WeddingVenueHoldDto, nullable: true })
  venueHold!: WeddingVenueHoldDto | null;
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Cuándo se borraron los datos por el plazo de conservación.',
  })
  dataErasedAt!: Date | null;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: Date;

  static fromDetail(w: WeddingDetail): WeddingDetailDto {
    return {
      ...WeddingListItemDto.from(w),
      contactEmail: w.contactEmail,
      contactPhone: w.contactPhone,
      partnerALastName: w.partnerALastName,
      partnerBLastName: w.partnerBLastName,
      partnerBEmail: w.partnerBEmail,
      partnerBPhone: w.partnerBPhone,
      leadSource: w.leadSource,
      notes: w.notes,
      rsvpDeadline: dateOnly(w.rsvpDeadline),
      publicSlug: w.publicSlug,
      pack: w.pack,
      caterer: w.caterer,
      couple: w.couple.map((c) => ({
        ...WeddingPersonDto.from(c),
        lastLoginAt: c.lastLoginAt,
      })),
      guestsDeclined: w.guestsDeclined,
      guestsPending: w.guestsPending,
      spaceBookings: w.spaceBookings,
      venueHold: w.venueHold,
      dataErasedAt: w.dataErasedAt,
      updatedAt: w.updatedAt,
    };
  }
}

export class WeddingStatusCountsDto {
  @ApiProperty() INQUIRY!: number;
  @ApiProperty() BOOKED!: number;
  @ApiProperty() CELEBRATED!: number;
  @ApiProperty() CLOSED!: number;
  @ApiProperty() CANCELLED!: number;
}

export class WeddingPackDto {
  @ApiProperty() id!: string;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ description: 'Precio sin IVA, en céntimos.' })
  priceCents!: number;

  static from(p: WeddingPack): WeddingPackDto {
    return { ...p };
  }
}

export class WeddingContextVenueDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ enum: ['MANAGER', 'STAFF'] }) role!: 'MANAGER' | 'STAFF';
}

export class WeddingContextWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) date!:
    | string
    | null;
}

const ACCESS = ['NONE', 'READ', 'WRITE'] as const;

export class PlannerAreasDto {
  @ApiProperty({
    enum: ACCESS,
    description: 'Bodas, tareas, documentos, menús…',
  })
  weddings!: (typeof ACCESS)[number];
  @ApiProperty({ enum: ACCESS, description: 'Invitados y plano de mesas.' })
  guests!: (typeof ACCESS)[number];
  @ApiProperty({ enum: ACCESS, description: 'Presupuestos, pagos y facturas.' })
  finance!: (typeof ACCESS)[number];
  @ApiProperty({ enum: ACCESS, description: 'Fincas y contratos.' })
  venues!: (typeof ACCESS)[number];
  @ApiProperty({ enum: ACCESS }) messages!: (typeof ACCESS)[number];
  @ApiProperty({ enum: ACCESS, description: 'Gestionar el equipo.' })
  team!: (typeof ACCESS)[number];
}

export class PlannerSpecialsDto implements Record<WeddingSpecial, boolean> {
  @ApiProperty() signatures!: boolean;
  @ApiProperty() history!: boolean;
  @ApiProperty() contacts!: boolean;
  @ApiProperty() diets!: boolean;
  @ApiProperty() invitations!: boolean;
  @ApiProperty() deleteGuests!: boolean;
  @ApiProperty() payments!: boolean;
  @ApiProperty() issueInvoices!: boolean;
  @ApiProperty() deletePayments!: boolean;
  @ApiProperty() commission!: boolean;
}

export class PlannerPermissionsDto {
  @ApiProperty({ description: 'Ve todas las bodas o solo las que lleva.' })
  allWeddings!: boolean;
  @ApiProperty({
    type: [String],
    nullable: true,
    description: 'Ids de las bodas que lleva. null = todas.',
  })
  weddingIds!: string[] | null;
  @ApiProperty({ type: PlannerAreasDto }) areas!: PlannerAreasDto;
  @ApiProperty({
    type: PlannerSpecialsDto,
    description: 'Permisos especiales, ya con el nivel de su área.',
  })
  specials!: PlannerSpecialsDto;
}

export class WeddingContextDto {
  @ApiProperty({ type: WeddingPersonDto }) user!: WeddingPersonDto;
  @ApiProperty({ enum: PROFILES, isArray: true })
  profiles!: (typeof PROFILES)[number][];
  @ApiProperty({
    enum: PROFILES,
    nullable: true,
    description:
      'Vista por defecto. null = el usuario no tiene acceso a bodas.',
  })
  primaryProfile!: (typeof PROFILES)[number] | null;
  @ApiProperty({ description: 'Puede dar de alta y editar bodas y fincas.' })
  canManage!: boolean;
  @ApiProperty({ description: 'Puede configurar los agentes de IA.' })
  canManageAgents!: boolean;
  @ApiProperty({ type: PlannerPermissionsDto })
  permissions!: PlannerPermissionsDto;
  @ApiProperty({ type: [WeddingContextVenueDto] })
  venues!: WeddingContextVenueDto[];
  @ApiProperty({ type: [WeddingContextWeddingDto] })
  weddings!: WeddingContextWeddingDto[];
  @ApiProperty({ type: LegalGateDto }) legal!: LegalGateDto;
  @ApiProperty({
    type: [WeddingCatererRefDto],
    description: 'Caterings en cuyo equipo está.',
  })
  caterers!: WeddingCatererRefDto[];
  @ApiProperty({ description: 'Los caterings entran con cuenta propia.' })
  catererAccounts!: boolean;

  static from(c: WeddingContext, legal: LegalGate): WeddingContextDto {
    return {
      ...c,
      legal: LegalGateDto.from(legal),
      user: WeddingPersonDto.from(c.user),
      weddings: c.weddings.map((w) => ({ ...w, date: dateOnly(w.date) })),
    };
  }
}

// ── Peticiones ───────────────────────────────────────────────────────────

export class ListWeddingsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 25, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 25;

  @ApiPropertyOptional({
    enum: WEDDING_STATUSES,
    isArray: true,
    description:
      'Uno o varios estados (`?status=INQUIRY&status=BOOKED` o separados por comas).',
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === undefined
      ? undefined
      : (Array.isArray(value) ? value : String(value).split(','))
          .map((v: string) => v.trim())
          .filter(Boolean),
  )
  @IsArray()
  @IsIn(WEDDING_STATUSES, { each: true })
  status?: (typeof WEDDING_STATUSES)[number][];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  venueId?: string;

  @ApiPropertyOptional({ description: 'Busca por pareja, email o finca.' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ example: '2027-01-01' })
  @IsOptional()
  @Matches(DATE_RE)
  from?: string;

  @ApiPropertyOptional({ example: '2027-12-31' })
  @IsOptional()
  @Matches(DATE_RE)
  to?: string;
}

export class CreateWeddingDto {
  // Paso 1 · Pareja
  @ApiProperty({ example: 'Lucía' })
  @IsString()
  @MaxLength(120)
  partnerAName!: string;

  @ApiProperty({ example: 'Marcos' })
  @IsString()
  @MaxLength(120)
  partnerBName!: string;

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

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  partnerALastName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  partnerBLastName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(emptyToNull)
  @IsEmail({}, { message: 'Escribe un email válido.' })
  partnerBEmail?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  partnerBPhone?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Instagram' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  leadSource?: string | null;

  // Paso 2 · Fecha y finca
  @ApiPropertyOptional({ type: String, nullable: true, example: '2027-05-08' })
  @IsOptional()
  @Transform(emptyToNull)
  @Matches(DATE_RE)
  date?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5000)
  estimatedGuests?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  venueId?: string | null;

  // Paso 3 · Paquete y presupuesto
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  packId?: string | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'En céntimos.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  budgetTargetCents?: number | null;

  // Paso 4 · Equipo y accesos
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  coordinatorId?: string | null;

  @ApiPropertyOptional({
    default: false,
    description: 'Manda a la pareja el enlace a su app.',
  })
  @IsOptional()
  @IsBoolean()
  inviteCouple?: boolean;

  @ApiPropertyOptional({
    default: false,
    description: 'Pide la fecha a la finca como reserva provisional (14 días).',
  })
  @IsOptional()
  @IsBoolean()
  requestVenueHold?: boolean;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description:
      'Presupuesto firmado de la finca del que sale: hereda la fecha reservada.',
  })
  @IsOptional()
  @IsUUID()
  offerId?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string | null;
}

export class UpdateWeddingDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description:
      'Catering de la boda (proveedor de esa categoría). Su equipo verá los menús, alergias y mesas que se entreguen.',
  })
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  catererId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  partnerAName?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  partnerBName?: string;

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

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  partnerALastName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  partnerBLastName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(emptyToNull)
  @IsEmail({}, { message: 'Escribe un email válido.' })
  partnerBEmail?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  partnerBPhone?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  leadSource?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: '2027-05-08' })
  @IsOptional()
  @Transform(emptyToNull)
  @Matches(DATE_RE)
  date?: string | null;

  @ApiPropertyOptional({ enum: WEDDING_STATUSES })
  @IsOptional()
  @IsIn(WEDDING_STATUSES)
  status?: (typeof WEDDING_STATUSES)[number];

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  venueId?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  packId?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  coordinatorId?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5000)
  estimatedGuests?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  budgetTargetCents?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: '2027-04-01' })
  @IsOptional()
  @Transform(emptyToNull)
  @Matches(DATE_RE)
  rsvpDeadline?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string | null;
}

export class InvitePartnerDto {
  @ApiProperty({ description: 'Email de la otra persona de la pareja.' })
  @IsEmail({}, { message: 'Escribe un email válido.' })
  email!: string;
}

export class InviteCoupleDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description:
      'Email al que invitar. Vacío = el email de contacto de la boda.',
  })
  @IsOptional()
  @Transform(emptyToNull)
  @IsEmail({}, { message: 'Escribe un email válido.' })
  email?: string | null;
}
