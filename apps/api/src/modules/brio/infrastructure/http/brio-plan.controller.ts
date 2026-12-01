import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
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
import type { Plan, PlannedSession } from '../../domain/entities/plan.entity';
import { PLAN_TEMPLATES, type PlanTemplate } from '../../domain/services/plan';
import type { PlanFavorite } from '../../domain/services/plan-favorites';
import { GetPlanFavoritesUseCase } from '../../application/use-cases/plan-favorites.use-case';
import {
  ArchivePlanUseCase,
  ClearPlannedDayUseCase,
  CompletePlannedDayUseCase,
  FillPlanWeekUseCase,
  GetPlanWeekUseCase,
  SavePlanUseCase,
  SetPlannedDayUseCase,
  WeekTemplateUseCase,
  fromTemplate,
  type PlanWeek,
} from '../../application/use-cases/plan.use-cases';
import type { PlannedSessionData } from '../../application/ports/brio-plan-repository.port';
import { DAY_PATTERN } from './dto/day.param';
import {
  CompleteDayDto,
  FillWeekDto,
  SavePlanDto,
  SaveWeekTemplateDto,
  SetPlannedDayDto,
  WeekSlotResponseDto,
} from './dto/plan.dto';
import { DayQueryDto } from './dto/queries.dto';

function assertDay(day: string): string {
  if (!DAY_PATTERN.test(day) || Number.isNaN(Date.parse(day))) {
    throw new BadRequestException('El día debe tener formato YYYY-MM-DD.');
  }
  return day;
}

/** Los datos de una sesión a partir del cuerpo: plantilla con cambios, o campos propios. */
function plannedData(body: SetPlannedDayDto): PlannedSessionData {
  const { templateCode, ...fields } = body;
  // Solo los campos que vienen en el cuerpo pisan a la plantilla.
  const changes = Object.fromEntries(
    Object.entries(fields).filter(([, v]) => v !== undefined),
  ) as Partial<PlannedSessionData>;

  if (templateCode) {
    const data = fromTemplate(templateCode, changes);
    if (!data) throw new BadRequestException('Plantilla desconocida.');
    return data;
  }
  if (!body.kind || !body.title || !body.load) {
    throw new BadRequestException(
      'Sin plantilla hacen falta kind, title y load.',
    );
  }
  return {
    kind: body.kind,
    templateCode: null,
    title: body.title.trim(),
    load: body.load,
    startTime: body.startTime ?? null,
    plannedDurationMin: body.plannedDurationMin ?? null,
    plannedDistanceM: body.plannedDistanceM ?? null,
    targetPaceSecPerKm: body.targetPaceSecPerKm ?? null,
    structure: body.structure ?? null,
    notes: body.notes?.trim() || null,
  };
}

// Plan de entrenamiento: el objetivo, la semana planificada y el check de lo
// hecho. Todo va scopeado a `current.sub`.
@ApiTags('brio')
@Auth()
@Controller('brio/plan')
export class BrioPlanController {
  constructor(
    private readonly getWeek: GetPlanWeekUseCase,
    private readonly savePlan: SavePlanUseCase,
    private readonly archivePlan: ArchivePlanUseCase,
    private readonly setDay: SetPlannedDayUseCase,
    private readonly clearDay: ClearPlannedDayUseCase,
    private readonly completeDay: CompletePlannedDayUseCase,
    private readonly fillWeek: FillPlanWeekUseCase,
    private readonly weekTemplate: WeekTemplateUseCase,
    private readonly getFavorites: GetPlanFavoritesUseCase,
  ) {}

  @Get('week')
  @ApiOperation({
    summary:
      'Mi semana: sesiones planificadas, lo hecho, mi objetivo y la dieta por carga.',
  })
  @ApiOkResponse({
    description:
      'Siete días (lunes a domingo) con su estado, el plan activo y las kcal de cada día.',
  })
  week(
    @CurrentUser() current: AccessTokenPayload,
    @Query() query: DayQueryDto,
  ): Promise<PlanWeek> {
    return this.getWeek.execute(current.sub, query.day ?? null);
  }

  @Get('favorites')
  @ApiOperation({
    summary:
      'Lo que más repites: rutinas y sesiones tipo que más planificas o haces.',
  })
  @ApiOkResponse({ description: 'Hasta 5, de más a menos veces.' })
  favorites(
    @CurrentUser() current: AccessTokenPayload,
  ): Promise<PlanFavorite[]> {
    return this.getFavorites.execute(current.sub);
  }

  @Get('templates')
  @ApiOperation({ summary: 'Sesiones tipo para montar la semana.' })
  @ApiOkResponse({ description: 'Plantillas de sesión.' })
  templates(): readonly PlanTemplate[] {
    return PLAN_TEMPLATES;
  }

  @Put()
  @ApiOperation({
    summary: 'Crear o cambiar mi objetivo (carrera, fecha, tiempo).',
  })
  @ApiOkResponse({ description: 'Plan activo.' })
  save(
    @CurrentUser() current: AccessTokenPayload,
    @Body() body: SavePlanDto,
  ): Promise<Plan> {
    return this.savePlan.execute(current.sub, {
      name: body.name.trim(),
      raceDate: body.raceDate ?? null,
      raceDistanceM: body.raceDistanceM ?? null,
      targetTimeSec: body.targetTimeSec ?? null,
      notes: body.notes?.trim() || null,
    });
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Archivar mi objetivo. Las sesiones planificadas se conservan.',
  })
  @ApiNoContentResponse()
  async archive(@CurrentUser() current: AccessTokenPayload): Promise<void> {
    await this.archivePlan.execute(current.sub);
  }

  @Put('days/:day')
  @ApiOperation({
    summary:
      'Poner la sesión de un día, desde una plantilla o con campos propios.',
  })
  @ApiOkResponse({ description: 'Sesión planificada.' })
  set(
    @CurrentUser() current: AccessTokenPayload,
    @Param('day') day: string,
    @Body() body: SetPlannedDayDto,
  ): Promise<PlannedSession> {
    const data = plannedData(body);
    return this.setDay.execute(current.sub, assertDay(day), data);
  }

  @Post('days/:day/sessions')
  @ApiOperation({
    summary:
      'Añadir otra sesión a un día que ya tiene (fútbol por la mañana y gimnasio por la tarde).',
  })
  @ApiOkResponse({ description: 'Sesión planificada.' })
  addSession(
    @CurrentUser() current: AccessTokenPayload,
    @Param('day') day: string,
    @Body() body: SetPlannedDayDto,
  ): Promise<PlannedSession> {
    return this.setDay.add(current.sub, assertDay(day), plannedData(body));
  }

  @Put('sessions/:id')
  @ApiOperation({ summary: 'Cambiar una sesión concreta del plan.' })
  @ApiOkResponse({ description: 'Sesión planificada.' })
  updateSession(
    @CurrentUser() current: AccessTokenPayload,
    @Param('id') id: string,
    @Body() body: SetPlannedDayDto,
  ): Promise<PlannedSession> {
    return this.setDay.update(current.sub, id, plannedData(body));
  }

  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Quitar una sesión del plan; las otras del día se quedan.',
  })
  @ApiNoContentResponse()
  async removeSession(
    @CurrentUser() current: AccessTokenPayload,
    @Param('id') id: string,
  ): Promise<void> {
    await this.clearDay.removeSession(current.sub, id);
  }

  @Put('sessions/:id/completion')
  @ApiOperation({
    summary: 'Check de una sesión concreta (si el día tiene varias).',
  })
  @ApiOkResponse({ description: 'Sesión con su check.' })
  completeSession(
    @CurrentUser() current: AccessTokenPayload,
    @Param('id') id: string,
    @Body() body: CompleteDayDto,
  ): Promise<PlannedSession> {
    return this.completeDay.executeById(current.sub, id, body);
  }

  @Delete('days/:day')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Quitar lo planificado de un día.' })
  @ApiNoContentResponse()
  async clear(
    @CurrentUser() current: AccessTokenPayload,
    @Param('day') day: string,
  ): Promise<void> {
    await this.clearDay.execute(current.sub, assertDay(day));
  }

  @Put('days/:day/completion')
  @ApiOperation({
    summary:
      'Check diario: marcar la sesión como hecha (o no) con notas de lo ejecutado.',
  })
  @ApiOkResponse({ description: 'Sesión con su check.' })
  complete(
    @CurrentUser() current: AccessTokenPayload,
    @Param('day') day: string,
    @Body() body: CompleteDayDto,
  ): Promise<PlannedSession> {
    return this.completeDay.execute(current.sub, assertDay(day), body);
  }

  @Post('week/fill')
  @ApiOperation({
    summary: 'Rellenar una semana con la semana tipo o repitiendo la anterior.',
  })
  @ApiOkResponse({ description: 'Cuántos días se han escrito.' })
  async fill(
    @CurrentUser() current: AccessTokenPayload,
    @Body() body: FillWeekDto,
  ): Promise<{ written: number }> {
    return {
      written: await this.fillWeek.execute(
        current.sub,
        body.day,
        body.mode,
        body.replace ?? false,
      ),
    };
  }

  @Get('week-template')
  @ApiOperation({
    summary:
      'Mi semana tipo: actividades fijas de cada semana (deporte, día, hora y rutina).',
  })
  @ApiOkResponse({ type: [WeekSlotResponseDto] })
  getWeekTemplate(
    @CurrentUser() current: AccessTokenPayload,
  ): Promise<WeekSlotResponseDto[]> {
    return this.weekTemplate.get(current.sub);
  }

  @Put('week-template')
  @ApiOperation({
    summary:
      'Guardar mi semana tipo. «Rellenar con la semana tipo» la usa en vez de la de ejemplo.',
  })
  @ApiOkResponse({ type: [WeekSlotResponseDto] })
  saveWeekTemplate(
    @CurrentUser() current: AccessTokenPayload,
    @Body() body: SaveWeekTemplateDto,
  ): Promise<WeekSlotResponseDto[]> {
    return this.weekTemplate.save(
      current.sub,
      body.slots.map((s) => ({
        weekday: s.weekday,
        templateCode: s.templateCode,
        title: s.title ?? null,
        startTime: s.startTime ?? null,
        durationMin: s.durationMin ?? null,
        routineId: s.routineId ?? null,
      })),
    );
  }
}
