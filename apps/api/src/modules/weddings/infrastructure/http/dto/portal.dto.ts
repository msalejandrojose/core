import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import type {
  PortalInfo,
  PortalSettings,
} from '../../../application/use-cases/guest-portal.use-cases';
import { DISH_COURSES, type DishCourse } from '../../../domain/services/menus';

const STATES = ['PENDING', 'LIVE', 'DONE'] as const;
const iso = (d: Date | null) => d?.toISOString() ?? null;
const text = { type: String, nullable: true } as const;

// ── Lo que ve el invitado ────────────────────────────────────────────────

export class PortalMomentDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'Ceremonia' }) title!: string;
  @ApiProperty(text) place!: string | null;
  @ApiProperty({ ...text, description: 'Solo si es fuera de la finca.' })
  mapUrl!: string | null;
  @ApiProperty({ enum: STATES }) state!: (typeof STATES)[number];
  @ApiProperty({ format: 'date-time', description: 'Hora del plan.' })
  plannedStartsAt!: string;
  @ApiProperty({ format: 'date-time', description: 'Hora con los retrasos.' })
  startsAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  endsAt!: string | null;

  static from(m: PortalInfo['moments'][number]): PortalMomentDto {
    return {
      ...m,
      plannedStartsAt: m.plannedStartsAt.toISOString(),
      startsAt: m.startsAt.toISOString(),
      endsAt: iso(m.endsAt),
    };
  }
}

export class PortalContactDto {
  @ApiProperty(text) name!: string | null;
  @ApiProperty() phone!: string;
  @ApiProperty(text) whatsappUrl!: string | null;
}

export class PortalDishDto {
  @ApiProperty() name!: string;
  @ApiProperty(text) description!: string | null;
  @ApiProperty({ type: [String] }) allergenIds!: string[];
}

export class PortalCourseDto {
  @ApiProperty({ enum: DISH_COURSES }) course!: DishCourse;
  @ApiProperty({ type: [PortalDishDto] }) dishes!: PortalDishDto[];
}

export class PortalMenuDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: [PortalCourseDto] }) courses!: PortalCourseDto[];
}

export class PortalGuestDto {
  @ApiProperty() id!: string;
  @ApiProperty(text) menuId!: string | null;
  @ApiProperty({ ...text, example: 'Mesa 4' }) table!: string | null;
}

export class PortalAttendingDto {
  @ApiProperty(text) gifts!: string | null;
  @ApiProperty() showMenu!: boolean;
  @ApiProperty() showTables!: boolean;
  @ApiProperty({ type: [PortalMenuDto] }) menus!: PortalMenuDto[];
  @ApiProperty({ type: [PortalGuestDto] }) guests!: PortalGuestDto[];
}

export class PortalInfoDto {
  @ApiProperty(text) address!: string | null;
  @ApiProperty(text) mapUrl!: string | null;
  @ApiProperty(text) googleCalendarUrl!: string | null;
  @ApiProperty({ type: [PortalMomentDto] }) moments!: PortalMomentDto[];
  @ApiProperty(text) dressCode!: string | null;
  @ApiProperty(text) transport!: string | null;
  @ApiProperty(text) lodging!: string | null;
  @ApiProperty(text) other!: string | null;
  @ApiProperty({ type: PortalContactDto, nullable: true })
  contact!: PortalContactDto | null;
  @ApiProperty({
    type: PortalAttendingDto,
    nullable: true,
    description: 'Regalo, mesa y menú: solo si alguien del grupo viene.',
  })
  attending!: PortalAttendingDto | null;

  static from(v: PortalInfo): PortalInfoDto {
    return {
      ...v,
      moments: v.moments.map((m) => PortalMomentDto.from(m)),
    };
  }
}

// ── Lo que se publica ────────────────────────────────────────────────────

export class PortalSettingsMomentDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ format: 'date-time' }) startsAt!: string;
  @ApiProperty(text) place!: string | null;
  @ApiProperty({ description: 'Lo ven los invitados.' }) visible!: boolean;
}

export class PortalSettingsDto {
  @ApiProperty() canEdit!: boolean;
  @ApiProperty({ description: 'La boda ya pasó: los detalles no se enseñan.' })
  isOver!: boolean;
  @ApiProperty({ description: 'Enlace de ejemplo para ver cómo queda.' })
  previewUrl!: string;
  @ApiProperty(text) venueName!: string | null;
  @ApiProperty(text) address!: string | null;
  @ApiProperty() showMenu!: boolean;
  @ApiProperty() showTables!: boolean;
  @ApiProperty(text) dressCode!: string | null;
  @ApiProperty(text) transport!: string | null;
  @ApiProperty(text) lodging!: string | null;
  @ApiProperty({ ...text, description: 'Solo lo ve quien ha confirmado.' })
  gifts!: string | null;
  @ApiProperty(text) other!: string | null;
  @ApiProperty(text) contactName!: string | null;
  @ApiProperty(text) contactPhone!: string | null;
  @ApiProperty({ type: [PortalSettingsMomentDto] })
  moments!: PortalSettingsMomentDto[];
  @ApiProperty({ description: 'Personas que vienen.' }) attending!: number;
  @ApiProperty() menus!: number;
  @ApiProperty() menusWithoutDishes!: number;
  @ApiProperty() tables!: number;
  @ApiProperty() withoutMenu!: number;
  @ApiProperty() withoutTable!: number;

  static from(v: PortalSettings): PortalSettingsDto {
    return {
      ...v,
      moments: v.moments.map((m) => ({
        ...m,
        startsAt: m.startsAt.toISOString(),
      })),
    };
  }
}

export class PortalMomentInputDto {
  @ApiProperty() @IsUUID() id!: string;
  @ApiProperty() @IsBoolean() visible!: boolean;
}

/** Solo se cambia lo que se manda. */
export class UpdatePortalDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() showMenu?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() showTables?: boolean;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  dressCode?: string | null;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  transport?: string | null;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  lodging?: string | null;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  gifts?: string | null;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  other?: string | null;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(160)
  contactName?: string | null;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(30)
  @Matches(/^\s*$|^\s*\+?(?:[\s().-]*\d){6,15}[\s().-]*$/, {
    message: 'Escribe un teléfono válido, por ejemplo 600 111 222.',
  })
  contactPhone?: string | null;

  @ApiPropertyOptional({ type: [PortalMomentInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => PortalMomentInputDto)
  moments?: PortalMomentInputDto[];
}
