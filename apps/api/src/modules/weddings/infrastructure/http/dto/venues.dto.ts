import type { Shown } from '../../../application/use-cases/venues.use-cases';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type {
  VenueDetail,
  VenueListItem,
  VenueMember,
  VenueSpace,
} from '../../../application/ports/wedding-venue-repository.port';
import type { VenueAvailabilityItem } from '../../../application/use-cases/venues.use-cases';

const ROLES = ['MANAGER', 'STAFF'] as const;
const DAY_STATUS = ['FREE', 'HOLD', 'BOOKED'] as const;

/** `"true"`/`"false"` de la query a booleano. */
const toBool = ({ value }: { value: unknown }) =>
  value === undefined || value === ''
    ? undefined
    : value === true || value === 'true';

export class ListVenuesQueryDto {
  @ApiPropertyOptional({ description: 'Busca por nombre o localidad.' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  isActive?: boolean;
}

export class VenueAvailabilityQueryDto {
  @ApiProperty({ example: '2027-05-08', description: 'Día (AAAA-MM-DD).' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  @ApiPropertyOptional({
    description: 'Boda que no cuenta (al cambiar su fecha).',
  })
  @IsOptional()
  @IsString()
  exceptWeddingId?: string;
}

export class VenueInputDto {
  @ApiProperty({ example: 'Finca El Olivar' })
  @IsString()
  @MaxLength(160)
  name!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  legalName?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'CIF/NIF.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  taxId?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === '' ? null : value))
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
  address?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Toledo' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Aforo máximo.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  maxCapacity?: number | null;

  @ApiPropertyOptional({
    default: 800,
    description: 'Comisión en puntos básicos (800 = 8 %).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  commissionBps?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateVenueDto extends PartialType(VenueInputDto) {}

export class VenueDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() slug!: string;
  @ApiProperty({ type: String, nullable: true }) city!: string | null;
  @ApiProperty({ type: String, nullable: true }) address!: string | null;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: String, nullable: true }) phone!: string | null;
  @ApiProperty({ type: Number, nullable: true }) maxCapacity!: number | null;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: '`null` si quien pregunta no puede ver la comisión.',
  })
  commissionBps!: number | null;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() spacesCount!: number;
  @ApiProperty() membersCount!: number;
  @ApiProperty() upcomingWeddings!: number;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  nextWeddingDate!: string | null;
  @ApiProperty({ type: String, nullable: true }) contactName!: string | null;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;

  static from(v: Shown<VenueListItem>): VenueDto {
    return {
      id: v.id,
      name: v.name,
      slug: v.slug,
      city: v.city,
      address: v.address,
      email: v.email,
      phone: v.phone,
      maxCapacity: v.maxCapacity,
      commissionBps: v.commissionBps,
      isActive: v.isActive,
      spacesCount: v.spacesCount,
      membersCount: v.membersCount,
      upcomingWeddings: v.upcomingWeddings,
      nextWeddingDate: dateOnly(v.nextWeddingDate),
      contactName: v.contactName,
      createdAt: v.createdAt,
    };
  }
}

export class VenueDetailDto extends VenueDto {
  @ApiProperty({ type: String, nullable: true }) legalName!: string | null;
  @ApiProperty({ type: String, nullable: true }) taxId!: string | null;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: Date;

  static fromDetail(v: Shown<VenueDetail>): VenueDetailDto {
    return {
      ...VenueDto.from(v),
      legalName: v.legalName,
      taxId: v.taxId,
      description: v.description,
      updatedAt: v.updatedAt,
    };
  }
}

export class VenueSpaceInputDto {
  @ApiProperty({ example: 'Jardín de los olivos' })
  @IsString()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isIndoor?: boolean;

  @ApiPropertyOptional({ type: Number, nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  seatedCapacity?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  standingCapacity?: number | null;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateVenueSpaceDto extends PartialType(VenueSpaceInputDto) {}

export class VenueSpaceDto {
  @ApiProperty() id!: string;
  @ApiProperty() venueId!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty() isIndoor!: boolean;
  @ApiProperty({ type: Number, nullable: true }) seatedCapacity!: number | null;
  @ApiProperty({ type: Number, nullable: true }) standingCapacity!:
    | number
    | null;
  @ApiProperty() sortOrder!: number;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;

  static from(s: VenueSpace): VenueSpaceDto {
    return { ...s };
  }
}

export class DeleteSpaceResultDto {
  @ApiProperty({
    enum: ['deleted', 'deactivated'],
    description:
      'Si el espacio ya se usó en alguna boda se desactiva en vez de borrarse.',
  })
  result!: 'deleted' | 'deactivated';
}

export class InviteVenueMemberDto {
  @ApiProperty()
  @IsEmail({}, { message: 'Escribe un email válido.' })
  email!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string | null;

  @ApiPropertyOptional({ enum: ROLES, default: 'MANAGER' })
  @IsOptional()
  @IsIn(ROLES)
  role?: (typeof ROLES)[number];
}

export class VenueMemberDto {
  @ApiProperty() userId!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ type: String, nullable: true }) firstName!: string | null;
  @ApiProperty({ type: String, nullable: true }) lastName!: string | null;
  @ApiProperty({ enum: ROLES }) role!: (typeof ROLES)[number];
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastLoginAt!: Date | null;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;

  static from(m: VenueMember): VenueMemberDto {
    return { ...m };
  }
}

export class VenueAvailabilityDto {
  @ApiProperty() venueId!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) city!: string | null;
  @ApiProperty({ type: Number, nullable: true }) maxCapacity!: number | null;
  @ApiProperty({ enum: DAY_STATUS }) status!: (typeof DAY_STATUS)[number];

  static from(a: VenueAvailabilityItem): VenueAvailabilityDto {
    return { ...a };
  }
}

/** Fecha sin hora (las columnas DATE vuelven como medianoche UTC). */
export function dateOnly(d: Date | null): string | null {
  return d ? d.toISOString().slice(0, 10) : null;
}

/** "2027-05-08" → Date a medianoche UTC (lo que guarda una columna DATE). */
export function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
