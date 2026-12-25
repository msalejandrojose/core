import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { HistoryUseCases } from '../../application/use-cases/history.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  HistoryChangeDto,
  HistoryExportDto,
  HistoryPageDto,
  HistoryQueryDto,
  HistorySummaryDto,
} from './dto/history.dto';

// Qué ve cada perfil se decide en el caso de uso, por eso no hay
// @RequiresPermission.
@ApiTags('wedding-history')
@Auth()
@Controller('weddings/:id/history')
export class WeddingHistoryController {
  constructor(
    private readonly history: HistoryUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Historial de cambios, de lo último a lo primero' })
  @ApiOkResponse({ type: HistoryPageDto })
  async list(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: HistoryQueryDto,
  ): Promise<HistoryPageDto> {
    const actor = await this.actors.resolve(user.sub);
    const page = await this.history.list(actor, id, query);
    return { ...page, items: page.items.map(HistoryChangeDto.from) };
  }

  @Get('summary')
  @ApiOperation({ summary: 'Qué ve del historial y totales de 30 días' })
  @ApiOkResponse({ type: HistorySummaryDto })
  async summary(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<HistorySummaryDto> {
    const actor = await this.actors.resolve(user.sub);
    return HistorySummaryDto.from(await this.history.view(actor, id));
  }

  // POST: bajarse el historial también queda apuntado en él.
  @Post('export')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Todo el historial en CSV' })
  @ApiOkResponse({ type: HistoryExportDto })
  async export(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<HistoryExportDto> {
    const actor = await this.actors.resolve(user.sub);
    return { csv: await this.history.exportCsv(actor, id) };
  }

  @Post('kitchen-download')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Apuntar que se ha bajado el Excel de cocina' })
  @ApiNoContentResponse()
  async kitchenDownloaded(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.history.kitchenDownloaded(actor, id);
  }
}
