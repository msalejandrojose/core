import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import type {
  AgendaView,
  AppointmentView,
} from '../../../application/use-cases/appointments.use-cases';
import {
  APPOINTMENT_KINDS,
  APPOINTMENT_STATUSES,
  MAX_AGENDA_HOURS,
  type AppointmentKind,
  type AppointmentStatus,
} from '../../../domain/services/appointments';

export class AppointmentsQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() weddingId?: string;
}

class AppointmentWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
}

export class AppointmentDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: APPOINTMENT_KINDS }) kind!: AppointmentKind;
  @ApiProperty({ enum: APPOINTMENT_STATUSES }) status!: AppointmentStatus;
  @ApiProperty({ format: 'date-time' }) startsAt!: string;
  @ApiProperty({ format: 'date-time' }) endsAt!: string;
  @ApiProperty({ type: Number, nullable: true }) people!: number | null;
  @ApiProperty({ description: 'Finca o catering con quien es.' })
  placeName!: string;
  @ApiProperty({
    type: AppointmentWeddingDto,
    nullable: true,
    description: 'null si es una visita pedida desde la web.',
  })
  wedding!: AppointmentWeddingDto | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'De quien la pidió desde la web.',
  })
  contactEmail!: string | null;
  @ApiProperty() canDecide!: boolean;
  @ApiProperty() canCancel!: boolean;

  static from(a: AppointmentView): AppointmentDto {
    return {
      id: a.id,
      kind: a.kind,
      status: a.status,
      startsAt: a.startsAt.toISOString(),
      endsAt: a.endsAt.toISOString(),
      people: a.people,
      placeName: a.supplier?.name ?? a.venue?.name ?? '',
      wedding: a.wedding && { id: a.wedding.id, title: a.wedding.title },
      contactEmail: a.contactEmail,
      canDecide: a.canDecide,
      canCancel: a.canCancel,
    };
  }
}

export class AgendaHourDto {
  @ApiProperty({ description: '1 = lunes, 7 = domingo.' })
  @IsInt()
  @Min(1)
  @Max(7)
  weekday!: number;
  @ApiProperty({ description: 'Minutos desde las 00:00, hora de España.' })
  @IsInt()
  @Min(0)
  @Max(1440)
  startMinute!: number;
  @ApiProperty() @IsInt() @Min(0) @Max(1440) endMinute!: number;
  @ApiProperty({ description: 'Lo que dura cada cita.' })
  @IsInt()
  @Min(15)
  @Max(480)
  slotMinutes!: number;
}

export class SaveAgendaDto {
  @ApiProperty({ type: [AgendaHourDto] })
  @IsArray()
  @ArrayMaxSize(MAX_AGENDA_HOURS)
  @ValidateNested({ each: true })
  @Type(() => AgendaHourDto)
  hours!: AgendaHourDto[];
}

export class AgendaDto {
  @ApiProperty({ type: [AgendaHourDto] }) hours!: AgendaHourDto[];
  @ApiProperty() canEdit!: boolean;

  static from(a: AgendaView): AgendaDto {
    return a;
  }
}
