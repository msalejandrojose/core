import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
  ValidateIf,
} from 'class-validator';
import type {
  DataRequestRow,
  ExportSheet,
  GuestDataSheet,
} from '../../../application/ports/wedding-legal-repository.port';
import type {
  LegalDocumentView,
  LegalGate,
  LegalOverview,
  TrashedWedding,
} from '../../../application/use-cases/legal.use-cases';
import { LEGAL_KINDS, RETENTION_OPTIONS } from '../../../domain/services/legal';
import type { LegalBlock, LegalKind } from '../../../domain/services/legal';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const BLOCK_TYPES = ['HEADING', 'PARAGRAPH', 'ITEM'] as const;
const REQUEST_KINDS = ['ACCESS', 'RECTIFY', 'ERASE'] as const;
const REQUEST_STATUSES = ['OPEN', 'DONE', 'REJECTED'] as const;
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

type RequestKind = (typeof REQUEST_KINDS)[number];
type RequestStatus = (typeof REQUEST_STATUSES)[number];

// ── Textos y aceptación ──────────────────────────────────────────────────

export class LegalBlockDto implements LegalBlock {
  @ApiProperty({ enum: BLOCK_TYPES }) type!: (typeof BLOCK_TYPES)[number];
  @ApiProperty() text!: string;
}

export class NextLegalDocumentDto {
  @ApiProperty() version!: number;
  @ApiProperty({ type: String, format: 'date-time' }) effectiveAt!: Date;
  @ApiProperty({ type: String, nullable: true, description: 'Qué cambia.' })
  changeNote!: string | null;
  @ApiProperty({ type: [LegalBlockDto] }) blocks!: LegalBlockDto[];
}

export class LegalDocumentDto {
  @ApiProperty({ enum: LEGAL_KINDS }) kind!: LegalKind;
  @ApiProperty() title!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ type: String, format: 'date-time' }) publishedAt!: Date;
  @ApiProperty({ type: [LegalBlockDto] }) blocks!: LegalBlockDto[];
  @ApiProperty({
    type: NextLegalDocumentDto,
    nullable: true,
    description: 'La versión anunciada que la va a sustituir.',
  })
  next!: NextLegalDocumentDto | null;

  static from(d: LegalDocumentView): LegalDocumentDto {
    return { ...d };
  }
}

export class PendingLegalDocumentDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: LEGAL_KINDS }) kind!: LegalKind;
  @ApiProperty() title!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ type: String, format: 'date-time' }) publishedAt!: Date;
}

export class LegalGateDto {
  @ApiProperty({
    type: [PendingLegalDocumentDto],
    description: 'Textos por aceptar. Con alguno, el resto de la API da 403.',
  })
  pending!: PendingLegalDocumentDto[];
  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Días tras la boda en que se borran los datos; null = no se borran solos.',
  })
  retentionDays!: number | null;

  static from(g: LegalGate): LegalGateDto {
    return { ...g };
  }
}

export class AcceptLegalDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('all', { each: true })
  documentIds!: string[];
}

// ── Pantalla Legal ───────────────────────────────────────────────────────

export class LegalSettingsDto {
  @ApiProperty({ type: String, nullable: true, maxLength: 200 })
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(200)
  ownerName!: string | null;

  @ApiProperty({ type: String, nullable: true, maxLength: 40 })
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(40)
  taxId!: string | null;

  @ApiProperty({ type: String, nullable: true, maxLength: 300 })
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(300)
  address!: string | null;

  @ApiProperty({ type: String, nullable: true, maxLength: 255 })
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsEmail({}, { message: 'Escribe un email válido.' })
  @MaxLength(255)
  privacyEmail!: string | null;

  @ApiProperty({ type: String, nullable: true, maxLength: 120 })
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(120)
  jurisdiction!: string | null;

  @ApiProperty({ type: String, nullable: true, maxLength: 500 })
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  hosting!: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    enum: RETENTION_OPTIONS,
    description: 'null = no se borra nada solo.',
  })
  @ValidateIf((_, v) => v !== null)
  @IsIn(RETENTION_OPTIONS)
  retentionDays!: number | null;
}

export class PublishLegalDto {
  @ApiPropertyOptional({
    description:
      'Que valga ya, sin avisar un mes antes: solo por ley, por seguridad o para corregir una errata.',
  })
  @IsOptional()
  @IsBoolean()
  now?: boolean;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 2000,
    description: 'Qué cambia: va en el email que avisa a todos.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  changeNote?: string | null;
}

export class UpcomingLegalDocumentDto {
  @ApiProperty() version!: number;
  @ApiProperty({ type: String, format: 'date-time' }) effectiveAt!: Date;
  @ApiProperty({ description: 'Personas avisadas por email.' })
  notified!: number;
}

export class LegalDocumentStatusDto {
  @ApiProperty({ enum: LEGAL_KINDS }) kind!: LegalKind;
  @ApiProperty() title!: string;
  @ApiProperty({ type: Number, nullable: true }) publishedVersion!:
    | number
    | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  publishedAt!: Date | null;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Versión que se publicaría ahora; null = no hay cambios.',
  })
  draftVersion!: number | null;
  @ApiProperty({
    type: [String],
    description: 'Datos del titular que faltan para publicar.',
  })
  missing!: string[];
  @ApiProperty() mustAccept!: boolean;
  @ApiProperty({
    type: UpcomingLegalDocumentDto,
    nullable: true,
    description: 'Versión anunciada que aún no vale.',
  })
  upcoming!: UpcomingLegalDocumentDto | null;
}

export class LegalAcceptancesDto {
  @ApiProperty() people!: number;
  @ApiProperty() accepted!: number;
  @ApiProperty() published!: boolean;
}

export class AgreementFileDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class AgreementDto {
  @ApiProperty() version!: number;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  sentAt!: Date | null;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  signedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) signerName!: string | null;
  @ApiProperty({ type: AgreementFileDto, nullable: true })
  file!: AgreementFileDto | null;
}

export class AgreementPartyDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['VENUE', 'CATERER'] }) type!: 'VENUE' | 'CATERER';
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: [AgreementDto] }) agreements!: AgreementDto[];
}

export class RetentionWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  date!: string | null;
  @ApiProperty({ type: String, nullable: true }) venueName!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  deletedAt!: Date | null;
  @ApiProperty({ type: String, nullable: true }) deletedReason!: string | null;
  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Día en que se borra sola; null = no se borra sola.',
  })
  eraseDay!: string | null;

  static from({ wedding: w, eraseDay }: TrashedWedding): RetentionWeddingDto {
    return {
      id: w.id,
      title: w.title,
      date: day(w.date),
      venueName: w.venueName,
      deletedAt: w.deletedAt,
      deletedReason: w.deletedReason,
      eraseDay,
    };
  }
}

export class DataRequestWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
}

export class DataRequestDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: REQUEST_KINDS }) kind!: RequestKind;
  @ApiProperty({ enum: REQUEST_STATUSES }) status!: RequestStatus;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: String, nullable: true }) message!: string | null;
  @ApiProperty({ type: DataRequestWeddingDto, nullable: true })
  wedding!: DataRequestWeddingDto | null;
  @ApiProperty({ type: String, nullable: true }) guestId!: string | null;
  @ApiProperty({ type: String, format: 'date' }) dueDate!: string;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  resolvedAt!: Date | null;
  @ApiProperty({ type: String, nullable: true }) resolution!: string | null;

  static from(r: DataRequestRow): DataRequestDto {
    return { ...r, dueDate: day(r.dueDate)! };
  }
}

export class LegalOverviewDto {
  @ApiProperty({ type: LegalSettingsDto }) settings!: LegalSettingsDto;
  @ApiProperty({ type: [LegalDocumentStatusDto] })
  documents!: LegalDocumentStatusDto[];
  @ApiProperty({ type: LegalAcceptancesDto }) acceptances!: LegalAcceptancesDto;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Versión vigente del acuerdo con las fincas.',
  })
  dpaVersion!: number | null;
  @ApiProperty({ type: [AgreementPartyDto] }) agreements!: AgreementPartyDto[];
  @ApiProperty({ type: [RetentionWeddingDto] })
  toErase!: RetentionWeddingDto[];
  @ApiProperty({ type: [RetentionWeddingDto] }) trash!: RetentionWeddingDto[];
  @ApiProperty({ type: [DataRequestDto] }) requests!: DataRequestDto[];

  static from(o: LegalOverview): LegalOverviewDto {
    const s = o.settings;
    return {
      settings: {
        ownerName: s.ownerName,
        taxId: s.taxId,
        address: s.address,
        privacyEmail: s.privacyEmail,
        jurisdiction: s.jurisdiction,
        hosting: s.hosting,
        retentionDays: s.retentionDays,
      },
      documents: o.documents,
      acceptances: o.acceptances,
      dpaVersion: o.dpaVersion,
      agreements: o.agreements.map((v) => ({
        id: v.id,
        type: v.type,
        name: v.name,
        email: v.email,
        agreements: v.agreements.map((a) => ({
          version: a.version,
          sentAt: a.sentAt,
          signedAt: day(a.signedAt),
          signerName: a.signerName,
          file: a.file,
        })),
      })),
      toErase: o.toErase.map((w) => RetentionWeddingDto.from(w)),
      trash: o.trash.map((w) => RetentionWeddingDto.from(w)),
      requests: o.requests.map((r) => DataRequestDto.from(r)),
    };
  }
}

export class LegalDraftDto {
  @ApiProperty({ enum: LEGAL_KINDS }) kind!: LegalKind;
  @ApiProperty() title!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ description: 'Texto con los huecos sin rellenar.' })
  source!: string;
  @ApiProperty({ type: [LegalBlockDto] }) blocks!: LegalBlockDto[];
  @ApiProperty({ type: [String] }) missing!: string[];
}

export class SaveLegalDraftDto {
  @ApiProperty({ maxLength: 60_000 })
  @IsString()
  @MaxLength(60_000)
  source!: string;
}

export class SignAgreementDto {
  @ApiProperty({ format: 'date', example: '2027-01-10' })
  @Matches(DAY)
  @IsDateString()
  signedAt!: string;

  @ApiProperty({ maxLength: 200 })
  @IsString()
  @MaxLength(200)
  signerName!: string;

  @ApiProperty({ description: 'Fichero ya subido con POST /files.' })
  @IsUUID()
  fileId!: string;
}

export class TrashWeddingDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string | null;
}

export class ExportSheetDto {
  @ApiProperty() name!: string;
  @ApiProperty({
    type: 'array',
    items: { type: 'array', items: { type: 'string' } },
    description: 'La primera fila es la cabecera.',
  })
  rows!: string[][];
}

export class WeddingExportDto {
  @ApiProperty() title!: string;
  @ApiProperty({ type: [ExportSheetDto] }) sheets!: ExportSheet[];
}

// ── Peticiones de datos ──────────────────────────────────────────────────

export class CreateDataRequestDto {
  @ApiProperty({ enum: REQUEST_KINDS })
  @IsIn(REQUEST_KINDS)
  kind!: RequestKind;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== '')
  @IsEmail({}, { message: 'Escribe un email válido.' })
  @MaxLength(255)
  email?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUUID()
  guestId?: string | null;
}

export class InvitationDataRequestDto {
  @ApiProperty({ enum: REQUEST_KINDS })
  @IsIn(REQUEST_KINDS)
  kind!: RequestKind;

  @ApiProperty({ description: 'Persona de la invitación.' })
  @IsUUID()
  guestId!: string;

  @ApiProperty({ description: 'Donde se le contesta.' })
  @IsEmail({}, { message: 'Escribe un email válido.' })
  @MaxLength(255)
  email!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string | null;
}

export class CoupleDataRequestDto {
  @ApiProperty({ enum: REQUEST_KINDS })
  @IsIn(REQUEST_KINDS)
  kind!: RequestKind;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string | null;
}

export class DataRequestSentDto {
  @ApiProperty({ type: String, format: 'date' }) dueDate!: string;
}

export class ResolveDataRequestDto {
  @ApiProperty({ enum: ['DONE', 'REJECTED'] })
  @IsIn(['DONE', 'REJECTED'])
  status!: 'DONE' | 'REJECTED';

  @ApiProperty({ maxLength: 1000 })
  @IsString()
  @MaxLength(1000)
  resolution!: string;
}

export class DataRequestErasedDto {
  @ApiProperty({ description: 'Se le ha avisado por email.' })
  notified!: boolean;
}

export class GuestMatchDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() weddingId!: string;
  @ApiProperty() weddingTitle!: string;
}

export class GuestDataFieldDto {
  @ApiProperty() label!: string;
  @ApiProperty() value!: string;
}

export class GuestDataSheetDto implements GuestDataSheet {
  @ApiProperty() guestId!: string;
  @ApiProperty() weddingId!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: [GuestDataFieldDto] }) fields!: GuestDataFieldDto[];
}
