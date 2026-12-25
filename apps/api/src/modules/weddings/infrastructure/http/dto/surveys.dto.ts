import {
  ApiProperty,
  ApiPropertyOptional,
  type ApiPropertyOptions,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import type {
  Review,
  Survey,
} from '../../../application/ports/wedding-survey-repository.port';
import type {
  CoupleSurveyView,
  GuestFeedbackView,
} from '../../../application/use-cases/couple-survey.use-cases';
import type { GuestSurveyView } from '../../../application/use-cases/guest-survey.use-cases';
import type {
  SurveyDetail,
  SurveyOverview,
  SurveyRow,
} from '../../../application/use-cases/survey-admin.use-cases';
import type {
  PublicReviews,
  VenueReviewsView,
} from '../../../application/use-cases/venue-reviews.use-cases';
import {
  KEYS,
  kindOf,
  QUESTION_KINDS,
  SURVEY_AUDIENCES,
  WITHDRAWAL_REASONS,
  type QuestionKind,
  type QuestionSummary,
  type SurveyAnswers,
  type SurveyAudience,
  type SurveyField,
  type SurveyState,
  type WithdrawalReason,
} from '../../../domain/services/surveys';

const STATES = ['NOT_YET', 'OPEN', 'CLOSED'] as const;
const text = { type: String, nullable: true } as const;
const number = { type: Number, nullable: true } as const;
const dayType = {
  type: String,
  format: 'date',
  example: '2026-12-12',
} as const;
const day = (d: Date) => d.toISOString().slice(0, 10);

/** Notas de 1 a 5, textos y `yes`/`no`, por la clave de cada pregunta. */
const answersType = {
  type: 'object',
  additionalProperties: { oneOf: [{ type: 'number' }, { type: 'string' }] },
  example: { venue: 5, food: 4, improve: 'Más luz en el aparcamiento.' },
} satisfies ApiPropertyOptions;

// ── Preguntas ────────────────────────────────────────────────────────────

export class SurveyQuestionDto {
  @ApiProperty() key!: string;
  @ApiProperty() label!: string;
  @ApiProperty({ enum: QUESTION_KINDS }) kind!: QuestionKind;
  @ApiProperty() required!: boolean;
  @ApiProperty({
    description: 'El mensaje para los novios: solo lo leen ellos.',
  })
  isMessage!: boolean;

  static from(f: SurveyField): SurveyQuestionDto {
    return {
      key: f.key,
      label: f.label ?? f.key,
      kind: kindOf(f),
      required: !!f.required,
      isMessage: f.key === KEYS.message,
    };
  }
}

export class SurveyAnswersDto {
  @ApiProperty(answersType)
  @IsObject()
  answers!: SurveyAnswers;
}

// ── El invitado ──────────────────────────────────────────────────────────

export class GuestSurveyDto {
  @ApiProperty({ enum: STATES }) state!: SurveyState;
  @ApiProperty() firstName!: string;
  @ApiProperty() coupleNames!: string;
  @ApiProperty(dayType) closesOn!: string;
  @ApiProperty({ type: [SurveyQuestionDto] }) questions!: SurveyQuestionDto[];
  @ApiProperty({ ...answersType, nullable: true })
  answers!: SurveyAnswers | null;
  @ApiProperty(text) coverUrl!: string | null;
  @ApiProperty(text) albumUrl!: string | null;

  static from({ fields, ...v }: GuestSurveyView): GuestSurveyDto {
    return { ...v, questions: fields.map((f) => SurveyQuestionDto.from(f)) };
  }
}

// ── Reseñas ──────────────────────────────────────────────────────────────

export class PublicReviewDto {
  @ApiProperty() id!: string;
  @ApiProperty() rating!: number;
  @ApiProperty() text!: string;
  @ApiProperty() signature!: string;
  @ApiProperty() signsWithNames!: boolean;
  @ApiProperty({ example: '2026-12', description: 'Mes de la boda.' })
  month!: string;
  @ApiProperty(text) reply!: string | null;

  static from(r: Review): PublicReviewDto {
    return {
      id: r.id,
      rating: r.rating,
      text: r.text,
      signature: r.signature,
      signsWithNames: r.signsWithNames,
      month: day(r.weddingDate).slice(0, 7),
      reply: r.reply,
    };
  }
}

export class PublicReviewsDto {
  @ApiProperty() venueName!: string;
  @ApiProperty(text) venueCity!: string | null;
  @ApiProperty({ ...number, example: 4.3 }) average!: number | null;
  @ApiProperty({ type: [PublicReviewDto] }) reviews!: PublicReviewDto[];

  static from(v: PublicReviews): PublicReviewsDto {
    return {
      venueName: v.venue.name,
      venueCity: v.venue.city,
      average: v.average,
      reviews: v.reviews.map((r) => PublicReviewDto.from(r)),
    };
  }
}

/** La reseña para los novios y la organización, también si se ha retirado. */
export class ReviewDto extends PublicReviewDto {
  @ApiProperty() isWithdrawn!: boolean;
  @ApiProperty({ enum: WITHDRAWAL_REASONS, nullable: true })
  withdrawnReason!: WithdrawalReason | null;
  @ApiProperty(text) withdrawnNote!: string | null;

  static of(r: Review): ReviewDto {
    return {
      ...PublicReviewDto.from(r),
      isWithdrawn: !!r.withdrawnAt,
      withdrawnReason: r.withdrawnReason,
      withdrawnNote: r.withdrawnNote,
    };
  }
}

export class PublishReviewDto {
  @ApiProperty({ minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiProperty({ maxLength: 4000 })
  @IsString()
  @MaxLength(4000)
  text!: string;

  @ApiProperty({ description: '`false`: «Una pareja casada en…».' })
  @IsBoolean()
  signsWithNames!: boolean;
}

export class ReviewReplyDto {
  @ApiProperty({ maxLength: 2000, description: 'Vacía quita la que había.' })
  @IsString()
  @MaxLength(2000)
  text!: string;
}

// ── La pareja ────────────────────────────────────────────────────────────

export class ReviewSignaturesDto {
  @ApiProperty({ example: 'Lucía y Marcos' }) names!: string;
  @ApiProperty({ example: 'Una pareja casada en diciembre de 2026' })
  anonymous!: string;
}

export class CoupleSurveyDto {
  @ApiProperty({ enum: STATES }) state!: SurveyState;
  @ApiProperty({ ...dayType, nullable: true }) closesOn!: string | null;
  @ApiProperty({ type: [SurveyQuestionDto] }) questions!: SurveyQuestionDto[];
  @ApiProperty({ ...answersType, nullable: true })
  answers!: SurveyAnswers | null;
  @ApiProperty(text) venueName!: string | null;
  @ApiProperty({ type: ReviewSignaturesDto, nullable: true })
  signatures!: ReviewSignaturesDto | null;
  @ApiProperty({ type: ReviewDto, nullable: true }) review!: ReviewDto | null;
  @ApiProperty(text) reviewsUrl!: string | null;

  static from({ fields, review, ...v }: CoupleSurveyView): CoupleSurveyDto {
    return {
      ...v,
      questions: fields.map((f) => SurveyQuestionDto.from(f)),
      review: review && ReviewDto.of(review),
    };
  }
}

export class GuestMessageDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() text!: string;
  @ApiProperty() at!: Date;
}

export class GuestFeedbackDto {
  @ApiProperty() askGuests!: boolean;
  @ApiProperty() askMessage!: boolean;
  @ApiProperty() responses!: number;
  @ApiProperty() firstDay!: number;
  @ApiProperty(number) reminderDay!: number | null;
  @ApiProperty({ type: [GuestMessageDto] }) messages!: GuestMessageDto[];

  static from(v: GuestFeedbackView): GuestFeedbackDto {
    return v;
  }
}

export class UpdateGuestFeedbackDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  askGuests?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  askMessage?: boolean;
}

// ── La finca ─────────────────────────────────────────────────────────────

export class GuestRatingDto {
  @ApiProperty() label!: string;
  @ApiProperty() average!: number;
}

export class VenueGuestRatingsDto {
  @ApiProperty() weddingId!: string;
  @ApiProperty() couple!: string;
  @ApiProperty(dayType) date!: string;
  @ApiProperty() responses!: number;
  @ApiProperty({ type: [GuestRatingDto] }) ratings!: GuestRatingDto[];
}

export class VenueImprovementDto {
  @ApiProperty() weddingId!: string;
  @ApiProperty() couple!: string;
  @ApiProperty() text!: string;
}

export class VenueReviewsDto extends PublicReviewsDto {
  @ApiProperty({ description: 'Página pública.' }) url!: string;
  @ApiProperty() canReply!: boolean;
  @ApiProperty({
    type: [VenueGuestRatingsDto],
    description: 'Solo bodas con 5 respuestas o más, sin nombres.',
  })
  guests!: VenueGuestRatingsDto[];
  @ApiProperty({ type: [VenueImprovementDto] })
  improvements!: VenueImprovementDto[];

  static of(v: VenueReviewsView): VenueReviewsDto {
    return {
      ...PublicReviewsDto.from(v),
      url: v.url,
      canReply: v.canReply,
      guests: v.guests.map((g) => ({ ...g, date: day(g.date) })),
      improvements: v.improvements,
    };
  }
}

// ── La organización ──────────────────────────────────────────────────────

export class CoupleRatingsDto {
  @ApiProperty(number) venue!: number | null;
  @ApiProperty(number) food!: number | null;
  @ApiProperty(number) organization!: number | null;
  @ApiProperty(number) app!: number | null;
}

export class SurveyRowDto {
  @ApiProperty() weddingId!: string;
  @ApiProperty() couple!: string;
  @ApiProperty(dayType) date!: string;
  @ApiProperty(text) venueName!: string | null;
  @ApiProperty({ enum: STATES }) state!: SurveyState;
  @ApiProperty(dayType) closesOn!: string;
  @ApiProperty({ type: CoupleRatingsDto, nullable: true })
  ratings!: CoupleRatingsDto | null;
  @ApiProperty() guestResponses!: number;
  @ApiProperty({ ...number, description: 'Con menos de 5, `null`.' })
  guestAverage!: number | null;
  @ApiProperty({ type: ReviewDto, nullable: true }) review!: ReviewDto | null;

  static of({ wedding, review, ...r }: SurveyRow): SurveyRowDto {
    return {
      weddingId: wedding.id,
      couple: wedding.couple,
      date: day(wedding.date),
      venueName: wedding.venueName,
      state: r.state,
      closesOn: r.closesOn,
      ratings: r.ratings,
      guestResponses: r.guestResponses,
      guestAverage: r.guestAverage,
      review: review && ReviewDto.of(review),
    };
  }
}

export class SurveyAlertDto {
  @ApiProperty() weddingId!: string;
  @ApiProperty() couple!: string;
  @ApiProperty() rating!: number;
  @ApiProperty(text) comment!: string | null;
  @ApiProperty() canHandle!: boolean;
}

export class SurveyOverviewDto {
  @ApiProperty({ type: [SurveyRowDto] }) items!: SurveyRowDto[];
  @ApiProperty() total!: number;
  @ApiProperty({ type: [SurveyAlertDto] }) alerts!: SurveyAlertDto[];
  @ApiProperty({ description: 'Cambia preguntas y retira reseñas.' })
  canManage!: boolean;

  static from(v: SurveyOverview): SurveyOverviewDto {
    return { ...v, items: v.items.map((r) => SurveyRowDto.of(r)) };
  }
}

export class CoupleAnswerDto {
  @ApiProperty() label!: string;
  @ApiProperty() answer!: string;
}

export class QuestionSummaryDto implements QuestionSummary {
  @ApiProperty() key!: string;
  @ApiProperty() label!: string;
  @ApiProperty({ enum: QUESTION_KINDS }) kind!: QuestionKind;
  @ApiProperty() answers!: number;
  @ApiProperty(number) average!: number | null;
  @ApiProperty(number) yes!: number | null;
  @ApiProperty({ type: [String] }) texts!: string[];
}

export class SurveyDetailDto extends SurveyRowDto {
  @ApiProperty({ type: [CoupleAnswerDto] }) answers!: CoupleAnswerDto[];
  @ApiProperty({ type: [QuestionSummaryDto], nullable: true })
  guests!: QuestionSummaryDto[] | null;

  static from(v: SurveyDetail): SurveyDetailDto {
    return { ...SurveyRowDto.of(v), answers: v.couple, guests: v.guests };
  }
}

export class SurveyPageQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 25, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 25;
}

export class SurveyPlanDto {
  @ApiProperty({ enum: SURVEY_AUDIENCES }) audience!: SurveyAudience;
  @ApiProperty({ type: [SurveyQuestionDto] }) questions!: SurveyQuestionDto[];
  @ApiProperty() firstDay!: number;
  @ApiProperty(number) reminderDay!: number | null;

  static from(s: Survey): SurveyPlanDto {
    return {
      audience: s.audience,
      questions: s.schema.fields.map((f) => SurveyQuestionDto.from(f)),
      firstDay: s.firstDay,
      reminderDay: s.reminderDay,
    };
  }
}

export class QuestionInputDto {
  @ApiPropertyOptional({ description: 'Sin ella, es una pregunta nueva.' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  key?: string;

  @ApiProperty({ maxLength: 200 })
  @IsString()
  @MaxLength(200)
  label!: string;

  @ApiProperty({ enum: QUESTION_KINDS })
  @IsIn(QUESTION_KINDS)
  kind!: QuestionKind;

  @ApiProperty()
  @IsBoolean()
  required!: boolean;
}

export class SaveSurveyPlanDto {
  @ApiProperty({ type: [QuestionInputDto] })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => QuestionInputDto)
  questions!: QuestionInputDto[];

  @ApiProperty({ minimum: 1, maximum: 21 })
  @IsInt()
  @Min(1)
  @Max(21)
  firstDay!: number;

  @ApiProperty({ ...number, description: '`null`: sin recordatorio.' })
  @ValidateIf((o: SaveSurveyPlanDto) => o.reminderDay !== null)
  @IsInt()
  reminderDay!: number | null;
}

export class WithdrawReviewDto {
  @ApiProperty({ enum: WITHDRAWAL_REASONS })
  @IsIn(WITHDRAWAL_REASONS)
  reason!: WithdrawalReason;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
