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
import { NoticesUseCases } from '../../application/use-cases/notices.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  NoticeDto,
  NoticePreferencesDto,
  NoticesPageDto,
  NoticesQueryDto,
  NoticesUnreadDto,
  SaveVenueNoteDto,
  VenueNoteDto,
} from './dto/notices.dto';

// Los avisos son de quien los pide; el aviso de la finca se decide por perfil
// en el caso de uso. Por eso no hay @RequiresPermission.
@ApiTags('wedding-notices')
@Auth()
@Controller()
export class WeddingNoticesController {
  constructor(
    private readonly notices: NoticesUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get('wedding-notices')
  @ApiOperation({ summary: 'Mis avisos, de lo último a lo primero' })
  @ApiOkResponse({ type: NoticesPageDto })
  async list(
    @CurrentUser() user: AccessTokenPayload,
    @Query() query: NoticesQueryDto,
  ): Promise<NoticesPageDto> {
    const page = await this.notices.list(user.sub, {
      unreadOnly: query.unread,
      cursor: query.cursor,
      limit: query.limit,
    });
    return { ...page, items: page.items.map(NoticeDto.from) };
  }

  @Get('wedding-notices/unread')
  @ApiOperation({ summary: 'Cuántos avisos tengo sin leer' })
  @ApiOkResponse({ type: NoticesUnreadDto })
  async unread(
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<NoticesUnreadDto> {
    return { count: await this.notices.unread(user.sub) };
  }

  @Post('wedding-notices/read-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Marcar todos mis avisos como leídos' })
  @ApiNoContentResponse()
  async readAll(@CurrentUser() user: AccessTokenPayload): Promise<void> {
    await this.notices.markAllRead(user.sub);
  }

  @Post('wedding-notices/:id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Marcar un aviso como leído' })
  @ApiNoContentResponse()
  async read(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.notices.markRead(user.sub, id);
  }

  @Get('wedding-notices/preferences')
  @ApiOperation({ summary: 'Cómo quiero enterarme' })
  @ApiOkResponse({ type: NoticePreferencesDto })
  async preferences(
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<NoticePreferencesDto> {
    const actor = await this.actors.resolve(user.sub);
    return NoticePreferencesDto.from(await this.notices.preferences(actor));
  }

  @Put('wedding-notices/preferences')
  @ApiOperation({ summary: 'Guardar cómo quiero enterarme' })
  @ApiOkResponse({ type: NoticePreferencesDto })
  async savePreferences(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: NoticePreferencesDto,
  ): Promise<NoticePreferencesDto> {
    const actor = await this.actors.resolve(user.sub);
    return NoticePreferencesDto.from(
      await this.notices.savePreferences(actor, dto),
    );
  }

  @Get('weddings/:id/venue-note')
  @ApiOperation({ summary: 'Aviso de la finca fijado para los novios' })
  @ApiOkResponse({ type: VenueNoteDto })
  async venueNote(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<VenueNoteDto> {
    const actor = await this.actors.resolve(user.sub);
    return VenueNoteDto.from(await this.notices.venueNote(actor, id));
  }

  @Put('weddings/:id/venue-note')
  @ApiOperation({ summary: 'Publicar el aviso (gerencia de la finca)' })
  @ApiOkResponse({ type: VenueNoteDto })
  async publishVenueNote(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveVenueNoteDto,
  ): Promise<VenueNoteDto> {
    const actor = await this.actors.resolve(user.sub);
    return VenueNoteDto.from(
      await this.notices.publishVenueNote(actor, id, dto.body),
    );
  }

  @Delete('weddings/:id/venue-note')
  @ApiOperation({ summary: 'Quitar el aviso' })
  @ApiOkResponse({ type: VenueNoteDto })
  async removeVenueNote(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<VenueNoteDto> {
    const actor = await this.actors.resolve(user.sub);
    return VenueNoteDto.from(await this.notices.removeVenueNote(actor, id));
  }
}
