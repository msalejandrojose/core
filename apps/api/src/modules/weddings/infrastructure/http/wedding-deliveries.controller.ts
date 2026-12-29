import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { DeliveriesUseCases } from '../../application/use-cases/deliveries.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  DELIVERY_KINDS,
  type DeliveryKind,
} from '../../domain/services/deliveries';
import {
  AcknowledgeDeliveryDto,
  DeliveriesDto,
  DeliveriesOverviewDto,
  DeliveriesOverviewQueryDto,
  DeliveryReminderDto,
  SendDeliveryReminderDto,
  SetDeliveryDueDateDto,
} from './dto/deliveries.dto';

const KindPipe = new ParseEnumPipe(
  Object.fromEntries(DELIVERY_KINDS.map((k) => [k, k])),
);

// Los permisos se deciden en los casos de uso por perfil (organizador, finca,
// novios), por eso no hay @RequiresPermission.
@ApiTags('wedding-deliveries')
@Auth()
@Controller()
export class WeddingDeliveriesController {
  constructor(
    private readonly deliveries: DeliveriesUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get('wedding-deliveries')
  @ApiOperation({
    summary: 'Cómo van las entregas de las próximas bodas',
  })
  @ApiOkResponse({ type: [DeliveriesOverviewDto] })
  async overview(
    @CurrentUser() user: AccessTokenPayload,
    @Query() query: DeliveriesOverviewQueryDto,
  ): Promise<DeliveriesOverviewDto[]> {
    const actor = await this.actors.resolve(user.sub);
    return (await this.deliveries.overview(actor, query.view)).map((i) =>
      DeliveriesOverviewDto.from(i),
    );
  }

  @Get('weddings/:id/deliveries')
  @ApiOperation({
    summary: 'Entregas a la finca: qué falta, para cuándo y qué ha cambiado',
  })
  @ApiOkResponse({ type: DeliveriesDto })
  async view(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DeliveriesDto> {
    const actor = await this.actors.resolve(user.sub);
    return DeliveriesDto.from(await this.deliveries.view(actor, id));
  }

  @Get('weddings/:id/deliveries/reminder')
  @ApiOperation({
    summary: 'Mensaje para los novios con lo que les falta por entregar',
  })
  @ApiOkResponse({ type: DeliveryReminderDto })
  async reminder(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DeliveryReminderDto> {
    const actor = await this.actors.resolve(user.sub);
    return this.deliveries.reminder(actor, id);
  }

  // Antes que `:kind`: si no, «reminder» se leería como una entrega.
  @Post('weddings/:id/deliveries/reminder')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Mandárselo a los novios por email' })
  @ApiNoContentResponse()
  async remind(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendDeliveryReminderDto,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.deliveries.remind(actor, id, dto.message);
  }

  @Post('weddings/:id/deliveries/:kind')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'kind', enum: DELIVERY_KINDS })
  @ApiOperation({ summary: 'Entregar a la finca' })
  @ApiOkResponse({ type: DeliveriesDto })
  async deliver(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind', KindPipe) kind: DeliveryKind,
  ): Promise<DeliveriesDto> {
    const actor = await this.actors.resolve(user.sub);
    return DeliveriesDto.from(await this.deliveries.deliver(actor, id, kind));
  }

  @Delete('weddings/:id/deliveries/:kind')
  @ApiParam({ name: 'kind', enum: DELIVERY_KINDS })
  @ApiOperation({ summary: 'Reabrir una entrega' })
  @ApiOkResponse({ type: DeliveriesDto })
  async reopen(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind', KindPipe) kind: DeliveryKind,
  ): Promise<DeliveriesDto> {
    const actor = await this.actors.resolve(user.sub);
    return DeliveriesDto.from(await this.deliveries.reopen(actor, id, kind));
  }

  @Put('weddings/:id/deliveries/:kind/due-date')
  @ApiParam({ name: 'kind', enum: DELIVERY_KINDS })
  @ApiOperation({ summary: 'Cambiar la fecha límite de una entrega' })
  @ApiOkResponse({ type: DeliveriesDto })
  async dueDate(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind', KindPipe) kind: DeliveryKind,
    @Body() dto: SetDeliveryDueDateDto,
  ): Promise<DeliveriesDto> {
    const actor = await this.actors.resolve(user.sub);
    return DeliveriesDto.from(
      await this.deliveries.setDueDate(
        actor,
        id,
        kind,
        dto.dueDate ? new Date(dto.dueDate.slice(0, 10)) : null,
      ),
    );
  }

  @Post('weddings/:id/deliveries/:kind/acknowledge')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'kind', enum: DELIVERY_KINDS })
  @ApiOperation({ summary: 'La finca da por vistos los cambios' })
  @ApiOkResponse({ type: DeliveriesDto })
  async acknowledge(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind', KindPipe) kind: DeliveryKind,
    @Body() dto: AcknowledgeDeliveryDto,
  ): Promise<DeliveriesDto> {
    const actor = await this.actors.resolve(user.sub);
    return DeliveriesDto.from(
      await this.deliveries.acknowledge(actor, id, kind, dto.revision),
    );
  }
}
