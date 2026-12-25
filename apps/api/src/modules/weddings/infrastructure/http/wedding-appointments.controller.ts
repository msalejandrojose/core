import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ChatWithAgentUseCase } from '../../../agents/application/use-cases/chat.use-case';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { Public } from '../../../iam/infrastructure/http/decorators/public.decorator';
import { AgentConnectorsUseCases } from '../../application/use-cases/agent-connectors.use-cases';
import { AppointmentsUseCases } from '../../application/use-cases/appointments.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import type { AppointmentHost } from '../../domain/services/appointments';
import {
  AgendaDto,
  AppointmentDto,
  AppointmentOptionDto,
  AppointmentOptionsQueryDto,
  AppointmentsQueryDto,
  CreateAppointmentDto,
  SaveAgendaDto,
} from './dto/appointments.dto';
import {
  AssistantDraftDto,
  VisitorConfirmDto,
  VisitorDraftsDto,
} from './dto/assistant.dto';

const HOSTS = { venue: 'venue', caterer: 'caterer' } as const;
type HostType = keyof typeof HOSTS;
const HostPipe = new ParseEnumPipe(HOSTS);

const hostFrom = (type: HostType, id: string): AppointmentHost =>
  type === 'venue' ? { venueId: id } : { supplierId: id };

// Pruebas de menú y visitas: se piden sobre un hueco libre (aquí o con un
// agente), se ven, se contestan y se dice en qué horas se atiende. Los permisos se deciden en los
// casos de uso por perfil.
@ApiTags('wedding-appointments')
@Auth()
@Controller('wedding-appointments')
export class WeddingAppointmentsController {
  constructor(
    private readonly appointments: AppointmentsUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Citas que puedo ver, de hoy en adelante' })
  @ApiOkResponse({ type: [AppointmentDto] })
  async list(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: AppointmentsQueryDto,
  ): Promise<AppointmentDto[]> {
    const actor = await this.actors.resolve(user.sub);
    return (await this.appointments.list(actor, q.weddingId)).map((a) =>
      AppointmentDto.from(a),
    );
  }

  @Get('options')
  @ApiOperation({ summary: 'Qué citas se pueden pedir para una boda y cuándo' })
  @ApiOkResponse({ type: [AppointmentOptionDto] })
  async options(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: AppointmentOptionsQueryDto,
  ): Promise<AppointmentOptionDto[]> {
    const actor = await this.actors.resolve(user.sub);
    return (await this.appointments.options(actor, q.weddingId)).map((o) =>
      AppointmentOptionDto.from(o),
    );
  }

  @Post()
  @ApiOperation({
    summary:
      'Pedir una cita. Queda confirmada si la pone la finca o el catering.',
  })
  @ApiCreatedResponse({ type: AppointmentDto })
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: CreateAppointmentDto,
  ): Promise<AppointmentDto> {
    const actor = await this.actors.resolve(user.sub);
    return AppointmentDto.from(
      await this.appointments.ask(actor, {
        kind: body.kind,
        weddingId: body.weddingId,
        startsAt: new Date(body.startsAt),
        people: body.people ?? null,
      }),
    );
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirmar una cita pedida (finca o catering)' })
  @ApiOkResponse({ type: AppointmentDto })
  async confirm(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AppointmentDto> {
    const actor = await this.actors.resolve(user.sub);
    return AppointmentDto.from(await this.appointments.decide(actor, id, true));
  }

  @Post(':id/decline')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: AppointmentDto })
  async decline(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AppointmentDto> {
    const actor = await this.actors.resolve(user.sub);
    return AppointmentDto.from(
      await this.appointments.decide(actor, id, false),
    );
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: AppointmentDto })
  async cancel(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AppointmentDto> {
    const actor = await this.actors.resolve(user.sub);
    return AppointmentDto.from(await this.appointments.cancel(actor, id));
  }

  @Get('agenda/:type/:hostId')
  @ApiOperation({ summary: 'Horas en las que atiende una finca o un catering' })
  @ApiOkResponse({ type: AgendaDto })
  async agenda(
    @CurrentUser() user: AccessTokenPayload,
    @Param('type', HostPipe) type: HostType,
    @Param('hostId', ParseUUIDPipe) hostId: string,
  ): Promise<AgendaDto> {
    const actor = await this.actors.resolve(user.sub);
    return AgendaDto.from(
      await this.appointments.agenda(actor, hostFrom(type, hostId)),
    );
  }

  @Put('agenda/:type/:hostId')
  @ApiOkResponse({ type: AgendaDto })
  async saveAgenda(
    @CurrentUser() user: AccessTokenPayload,
    @Param('type', HostPipe) type: HostType,
    @Param('hostId', ParseUUIDPipe) hostId: string,
    @Body() body: SaveAgendaDto,
  ): Promise<AgendaDto> {
    const actor = await this.actors.resolve(user.sub);
    return AgendaDto.from(
      await this.appointments.saveAgenda(
        actor,
        hostFrom(type, hostId),
        body.hours,
      ),
    );
  }
}

/**
 * Lo que propone el agente de la web a alguien sin cuenta. La clave de su
 * conversación va en el cuerpo para que no quede en los registros.
 */
@ApiTags('wedding-appointments')
@Public()
@Controller('public/wedding-assistant/drafts')
export class PublicWeddingDraftsController {
  constructor(
    private readonly connectors: AgentConnectorsUseCases,
    private readonly chat: ChatWithAgentUseCase,
  ) {}

  @Post('list')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOkResponse({ type: [AssistantDraftDto] })
  async list(@Body() body: VisitorDraftsDto): Promise<AssistantDraftDto[]> {
    return (
      await this.connectors.visitorDrafts(await this.conversation(body.token))
    ).map((d) => AssistantDraftDto.from(d));
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Pedir la visita o dejar el email, con permiso' })
  @ApiOkResponse({ type: AssistantDraftDto })
  async confirm(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: VisitorConfirmDto,
  ): Promise<AssistantDraftDto> {
    return AssistantDraftDto.from(
      await this.connectors.visitorConfirm(
        await this.conversation(body.token),
        id,
        {
          email: body.email,
          consent: body.consent,
          startsAt: body.startsAt ? new Date(body.startsAt) : undefined,
        },
      ),
    );
  }

  private async conversation(token: string): Promise<string> {
    const id = await this.chat.visitorConversationId(token);
    if (!id) throw new NotFoundException('CONVERSATION_NOT_FOUND');
    return id;
  }
}
