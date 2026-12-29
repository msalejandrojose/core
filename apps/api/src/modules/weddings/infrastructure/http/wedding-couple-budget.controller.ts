import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { CoupleBudgetUseCases } from '../../application/use-cases/couple-budget.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  AnswerOfferDto,
  BudgetTargetDto,
  CoupleBudgetDto,
  CreateBudgetVersionDto,
  NewBudgetVersionDto,
  PickQuoteDto,
  RenameBudgetVersionDto,
  SavedOfferRefDto,
  SaveOfferDto,
} from './dto/couple-budget.dto';
import { CoupleMessageDto } from './dto/offers.dto';

// Solo la pareja: lo comprueban los casos de uso. Ni la finca ni la
// organización ven sus versiones ni los presupuestos de otras fincas.
@ApiTags('wedding-couple-budget')
@Auth()
@Controller()
export class WeddingCoupleBudgetController {
  constructor(
    private readonly money: CoupleBudgetUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  private actor(user: AccessTokenPayload) {
    return this.actors.resolve(user.sub);
  }

  @Get('weddings/:id/couple-budget')
  @ApiOperation({ summary: 'El dinero de la pareja: opciones, versiones…' })
  @ApiOkResponse({ type: CoupleBudgetDto })
  async view(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CoupleBudgetDto> {
    return CoupleBudgetDto.from(
      await this.money.view(await this.actor(user), id),
    );
  }

  @Put('weddings/:id/couple-budget/target')
  @ApiOperation({ summary: 'Lo que no quieren pasar' })
  @ApiOkResponse({ type: CoupleBudgetDto })
  async target(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BudgetTargetDto,
  ): Promise<CoupleBudgetDto> {
    return CoupleBudgetDto.from(
      await this.money.setTarget(
        await this.actor(user),
        id,
        dto.targetCents ?? null,
      ),
    );
  }

  @Post('weddings/:id/budget-versions')
  @ApiOperation({ summary: 'Otra versión, copiada de la elegida o de otra' })
  @ApiCreatedResponse({ type: NewBudgetVersionDto })
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateBudgetVersionDto,
  ): Promise<NewBudgetVersionDto> {
    const made = await this.money.create(await this.actor(user), id, dto);
    return { id: made.id, view: CoupleBudgetDto.from(made.view) };
  }

  @Patch('wedding-budget-versions/:versionId')
  @ApiOperation({ summary: 'Cambiarle el nombre' })
  @ApiOkResponse({ type: CoupleBudgetDto })
  async rename(
    @CurrentUser() user: AccessTokenPayload,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Body() dto: RenameBudgetVersionDto,
  ): Promise<CoupleBudgetDto> {
    return CoupleBudgetDto.from(
      await this.money.rename(await this.actor(user), versionId, dto.name),
    );
  }

  @Put('wedding-budget-versions/:versionId/picks/:itemId')
  @ApiOperation({ summary: 'Qué opción lleva de una partida, o ninguna' })
  @ApiOkResponse({ type: CoupleBudgetDto })
  async pick(
    @CurrentUser() user: AccessTokenPayload,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: PickQuoteDto,
  ): Promise<CoupleBudgetDto> {
    return CoupleBudgetDto.from(
      await this.money.pick(
        await this.actor(user),
        versionId,
        itemId,
        dto.quoteId ?? null,
      ),
    );
  }

  @Post('wedding-budget-versions/:versionId/choose')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Elegir esta. No avisa a nadie' })
  @ApiOkResponse({ type: CoupleBudgetDto })
  async choose(
    @CurrentUser() user: AccessTokenPayload,
    @Param('versionId', ParseUUIDPipe) versionId: string,
  ): Promise<CoupleBudgetDto> {
    return CoupleBudgetDto.from(
      await this.money.choose(await this.actor(user), versionId),
    );
  }

  @Delete('wedding-budget-versions/:versionId')
  @ApiOperation({ summary: 'Borrarla' })
  @ApiOkResponse({ type: CoupleBudgetDto })
  async remove(
    @CurrentUser() user: AccessTokenPayload,
    @Param('versionId', ParseUUIDPipe) versionId: string,
  ): Promise<CoupleBudgetDto> {
    return CoupleBudgetDto.from(
      await this.money.remove(await this.actor(user), versionId),
    );
  }

  @Post('wedding-saved-offers')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Guardar el presupuesto de una finca; crea la boda si no la hay',
  })
  @ApiOkResponse({ type: SavedOfferRefDto })
  async save(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: SaveOfferDto,
  ): Promise<SavedOfferRefDto> {
    return this.money.save(await this.actor(user), {
      token: dto.token,
      partnerAName: dto.partnerAName ?? '',
      partnerBName: dto.partnerBName ?? '',
    });
  }

  @Put('wedding-quotes/:quoteId/offer-answer')
  @ApiOperation({ summary: 'Aceptar el de una finca o decirle que no' })
  @ApiOkResponse({ type: CoupleBudgetDto })
  async answer(
    @CurrentUser() user: AccessTokenPayload,
    @Param('quoteId', ParseUUIDPipe) quoteId: string,
    @Body() dto: AnswerOfferDto,
  ): Promise<CoupleBudgetDto> {
    return CoupleBudgetDto.from(
      await this.money.answer(await this.actor(user), quoteId, dto),
    );
  }

  @Post('wedding-quotes/:quoteId/offer-message')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Preguntar a la finca' })
  @ApiNoContentResponse()
  async message(
    @CurrentUser() user: AccessTokenPayload,
    @Param('quoteId', ParseUUIDPipe) quoteId: string,
    @Body() dto: CoupleMessageDto,
  ): Promise<void> {
    await this.money.message(await this.actor(user), quoteId, dto.text);
  }
}
