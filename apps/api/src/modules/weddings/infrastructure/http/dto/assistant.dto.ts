import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import type {
  AppointmentDraftPayload,
  AutoItem,
  ContactDraftPayload,
  MessageDraftPayload,
  QuoteDraftPayload,
  ReminderDraftPayload,
} from '../../../application/ports/wedding-assistant-repository.port';
import type { DraftView } from '../../../application/use-cases/agent-connectors.use-cases';
import { contactLines } from '../../../application/use-cases/assistant-scope';
import {
  APPOINTMENT_KINDS,
  APPOINTMENT_STATUSES,
  type AppointmentKind,
  type AppointmentStatus,
} from '../../../domain/services/appointments';
import type {
  ParsedReminderView,
  ReminderList,
  ReminderView,
} from '../../../application/use-cases/reminders.use-cases';
import type { ReminderGroup } from '../../../domain/services/reminders';
import type { AssistantView } from '../../../domain/services/wedding-actor';
import { WeddingPersonDto } from './weddings.dto';

const VIEWS = ['PLANNER', 'VENUE', 'COUPLE'] as const;
const AUDIENCES = ['ME', 'COUPLE', 'VENUE'] as const;
const GROUPS = ['LATE', 'TODAY', 'WEEK', 'LATER', 'DONE'] as const;

export class ViewQueryDto {
  @ApiProperty({
    enum: VIEWS,
    description: 'Vista desde la que se pide (organizador, finca o novios).',
  })
  @IsIn(VIEWS)
  view!: AssistantView;
}

class ReminderWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, nullable: true }) venueName!: string | null;
}

export class ReminderDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ format: 'date-time' }) dueAt!: string;
  @ApiProperty({ enum: AUDIENCES }) audience!: (typeof AUDIENCES)[number];
  @ApiProperty({ enum: ['MANUAL', 'ASSISTANT'] }) origin!:
    | 'MANUAL'
    | 'ASSISTANT';
  @ApiProperty({ enum: GROUPS }) group!: ReminderGroup;
  @ApiProperty() done!: boolean;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  doneAt!: string | null;
  @ApiProperty({ type: ReminderWeddingDto, nullable: true })
  wedding!: ReminderWeddingDto | null;
  @ApiProperty({ type: WeddingPersonDto, nullable: true })
  createdBy!: WeddingPersonDto | null;
  @ApiProperty({ type: WeddingPersonDto, nullable: true })
  assignee!: WeddingPersonDto | null;
  @ApiProperty({ description: 'Lo creó quien consulta: puede editarlo.' })
  canEdit!: boolean;

  static from(r: ReminderView): ReminderDto {
    return {
      id: r.id,
      title: r.title,
      dueAt: r.dueAt.toISOString(),
      audience: r.audience,
      origin: r.origin,
      group: r.group,
      done: !!r.doneAt,
      doneAt: r.doneAt?.toISOString() ?? null,
      wedding: r.wedding
        ? {
            id: r.wedding.id,
            title: r.wedding.title,
            venueName: r.wedding.venueName,
          }
        : null,
      createdBy: r.createdBy ? WeddingPersonDto.from(r.createdBy) : null,
      assignee: r.assignee ? WeddingPersonDto.from(r.assignee) : null,
      canEdit: r.canEdit,
    };
  }
}

class AutoWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
}

export class AutoReminderDto {
  @ApiProperty({ example: 'payment:…' }) key!: string;
  @ApiProperty({ enum: ['PAYMENT', 'SIGNATURE', 'RSVP', 'DELIVERY'] }) kind!:
    | 'PAYMENT'
    | 'SIGNATURE'
    | 'RSVP'
    | 'DELIVERY';
  @ApiProperty() title!: string;
  @ApiProperty({ format: 'date-time' }) dueAt!: string;
  @ApiProperty({ enum: GROUPS }) group!: ReminderGroup;
  @ApiProperty({ type: AutoWeddingDto }) wedding!: AutoWeddingDto;

  static from(a: AutoItem & { group: ReminderGroup }): AutoReminderDto {
    return {
      key: a.key,
      kind: a.kind,
      title: a.title,
      dueAt: a.dueAt.toISOString(),
      group: a.group,
      wedding: a.wedding,
    };
  }
}

export class ReminderListDto {
  @ApiProperty({ type: [ReminderDto] }) reminders!: ReminderDto[];
  @ApiProperty({
    type: [AutoReminderDto],
    description: 'Avisos que salen solos: pagos, firmas y RSVP.',
  })
  auto!: AutoReminderDto[];

  static from(l: ReminderList): ReminderListDto {
    return {
      reminders: l.reminders.map((r) => ReminderDto.from(r)),
      auto: l.auto.map((a) => AutoReminderDto.from(a)),
    };
  }
}

export class NewReminderDto {
  @ApiProperty() @IsString() @MaxLength(200) title!: string;
  @ApiProperty({ format: 'date-time' }) @IsDateString() dueAt!: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUUID()
  weddingId?: string | null;
  @ApiPropertyOptional({ enum: AUDIENCES })
  @IsOptional()
  @IsIn(AUDIENCES)
  audience?: (typeof AUDIENCES)[number];
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Novios: solo uno de los dos.',
  })
  @IsOptional()
  @IsUUID()
  assigneeId?: string | null;
}

export class UpdateReminderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  dueAt?: string;
}

export class ReminderDoneDto {
  @ApiProperty() @IsBoolean() done!: boolean;
}

export class ParseReminderDto {
  @ApiProperty({
    example:
      'Recuérdame el martes a las 10 llamar a Javier por el plano de Carmen y Diego',
  })
  @IsString()
  @MaxLength(500)
  text!: string;
}

export class ParsedReminderDto {
  @ApiProperty() title!: string;
  @ApiProperty({ format: 'date-time' }) dueAt!: string;
  @ApiProperty({ description: 'La frase decía la hora (si no, 9:00).' })
  hasTime!: boolean;
  @ApiProperty({ type: AutoWeddingDto, nullable: true })
  wedding!: AutoWeddingDto | null;

  static from(p: ParsedReminderView): ParsedReminderDto {
    return {
      title: p.title,
      dueAt: p.dueAt.toISOString(),
      hasTime: p.hasTime,
      wedding: p.wedding,
    };
  }
}

// ── Borradores del asistente ─────────────────────────────────────────────

export class DraftsQueryDto {
  @ApiProperty() @IsUUID() conversationId!: string;
}

const DRAFT_KINDS = [
  'MESSAGE',
  'REMINDER',
  'APPOINTMENT',
  'QUOTE',
  'CONTACT',
] as const;

export class DraftAppointmentDto {
  @ApiProperty({ enum: APPOINTMENT_KINDS }) kind!: AppointmentKind;
  @ApiProperty({ description: 'Finca o catering con quien es.' })
  placeName!: string;
  @ApiProperty({ type: [String], description: 'Horas propuestas (ISO).' })
  options!: string[];
  @ApiProperty({ type: Number, nullable: true }) people!: number | null;
  @ApiProperty({
    enum: APPOINTMENT_STATUSES,
    nullable: true,
    description: 'Cómo está, si ya se ha pedido.',
  })
  status!: AppointmentStatus | null;
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'La hora pedida.',
  })
  startsAt!: string | null;

  static from(d: DraftView): DraftAppointmentDto {
    const p = d.payload as AppointmentDraftPayload;
    return {
      kind: p.kind,
      placeName: p.placeName,
      options: p.options,
      people: p.people,
      status: d.appointment?.status ?? null,
      startsAt: d.appointment?.startsAt.toISOString() ?? null,
    };
  }
}

export class AssistantDraftDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: String, nullable: true }) conversationId!: string | null;
  @ApiProperty({ enum: DRAFT_KINDS }) kind!: (typeof DRAFT_KINDS)[number];
  @ApiProperty({ enum: ['PENDING', 'DONE', 'DISCARDED'] }) status!:
    | 'PENDING'
    | 'DONE'
    | 'DISCARDED';
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  resolvedAt!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Hilo, recordatorio o cita que ha salido al confirmar.',
  })
  resultId!: string | null;

  // Mensaje o petición de presupuesto
  @ApiProperty({ type: String, nullable: true }) to!: string | null;
  @ApiProperty({ type: String, nullable: true }) body!: string | null;
  @ApiProperty({ type: String, nullable: true }) threadId!: string | null;
  @ApiProperty({ type: String, nullable: true }) subject!: string | null;

  // Recordatorio
  @ApiProperty({ type: String, nullable: true }) title!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  dueAt!: string | null;
  @ApiProperty({ enum: AUDIENCES, nullable: true })
  audience!: (typeof AUDIENCES)[number] | null;

  @ApiProperty({ type: DraftAppointmentDto, nullable: true })
  appointment!: DraftAppointmentDto | null;
  @ApiProperty({
    type: [String],
    description: 'Interesados: lo que se va a guardar.',
  })
  details!: string[];

  @ApiProperty({ type: String, nullable: true }) weddingId!: string | null;
  @ApiProperty({ type: String, nullable: true }) weddingTitle!: string | null;

  static from(d: DraftView): AssistantDraftDto {
    const empty = {
      id: d.id,
      conversationId: d.conversationId,
      kind: d.kind,
      status: d.status,
      createdAt: d.createdAt.toISOString(),
      resolvedAt: d.resolvedAt?.toISOString() ?? null,
      resultId: d.resultId,
      to: null,
      body: null,
      threadId: null,
      subject: null,
      title: null,
      dueAt: null,
      audience: null,
      appointment: null,
      details: [],
      weddingId: null,
      weddingTitle: null,
    };
    switch (d.kind) {
      case 'MESSAGE': {
        const p = d.payload as MessageDraftPayload;
        return {
          ...empty,
          to: p.toLabel,
          body: p.body,
          threadId: p.threadId,
          subject: p.subject,
          weddingId: p.weddingId,
        };
      }
      case 'REMINDER': {
        const p = d.payload as ReminderDraftPayload;
        return {
          ...empty,
          title: p.title,
          dueAt: p.dueAt,
          audience: p.audience,
          weddingId: p.weddingId,
          weddingTitle: p.weddingTitle,
        };
      }
      case 'APPOINTMENT': {
        const p = d.payload as AppointmentDraftPayload;
        return {
          ...empty,
          appointment: DraftAppointmentDto.from(d),
          weddingId: p.weddingId,
          weddingTitle: p.weddingTitle,
        };
      }
      case 'QUOTE': {
        const p = d.payload as QuoteDraftPayload;
        return {
          ...empty,
          to: p.supplierName,
          body: p.body,
          weddingId: p.weddingId,
          weddingTitle: p.weddingTitle,
        };
      }
      case 'CONTACT':
        return {
          ...empty,
          details: contactLines(d.payload as ContactDraftPayload),
        };
    }
  }
}

export class ConfirmDraftDto {
  @ApiPropertyOptional({ description: 'Mensaje: el texto editado.' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  body?: string;
  @ApiPropertyOptional({ description: 'Recordatorio: el título editado.' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  dueAt?: string;
  @ApiPropertyOptional({
    format: 'date-time',
    description:
      'Cita: la hora elegida. Si ya está pedida y sin confirmar, la cambia.',
  })
  @IsOptional()
  @IsDateString()
  startsAt?: string;
}

const Token = () => Matches(/^[0-9a-f]{64}$/);

export class VisitorDraftsDto {
  @ApiProperty({ description: 'La clave de la conversación.' })
  @Token()
  token!: string;
}

export class VisitorConfirmDto extends VisitorDraftsDto {
  @ApiProperty()
  @IsEmail({}, { message: 'Escribe un email válido.' })
  @MaxLength(255)
  email!: string;
  @ApiProperty({ description: 'Da permiso para que le escriban.' })
  @IsBoolean()
  consent!: boolean;
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  startsAt?: string;
}
