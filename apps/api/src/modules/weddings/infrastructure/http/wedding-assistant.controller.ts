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
import { AssistantUseCases } from '../../application/use-cases/assistant.use-cases';
import { RemindersUseCases } from '../../application/use-cases/reminders.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  AssistantDraftDto,
  ConfirmDraftDto,
  DraftsQueryDto,
  NewReminderDto,
  ParsedReminderDto,
  ParseReminderDto,
  ReminderDoneDto,
  ReminderDto,
  ReminderListDto,
  UpdateReminderDto,
  ViewQueryDto,
} from './dto/assistant.dto';

// Recordatorios (organizador, finca y novios) y lo que propone el asistente
// de IA, que no se ejecuta hasta que la persona lo confirma aquí. El chat
// con cada agente va por `/ai/agents/{code}/chat`.
@ApiTags('wedding-assistant')
@Auth()
@Controller()
export class WeddingAssistantController {
  constructor(
    private readonly reminders: RemindersUseCases,
    private readonly assistant: AssistantUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  private actor(user: AccessTokenPayload) {
    return this.actors.resolve(user.sub);
  }

  // ── Recordatorios ──────────────────────────────────────────────────────

  @Get('wedding-reminders')
  @ApiOperation({
    summary: 'Mis recordatorios y los avisos automáticos de mis bodas',
  })
  @ApiOkResponse({ type: ReminderListDto })
  async list(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: ViewQueryDto,
  ): Promise<ReminderListDto> {
    return ReminderListDto.from(
      await this.reminders.list(await this.actor(user), q.view),
    );
  }

  @Post('wedding-reminders/parse')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Entiende una frase ("el martes a las 10 llamar a Javier") sin guardarla',
  })
  @ApiOkResponse({ type: ParsedReminderDto })
  async parse(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: ViewQueryDto,
    @Body() body: ParseReminderDto,
  ): Promise<ParsedReminderDto> {
    return ParsedReminderDto.from(
      await this.reminders.parse(await this.actor(user), q.view, body.text),
    );
  }

  @Post('wedding-reminders')
  @ApiCreatedResponse({ type: ReminderDto })
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: ViewQueryDto,
    @Body() body: NewReminderDto,
  ): Promise<ReminderDto> {
    return ReminderDto.from(
      await this.reminders.create(await this.actor(user), q.view, {
        ...body,
        dueAt: new Date(body.dueAt),
      }),
    );
  }

  @Patch('wedding-reminders/:id')
  @ApiOkResponse({ type: ReminderDto })
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ViewQueryDto,
    @Body() body: UpdateReminderDto,
  ): Promise<ReminderDto> {
    return ReminderDto.from(
      await this.reminders.update(await this.actor(user), q.view, id, {
        title: body.title,
        dueAt: body.dueAt ? new Date(body.dueAt) : undefined,
      }),
    );
  }

  @Put('wedding-reminders/:id/done')
  @ApiOperation({ summary: 'Marcar o desmarcar como hecho' })
  @ApiOkResponse({ type: ReminderDto })
  async done(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ViewQueryDto,
    @Body() body: ReminderDoneDto,
  ): Promise<ReminderDto> {
    return ReminderDto.from(
      await this.reminders.setDone(
        await this.actor(user),
        q.view,
        id,
        body.done,
      ),
    );
  }

  @Delete('wedding-reminders/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ViewQueryDto,
  ): Promise<void> {
    await this.reminders.remove(await this.actor(user), q.view, id);
  }

  // ── Borradores del asistente ───────────────────────────────────────────

  @Get('wedding-assistant/drafts')
  @ApiOperation({
    summary: 'Lo que el asistente ha propuesto en una conversación',
  })
  @ApiOkResponse({ type: [AssistantDraftDto] })
  async drafts(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: DraftsQueryDto,
  ): Promise<AssistantDraftDto[]> {
    const rows = await this.assistant.listDrafts(
      await this.actor(user),
      q.conversationId,
    );
    return rows.map((d) => AssistantDraftDto.from(d));
  }

  @Post('wedding-assistant/drafts/:id/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Confirmar un borrador (con los cambios que se hayan hecho): envía el mensaje, guarda el recordatorio o pide la cita',
  })
  @ApiOkResponse({ type: AssistantDraftDto })
  async confirm(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ConfirmDraftDto,
  ): Promise<AssistantDraftDto> {
    return AssistantDraftDto.from(
      await this.assistant.confirmDraft(await this.actor(user), id, {
        body: body.body,
        title: body.title,
        dueAt: body.dueAt ? new Date(body.dueAt) : undefined,
        startsAt: body.startsAt ? new Date(body.startsAt) : undefined,
      }),
    );
  }

  @Post('wedding-assistant/drafts/:id/discard')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: AssistantDraftDto })
  async discard(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AssistantDraftDto> {
    return AssistantDraftDto.from(
      await this.assistant.discardDraft(await this.actor(user), id),
    );
  }
}
