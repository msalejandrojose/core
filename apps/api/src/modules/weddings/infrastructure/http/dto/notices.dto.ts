import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import type { NoticeRow } from '../../../application/ports/wedding-notice-repository.port';
import type {
  PreferencesView,
  VenueNoteView,
} from '../../../application/use-cases/notices.use-cases';
import {
  DEADLINE_LEADS,
  EMAIL_MODES,
  NOTICE_TOPICS,
  type DeadlineLead,
  type EmailMode,
  type NoticeTopic,
} from '../../../domain/services/notices';

export class NoticesQueryDto {
  @ApiPropertyOptional({ description: 'Solo los que están sin leer.' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  unread?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cursor?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class NoticeWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
}

export class NoticeDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: NOTICE_TOPICS }) topic!: NoticeTopic;
  @ApiProperty({ type: NoticeWeddingDto, nullable: true })
  wedding!: NoticeWeddingDto | null;
  @ApiProperty() title!: string;
  @ApiProperty() body!: string;
  @ApiProperty({ description: 'Pantalla de la aplicación que lo explica.' })
  path!: string;
  @ApiProperty() important!: boolean;
  @ApiProperty() read!: boolean;
  @ApiProperty({ format: 'date-time' }) happenedAt!: string;

  static from(this: void, { readAt, ...n }: NoticeRow): NoticeDto {
    return {
      ...n,
      read: readAt !== null,
      happenedAt: n.happenedAt.toISOString(),
    };
  }
}

export class NoticesPageDto {
  @ApiProperty({ type: [NoticeDto] }) items!: NoticeDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}

export class NoticesUnreadDto {
  @ApiProperty() count!: number;
}

export class TopicPreferenceDto {
  @ApiProperty({ enum: NOTICE_TOPICS })
  @IsIn(NOTICE_TOPICS)
  topic!: NoticeTopic;

  @ApiProperty() @IsBoolean() inApp!: boolean;
  @ApiProperty() @IsBoolean() email!: boolean;
}

export class NoticePreferencesDto {
  @ApiProperty({
    type: [TopicPreferenceDto],
    description: 'Al leer, solo los temas que le pueden llegar.',
  })
  @IsArray()
  @ArrayMaxSize(NOTICE_TOPICS.length)
  @ValidateNested({ each: true })
  @Type(() => TopicPreferenceDto)
  topics!: TopicPreferenceDto[];

  @ApiProperty({ enum: DEADLINE_LEADS })
  @IsIn(DEADLINE_LEADS)
  deadlineLead!: DeadlineLead;

  @ApiProperty({ enum: EMAIL_MODES })
  @IsIn(EMAIL_MODES)
  emailMode!: EmailMode;

  static from(v: PreferencesView): NoticePreferencesDto {
    return {
      topics: v.available.map((topic) => ({ topic, ...v.topics[topic] })),
      deadlineLead: v.deadlineLead,
      emailMode: v.emailMode,
    };
  }
}

export class SaveVenueNoteDto {
  @ApiProperty({ maxLength: 1000 })
  @IsString()
  @Length(1, 1000)
  body!: string;
}

export class VenueNoteDto {
  @ApiProperty({ type: String, nullable: true }) body!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  publishedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) venueName!: string | null;
  @ApiProperty() canEdit!: boolean;

  static from(v: VenueNoteView): VenueNoteDto {
    return {
      body: v.note?.body ?? null,
      publishedAt: v.note?.publishedAt.toISOString() ?? null,
      venueName: v.venueName,
      canEdit: v.canEdit,
    };
  }
}
