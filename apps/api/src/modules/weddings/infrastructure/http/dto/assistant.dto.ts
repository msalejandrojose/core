import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import type {
  AutoItem,
  DraftRow,
  MessageDraftPayload,
  ReminderDraftPayload,
} from '../../../application/ports/wedding-assistant-repository.port';
import type {
  ParsedReminderView,
  ReminderList,
  ReminderView,
} from '../../../application/use-cases/reminders.use-cases';
import type { ReminderGroup } from '../../../domain/services/reminders';
import type { WeddingProfile } from '../../../domain/services/wedding-actor';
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
  view!: WeddingProfile;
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

export class AssistantDraftDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: String, nullable: true }) conversationId!: string | null;
  @ApiProperty({ enum: ['MESSAGE', 'REMINDER'] }) kind!: 'MESSAGE' | 'REMINDER';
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
    description: 'Hilo (mensaje) o recordatorio creado al confirmar.',
  })
  resultId!: string | null;

  // Mensaje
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

  @ApiProperty({ type: String, nullable: true }) weddingId!: string | null;
  @ApiProperty({ type: String, nullable: true }) weddingTitle!: string | null;

  static from(d: DraftRow): AssistantDraftDto {
    const base = {
      id: d.id,
      conversationId: d.conversationId,
      kind: d.kind,
      status: d.status,
      createdAt: d.createdAt.toISOString(),
      resolvedAt: d.resolvedAt?.toISOString() ?? null,
      resultId: d.resultId,
    };
    if (d.kind === 'MESSAGE') {
      const p = d.payload as MessageDraftPayload;
      return {
        ...base,
        to: p.toLabel,
        body: p.body,
        threadId: p.threadId,
        subject: p.subject,
        title: null,
        dueAt: null,
        audience: null,
        weddingId: p.weddingId,
        weddingTitle: null,
      };
    }
    const p = d.payload as ReminderDraftPayload;
    return {
      ...base,
      to: null,
      body: null,
      threadId: null,
      subject: null,
      title: p.title,
      dueAt: p.dueAt,
      audience: p.audience,
      weddingId: p.weddingId,
      weddingTitle: p.weddingTitle,
    };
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
}
