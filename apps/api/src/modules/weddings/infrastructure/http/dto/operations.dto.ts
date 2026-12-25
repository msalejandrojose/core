import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import type {
  Message,
  SpaceBooking,
  Staff,
  StaffAssignment,
  StaffShift,
  ThreadRow,
} from '../../../application/ports/wedding-ops-repository.port';
import type { ThreadView } from '../../../application/use-cases/messages.use-cases';
import type {
  CalendarDay,
  VenueCalendar,
  WeddingSpacesView,
  WeddingStaffView,
} from '../../../application/use-cases/operations.use-cases';
import { MANUAL_DAY_STATUSES } from '../../../domain/services/operations';
import { WeddingPersonDto } from './weddings.dto';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const iso = (d: Date | null) => (d ? d.toISOString() : null);
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const PARTY = ['PLANNER', 'VENUE', 'COUPLE', 'CATERER'] as const;
type Party = (typeof PARTY)[number];

class RefDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

// ── Disponibilidad ───────────────────────────────────────────────────────

export class CalendarRangeQueryDto {
  @ApiProperty({ format: 'date' }) @Matches(DAY) from!: string;
  @ApiProperty({ format: 'date' }) @Matches(DAY) to!: string;
}

class CalendarWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() status!: string;
}

class ManualDayDto {
  @ApiProperty({ enum: ['HOLD', 'BLOCKED', 'BOOKED'] })
  status!: 'HOLD' | 'BLOCKED' | 'BOOKED';
  @ApiProperty({ type: String, format: 'date', nullable: true })
  holdUntil!: string | null;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
  @ApiProperty({ description: 'La puso el alta de una boda.' })
  fromWedding!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'La guarda o la reservó este presupuesto.',
  })
  offerId!: string | null;
}

export class CalendarDayDto {
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty({ enum: ['HOLD', 'BOOKED', 'BLOCKED'] })
  status!: 'HOLD' | 'BOOKED' | 'BLOCKED';
  @ApiProperty({ type: [CalendarWeddingDto] }) weddings!: CalendarWeddingDto[];
  @ApiProperty({ type: ManualDayDto, nullable: true })
  manual!: ManualDayDto | null;

  static from(d: CalendarDay): CalendarDayDto {
    return {
      date: d.date,
      status: d.status,
      weddings: d.weddings,
      manual: d.manual
        ? { ...d.manual, holdUntil: day(d.manual.holdUntil) }
        : null,
    };
  }
}

export class VenueCalendarDto {
  @ApiProperty() canEdit!: boolean;
  @ApiProperty({
    type: [CalendarDayDto],
    description: 'Solo los días no libres.',
  })
  days!: CalendarDayDto[];

  static from(c: VenueCalendar): VenueCalendarDto {
    return {
      canEdit: c.canEdit,
      days: c.days.map((d) => CalendarDayDto.from(d)),
    };
  }
}

export class SetDayDto {
  @ApiProperty({ enum: MANUAL_DAY_STATUSES })
  @IsIn(MANUAL_DAY_STATUSES)
  status!: (typeof MANUAL_DAY_STATUSES)[number];

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @Matches(DAY)
  holdUntil?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string | null;
}

// ── Personal ─────────────────────────────────────────────────────────────

export class StaffDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() position!: string;
  @ApiProperty({ type: String, nullable: true }) phone!: string | null;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ description: 'Bodas futuras en las que está.' })
  upcomingAssignments!: number;

  static from(s: Staff): StaffDto {
    return {
      id: s.id,
      name: s.name,
      position: s.position,
      phone: s.phone,
      email: s.email,
      isActive: s.isActive,
      upcomingAssignments: s.upcomingAssignments,
    };
  }
}

export class StaffInputDto {
  @ApiProperty() @IsString() @MaxLength(160) name!: string;
  @ApiProperty() @IsString() @MaxLength(100) position!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsEmail({}, { message: 'Escribe un email válido.' })
  @MaxLength(255)
  email?: string | null;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateStaffDto extends PartialType(StaffInputDto) {}

class AssignedStaffDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() position!: string;
  @ApiProperty({ type: String, nullable: true }) phone!: string | null;
}

export class StaffAssignmentDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: AssignedStaffDto }) staff!: AssignedStaffDto;
  @ApiProperty({ type: String, nullable: true }) role!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  startsAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  endsAt!: string | null;

  static from(a: StaffAssignment): StaffAssignmentDto {
    return {
      id: a.id,
      staff: a.staff,
      role: a.role,
      startsAt: iso(a.startsAt),
      endsAt: iso(a.endsAt),
    };
  }
}

class StaffShiftDto {
  @ApiProperty() staffId!: string;
  @ApiProperty() weddingId!: string;
  @ApiProperty() weddingTitle!: string;

  static from(s: StaffShift): StaffShiftDto {
    return {
      staffId: s.staffId,
      weddingId: s.weddingId,
      weddingTitle: s.weddingTitle,
    };
  }
}

export class WeddingStaffDto {
  @ApiProperty() canEdit!: boolean;
  @ApiProperty({ type: [StaffAssignmentDto] })
  assignments!: StaffAssignmentDto[];
  @ApiProperty({
    type: [StaffShiftDto],
    description: 'Personas que ese día también están en otra boda.',
  })
  conflicts!: StaffShiftDto[];

  static from(v: WeddingStaffView): WeddingStaffDto {
    return {
      canEdit: v.canEdit,
      assignments: v.assignments.map((a) => StaffAssignmentDto.from(a)),
      conflicts: v.conflicts.map((s) => StaffShiftDto.from(s)),
    };
  }
}

export class AssignmentInputDto {
  @ApiProperty() @IsUUID() staffId!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  role?: string | null;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  @IsOptional()
  @IsDateString()
  startsAt?: string | null;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  @IsOptional()
  @IsDateString()
  endsAt?: string | null;
}

export class SetWeddingStaffDto {
  @ApiProperty({ type: [AssignmentInputDto] })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => AssignmentInputDto)
  assignments!: AssignmentInputDto[];
}

// ── Espacios de la boda ──────────────────────────────────────────────────

export class SpaceBookingDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: RefDto }) space!: RefDto;
  @ApiProperty() purpose!: string;
  @ApiProperty({ format: 'date-time' }) startsAt!: string;
  @ApiProperty({ format: 'date-time' }) endsAt!: string;

  static from(b: SpaceBooking): SpaceBookingDto {
    return {
      id: b.id,
      space: b.space,
      purpose: b.purpose,
      startsAt: b.startsAt.toISOString(),
      endsAt: b.endsAt.toISOString(),
    };
  }
}

export class WeddingSpacesDto {
  @ApiProperty() canEdit!: boolean;
  @ApiProperty({ type: [SpaceBookingDto] }) bookings!: SpaceBookingDto[];

  static from(v: WeddingSpacesView): WeddingSpacesDto {
    return {
      canEdit: v.canEdit,
      bookings: v.bookings.map((b) => SpaceBookingDto.from(b)),
    };
  }
}

export class SpaceBookingInputDto {
  @ApiProperty() @IsUUID() spaceId!: string;
  @ApiProperty() @IsString() @MaxLength(120) purpose!: string;
  @ApiProperty({ format: 'date-time' }) @IsDateString() startsAt!: string;
  @ApiProperty({ format: 'date-time' }) @IsDateString() endsAt!: string;
}

export class SetWeddingSpacesDto {
  @ApiProperty({ type: [SpaceBookingInputDto] })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SpaceBookingInputDto)
  bookings!: SpaceBookingInputDto[];
}

// ── Mensajes ─────────────────────────────────────────────────────────────

class ThreadWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  date!: string | null;
}

class LastMessageDto {
  @ApiProperty() body!: string;
  @ApiProperty({ enum: PARTY }) authorRole!: Party;
  @ApiProperty({ type: WeddingPersonDto, nullable: true })
  author!: WeddingPersonDto | null;
}

export class ThreadDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: ThreadWeddingDto, nullable: true })
  wedding!: ThreadWeddingDto | null;
  @ApiProperty({ type: RefDto, nullable: true }) venue!: RefDto | null;
  @ApiProperty({ type: String, nullable: true }) subject!: string | null;
  @ApiProperty() includesVenue!: boolean;
  @ApiProperty() includesCouple!: boolean;
  @ApiProperty({
    type: RefDto,
    nullable: true,
    description: 'Catering que está en la conversación.',
  })
  caterer!: RefDto | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastMessageAt!: string | null;
  @ApiProperty({ type: LastMessageDto, nullable: true })
  lastMessage!: LastMessageDto | null;
  @ApiProperty() unread!: number;

  static from(t: ThreadRow): ThreadDto {
    return {
      id: t.id,
      wedding: t.wedding
        ? {
            id: t.wedding.id,
            title: t.wedding.title,
            date: day(t.wedding.date),
          }
        : null,
      venue: t.venue,
      subject: t.subject,
      includesVenue: t.includesVenue,
      includesCouple: t.includesCouple,
      caterer: t.caterer,
      lastMessageAt: iso(t.lastMessageAt),
      lastMessage: t.lastMessage
        ? {
            body: t.lastMessage.body.slice(0, 160),
            authorRole: t.lastMessage.authorRole,
            author: t.lastMessage.author
              ? WeddingPersonDto.from(t.lastMessage.author)
              : null,
          }
        : null,
      unread: t.unread,
    };
  }
}

class MessageFileDto {
  @ApiProperty() id!: string;
  @ApiProperty() originalName!: string;
}

export class MessageDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: WeddingPersonDto, nullable: true })
  author!: WeddingPersonDto | null;
  @ApiProperty({ enum: PARTY }) authorRole!: Party;
  @ApiProperty() body!: string;
  @ApiProperty({ type: MessageFileDto, nullable: true })
  file!: MessageFileDto | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;

  static from(m: Message): MessageDto {
    return {
      id: m.id,
      author: m.author ? WeddingPersonDto.from(m.author) : null,
      authorRole: m.authorRole,
      body: m.body,
      file: m.file,
      createdAt: m.createdAt.toISOString(),
    };
  }
}

export class ThreadDetailDto {
  @ApiProperty({ type: ThreadDto }) thread!: ThreadDto;
  @ApiProperty({ enum: PARTY, description: 'Papel con el que escribes.' })
  myRole!: Party;
  @ApiProperty({ type: [MessageDto] }) messages!: MessageDto[];

  static from(v: ThreadView): ThreadDetailDto {
    return {
      thread: ThreadDto.from(v.thread),
      myRole: v.myRole,
      messages: v.messages.map((m) => MessageDto.from(m)),
    };
  }
}

export class ThreadsQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() weddingId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() venueId?: string;
}

export class UnreadDto {
  @ApiProperty({ description: 'Conversaciones con mensajes sin leer.' })
  threads!: number;
}

export class MessageInputDto {
  @ApiProperty() @IsString() @MaxLength(5000) body!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUUID()
  fileId?: string | null;
}

export class NewThreadDto extends MessageInputDto {
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUUID()
  weddingId?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Para hilos de una finca sin boda.',
  })
  @IsOptional()
  @IsUUID()
  venueId?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  subject?: string | null;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() includesVenue?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() includesCouple?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() includesCaterer?: boolean;
}
