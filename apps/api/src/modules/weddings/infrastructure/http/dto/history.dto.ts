import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import type { ChangeRow } from '../../../application/ports/wedding-history-repository.port';
import type { HistoryView } from '../../../application/use-cases/history.use-cases';
import {
  CHANGE_ROLES,
  CHANGE_SECTIONS,
  type ChangeRole,
  type ChangeSection,
} from '../../../domain/services/history';

const KINDS = ['CHANGE', 'DELIVERY', 'DOWNLOAD'] as const;

export class HistoryQueryDto {
  @ApiPropertyOptional({ enum: CHANGE_ROLES })
  @IsOptional()
  @IsIn(CHANGE_ROLES)
  role?: ChangeRole;

  @ApiPropertyOptional({ enum: CHANGE_SECTIONS })
  @IsOptional()
  @IsIn(CHANGE_SECTIONS)
  section?: ChangeSection;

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

export class HistoryChangeDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'Lucía' }) actorName!: string;
  @ApiProperty({ enum: CHANGE_ROLES }) role!: ChangeRole;
  @ApiProperty({ enum: CHANGE_SECTIONS }) section!: ChangeSection;
  @ApiProperty({ enum: KINDS }) kind!: (typeof KINDS)[number];
  @ApiProperty({
    example: 'movió a Pedro Navarro de mesa',
    description: 'Se lee detrás del nombre.',
  })
  action!: string;
  @ApiProperty({ type: String, nullable: true }) before!: string | null;
  @ApiProperty({ type: String, nullable: true }) after!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;

  static from(this: void, r: ChangeRow): HistoryChangeDto {
    return { ...r, createdAt: r.createdAt.toISOString() };
  }
}

export class HistoryPageDto {
  @ApiProperty({ type: [HistoryChangeDto] }) items!: HistoryChangeDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}

export class HistoryTotalsDto {
  @ApiProperty() changes!: number;
  @ApiProperty() deliveries!: number;
  @ApiProperty() downloads!: number;
  @ApiProperty({ description: 'Personas distintas que han hecho algo.' })
  people!: number;
}

export class HistorySummaryDto {
  @ApiProperty({ enum: CHANGE_SECTIONS, isArray: true })
  sections!: ChangeSection[];
  @ApiProperty({ enum: CHANGE_ROLES, isArray: true }) roles!: ChangeRole[];
  @ApiProperty({ type: HistoryTotalsDto, description: 'Últimos 30 días.' })
  totals!: HistoryTotalsDto;

  static from(v: HistoryView): HistorySummaryDto {
    return v;
  }
}

export class HistoryExportDto {
  @ApiProperty({ description: 'CSV separado por punto y coma.' })
  csv!: string;
}
