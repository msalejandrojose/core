import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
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
  CalendarView,
  TasksView,
  TaskView,
  TimelineView,
} from '../../../application/use-cases/planning.use-cases';
import type {
  DocumentsView,
  DocumentView,
} from '../../../application/use-cases/documents.use-cases';
import type {
  TaskPhase,
  TimelineItem,
  VenueTask,
} from '../../../application/ports/wedding-planning-repository.port';
import {
  DOCUMENT_KINDS,
  PARTY_ROLES,
  TASK_STATUSES,
} from '../../../domain/services/planning';
import { WeddingPersonDto } from './weddings.dto';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const iso = (d: Date | null) => (d ? d.toISOString() : null);
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
type Party = (typeof PARTY_ROLES)[number];
type Status = (typeof TASK_STATUSES)[number];
type Kind = (typeof DOCUMENT_KINDS)[number];

// ── Tareas ───────────────────────────────────────────────────────────────

export class TaskPhaseDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: Number, nullable: true }) monthsBefore!: number | null;
  @ApiProperty() sortOrder!: number;

  static from(p: TaskPhase): TaskPhaseDto {
    return {
      id: p.id,
      name: p.name,
      monthsBefore: p.monthsBefore,
      sortOrder: p.sortOrder,
    };
  }
}

export class TaskDto {
  @ApiProperty() id!: string;
  @ApiProperty() weddingId!: string;
  @ApiProperty({ type: String, nullable: true }) phaseId!: string | null;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ enum: PARTY_ROLES }) responsible!: Party;
  @ApiProperty({ type: WeddingPersonDto, nullable: true })
  assignee!: WeddingPersonDto | null;
  @ApiProperty({ enum: TASK_STATUSES }) status!: Status;
  @ApiProperty({ type: String, format: 'date', nullable: true }) dueDate!:
    string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  completedAt!: string | null;
  @ApiProperty() visibleToCouple!: boolean;
  @ApiProperty() sortOrder!: number;
  @ApiProperty({ description: 'Quien consulta puede marcarla como hecha.' })
  canUpdateStatus!: boolean;
  @ApiProperty({ description: 'Quien consulta puede cambiarla o borrarla.' })
  canEdit!: boolean;
  @ApiProperty({ description: 'Quien consulta puede decir quién la hace.' })
  canAssign!: boolean;

  static from(t: TaskView): TaskDto {
    return {
      id: t.id,
      weddingId: t.weddingId,
      phaseId: t.phaseId,
      title: t.title,
      description: t.description,
      responsible: t.responsible,
      assignee: t.assignee ? WeddingPersonDto.from(t.assignee) : null,
      status: t.status,
      dueDate: day(t.dueDate),
      completedAt: iso(t.completedAt),
      visibleToCouple: t.visibleToCouple,
      sortOrder: t.sortOrder,
      canUpdateStatus: t.canUpdateStatus,
      canEdit: t.canEdit,
      canAssign: t.canAssign,
    };
  }
}

export class TaskProgressDto {
  @ApiProperty() total!: number;
  @ApiProperty() done!: number;
}

export class TasksDto {
  @ApiProperty({
    description: 'Puede crear, editar y borrar tareas (organizador).',
  })
  canManage!: boolean;
  @ApiProperty({
    description:
      'Puede añadir tareas. Sin `canManage`, solo para la finca (su gerente).',
  })
  canAdd!: boolean;
  @ApiProperty({ type: [TaskPhaseDto] }) phases!: TaskPhaseDto[];
  @ApiProperty({ type: [TaskDto] }) tasks!: TaskDto[];
  @ApiProperty({ type: TaskProgressDto }) progress!: TaskProgressDto;

  static from(v: TasksView): TasksDto {
    return {
      canManage: v.canManage,
      canAdd: v.canAdd,
      phases: v.phases.map((p) => TaskPhaseDto.from(p)),
      tasks: v.tasks.map((t) => TaskDto.from(t)),
      progress: v.progress,
    };
  }
}

export class VenueTaskWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  date!: string | null;
}

export class VenueTaskDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  dueDate!: string | null;
  @ApiProperty({ enum: TASK_STATUSES }) status!: Status;
  @ApiProperty({ type: VenueTaskWeddingDto }) wedding!: VenueTaskWeddingDto;

  static from(t: VenueTask): VenueTaskDto {
    return {
      id: t.id,
      title: t.title,
      status: t.status,
      dueDate: day(t.dueDate),
      wedding: { ...t.wedding, date: day(t.wedding.date) },
    };
  }
}

export class PhaseInputDto {
  @ApiProperty() @IsString() @MaxLength(120) name!: string;
  @ApiPropertyOptional({ type: Number, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(36)
  monthsBefore?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class UpdatePhaseDto extends PartialType(PhaseInputDto) {}

export class TaskInputDto {
  @ApiProperty() @IsString() @MaxLength(200) title!: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUUID()
  phaseId?: string | null;
  @ApiProperty({ enum: PARTY_ROLES }) @IsIn(PARTY_ROLES) responsible!: Party;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description:
      'Quién la hace: uno de los novios si es suya; si no, alguien del equipo organizador.',
  })
  @IsOptional()
  @IsUUID()
  assigneeId?: string | null;
  @ApiPropertyOptional({ enum: TASK_STATUSES })
  @IsOptional()
  @IsIn(TASK_STATUSES)
  status?: Status;
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @Matches(DAY)
  dueDate?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() visibleToCouple?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class UpdateTaskDto extends PartialType(TaskInputDto) {}

// ── Cronograma ───────────────────────────────────────────────────────────

export class TimelineSpaceDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class TimelineSupplierDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'Foto Luz' }) name!: string;
}

export class TimelineItemDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'Ceremonia' }) title!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ format: 'date-time' }) startsAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) endsAt!:
    string | null;
  @ApiProperty({ type: TimelineSpaceDto, nullable: true })
  space!: TimelineSpaceDto | null;
  @ApiProperty({ type: TimelineSupplierDto, nullable: true })
  supplier!: TimelineSupplierDto | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Lugar fuera de la finca.',
  })
  location!: string | null;
  @ApiProperty({ enum: PARTY_ROLES, nullable: true })
  responsible!: Party | null;
  @ApiProperty() visibleToCouple!: boolean;
  @ApiProperty() visibleToGuests!: boolean;

  static from(i: TimelineItem): TimelineItemDto {
    return {
      id: i.id,
      title: i.title,
      description: i.description,
      startsAt: i.startsAt.toISOString(),
      endsAt: iso(i.endsAt),
      space: i.space,
      supplier: i.supplier,
      location: i.location,
      responsible: i.responsible,
      visibleToCouple: i.visibleToCouple,
      visibleToGuests: i.visibleToGuests,
    };
  }
}

export class TimelineDto {
  @ApiProperty({ description: 'Organizador o gerente de la finca.' })
  canEdit!: boolean;
  @ApiProperty({ type: [TimelineItemDto] }) items!: TimelineItemDto[];
  @ApiProperty({ type: [TimelineSpaceDto] }) spaces!: TimelineSpaceDto[];

  static from(v: TimelineView): TimelineDto {
    return {
      canEdit: v.canEdit,
      items: v.items.map((i) => TimelineItemDto.from(i)),
      spaces: v.spaces,
    };
  }
}

export class TimelineInputDto {
  @ApiProperty() @IsString() @MaxLength(160) title!: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string | null;
  @ApiProperty({ format: 'date-time' }) @IsDateString() startsAt!: string;
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  @IsOptional()
  @IsDateString()
  endsAt?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUUID()
  spaceId?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUUID()
  supplierId?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string | null;
  @ApiPropertyOptional({ enum: PARTY_ROLES, nullable: true })
  @IsOptional()
  @IsIn(PARTY_ROLES)
  responsible?: Party | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() visibleToCouple?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() visibleToGuests?: boolean;
}

export class UpdateTimelineDto extends PartialType(TimelineInputDto) {}

// ── Calendario ───────────────────────────────────────────────────────────

export class CalendarQueryDto {
  @ApiProperty({ format: 'date' }) @Matches(DAY) from!: string;
  @ApiProperty({ format: 'date' }) @Matches(DAY) to!: string;
}

class CalendarVenueDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class CalendarWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty({
    enum: ['INQUIRY', 'BOOKED', 'CELEBRATED', 'CLOSED', 'CANCELLED'],
  })
  status!: 'INQUIRY' | 'BOOKED' | 'CELEBRATED' | 'CLOSED' | 'CANCELLED';
  @ApiProperty({ type: CalendarVenueDto, nullable: true })
  venue!: CalendarVenueDto | null;
}

class CalendarTaskWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
}

export class CalendarTaskDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ format: 'date' }) dueDate!: string;
  @ApiProperty({ enum: TASK_STATUSES }) status!: Status;
  @ApiProperty({ enum: PARTY_ROLES }) responsible!: Party;
  @ApiProperty({ type: CalendarTaskWeddingDto })
  wedding!: CalendarTaskWeddingDto;
}

export class CalendarHoldDto {
  @ApiProperty({ type: CalendarVenueDto }) venue!: CalendarVenueDto;
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty({ enum: ['AVAILABLE', 'HOLD', 'BOOKED', 'BLOCKED'] })
  status!: 'AVAILABLE' | 'HOLD' | 'BOOKED' | 'BLOCKED';
  @ApiProperty({ type: String, nullable: true }) weddingId!: string | null;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
}

export class CalendarDto {
  @ApiProperty({ type: [CalendarWeddingDto] }) weddings!: CalendarWeddingDto[];
  @ApiProperty({
    type: [CalendarTaskDto],
    description: 'Tareas sin hacer que vencen en el rango.',
  })
  tasks!: CalendarTaskDto[];
  @ApiProperty({
    type: [CalendarHoldDto],
    description: 'Pre-reservas y bloqueos de fincas.',
  })
  holds!: CalendarHoldDto[];

  static from(v: CalendarView): CalendarDto {
    return {
      weddings: v.weddings.map((w) => ({
        id: w.id,
        title: w.title,
        date: day(w.date)!,
        status: w.status,
        venue: w.venue,
      })),
      tasks: v.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        dueDate: day(t.dueDate)!,
        status: t.status,
        responsible: t.responsible,
        wedding: { id: t.wedding.id, title: t.wedding.title },
      })),
      holds: v.holds.map((h) => ({
        venue: h.venue,
        date: day(h.date)!,
        status: h.status,
        weddingId: h.weddingId,
        notes: h.notes,
      })),
    };
  }
}

// ── Documentos ───────────────────────────────────────────────────────────

export class DocumentFileDto {
  @ApiProperty() id!: string;
  @ApiProperty() originalName!: string;
  @ApiProperty() mimeType!: string;
  @ApiProperty() sizeBytes!: number;
}

export class DocumentSignatureDto {
  @ApiProperty({ type: WeddingPersonDto }) user!: WeddingPersonDto;
  @ApiProperty({ enum: ['PENDING', 'SIGNED', 'DECLINED'] })
  status!: 'PENDING' | 'SIGNED' | 'DECLINED';
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  signedAt!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'SHA-256 del fichero firmado.',
  })
  documentHash!: string | null;
}

export class WeddingDocumentDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: DOCUMENT_KINDS }) kind!: Kind;
  @ApiProperty() title!: string;
  @ApiProperty({ type: DocumentFileDto }) file!: DocumentFileDto;
  @ApiProperty() visibleToCouple!: boolean;
  @ApiProperty() visibleToVenue!: boolean;
  @ApiProperty() requiresSignature!: boolean;
  @ApiProperty({ type: WeddingPersonDto, nullable: true })
  uploadedBy!: WeddingPersonDto | null;
  @ApiProperty({ type: [DocumentSignatureDto] })
  signatures!: DocumentSignatureDto[];
  @ApiProperty({ enum: ['PENDING', 'SIGNED', 'DECLINED'], nullable: true })
  mySignature!: 'PENDING' | 'SIGNED' | 'DECLINED' | null;
  @ApiProperty() canManage!: boolean;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;

  static from(d: DocumentView): WeddingDocumentDto {
    return {
      id: d.id,
      kind: d.kind,
      title: d.title,
      file: {
        id: d.file.id,
        originalName: d.file.originalName,
        mimeType: d.file.mimeType,
        sizeBytes: d.file.sizeBytes,
      },
      visibleToCouple: d.visibleToCouple,
      visibleToVenue: d.visibleToVenue,
      requiresSignature: d.requiresSignature,
      uploadedBy: d.uploadedBy ? WeddingPersonDto.from(d.uploadedBy) : null,
      signatures: d.signatures.map((s) => ({
        user: WeddingPersonDto.from(s.user),
        status: s.status,
        signedAt: iso(s.signedAt),
        documentHash: s.documentHash,
      })),
      mySignature: d.mySignature,
      canManage: d.canManage,
      createdAt: d.createdAt.toISOString(),
    };
  }
}

export class DocumentsDto {
  @ApiProperty() canUpload!: boolean;
  @ApiProperty() canRequestSignatures!: boolean;
  @ApiProperty() canManage!: boolean;
  @ApiProperty({ type: [WeddingDocumentDto] }) documents!: WeddingDocumentDto[];

  static from(v: DocumentsView): DocumentsDto {
    return {
      canUpload: v.canUpload,
      canRequestSignatures: v.canRequestSignatures,
      canManage: v.canManage,
      documents: v.documents.map((d) => WeddingDocumentDto.from(d)),
    };
  }
}

export class DocumentInputDto {
  @ApiProperty({ description: 'Id del fichero subido con POST /files.' })
  @IsUUID()
  fileId!: string;
  @ApiProperty() @IsString() @MaxLength(200) title!: string;
  @ApiPropertyOptional({ enum: DOCUMENT_KINDS })
  @IsOptional()
  @IsIn(DOCUMENT_KINDS)
  kind?: Kind;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() visibleToCouple?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() visibleToVenue?: boolean;
  @ApiPropertyOptional({ description: 'Pedir la firma de los novios.' })
  @IsOptional()
  @IsBoolean()
  requiresSignature?: boolean;
}

export class UpdateDocumentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;
  @ApiPropertyOptional({ enum: DOCUMENT_KINDS })
  @IsOptional()
  @IsIn(DOCUMENT_KINDS)
  kind?: Kind;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() visibleToCouple?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() visibleToVenue?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requiresSignature?: boolean;
}

export class SignDocumentDto {
  @ApiProperty({ enum: ['SIGNED', 'DECLINED'] })
  @IsIn(['SIGNED', 'DECLINED'])
  decision!: 'SIGNED' | 'DECLINED';
}

export class ViewUrlDto {
  @ApiProperty({ description: 'Ruta relativa a /v1, válida 10 minutos.' })
  url!: string;
}
