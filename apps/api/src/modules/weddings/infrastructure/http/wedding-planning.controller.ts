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
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { DocumentsUseCases } from '../../application/use-cases/documents.use-cases';
import { PlanningUseCases } from '../../application/use-cases/planning.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  CalendarDto,
  CalendarQueryDto,
  DocumentInputDto,
  DocumentsDto,
  PhaseInputDto,
  SignDocumentDto,
  TaskDto,
  TaskInputDto,
  TaskPhaseDto,
  TasksDto,
  TimelineDto,
  TimelineInputDto,
  TimelineItemDto,
  UpdateDocumentDto,
  UpdatePhaseDto,
  UpdateTaskDto,
  UpdateTimelineDto,
  VenueTaskDto,
  ViewUrlDto,
  WeddingDocumentDto,
} from './dto/planning.dto';

// Fase 4: tareas por fases, cronograma del día, calendario y documentos.
// Los permisos por perfil se deciden en los casos de uso.
@ApiTags('wedding-planning')
@Auth()
@Controller()
export class WeddingPlanningController {
  constructor(
    private readonly planning: PlanningUseCases,
    private readonly documents: DocumentsUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  private actor(user: AccessTokenPayload) {
    return this.actors.resolve(user.sub);
  }

  // ── Tareas ─────────────────────────────────────────────────────────────

  @Get('weddings/:id/tasks')
  @ApiOperation({
    summary: 'Fases y tareas de la boda que puede ver quien consulta',
  })
  @ApiOkResponse({ type: TasksDto })
  async tasks(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TasksDto> {
    return TasksDto.from(await this.planning.tasks(await this.actor(user), id));
  }

  @Post('weddings/:id/tasks/default-plan')
  @ApiOperation({
    summary: 'Crear el plan por defecto (fases y tareas con fechas)',
  })
  @ApiCreatedResponse({ type: TasksDto })
  async defaultPlan(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TasksDto> {
    return TasksDto.from(
      await this.planning.applyDefaultPlan(await this.actor(user), id),
    );
  }

  @Post('weddings/:id/task-phases')
  @ApiOperation({ summary: 'Añadir una fase' })
  @ApiCreatedResponse({ type: TaskPhaseDto })
  async createPhase(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PhaseInputDto,
  ): Promise<TaskPhaseDto> {
    return TaskPhaseDto.from(
      await this.planning.createPhase(await this.actor(user), id, dto),
    );
  }

  @Patch('wedding-task-phases/:phaseId')
  @ApiOperation({ summary: 'Editar una fase' })
  @ApiOkResponse({ type: TaskPhaseDto })
  async updatePhase(
    @CurrentUser() user: AccessTokenPayload,
    @Param('phaseId', ParseUUIDPipe) phaseId: string,
    @Body() dto: UpdatePhaseDto,
  ): Promise<TaskPhaseDto> {
    return TaskPhaseDto.from(
      await this.planning.updatePhase(await this.actor(user), phaseId, dto),
    );
  }

  @Delete('wedding-task-phases/:phaseId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Borrar una fase (sus tareas quedan sin fase)' })
  @ApiNoContentResponse()
  async deletePhase(
    @CurrentUser() user: AccessTokenPayload,
    @Param('phaseId', ParseUUIDPipe) phaseId: string,
  ): Promise<void> {
    await this.planning.deletePhase(await this.actor(user), phaseId);
  }

  @Post('weddings/:id/tasks')
  @ApiOperation({ summary: 'Añadir una tarea' })
  @ApiCreatedResponse({ type: TaskDto })
  async createTask(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TaskInputDto,
  ): Promise<TaskDto> {
    return TaskDto.from(
      await this.planning.createTask(await this.actor(user), id, dto),
    );
  }

  @Get('wedding-tasks/venue')
  @ApiOperation({
    summary: 'Tareas sin hacer de la finca, en todas sus bodas',
  })
  @ApiOkResponse({ type: [VenueTaskDto] })
  async venueTasks(
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<VenueTaskDto[]> {
    const tasks = await this.planning.venueTasks(await this.actor(user));
    return tasks.map((t) => VenueTaskDto.from(t));
  }

  @Patch('wedding-tasks/:taskId')
  @ApiOperation({
    summary:
      'Editar una tarea (los novios, solo el estado; la finca, las que ella añadió)',
  })
  @ApiOkResponse({ type: TaskDto })
  async updateTask(
    @CurrentUser() user: AccessTokenPayload,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: UpdateTaskDto,
  ): Promise<TaskDto> {
    return TaskDto.from(
      await this.planning.updateTask(await this.actor(user), taskId, dto),
    );
  }

  @Delete('wedding-tasks/:taskId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Borrar una tarea' })
  @ApiNoContentResponse()
  async deleteTask(
    @CurrentUser() user: AccessTokenPayload,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ): Promise<void> {
    await this.planning.deleteTask(await this.actor(user), taskId);
  }

  // ── Cronograma ─────────────────────────────────────────────────────────

  @Get('weddings/:id/timeline')
  @ApiOperation({ summary: 'Cronograma del día' })
  @ApiOkResponse({ type: TimelineDto })
  async timeline(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TimelineDto> {
    return TimelineDto.from(
      await this.planning.timeline(await this.actor(user), id),
    );
  }

  @Post('weddings/:id/timeline')
  @ApiOperation({ summary: 'Añadir un momento al cronograma' })
  @ApiCreatedResponse({ type: TimelineItemDto })
  async createTimelineItem(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TimelineInputDto,
  ): Promise<TimelineItemDto> {
    return TimelineItemDto.from(
      await this.planning.createTimelineItem(await this.actor(user), id, dto),
    );
  }

  @Patch('wedding-timeline/:itemId')
  @ApiOperation({ summary: 'Editar un momento del cronograma' })
  @ApiOkResponse({ type: TimelineItemDto })
  async updateTimelineItem(
    @CurrentUser() user: AccessTokenPayload,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateTimelineDto,
  ): Promise<TimelineItemDto> {
    return TimelineItemDto.from(
      await this.planning.updateTimelineItem(
        await this.actor(user),
        itemId,
        dto,
      ),
    );
  }

  @Delete('wedding-timeline/:itemId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Quitar un momento del cronograma' })
  @ApiNoContentResponse()
  async deleteTimelineItem(
    @CurrentUser() user: AccessTokenPayload,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<void> {
    await this.planning.deleteTimelineItem(await this.actor(user), itemId);
  }

  // ── Calendario ─────────────────────────────────────────────────────────

  @Get('wedding-calendar')
  @ApiOperation({
    summary:
      'Calendario: bodas, tareas que vencen y pre-reservas de fincas en un rango',
  })
  @ApiOkResponse({ type: CalendarDto })
  async calendar(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: CalendarQueryDto,
  ): Promise<CalendarDto> {
    return CalendarDto.from(
      await this.planning.calendar(await this.actor(user), q.from, q.to),
    );
  }

  // ── Documentos ─────────────────────────────────────────────────────────

  @Get('weddings/:id/documents')
  @ApiOperation({
    summary: 'Documentos de la boda que puede ver quien consulta',
  })
  @ApiOkResponse({ type: DocumentsDto })
  async documentsList(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DocumentsDto> {
    return DocumentsDto.from(
      await this.documents.list(await this.actor(user), id),
    );
  }

  @Post('weddings/:id/documents')
  @ApiOperation({
    summary: 'Añadir un documento (subido antes con POST /files)',
  })
  @ApiCreatedResponse({ type: WeddingDocumentDto })
  async createDocument(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DocumentInputDto,
  ): Promise<WeddingDocumentDto> {
    return WeddingDocumentDto.from(
      await this.documents.create(await this.actor(user), id, dto),
    );
  }

  @Patch('wedding-documents/:docId')
  @ApiOperation({
    summary: 'Editar título, visibilidad o pedir la firma de los novios',
  })
  @ApiOkResponse({ type: WeddingDocumentDto })
  async updateDocument(
    @CurrentUser() user: AccessTokenPayload,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Body() dto: UpdateDocumentDto,
  ): Promise<WeddingDocumentDto> {
    return WeddingDocumentDto.from(
      await this.documents.update(await this.actor(user), docId, dto),
    );
  }

  @Delete('wedding-documents/:docId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Borrar un documento' })
  @ApiNoContentResponse()
  async deleteDocument(
    @CurrentUser() user: AccessTokenPayload,
    @Param('docId', ParseUUIDPipe) docId: string,
  ): Promise<void> {
    await this.documents.remove(await this.actor(user), docId);
  }

  @Get('wedding-documents/:docId/view-url')
  @ApiOperation({ summary: 'URL temporal para ver o descargar el documento' })
  @ApiOkResponse({ type: ViewUrlDto })
  async documentUrl(
    @CurrentUser() user: AccessTokenPayload,
    @Param('docId', ParseUUIDPipe) docId: string,
  ): Promise<ViewUrlDto> {
    return { url: await this.documents.viewUrl(await this.actor(user), docId) };
  }

  @Post('wedding-documents/:docId/sign')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Firmar o rechazar un documento (guarda IP, navegador y huella)',
  })
  @ApiOkResponse({ type: WeddingDocumentDto })
  async sign(
    @CurrentUser() user: AccessTokenPayload,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Body() dto: SignDocumentDto,
    @Req() req: Request,
  ): Promise<WeddingDocumentDto> {
    return WeddingDocumentDto.from(
      await this.documents.sign(await this.actor(user), docId, dto.decision, {
        ip: req.ip ?? null,
        userAgent: req.get('user-agent') ?? null,
      }),
    );
  }
}
