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
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { MessagesUseCases } from '../../application/use-cases/messages.use-cases';
import { OperationsUseCases } from '../../application/use-cases/operations.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import { ViewUrlDto } from './dto/planning.dto';
import {
  CalendarRangeQueryDto,
  MessageInputDto,
  NewThreadDto,
  SetDayDto,
  SetWeddingSpacesDto,
  SetWeddingStaffDto,
  StaffDto,
  StaffInputDto,
  ThreadDetailDto,
  ThreadDto,
  ThreadsQueryDto,
  UnreadDto,
  UpdateStaffDto,
  VenueCalendarDto,
  WeddingSpacesDto,
  WeddingStaffDto,
} from './dto/operations.dto';

// Fase 6: operativa de la finca (disponibilidad, personal, espacios del día)
// y mensajes entre organizador, finca y novios.
@ApiTags('wedding-operations')
@Auth()
@Controller()
export class WeddingOperationsController {
  constructor(
    private readonly ops: OperationsUseCases,
    private readonly messages: MessagesUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  private actor(user: AccessTokenPayload) {
    return this.actors.resolve(user.sub);
  }

  // ── Disponibilidad ─────────────────────────────────────────────────────

  @Get('wedding-venues/:id/calendar')
  @ApiOperation({
    summary: 'Días ocupados, pre-reservados o bloqueados de una finca',
  })
  @ApiOkResponse({ type: VenueCalendarDto })
  async calendar(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: CalendarRangeQueryDto,
  ): Promise<VenueCalendarDto> {
    return VenueCalendarDto.from(
      await this.ops.calendar(await this.actor(user), id, q),
    );
  }

  @Put('wedding-venues/:id/calendar/:date')
  @ApiOperation({ summary: 'Pre-reservar, bloquear o liberar un día' })
  @ApiOkResponse({ type: VenueCalendarDto })
  async setDay(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('date') date: string,
    @Body() dto: SetDayDto,
  ): Promise<VenueCalendarDto> {
    return VenueCalendarDto.from(
      await this.ops.setDay(await this.actor(user), id, date, dto),
    );
  }

  // ── Personal ───────────────────────────────────────────────────────────

  @Get('wedding-venues/:id/staff')
  @ApiOperation({ summary: 'Personal de la finca' })
  @ApiOkResponse({ type: [StaffDto] })
  async staff(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StaffDto[]> {
    const rows = await this.ops.listStaff(await this.actor(user), id);
    return rows.map((s) => StaffDto.from(s));
  }

  @Post('wedding-venues/:id/staff')
  @ApiOperation({ summary: 'Añadir una persona al personal' })
  @ApiCreatedResponse({ type: StaffDto })
  async createStaff(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StaffInputDto,
  ): Promise<StaffDto> {
    return StaffDto.from(
      await this.ops.createStaff(await this.actor(user), id, dto),
    );
  }

  @Patch('wedding-venue-staff/:staffId')
  @ApiOperation({ summary: 'Editar una persona del personal' })
  @ApiOkResponse({ type: StaffDto })
  async updateStaff(
    @CurrentUser() user: AccessTokenPayload,
    @Param('staffId', ParseUUIDPipe) staffId: string,
    @Body() dto: UpdateStaffDto,
  ): Promise<StaffDto> {
    return StaffDto.from(
      await this.ops.updateStaff(await this.actor(user), staffId, dto),
    );
  }

  @Delete('wedding-venue-staff/:staffId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Quitar una persona del personal' })
  @ApiNoContentResponse()
  async deleteStaff(
    @CurrentUser() user: AccessTokenPayload,
    @Param('staffId', ParseUUIDPipe) staffId: string,
  ): Promise<void> {
    await this.ops.deleteStaff(await this.actor(user), staffId);
  }

  @Get('weddings/:id/staff')
  @ApiOperation({ summary: 'Personal asignado a la boda' })
  @ApiOkResponse({ type: WeddingStaffDto })
  async weddingStaff(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<WeddingStaffDto> {
    return WeddingStaffDto.from(
      await this.ops.weddingStaff(await this.actor(user), id),
    );
  }

  @Put('weddings/:id/staff')
  @ApiOperation({ summary: 'Fijar el personal de la boda y sus turnos' })
  @ApiOkResponse({ type: WeddingStaffDto })
  async setWeddingStaff(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetWeddingStaffDto,
  ): Promise<WeddingStaffDto> {
    return WeddingStaffDto.from(
      await this.ops.setWeddingStaff(
        await this.actor(user),
        id,
        dto.assignments,
      ),
    );
  }

  // ── Espacios de la boda ────────────────────────────────────────────────

  @Get('weddings/:id/spaces')
  @ApiOperation({ summary: 'Espacios reservados para la boda, por franjas' })
  @ApiOkResponse({ type: WeddingSpacesDto })
  async weddingSpaces(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<WeddingSpacesDto> {
    return WeddingSpacesDto.from(
      await this.ops.weddingSpaces(await this.actor(user), id),
    );
  }

  @Put('weddings/:id/spaces')
  @ApiOperation({ summary: 'Fijar los espacios de la boda' })
  @ApiOkResponse({ type: WeddingSpacesDto })
  async setWeddingSpaces(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetWeddingSpacesDto,
  ): Promise<WeddingSpacesDto> {
    return WeddingSpacesDto.from(
      await this.ops.setWeddingSpaces(await this.actor(user), id, dto.bookings),
    );
  }

  // ── Mensajes ───────────────────────────────────────────────────────────

  @Get('wedding-threads')
  @ApiOperation({ summary: 'Conversaciones visibles para quien consulta' })
  @ApiOkResponse({ type: [ThreadDto] })
  async threads(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: ThreadsQueryDto,
  ): Promise<ThreadDto[]> {
    const rows = await this.messages.list(await this.actor(user), q);
    return rows.map((t) => ThreadDto.from(t));
  }

  @Get('wedding-threads/unread')
  @ApiOperation({ summary: 'Cuántas conversaciones tienen mensajes sin leer' })
  @ApiOkResponse({ type: UnreadDto })
  async unread(@CurrentUser() user: AccessTokenPayload): Promise<UnreadDto> {
    return { threads: await this.messages.unread(await this.actor(user)) };
  }

  @Post('wedding-threads')
  @ApiOperation({ summary: 'Abrir una conversación con su primer mensaje' })
  @ApiCreatedResponse({ type: ThreadDetailDto })
  async createThread(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: NewThreadDto,
  ): Promise<ThreadDetailDto> {
    return ThreadDetailDto.from(
      await this.messages.create(await this.actor(user), dto),
    );
  }

  @Get('wedding-threads/:threadId')
  @ApiOperation({
    summary: 'Mensajes de una conversación (la marca como leída)',
  })
  @ApiOkResponse({ type: ThreadDetailDto })
  async thread(
    @CurrentUser() user: AccessTokenPayload,
    @Param('threadId', ParseUUIDPipe) threadId: string,
  ): Promise<ThreadDetailDto> {
    return ThreadDetailDto.from(
      await this.messages.open(await this.actor(user), threadId),
    );
  }

  @Get('wedding-threads/:threadId/messages/:messageId/file-url')
  @ApiOperation({ summary: 'URL temporal para abrir el adjunto de un mensaje' })
  @ApiOkResponse({ type: ViewUrlDto })
  async messageFileUrl(
    @CurrentUser() user: AccessTokenPayload,
    @Param('threadId', ParseUUIDPipe) threadId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
  ): Promise<ViewUrlDto> {
    return {
      url: await this.messages.fileUrl(
        await this.actor(user),
        threadId,
        messageId,
      ),
    };
  }

  @Post('wedding-threads/:threadId/messages')
  @ApiOperation({ summary: 'Escribir en una conversación' })
  @ApiCreatedResponse({ type: ThreadDetailDto })
  async post(
    @CurrentUser() user: AccessTokenPayload,
    @Param('threadId', ParseUUIDPipe) threadId: string,
    @Body() dto: MessageInputDto,
  ): Promise<ThreadDetailDto> {
    return ThreadDetailDto.from(
      await this.messages.post(await this.actor(user), threadId, dto),
    );
  }
}
