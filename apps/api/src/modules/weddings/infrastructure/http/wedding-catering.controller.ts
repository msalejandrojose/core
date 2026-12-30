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
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { CateringUseCases } from '../../application/use-cases/catering.use-cases';
import type { Response } from 'express';
import { SeatingUseCases } from '../../application/use-cases/seating.use-cases';
import { sendPdf } from './send-pdf';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  AddWeddingMenuDto,
  AutoAssignResultDto,
  DishDto,
  DishInputDto,
  KitchenSheetDto,
  MenuDto,
  MenuInputDto,
  SeatGuestsDto,
  SeatingDto,
  SeatingPdfQueryDto,
  SendToKitchenResultDto,
  TableDto,
  TableInputDto,
  UpdateDishDto,
  UpdateMenuDto,
  UpdateTableDto,
  WeddingMenusDto,
} from './dto/catering.dto';

// Fase 3: carta de la finca (platos y menús), menús de cada boda, hoja de
// cocina y mesas. Los permisos se deciden en los casos de uso por perfil
// (organizador, gerente de la finca, novios), por eso no hay @RequiresPermission.
@ApiTags('wedding-catering')
@Auth()
@Controller()
export class WeddingCateringController {
  constructor(
    private readonly catering: CateringUseCases,
    private readonly seating: SeatingUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  // ── Carta de la finca ─────────────────────────────────────────────────

  @Get('wedding-venues/:id/dishes')
  @ApiOperation({ summary: 'Platos de la carta de la finca' })
  @ApiOkResponse({ type: [DishDto] })
  async dishes(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DishDto[]> {
    const actor = await this.actors.resolve(user.sub);
    return (await this.catering.listDishes(actor, id)).map((d) =>
      DishDto.from(d),
    );
  }

  @Post('wedding-venues/:id/dishes')
  @ApiOperation({ summary: 'Añadir un plato a la carta' })
  @ApiCreatedResponse({ type: DishDto })
  async createDish(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DishInputDto,
  ): Promise<DishDto> {
    const actor = await this.actors.resolve(user.sub);
    return DishDto.from(await this.catering.createDish(actor, id, dto));
  }

  @Patch('wedding-dishes/:dishId')
  @ApiOperation({ summary: 'Editar un plato (también sus alérgenos)' })
  @ApiOkResponse({ type: DishDto })
  async updateDish(
    @CurrentUser() user: AccessTokenPayload,
    @Param('dishId', ParseUUIDPipe) dishId: string,
    @Body() dto: UpdateDishDto,
  ): Promise<DishDto> {
    const actor = await this.actors.resolve(user.sub);
    return DishDto.from(await this.catering.updateDish(actor, dishId, dto));
  }

  @Delete('wedding-dishes/:dishId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Quitar un plato (si está en algún menú, se desactiva)',
  })
  @ApiNoContentResponse()
  async removeDish(
    @CurrentUser() user: AccessTokenPayload,
    @Param('dishId', ParseUUIDPipe) dishId: string,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.catering.removeDish(actor, dishId);
  }

  @Get('wedding-venues/:id/menus')
  @ApiOperation({ summary: 'Menús de la carta de la finca' })
  @ApiOkResponse({ type: [MenuDto] })
  async catalogMenus(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MenuDto[]> {
    const actor = await this.actors.resolve(user.sub);
    return (await this.catering.listCatalogMenus(actor, id)).map((m) =>
      MenuDto.from(m),
    );
  }

  @Post('wedding-venues/:id/menus')
  @ApiOperation({ summary: 'Añadir un menú a la carta' })
  @ApiCreatedResponse({ type: MenuDto })
  async createCatalogMenu(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MenuInputDto,
  ): Promise<MenuDto> {
    const actor = await this.actors.resolve(user.sub);
    return MenuDto.from(await this.catering.createCatalogMenu(actor, id, dto));
  }

  @Patch('wedding-menus/:menuId')
  @ApiOperation({ summary: 'Editar un menú (de la carta o de una boda)' })
  @ApiOkResponse({ type: MenuDto })
  async updateMenu(
    @CurrentUser() user: AccessTokenPayload,
    @Param('menuId', ParseUUIDPipe) menuId: string,
    @Body() dto: UpdateMenuDto,
  ): Promise<MenuDto> {
    const actor = await this.actors.resolve(user.sub);
    return MenuDto.from(await this.catering.updateMenu(actor, menuId, dto));
  }

  @Delete('wedding-menus/:menuId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Borrar un menú (sus invitados se quedan sin menú)',
  })
  @ApiNoContentResponse()
  async deleteMenu(
    @CurrentUser() user: AccessTokenPayload,
    @Param('menuId', ParseUUIDPipe) menuId: string,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.catering.deleteMenu(actor, menuId);
  }

  // ── Menús de la boda y cocina ─────────────────────────────────────────

  @Get('weddings/:id/menus')
  @ApiOperation({ summary: 'Menús elegidos para la boda y carta de su finca' })
  @ApiOkResponse({ type: WeddingMenusDto })
  async weddingMenus(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<WeddingMenusDto> {
    const actor = await this.actors.resolve(user.sub);
    return WeddingMenusDto.from(await this.catering.weddingMenus(actor, id));
  }

  @Post('weddings/:id/menus')
  @ApiOperation({
    summary: 'Añadir un menú a la boda (copia de la carta o nuevo)',
  })
  @ApiCreatedResponse({ type: MenuDto })
  async addWeddingMenu(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddWeddingMenuDto,
  ): Promise<MenuDto> {
    const actor = await this.actors.resolve(user.sub);
    return MenuDto.from(await this.catering.addWeddingMenu(actor, id, dto));
  }

  @Post('weddings/:id/menus/auto-assign')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Poner menú a quien no tiene: niños al infantil, vegetarianos al vegetariano, el resto al de adultos',
  })
  @ApiOkResponse({ type: AutoAssignResultDto })
  async autoAssign(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AutoAssignResultDto> {
    const actor = await this.actors.resolve(user.sub);
    return this.catering.autoAssign(actor, id);
  }

  @Get('weddings/:id/kitchen')
  @ApiOperation({
    summary: 'Hoja de cocina: recuento por menú y alergias por invitado',
  })
  @ApiOkResponse({ type: KitchenSheetDto })
  async kitchen(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<KitchenSheetDto> {
    const actor = await this.actors.resolve(user.sub);
    return KitchenSheetDto.from(await this.catering.kitchen(actor, id));
  }

  @Post('weddings/:id/kitchen/send')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Enviar a cocina: marca los menús y manda la hoja al email de la finca',
  })
  @ApiOkResponse({ type: SendToKitchenResultDto })
  async sendToKitchen(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SendToKitchenResultDto> {
    const actor = await this.actors.resolve(user.sub);
    const res = await this.catering.sendToKitchen(actor, id);
    return { sheet: KitchenSheetDto.from(res.sheet), emailedTo: res.emailedTo };
  }

  // ── Mesas ─────────────────────────────────────────────────────────────

  @Get('weddings/:id/seating')
  @ApiOperation({ summary: 'Mesas de la boda e invitados con su sitio' })
  @ApiOkResponse({ type: SeatingDto })
  async seatingView(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SeatingDto> {
    const actor = await this.actors.resolve(user.sub);
    return SeatingDto.from(await this.seating.view(actor, id));
  }

  @Get('weddings/:id/seating/pdf')
  @ApiOperation({ summary: 'El plano y quién va en cada mesa, para imprimir' })
  @ApiProduces('application/pdf')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async seatingPdf(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: SeatingPdfQueryDto,
    @Res() res: Response,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    sendPdf(res, await this.seating.pdf(actor, id, q.needs === 'true'));
  }

  @Post('weddings/:id/tables')
  @ApiOperation({ summary: 'Añadir una mesa' })
  @ApiCreatedResponse({ type: TableDto })
  async createTable(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TableInputDto,
  ): Promise<TableDto> {
    const actor = await this.actors.resolve(user.sub);
    return TableDto.from(await this.seating.createTable(actor, id, dto));
  }

  @Patch('wedding-tables/:tableId')
  @ApiOperation({ summary: 'Editar o mover una mesa' })
  @ApiOkResponse({ type: TableDto })
  async updateTable(
    @CurrentUser() user: AccessTokenPayload,
    @Param('tableId', ParseUUIDPipe) tableId: string,
    @Body() dto: UpdateTableDto,
  ): Promise<TableDto> {
    const actor = await this.actors.resolve(user.sub);
    return TableDto.from(await this.seating.updateTable(actor, tableId, dto));
  }

  @Delete('wedding-tables/:tableId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Quitar una mesa (sus invitados quedan sin sentar)',
  })
  @ApiNoContentResponse()
  async deleteTable(
    @CurrentUser() user: AccessTokenPayload,
    @Param('tableId', ParseUUIDPipe) tableId: string,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.seating.deleteTable(actor, tableId);
  }

  @Put('weddings/:id/seating')
  @ApiOperation({
    summary: 'Sentar, mover o levantar invitados (comprueba aforo y sillas)',
  })
  @ApiOkResponse({ type: SeatingDto })
  async seat(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SeatGuestsDto,
  ): Promise<SeatingDto> {
    const actor = await this.actors.resolve(user.sub);
    return SeatingDto.from(
      await this.seating.seat(
        actor,
        id,
        dto.assignments.map((a) => ({
          guestId: a.guestId,
          tableId: a.tableId ?? null,
          seatNumber: a.seatNumber ?? null,
        })),
      ),
    );
  }
}
