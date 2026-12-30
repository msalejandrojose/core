import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import type { QuoteReading } from '../../application/ports/wedding-quote-reading-repository.port';
import { QuoteReadingUseCases } from '../../application/use-cases/quote-reading.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  detailsOf,
  NewQuoteReadingsDto,
  QuoteDetailsDto,
  QuoteReadingDto,
  SavedReadingDto,
} from './dto/quote-details.dto';

const all = (list: QuoteReading[]) => list.map((r) => QuoteReadingDto.from(r));

// Solo la pareja: lo comprueban los casos de uso.
@ApiTags('wedding-quote-readings')
@Auth()
@Controller()
export class WeddingQuoteReadingsController {
  constructor(
    private readonly readings: QuoteReadingUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  private actor(user: AccessTokenPayload) {
    return this.actors.resolve(user.sub);
  }

  @Get('wedding-budget-items/:itemId/quote-readings')
  @ApiOperation({ summary: 'Presupuestos subidos que faltan por revisar' })
  @ApiOkResponse({ type: [QuoteReadingDto] })
  async list(
    @CurrentUser() user: AccessTokenPayload,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<QuoteReadingDto[]> {
    return all(await this.readings.list(await this.actor(user), itemId));
  }

  @Post('wedding-budget-items/:itemId/quote-readings')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Poner a la cola para que los lea la IA' })
  @ApiCreatedResponse({ type: [QuoteReadingDto] })
  async add(
    @CurrentUser() user: AccessTokenPayload,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: NewQuoteReadingsDto,
  ): Promise<QuoteReadingDto[]> {
    return all(
      await this.readings.add(await this.actor(user), itemId, dto.fileIds),
    );
  }

  @Post('wedding-quote-readings/:readingId/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Leerlo ahora, o volver a intentarlo. Tarda hasta que acaba',
  })
  @ApiOkResponse({ type: [QuoteReadingDto] })
  async read(
    @CurrentUser() user: AccessTokenPayload,
    @Param('readingId', ParseUUIDPipe) readingId: string,
  ): Promise<QuoteReadingDto[]> {
    return all(await this.readings.read(await this.actor(user), readingId));
  }

  @Get('wedding-quote-readings/:readingId/file-url')
  @ApiOperation({ summary: 'URL temporal para ver el documento' })
  async fileUrl(
    @CurrentUser() user: AccessTokenPayload,
    @Param('readingId', ParseUUIDPipe) readingId: string,
  ): Promise<{ url: string }> {
    return {
      url: await this.readings.fileUrl(await this.actor(user), readingId),
    };
  }

  @Post('wedding-quote-readings/:readingId/save')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ya revisado: guardarlo como opción del gasto' })
  @ApiOkResponse({ type: SavedReadingDto })
  async save(
    @CurrentUser() user: AccessTokenPayload,
    @Param('readingId', ParseUUIDPipe) readingId: string,
    @Body() dto: QuoteDetailsDto,
  ): Promise<SavedReadingDto> {
    return this.readings.save(
      await this.actor(user),
      readingId,
      detailsOf(dto),
    );
  }

  @Delete('wedding-quote-readings/:readingId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Quitarlo sin guardar' })
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() user: AccessTokenPayload,
    @Param('readingId', ParseUUIDPipe) readingId: string,
  ): Promise<void> {
    await this.readings.remove(await this.actor(user), readingId);
  }

  @Put('wedding-quotes/:quoteId/details')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Corregir lo leído o decir qué quieren' })
  @ApiNoContentResponse()
  async change(
    @CurrentUser() user: AccessTokenPayload,
    @Param('quoteId', ParseUUIDPipe) quoteId: string,
    @Body() dto: QuoteDetailsDto,
  ): Promise<void> {
    await this.readings.change(await this.actor(user), quoteId, detailsOf(dto));
  }
}
