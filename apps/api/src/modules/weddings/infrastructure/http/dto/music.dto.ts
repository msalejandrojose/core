import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import type { GuestMusicView } from '../../../application/use-cases/guest-music.use-cases';
import type {
  CoupleMusicView,
  SupplierMusic,
  TeamMusicView,
} from '../../../application/use-cases/music.use-cases';
import {
  DEADLINE_DAYS,
  MAX_BANNED,
  type AskState,
  type Moment,
} from '../../../domain/services/music';
import { SITE_STYLES, type SiteStyle } from '../../../domain/services/site';

const STATES = ['OFF', 'OPEN', 'PARTY', 'CLOSED'] as const;
const text = { type: String, nullable: true } as const;
const instant = { type: String, format: 'date-time', nullable: true } as const;
const until = {
  type: String,
  format: 'date',
  nullable: true,
  description: 'Último día para pedir; null sin fecha de boda.',
} as const;
const iso = (d: Date | null) => d?.toISOString() ?? null;

// ── El invitado ──────────────────────────────────────────────────────────

export class OwnSongDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty(text) artist!: string | null;
  @ApiProperty(text) note!: string | null;
}

/** Lo que cabe en la página de la invitación, sin las de los demás. */
export class RsvpMusicDto {
  @ApiProperty(until) until!: string | null;
  @ApiProperty({ description: 'Cuántas les quedan.' }) left!: number;
  @ApiProperty({ type: [OwnSongDto] }) own!: OwnSongDto[];
}

export class OthersSongDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty(text) artist!: string | null;
  @ApiProperty() votes!: number;
  @ApiProperty({ description: 'Se han sumado.' }) joined!: boolean;
}

export class GuestMusicDto extends RsvpMusicDto implements GuestMusicView {
  @ApiProperty() isPreview!: boolean;
  @ApiProperty({ enum: SITE_STYLES }) style!: SiteStyle;
  @ApiProperty({ type: [String] }) partners!: [string, string];
  @ApiProperty() solo!: boolean;
  @ApiProperty({ enum: STATES }) state!: AskState;
  @ApiProperty({ description: 'Alguien del grupo ha dicho que viene.' })
  isComing!: boolean;
  @ApiProperty({
    type: [OthersSongDto],
    nullable: true,
    description: 'Las de los demás; null si los novios no las enseñan.',
  })
  songs!: OthersSongDto[] | null;
}

export class AskSongDto {
  @ApiProperty({ example: 'Bailar pegados' })
  @IsString()
  @MaxLength(120)
  title!: string;

  @ApiPropertyOptional({ ...text, example: 'Sergio Dalma' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  artist?: string | null;

  @ApiPropertyOptional({ ...text, description: 'Dedicatoria.' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string | null;

  @ApiPropertyOptional({ ...text, description: 'La cambian por esta.' })
  @IsOptional()
  @IsUUID()
  replaces?: string | null;
}

export class VoteSongDto {
  @ApiProperty() @IsBoolean() on!: boolean;
}

// ── El DJ ────────────────────────────────────────────────────────────────

export class DedicationDto {
  @ApiProperty() who!: string;
  @ApiProperty() text!: string;
}

export class SongDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty(text) artist!: string | null;
  @ApiProperty({ description: 'Cuántos grupos la quieren.' }) votes!: number;
  @ApiProperty({ ...text, description: 'Quien la pidió primero.' })
  by!: string | null;
  @ApiProperty({ description: 'Que no falte.' }) mustPlay!: boolean;
}

export class DjSongDto extends SongDto {
  @ApiProperty({ type: [DedicationDto] }) notes!: DedicationDto[];
  @ApiProperty({ description: 'Ya ha sonado.' }) played!: boolean;
  @ApiProperty({ ...instant, description: 'Pedida en la fiesta, y cuándo.' })
  liveAt!: string | null;
}

export class DjMomentDto {
  @ApiProperty() name!: string;
  @ApiProperty(instant) at!: string | null;
  @ApiProperty(text) song!: string | null;
  @ApiProperty(text) tip!: string | null;
}

export class SupplierMusicDto {
  @ApiProperty({ description: 'Lleva la fiesta: le llegan las peticiones.' })
  isDj!: boolean;
  @ApiProperty({ type: [String] }) banned!: string[];
  @ApiProperty(text) note!: string | null;
  @ApiProperty(instant) startsAt!: string | null;
  @ApiProperty({ ...text, description: 'A quién da el relevo.' })
  relieves!: string | null;
  @ApiProperty({ type: [DjMomentDto] }) moments!: DjMomentDto[];
  @ApiProperty({ type: [DjSongDto], nullable: true })
  songs!: DjSongDto[] | null;

  static from(v: SupplierMusic): SupplierMusicDto {
    return {
      ...v,
      startsAt: iso(v.startsAt),
      moments: v.moments.map((m) => ({ ...m, at: iso(m.at) })),
      songs: v.songs?.map((s) => ({ ...s, liveAt: iso(s.liveAt) })) ?? null,
    };
  }
}

// ── Los novios ───────────────────────────────────────────────────────────

export class CoupleSongDto extends SongDto {
  @ApiProperty({ type: [DedicationDto] }) notes!: DedicationDto[];
  @ApiProperty({ description: 'Está en «Que no suene».' }) isBanned!: boolean;
}

export class MusicMomentDto {
  @ApiProperty() key!: string;
  @ApiProperty({ description: 'Lo han añadido ellos.' }) isCustom!: boolean;
  @ApiProperty() name!: string;
  @ApiProperty(text) itemId!: string | null;
  @ApiProperty(instant) at!: string | null;
  @ApiProperty(text) song!: string | null;
  @ApiProperty(text) tip!: string | null;

  static from(m: Moment): MusicMomentDto {
    return { ...m, at: iso(m.at) };
  }
}

export class MusicProgramDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ format: 'date-time' }) at!: string;
}

export class CoupleDjDto {
  @ApiProperty() name!: string;
  @ApiProperty({ format: 'date-time' }) from!: string;
}

export class CoupleMusicDto {
  @ApiProperty(text) djNote!: string | null;
  @ApiProperty({ type: [String] }) banned!: string[];
  @ApiProperty() deadlineDays!: number;
  @ApiProperty() guestsCanAsk!: boolean;
  @ApiProperty() showRequests!: boolean;
  @ApiProperty() openAtParty!: boolean;
  @ApiProperty({ enum: STATES }) state!: AskState;
  @ApiProperty(until) until!: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  date!: string | null;
  @ApiProperty({ type: CoupleDjDto, nullable: true }) dj!: CoupleDjDto | null;
  @ApiProperty({
    type: [CoupleSongDto],
    description: 'Pedidas y sin mirar: el DJ aún no las tiene.',
  })
  waiting!: CoupleSongDto[];
  @ApiProperty({ type: [CoupleSongDto] }) songs!: CoupleSongDto[];
  @ApiProperty({ type: [CoupleSongDto] }) removed!: CoupleSongDto[];
  @ApiProperty({ type: [MusicMomentDto] }) moments!: MusicMomentDto[];
  @ApiProperty({ type: [MusicProgramDto] }) program!: MusicProgramDto[];
  @ApiProperty({ type: SupplierMusicDto }) preview!: SupplierMusicDto;

  static from(v: CoupleMusicView): CoupleMusicDto {
    return {
      ...v,
      date: iso(v.date)?.slice(0, 10) ?? null,
      dj: v.dj && { name: v.dj.name, from: v.dj.from.toISOString() },
      moments: v.moments.map((m) => MusicMomentDto.from(m)),
      program: v.program.map((i) => ({ ...i, at: i.at.toISOString() })),
      preview: SupplierMusicDto.from(v.preview),
    };
  }
}

/** Solo se cambia lo que se manda. */
export class UpdateMusicDto {
  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  djNote?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_BANNED + 1)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  banned?: string[];

  @ApiPropertyOptional({ enum: DEADLINE_DAYS })
  @IsOptional()
  @IsIn(DEADLINE_DAYS)
  deadlineDays?: number;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() guestsCanAsk?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() showRequests?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() openAtParty?: boolean;
}

export class AcceptSongsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  songIds!: string[];
}

export class MarkSongDto {
  @ApiPropertyOptional({ description: 'Pasársela al DJ.' })
  @IsOptional()
  @IsBoolean()
  accepted?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() mustPlay?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() removed?: boolean;
}

export class SaveMomentDto {
  @ApiPropertyOptional({ description: 'Solo en los que añaden ellos.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({
    ...text,
    description: 'De qué momento del programa sale la hora.',
  })
  @IsOptional()
  @IsUUID()
  itemId?: string | null;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  song?: string | null;

  @ApiPropertyOptional(text)
  @IsOptional()
  @IsString()
  @MaxLength(300)
  tip?: string | null;
}

// ── La organización ──────────────────────────────────────────────────────

export class TeamDjDto {
  @ApiProperty() supplierId!: string;
  @ApiProperty() name!: string;
  @ApiProperty(text) phone!: string | null;
  @ApiProperty({ format: 'date-time' }) from!: string;
  @ApiProperty(instant) to!: string | null;
  @ApiProperty() hasLink!: boolean;
  @ApiProperty(text) url!: string | null;
  @ApiProperty({ ...instant, description: 'Cuándo abrió el enlace.' })
  openedAt!: string | null;
}

export class TeamMusicDto {
  @ApiProperty({ enum: STATES }) state!: AskState;
  @ApiProperty(until) until!: string | null;
  @ApiProperty({ type: [SongDto] }) songs!: SongDto[];
  @ApiProperty({ description: 'Las que los novios aún no han mirado.' })
  waiting!: number;
  @ApiProperty({ type: TeamDjDto, nullable: true }) dj!: TeamDjDto | null;
  @ApiProperty({ type: [MusicMomentDto] }) moments!: MusicMomentDto[];
  @ApiProperty({ type: [String] }) banned!: string[];
  @ApiProperty() canShare!: boolean;
  @ApiProperty() canRemind!: boolean;
  @ApiProperty({ description: 'Hace menos de un día.' }) reminded!: boolean;

  static from(v: TeamMusicView): TeamMusicDto {
    return {
      ...v,
      dj: v.dj && {
        ...v.dj,
        from: v.dj.from.toISOString(),
        to: iso(v.dj.to),
        openedAt: iso(v.dj.openedAt),
      },
      moments: v.moments.map((m) => MusicMomentDto.from(m)),
    };
  }
}
