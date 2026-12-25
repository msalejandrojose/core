import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';
import type { CatererMember } from '../../../application/ports/wedding-caterer-repository.port';
import type {
  CatererOverviewItem,
  CatererWeddingView,
} from '../../../application/use-cases/caterer.use-cases';
import {
  CATERER_SECTION_STATUSES,
  type CatererSectionStatus,
} from '../../../domain/services/caterer';
import {
  DELIVERY_KINDS,
  type DeliveryKind,
} from '../../../domain/services/deliveries';
import { KitchenSheetDto, SeatingDto } from './catering.dto';
import { DeliveryChangeDto } from './deliveries.dto';

const iso = (d: Date | null) => d?.toISOString() ?? null;
const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

export class CatererMemberDto {
  @ApiProperty() userId!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ type: String, nullable: true }) firstName!: string | null;
  @ApiProperty({ type: String, nullable: true }) lastName!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastLoginAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: string;

  static from(m: CatererMember): CatererMemberDto {
    return {
      ...m,
      lastLoginAt: iso(m.lastLoginAt),
      createdAt: m.createdAt.toISOString(),
    };
  }
}

export class InviteCatererMemberDto {
  @ApiProperty()
  @IsEmail({}, { message: 'Escribe un email válido.' })
  email!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string | null;
}

export class CatererWeddingRefDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  date!: string | null;
  @ApiProperty({ type: String, nullable: true }) venueName!: string | null;
  @ApiProperty({ type: String, nullable: true }) venueAddress!: string | null;
}

export class HeadcountDto {
  @ApiProperty() attending!: number;
  @ApiProperty() pending!: number;
  @ApiProperty({ description: 'Niños, contando los que no han respondido.' })
  children!: number;
  @ApiProperty() babies!: number;
}

export class CatererSectionDto {
  @ApiProperty({ enum: DELIVERY_KINDS }) kind!: DeliveryKind;
  @ApiProperty({
    enum: CATERER_SECTION_STATUSES,
    description:
      'DRAFT: sin entregar. NEW: entregada y sin ver. CHANGED: ha cambiado desde que la vio.',
  })
  status!: CatererSectionStatus;
  @ApiProperty({ description: 'Entregada, y los novios la están cambiando.' })
  reopened!: boolean;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  dueDate!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  deliveredAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  seenAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) seenBy!: string | null;
  @ApiProperty({ description: 'Personas de las que aún no se sabe.' })
  missing!: number;
  @ApiProperty({ type: [DeliveryChangeDto] }) changes!: DeliveryChangeDto[];
  @ApiProperty({ description: 'Se devuelve al darla por vista.' })
  revision!: string;
}

export class CatererOverviewDto {
  @ApiProperty({ type: CatererWeddingRefDto }) wedding!: CatererWeddingRefDto;
  @ApiProperty({ type: HeadcountDto }) headcount!: HeadcountDto;
  @ApiProperty({ type: [CatererSectionDto] }) sections!: CatererSectionDto[];
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Personas con alergias o dieta. `null`: sin entregar.',
  })
  dietGuests!: number | null;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'De ellas, con alguna alergia grave. `null`: sin entregar.',
  })
  severeGuests!: number | null;

  static from(v: CatererOverviewItem): CatererOverviewDto {
    const { venue } = v.wedding;
    return {
      wedding: {
        id: v.wedding.id,
        title: v.wedding.title,
        date: day(v.wedding.date),
        venueName: venue?.name ?? null,
        venueAddress:
          [venue?.address, venue?.city].filter(Boolean).join(', ') || null,
      },
      headcount: v.headcount,
      dietGuests: v.dietGuests,
      severeGuests: v.severeGuests,
      sections: v.sections.map((s) => ({
        ...s,
        deliveredAt: iso(s.deliveredAt),
        seenAt: iso(s.seenAt),
      })),
    };
  }
}

export class CatererTableDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() seats!: number;
  @ApiProperty() guests!: number;
}

export class CatererTimelineItemDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, format: 'date-time' }) startsAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  endsAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) place!: string | null;
  @ApiProperty({ description: 'Lo hace este catering.' }) mine!: boolean;
}

export class CatererWeddingDto extends CatererOverviewDto {
  @ApiProperty({
    description:
      'Las alergias están entregadas. Si no, no se sabe si hay: no significa que no haya.',
  })
  allergiesReady!: boolean;
  @ApiProperty({ type: KitchenSheetDto, nullable: true })
  kitchen!: KitchenSheetDto | null;
  @ApiProperty({ type: [CatererTableDto], nullable: true })
  tables!: CatererTableDto[] | null;
  @ApiProperty({
    type: SeatingDto,
    nullable: true,
    description: 'Para el Excel de cocina por mesas.',
  })
  seating!: SeatingDto | null;
  @ApiProperty({ type: [CatererTimelineItemDto] })
  timeline!: CatererTimelineItemDto[];

  static fromDetail(v: CatererWeddingView): CatererWeddingDto {
    return {
      ...CatererOverviewDto.from(v),
      allergiesReady: v.allergiesReady,
      kitchen: v.kitchen && KitchenSheetDto.from(v.kitchen),
      tables: v.tables,
      seating: v.seating && SeatingDto.from(v.seating),
      timeline: v.timeline.map((i) => ({
        ...i,
        startsAt: i.startsAt.toISOString(),
        endsAt: iso(i.endsAt),
      })),
    };
  }
}
