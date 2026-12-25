import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CursorPaginationQueryDto } from '../../../../../shared/pagination/dto/cursor-pagination-query.dto';
import {
  ALBUM_VIEWS,
  type AlbumDownloadView,
  type AlbumOverview,
  type AlbumPhotoView,
  type AlbumViewKind,
} from '../../../application/use-cases/album.use-cases';
import type {
  AlbumPosterView,
  GuestAlbumView,
  GuestPhotoView,
} from '../../../application/use-cases/guest-album.use-cases';
import type { AlbumPhotoStatus } from '../../../domain/services/album';

const STATUSES = ['VISIBLE', 'PENDING', 'REPORTED', 'HIDDEN'] as const;
const STATES = ['PUBLISHED', 'WAITING', 'HIDDEN'] as const;
const GUEST_VIEWS = ['ALL', 'MINE'] as const;

const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const date = { type: String, format: 'date', nullable: true } as const;
const instant = { type: String, format: 'date-time', nullable: true } as const;

export class AlbumQrDto {
  @ApiProperty({ description: 'Lado, en módulos.' }) size!: number;
  @ApiProperty({
    description:
      'Trazado SVG de los módulos oscuros en una caja de `size` × `size`.',
  })
  path!: string;
}

// ── Novios y organización ────────────────────────────────────────────────

export class AlbumDto {
  @ApiProperty({ description: 'Son los novios: mandan en el álbum.' })
  isOwner!: boolean;
  @ApiProperty({ description: 'La organización, solo si los novios quieren.' })
  canSeePhotos!: boolean;
  @ApiProperty({ ...instant, description: 'Desde cuándo tiene permiso.' })
  plannerAccessAt!: string | null;
  @ApiProperty() acceptsPhotos!: boolean;
  @ApiProperty() reviewFirst!: boolean;
  @ApiProperty() guestsSeeAll!: boolean;
  @ApiProperty() url!: string;
  @ApiProperty({ description: 'Cartel A5 para imprimir.' }) posterUrl!: string;
  @ApiProperty({ type: AlbumQrDto }) qr!: AlbumQrDto;
  @ApiProperty({ description: 'Ahora mismo se pueden subir fotos.' })
  isOpen!: boolean;
  @ApiProperty(date) uploadsUntil!: string | null;
  @ApiProperty(date) deletesAt!: string | null;
  @ApiProperty(instant) purgedAt!: string | null;
  @ApiProperty({ description: 'A la vista de los invitados.' }) photos!: number;
  @ApiProperty() guests!: number;
  @ApiProperty() favorites!: number;
  @ApiProperty() hidden!: number;
  @ApiProperty({ description: 'Esperan a los novios.' }) review!: number;
  @ApiProperty() bytes!: number;

  static from(v: AlbumOverview): AlbumDto {
    return {
      ...v,
      plannerAccessAt: v.plannerAccessAt?.toISOString() ?? null,
      uploadsUntil: day(v.uploadsUntil),
      deletesAt: day(v.deletesAt),
      purgedAt: v.purgedAt?.toISOString() ?? null,
    };
  }
}

export class UpdateAlbumDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() acceptsPhotos?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() reviewFirst?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() guestsSeeAll?: boolean;
  @ApiPropertyOptional({ description: 'La organización puede ver las fotos.' })
  @IsOptional()
  @IsBoolean()
  plannerAccess?: boolean;
}

export class AlbumPhotosQueryDto extends CursorPaginationQueryDto {
  @ApiPropertyOptional({ enum: ALBUM_VIEWS, default: 'ALL' })
  @IsOptional()
  @IsIn(ALBUM_VIEWS)
  view?: AlbumViewKind;

  @ApiPropertyOptional({ description: 'Solo las de ese invitado.' })
  @IsOptional()
  @IsUUID()
  guestId?: string;
}

export class AlbumContributorDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() photos!: number;
}

export class AlbumPhotoGuestDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class AlbumPhotoDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: AlbumPhotoGuestDto }) guest!: AlbumPhotoGuestDto;
  @ApiProperty({ format: 'date-time' }) at!: string;
  @ApiProperty() width!: number;
  @ApiProperty() height!: number;
  @ApiProperty({ enum: STATUSES }) status!: AlbumPhotoStatus;
  @ApiProperty() favorite!: boolean;
  @ApiProperty({ description: 'Vale una hora.' }) url!: string;
  @ApiProperty() thumbUrl!: string;

  static from(v: AlbumPhotoView): AlbumPhotoDto {
    return { ...v, at: v.at.toISOString() };
  }
}

export class UpdateAlbumPhotoDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() favorite?: boolean;
  @ApiPropertyOptional({ description: 'false la oculta; true la publica.' })
  @IsOptional()
  @IsBoolean()
  visible?: boolean;
}

export class AlbumDownloadRequestDto {
  @ApiProperty({ description: 'Adónde ha ido el enlace.' }) email!: string;
  @ApiProperty() photos!: number;
  @ApiProperty({ description: 'El mismo enlace, para abrirlo ya.' })
  url!: string;
}

export class AlbumZipPartDto {
  @ApiProperty() start!: number;
  @ApiProperty() count!: number;
  @ApiProperty() from!: string;
  @ApiProperty() to!: string;
}

export class AlbumDownloadDto {
  @ApiProperty() title!: string;
  @ApiProperty() photos!: number;
  @ApiProperty({ type: [AlbumZipPartDto] }) parts!: AlbumZipPartDto[];

  static from(v: AlbumDownloadView): AlbumDownloadDto {
    return v;
  }
}

export class AlbumZipQueryDto {
  @ApiProperty() @IsString() token!: string;
  @ApiProperty() @IsUUID() from!: string;
  @ApiProperty() @IsUUID() to!: string;
}

// ── Invitados ────────────────────────────────────────────────────────────

export class GuestAlbumMeDto {
  @ApiProperty() name!: string;
  @ApiProperty() photos!: number;
}

export class GuestAlbumDto {
  @ApiProperty() id!: string;
  @ApiProperty() coupleNames!: string;
  @ApiProperty(date) date!: string | null;
  @ApiProperty() canUpload!: boolean;
  @ApiProperty(date) uploadsUntil!: string | null;
  @ApiProperty(date) deletesAt!: string | null;
  @ApiProperty() reviewFirst!: boolean;
  @ApiProperty() guestsSeeAll!: boolean;
  @ApiProperty() photos!: number;
  @ApiProperty() guests!: number;
  @ApiProperty({ type: GuestAlbumMeDto, nullable: true })
  me!: GuestAlbumMeDto | null;
  @ApiProperty({ type: [String], description: 'Solo si aún no ha entrado.' })
  cover!: string[];

  static from(v: GuestAlbumView): GuestAlbumDto {
    return {
      ...v,
      date: day(v.date),
      uploadsUntil: day(v.uploadsUntil),
      deletesAt: day(v.deletesAt),
    };
  }
}

export class AlbumPosterDto {
  @ApiProperty() coupleNames!: string;
  @ApiProperty(date) date!: string | null;
  @ApiProperty() guestsSeeAll!: boolean;
  @ApiProperty() url!: string;
  @ApiProperty({ type: AlbumQrDto }) qr!: AlbumQrDto;

  static from(v: AlbumPosterView): AlbumPosterDto {
    return { ...v, date: day(v.date) };
  }
}

export class EnterAlbumDto {
  @ApiProperty({ example: 'Sofía Ortega' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;
}

export class AlbumEntryDto {
  @ApiProperty({ description: 'Clave de este móvil: va en `x-album-key`.' })
  key!: string;
  @ApiProperty() name!: string;
}

export class GuestPhotosQueryDto extends CursorPaginationQueryDto {
  @ApiPropertyOptional({ enum: GUEST_VIEWS, default: 'ALL' })
  @IsOptional()
  @IsIn(GUEST_VIEWS)
  view?: (typeof GUEST_VIEWS)[number];
}

export class UploadAlbumPhotoDto {
  @ApiProperty({ description: 'Identificador del móvil: evita repetidas.' })
  @IsUUID()
  clientId!: string;
}

export class GuestPhotoDto {
  @ApiProperty() id!: string;
  @ApiProperty() by!: string;
  @ApiProperty({ format: 'date-time' }) at!: string;
  @ApiProperty() width!: number;
  @ApiProperty() height!: number;
  @ApiProperty({ description: 'Vale una hora.' }) url!: string;
  @ApiProperty() thumbUrl!: string;
  @ApiProperty() mine!: boolean;
  @ApiProperty({ enum: STATES }) state!: (typeof STATES)[number];

  static from(v: GuestPhotoView): GuestPhotoDto {
    return { ...v, at: v.at.toISOString() };
  }
}
