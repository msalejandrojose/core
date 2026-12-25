import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { Public } from '../../../iam/infrastructure/http/decorators/public.decorator';
import { CoupleSurveyUseCases } from '../../application/use-cases/couple-survey.use-cases';
import { GuestSurveyUseCases } from '../../application/use-cases/guest-survey.use-cases';
import { SurveyAdminUseCases } from '../../application/use-cases/survey-admin.use-cases';
import { VenueReviewsUseCases } from '../../application/use-cases/venue-reviews.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  SURVEY_AUDIENCES,
  type SurveyAudience,
} from '../../domain/services/surveys';
import {
  CoupleSurveyDto,
  GuestFeedbackDto,
  GuestSurveyDto,
  PublicReviewsDto,
  PublishReviewDto,
  ReviewReplyDto,
  SaveSurveyPlanDto,
  SurveyAnswersDto,
  SurveyDetailDto,
  SurveyOverviewDto,
  SurveyPageQueryDto,
  SurveyPlanDto,
  UpdateGuestFeedbackDto,
  VenueReviewsDto,
  WithdrawReviewDto,
} from './dto/surveys.dto';

const TOKEN = 'x-survey-token';

// La encuesta del invitado, sin cuenta. El token va en una cabecera para que no
// acabe en los registros. No se guardan ni la IP ni el navegador.
@ApiTags('guest-survey')
@ApiHeader({ name: TOKEN, description: 'Token del enlace del correo.' })
@Public()
@Controller('guest-survey')
export class GuestSurveyController {
  constructor(private readonly surveys: GuestSurveyUseCases) {}

  @Get()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'Las preguntas y lo que ya contestó' })
  @ApiOkResponse({ type: GuestSurveyDto })
  async view(@Headers(TOKEN) token = ''): Promise<GuestSurveyDto> {
    return GuestSurveyDto.from(await this.surveys.view(token));
  }

  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Contestar o cambiar la respuesta' })
  @ApiNoContentResponse()
  submit(
    @Headers(TOKEN) token = '',
    @Body() dto: SurveyAnswersDto,
  ): Promise<void> {
    return this.surveys.submit(token, dto.answers);
  }
}

@ApiTags('venue-reviews')
@Public()
@Throttle({ default: { limit: 120, ttl: 60_000 } })
@Controller('venue-reviews')
export class PublicVenueReviewsController {
  constructor(private readonly reviews: VenueReviewsUseCases) {}

  @Get(':slug')
  @ApiOperation({ summary: 'Reseñas publicadas de una finca' })
  @ApiOkResponse({ type: PublicReviewsDto })
  async list(@Param('slug') slug: string): Promise<PublicReviewsDto> {
    return PublicReviewsDto.from(await this.reviews.public(slug));
  }
}

// Solo la pareja: contesta, publica su reseña y lee los mensajes.
@ApiTags('wedding-surveys')
@Auth()
@Controller('weddings/:id')
export class CoupleSurveyController {
  constructor(
    private readonly surveys: CoupleSurveyUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get('survey')
  @ApiOperation({ summary: 'La encuesta de los novios y su reseña' })
  @ApiOkResponse({ type: CoupleSurveyDto })
  async view(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CoupleSurveyDto> {
    const actor = await this.actors.resolve(user.sub);
    return CoupleSurveyDto.from(await this.surveys.view(actor, id));
  }

  @Put('survey')
  @ApiOperation({ summary: 'Contestar o cambiar la respuesta' })
  @ApiOkResponse({ type: CoupleSurveyDto })
  async answer(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SurveyAnswersDto,
  ): Promise<CoupleSurveyDto> {
    const actor = await this.actors.resolve(user.sub);
    return CoupleSurveyDto.from(
      await this.surveys.answer(actor, id, dto.answers),
    );
  }

  @Put('review')
  @ApiOperation({ summary: 'Publicar la reseña de la finca, o cambiarla' })
  @ApiOkResponse({ type: CoupleSurveyDto })
  async publish(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PublishReviewDto,
  ): Promise<CoupleSurveyDto> {
    const actor = await this.actors.resolve(user.sub);
    return CoupleSurveyDto.from(await this.surveys.publish(actor, id, dto));
  }

  @Delete('review')
  @ApiOperation({ summary: 'Borrar la reseña, cuando sea' })
  @ApiOkResponse({ type: CoupleSurveyDto })
  async removeReview(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CoupleSurveyDto> {
    const actor = await this.actors.resolve(user.sub);
    return CoupleSurveyDto.from(await this.surveys.removeReview(actor, id));
  }

  @Get('guest-feedback')
  @ApiOperation({ summary: 'Mensajes de los invitados y qué se les pregunta' })
  @ApiOkResponse({ type: GuestFeedbackDto })
  async feedback(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GuestFeedbackDto> {
    const actor = await this.actors.resolve(user.sub);
    return GuestFeedbackDto.from(await this.surveys.feedback(actor, id));
  }

  @Patch('guest-feedback')
  @ApiOperation({ summary: 'Preguntar o no a los invitados' })
  @ApiOkResponse({ type: GuestFeedbackDto })
  async updateFeedback(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGuestFeedbackDto,
  ): Promise<GuestFeedbackDto> {
    const actor = await this.actors.resolve(user.sub);
    return GuestFeedbackDto.from(
      await this.surveys.saveChoices(actor, id, dto),
    );
  }
}

@ApiTags('venue-reviews')
@Auth()
@Controller('wedding-venues/:id/reviews')
export class VenueReviewsController {
  constructor(
    private readonly reviews: VenueReviewsUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Reseñas, notas de los invitados y comentarios' })
  @ApiOkResponse({ type: VenueReviewsDto })
  async view(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<VenueReviewsDto> {
    const actor = await this.actors.resolve(user.sub);
    return VenueReviewsDto.of(await this.reviews.view(actor, id));
  }

  @Put(':reviewId/reply')
  @ApiOperation({ summary: 'Responder en público, cambiarlo o quitarlo' })
  @ApiOkResponse({ type: VenueReviewsDto })
  async reply(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body() dto: ReviewReplyDto,
  ): Promise<VenueReviewsDto> {
    const actor = await this.actors.resolve(user.sub);
    return VenueReviewsDto.of(
      await this.reviews.reply(actor, id, reviewId, dto.text),
    );
  }
}

const audiencePipe = new ParseEnumPipe(
  Object.fromEntries(SURVEY_AUDIENCES.map((a) => [a, a])),
);

// La organización ve las bodas de su rol; administración, además, cambia las
// preguntas y retira reseñas.
@ApiTags('wedding-surveys')
@Auth()
@Controller('wedding-surveys')
export class WeddingSurveysController {
  constructor(
    private readonly surveys: SurveyAdminUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get('responses')
  @ApiOperation({ summary: 'Notas por boda y avisos de notas bajas' })
  @ApiOkResponse({ type: SurveyOverviewDto })
  async responses(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: SurveyPageQueryDto,
  ): Promise<SurveyOverviewDto> {
    const actor = await this.actors.resolve(user.sub);
    return SurveyOverviewDto.from(await this.surveys.overview(actor, q));
  }

  @Get('responses/:weddingId')
  @ApiOperation({ summary: 'Todo lo contestado en una boda' })
  @ApiOkResponse({ type: SurveyDetailDto })
  async detail(
    @CurrentUser() user: AccessTokenPayload,
    @Param('weddingId', ParseUUIDPipe) weddingId: string,
  ): Promise<SurveyDetailDto> {
    const actor = await this.actors.resolve(user.sub);
    return SurveyDetailDto.from(await this.surveys.detail(actor, weddingId));
  }

  @Post('responses/:weddingId/handled')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Ya se ha hablado con ellos de la nota baja' })
  @ApiNoContentResponse()
  async handled(
    @CurrentUser() user: AccessTokenPayload,
    @Param('weddingId', ParseUUIDPipe) weddingId: string,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.surveys.handled(actor, weddingId);
  }

  @Get('plans')
  @ApiOperation({ summary: 'Preguntas y envíos de las dos encuestas' })
  @ApiOkResponse({ type: [SurveyPlanDto] })
  async plans(
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<SurveyPlanDto[]> {
    const actor = await this.actors.resolve(user.sub);
    return (await this.surveys.plans(actor)).map((s) => SurveyPlanDto.from(s));
  }

  @Put('plans/:audience')
  @ApiParam({ name: 'audience', enum: SURVEY_AUDIENCES })
  @ApiOperation({ summary: 'Cambiar las preguntas y cuándo se envía' })
  @ApiOkResponse({ type: [SurveyPlanDto] })
  async savePlan(
    @CurrentUser() user: AccessTokenPayload,
    @Param('audience', audiencePipe) audience: SurveyAudience,
    @Body() dto: SaveSurveyPlanDto,
  ): Promise<SurveyPlanDto[]> {
    const actor = await this.actors.resolve(user.sub);
    const plans = await this.surveys.savePlan(actor, audience, dto);
    return plans.map((s) => SurveyPlanDto.from(s));
  }

  @Post('reviews/:reviewId/withdrawal')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Retirar una reseña, con el motivo' })
  @ApiNoContentResponse()
  async withdraw(
    @CurrentUser() user: AccessTokenPayload,
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body() dto: WithdrawReviewDto,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.surveys.withdraw(actor, reviewId, {
      reason: dto.reason,
      note: dto.note ?? null,
    });
  }

  @Delete('reviews/:reviewId/withdrawal')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Volver a publicarla' })
  @ApiNoContentResponse()
  async restore(
    @CurrentUser() user: AccessTokenPayload,
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.surveys.restore(actor, reviewId);
  }
}
