import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import type {
  DayActionsResult,
  DayView,
  SupplierDayView,
} from '../../../application/use-cases/day.use-cases';
import { MAX_DELAY_MIN } from '../../../domain/services/day';
import { SupplierMusicDto } from './music.dto';
import { TimelineSpaceDto, TimelineSupplierDto } from './planning.dto';

const STATES = ['PENDING', 'LATE', 'LIVE', 'DONE'] as const;
const ACTIONS = ['START', 'FINISH', 'REOPEN', 'DELAY'] as const;
const EVENTS = [...ACTIONS, 'SUPPLIER_ARRIVED'] as const;
const PARTY_ROLES = ['PLANNER', 'VENUE', 'COUPLE'] as const;

const iso = (d: Date | null) => d?.toISOString() ?? null;
const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

export class DayItemDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'Ceremonia' }) title!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ type: TimelineSpaceDto, nullable: true })
  space!: TimelineSpaceDto | null;
  @ApiProperty({ type: String, nullable: true }) location!: string | null;
  @ApiProperty({ enum: PARTY_ROLES, nullable: true })
  responsible!: (typeof PARTY_ROLES)[number] | null;
  @ApiProperty({ type: TimelineSupplierDto, nullable: true })
  supplier!: TimelineSupplierDto | null;
  @ApiProperty({
    enum: STATES,
    description:
      'LATE: debería haber empezado hace más de 5 minutos y nadie lo ha marcado.',
  })
  state!: (typeof STATES)[number];
  @ApiProperty({ format: 'date-time', description: 'Hora del plan.' })
  startsAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  endsAt!: string | null;
  @ApiProperty({
    format: 'date-time',
    description: 'Plan más retraso, o la hora real si ya ha empezado.',
  })
  expectedStartsAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  expectedEndsAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  startedAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  finishedAt!: string | null;
  @ApiProperty({ description: 'Minutos movidos respecto al plan.' })
  delayMin!: number;
}

export class DaySupplierDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Solo para el equipo organizador.',
  })
  phone!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  arrivedAt!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Enlace para compartir, si se ha creado.',
  })
  url!: string | null;
}

export class DayEventDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: EVENTS }) type!: (typeof EVENTS)[number];
  @ApiProperty({ description: 'Momento o proveedor.' }) label!: string;
  @ApiProperty({ type: Number, nullable: true }) minutes!: number | null;
  @ApiProperty({ type: String, nullable: true }) by!: string | null;
  @ApiProperty({ format: 'date-time' }) at!: string;
}

export class WeddingDayDto {
  @ApiProperty({ format: 'date-time', description: 'Hora del servidor.' })
  now!: string;
  @ApiProperty({ description: 'Es el día (con 24 h de margen).' })
  open!: boolean;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  opensAt!: string | null;
  @ApiProperty({ description: 'Puede marcar qué empieza y acaba.' })
  canRun!: boolean;
  @ApiProperty({ description: 'Puede mover las horas.' }) canDelay!: boolean;
  @ApiProperty({ description: 'Puede dar enlaces a proveedores.' })
  canShare!: boolean;
  @ApiProperty({ type: [DayItemDto] }) items!: DayItemDto[];
  @ApiProperty({ type: [DaySupplierDto] }) suppliers!: DaySupplierDto[];
  @ApiProperty({ type: [DayEventDto] }) events!: DayEventDto[];

  static from(v: DayView): WeddingDayDto {
    return {
      now: v.now.toISOString(),
      open: v.open,
      opensAt: iso(v.opensAt),
      canRun: v.canRun,
      canDelay: v.canDelay,
      canShare: v.canShare,
      items: v.items.map((i) => ({
        id: i.id,
        title: i.title,
        description: i.description,
        space: i.space,
        location: i.location,
        responsible: i.responsible,
        supplier: i.supplier,
        state: i.state,
        startsAt: i.startsAt.toISOString(),
        endsAt: iso(i.endsAt),
        expectedStartsAt: i.expectedStartsAt.toISOString(),
        expectedEndsAt: iso(i.expectedEndsAt),
        startedAt: iso(i.startedAt),
        finishedAt: iso(i.finishedAt),
        delayMin: i.delayMin,
      })),
      suppliers: v.suppliers.map((s) => ({
        ...s,
        arrivedAt: iso(s.arrivedAt),
      })),
      events: v.events.map((e) => ({ ...e, at: e.at.toISOString() })),
    };
  }
}

export class DayActionDto {
  @ApiProperty({
    format: 'uuid',
    description: 'Lo genera el dispositivo: reenviar la misma no la repite.',
  })
  @IsUUID()
  id!: string;
  @ApiProperty({ enum: ACTIONS })
  @IsIn(ACTIONS)
  type!: (typeof ACTIONS)[number];
  @ApiProperty({ format: 'uuid' }) @IsUUID() itemId!: string;
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Solo en DELAY. Negativo para adelantar.',
  })
  @IsOptional()
  @IsInt()
  @Min(-MAX_DELAY_MIN)
  @Max(MAX_DELAY_MIN)
  minutes?: number | null;
  @ApiProperty({ format: 'date-time', description: 'Hora del dispositivo.' })
  @IsDateString()
  at!: string;
}

export class DayActionsDto {
  @ApiProperty({ type: [DayActionDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => DayActionDto)
  actions!: DayActionDto[];
}

export class DayRejectedDto {
  @ApiProperty() id!: string;
  @ApiProperty() reason!: string;
}

export class DayActionsResultDto {
  @ApiProperty({ type: WeddingDayDto }) day!: WeddingDayDto;
  @ApiProperty({
    type: [DayRejectedDto],
    description: 'Acciones que ya no encajaban; el resto sí se aplicó.',
  })
  rejected!: DayRejectedDto[];

  static from(r: DayActionsResult): DayActionsResultDto {
    return { day: WeddingDayDto.from(r.day), rejected: r.rejected };
  }
}

export class SupplierArrivedDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() id!: string;
  @ApiProperty({ format: 'date-time' }) @IsDateString() at!: string;
}

export class SupplierPlayedDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() songId!: string;
  @ApiProperty() @IsBoolean() played!: boolean;
}

export class SupplierDayWeddingDto {
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  date!: string | null;
  @ApiProperty({ type: String, nullable: true }) venueName!: string | null;
  @ApiProperty({ type: String, nullable: true }) venueCity!: string | null;
}

export class SupplierDayItemDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ type: String, nullable: true }) place!: string | null;
  @ApiProperty({ description: 'Es un momento de este proveedor.' })
  mine!: boolean;
  @ApiProperty({ enum: STATES }) state!: (typeof STATES)[number];
  @ApiProperty({ format: 'date-time' }) plannedStartsAt!: string;
  @ApiProperty({ format: 'date-time' }) expectedStartsAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  expectedEndsAt!: string | null;
}

export class SupplierDayDto {
  @ApiProperty({ format: 'date-time' }) now!: string;
  @ApiProperty() open!: boolean;
  @ApiProperty() supplierName!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  arrivedAt!: string | null;
  @ApiProperty({ type: SupplierDayWeddingDto }) wedding!: SupplierDayWeddingDto;
  @ApiProperty({ type: [SupplierDayItemDto] }) items!: SupplierDayItemDto[];
  @ApiProperty({
    type: SupplierMusicDto,
    nullable: true,
    description: 'null si no pone música.',
  })
  music!: SupplierMusicDto | null;

  static from(v: SupplierDayView): SupplierDayDto {
    return {
      now: v.now.toISOString(),
      open: v.open,
      supplierName: v.supplierName,
      arrivedAt: iso(v.arrivedAt),
      wedding: { ...v.wedding, date: day(v.wedding.date) },
      items: v.items.map((i) => ({
        ...i,
        plannedStartsAt: i.plannedStartsAt.toISOString(),
        expectedStartsAt: i.expectedStartsAt.toISOString(),
        expectedEndsAt: iso(i.expectedEndsAt),
      })),
      music: v.music && SupplierMusicDto.from(v.music),
    };
  }
}
