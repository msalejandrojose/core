import {
  BadRequestException,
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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiConsumes,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { GuestsUseCases } from '../../application/use-cases/guests.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  AllergenDto,
  GuestDto,
  GuestGroupDto,
  GuestGroupInputDto,
  GuestInputDto,
  GuestListDto,
  GuestSheetDto,
  ImportGuestsDto,
  ImportResultDto,
  SendInvitationsDto,
  SendResultDto,
  UpdateGuestDto,
  UpdateGuestGroupDto,
} from './dto/guests.dto';

const MAX_SHEET_BYTES = 5 * 1024 * 1024;

// Invitados de una boda, agrupados por familia. Editan el organizador y los
// novios (también desde su app, por eso no lleva @RequiresPermission: el
// permiso se decide por boda en el caso de uso). La finca solo consulta.
@ApiTags('wedding-guests')
@Auth()
@Controller()
export class WeddingGuestsController {
  constructor(
    private readonly guests: GuestsUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get('wedding-allergens')
  @ApiOperation({ summary: 'Catálogo de alérgenos (los 14 de la UE)' })
  @ApiOkResponse({ type: [AllergenDto] })
  async allergens(): Promise<AllergenDto[]> {
    return (await this.guests.allergens()).map((x) => AllergenDto.from(x));
  }

  @Get('weddings/:id/guests')
  @ApiOperation({
    summary:
      'Invitados de la boda por grupos, con el resumen de respuestas y envíos',
  })
  @ApiOkResponse({ type: GuestListDto })
  async list(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GuestListDto> {
    const actor = await this.actors.resolve(user.sub);
    return GuestListDto.from(await this.guests.list(actor, id));
  }

  @Post('weddings/:id/guest-groups')
  @ApiOperation({ summary: 'Añadir un grupo (familia) con sus invitados' })
  @ApiCreatedResponse({ type: GuestGroupDto })
  async createGroup(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GuestGroupInputDto,
  ): Promise<GuestGroupDto> {
    const actor = await this.actors.resolve(user.sub);
    return GuestGroupDto.from(await this.guests.createGroup(actor, id, dto));
  }

  @Post('weddings/:id/guest-groups/read-file')
  @HttpCode(HttpStatus.OK)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Leer un Excel o CSV de invitados sin guardar nada',
  })
  @ApiOkResponse({ type: GuestSheetDto })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_SHEET_BYTES } }),
  )
  async readFile(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<GuestSheetDto> {
    if (!file)
      throw new BadRequestException('Falta el archivo en el campo "file".');
    const actor = await this.actors.resolve(user.sub);
    return this.guests.readFile(actor, id, file.buffer);
  }

  @Post('weddings/:id/guest-groups/import')
  @ApiOperation({ summary: 'Alta masiva de grupos (lista pegada o importada)' })
  @ApiCreatedResponse({ type: ImportResultDto })
  async importGroups(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ImportGuestsDto,
  ): Promise<ImportResultDto> {
    const actor = await this.actors.resolve(user.sub);
    return this.guests.importGroups(actor, id, dto.groups);
  }

  @Post('weddings/:id/invitations/send')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Enviar invitaciones o recordatorios por email o WhatsApp (devuelve los enlaces wa.me)',
  })
  @ApiOkResponse({ type: [SendResultDto] })
  async send(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendInvitationsDto,
  ): Promise<SendResultDto[]> {
    const actor = await this.actors.resolve(user.sub);
    const results = await this.guests.sendInvitations(actor, id, {
      channel: dto.channel,
      groupIds: dto.groupIds,
      reminder: dto.reminder ?? false,
      details: dto.details ?? false,
      diets: dto.diets ?? false,
      prepare: dto.prepare ?? false,
      message: dto.message,
      copied: dto.copied ?? false,
    });
    return results.map((x) => SendResultDto.from(x));
  }

  @Patch('guest-groups/:groupId')
  @ApiOperation({ summary: 'Editar un grupo' })
  @ApiOkResponse({ type: GuestGroupDto })
  async updateGroup(
    @CurrentUser() user: AccessTokenPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: UpdateGuestGroupDto,
  ): Promise<GuestGroupDto> {
    const actor = await this.actors.resolve(user.sub);
    return GuestGroupDto.from(
      await this.guests.updateGroup(actor, groupId, dto),
    );
  }

  @Delete('guest-groups/:groupId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Borrar un grupo y sus invitados' })
  @ApiNoContentResponse()
  async deleteGroup(
    @CurrentUser() user: AccessTokenPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.guests.deleteGroup(actor, groupId);
  }

  @Post('guest-groups/:groupId/regenerate-link')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Nuevo enlace de confirmación (el anterior deja de valer)',
  })
  @ApiOkResponse({ type: GuestGroupDto })
  async regenerate(
    @CurrentUser() user: AccessTokenPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ): Promise<GuestGroupDto> {
    const actor = await this.actors.resolve(user.sub);
    return GuestGroupDto.from(
      await this.guests.regenerateToken(actor, groupId),
    );
  }

  @Post('guest-groups/:groupId/guests')
  @ApiOperation({ summary: 'Añadir un invitado a un grupo' })
  @ApiCreatedResponse({ type: GuestDto })
  async addGuest(
    @CurrentUser() user: AccessTokenPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: GuestInputDto,
  ): Promise<GuestDto> {
    const actor = await this.actors.resolve(user.sub);
    return GuestDto.from(await this.guests.addGuest(actor, groupId, dto));
  }

  @Patch('guests/:guestId')
  @ApiOperation({
    summary: 'Editar un invitado (también para apuntar su respuesta a mano)',
  })
  @ApiOkResponse({ type: GuestDto })
  async updateGuest(
    @CurrentUser() user: AccessTokenPayload,
    @Param('guestId', ParseUUIDPipe) guestId: string,
    @Body() dto: UpdateGuestDto,
  ): Promise<GuestDto> {
    const actor = await this.actors.resolve(user.sub);
    return GuestDto.from(await this.guests.updateGuest(actor, guestId, dto));
  }

  @Delete('guests/:guestId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Quitar un invitado' })
  @ApiNoContentResponse()
  async deleteGuest(
    @CurrentUser() user: AccessTokenPayload,
    @Param('guestId', ParseUUIDPipe) guestId: string,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.guests.deleteGuest(actor, guestId);
  }
}
