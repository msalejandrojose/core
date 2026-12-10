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
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import {
  ArchiveRoutineUseCase,
  CreateRoutineFromTemplateUseCase,
  GetPreviousSetsUseCase,
  GetExerciseNotesUseCase,
  SaveExerciseNoteUseCase,
  MAX_EXERCISE_NOTE,
  type ExerciseNoteView,
  ListRoutineTemplatesUseCase,
  GetRoutineUseCase,
  ListRoutinesUseCase,
  SaveRoutineUseCase,
  SendRoutineToHevyUseCase,
  SyncRoutineWithGarminUseCase,
  type PreviousExercise,
  type Routine,
  type RoutineGarminSync,
  type RoutineSentToHevy,
  type RoutineTemplateSummary,
} from '../../application/use-cases/routine.use-cases';
import {
  MAX_ROUTINE_EXERCISES,
  MAX_ROUTINE_SETS,
  ROUTINE_METHODS,
  type RoutineMethod,
  type RoutineKind,
} from '../../domain/services/routine';

const KINDS: RoutineKind[] = [
  'STRENGTH',
  'RUN',
  'CYCLE',
  'WALK',
  'HIKE',
  'SWIM',
  'ELLIPTICAL',
  'OTHER_CARDIO',
  'OTHER',
];

export class ExerciseNoteDto {
  @ApiProperty({ example: 'Agarre estrecho, banco en 3' })
  @IsString()
  @MaxLength(MAX_EXERCISE_NOTE)
  note!: string;
}

export class RoutineSetPlanDto {
  @ApiProperty({ example: 10 }) @IsInt() reps!: number;
  @ApiPropertyOptional({ example: 60, nullable: true, type: Number })
  @IsOptional()
  @IsNumber()
  weightKg?: number | null;
}

export class RoutineExerciseDto {
  @ApiProperty() @IsUUID() exerciseId!: string;
  @ApiProperty({ example: 4 }) @IsInt() sets!: number;
  @ApiProperty({ example: 10 }) @IsInt() reps!: number;
  @ApiPropertyOptional({ example: 60, description: 'Peso previsto (kg).' })
  @IsOptional()
  @IsNumber()
  weightKg?: number | null;
  @ApiPropertyOptional({
    type: [RoutineSetPlanDto],
    nullable: true,
    description:
      'Repeticiones y peso de cada serie. Si llega, manda sobre sets, reps y weightKg.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ROUTINE_SETS)
  @ValidateNested({ each: true })
  @Type(() => RoutineSetPlanDto)
  setPlan?: RoutineSetPlanDto[] | null;
  @ApiPropertyOptional({
    example: 90,
    description: 'Descanso entre series (s).',
  })
  @IsOptional()
  @IsInt()
  restSec?: number | null;
  @ApiPropertyOptional({
    example: 1,
    description:
      'Ejercicios seguidos con el mismo número van en superserie. Nulo = suelto.',
  })
  @IsOptional()
  @IsInt()
  supersetGroup?: number | null;
  @ApiPropertyOptional({
    enum: ROUTINE_METHODS,
    nullable: true,
    description:
      'Método de entreno. LADDER = escalera: un peldaño por serie en setPlan (3, 4, 5… reps), 15 s entre peldaños y restSec al acabar cada escalera. Nulo = series normales.',
  })
  @IsOptional()
  @IsIn(ROUTINE_METHODS)
  method?: RoutineMethod | null;
  @ApiPropertyOptional({
    example: 1000,
    description: 'Metros por serie (carrera, remo, trineo…).',
  })
  @IsOptional()
  @IsInt()
  distanceM?: number | null;
  @ApiPropertyOptional({
    example: 60,
    description: 'Segundos por serie (plancha…).',
  })
  @IsOptional()
  @IsInt()
  durationSec?: number | null;
  @ApiPropertyOptional({
    example: 20,
    description: 'Calorías por serie (assault bike…).',
  })
  @IsOptional()
  @IsInt()
  calories?: number | null;
}

export class SaveRoutineDto {
  @ApiProperty({ example: 'Torso A' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @ApiProperty({
    enum: KINDS,
    description: 'STRENGTH = gimnasio; el resto, cardio.',
  })
  @IsIn(KINDS)
  kind!: RoutineKind;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) notes?:
    | string
    | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() plannedDurationMin?:
    | number
    | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() plannedDistanceM?:
    | number
    | null;
  @ApiPropertyOptional({ description: 'Ritmo objetivo (s/km).' })
  @IsOptional()
  @IsInt()
  targetPaceSecPerKm?: number | null;

  @ApiPropertyOptional({ type: [RoutineExerciseDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ROUTINE_EXERCISES)
  @ValidateNested({ each: true })
  @Type(() => RoutineExerciseDto)
  exercises?: RoutineExerciseDto[];
}

// Rutinas guardadas del usuario. Solo ve y toca las suyas.
@ApiTags('brio')
@Auth()
@Controller('brio/routines')
export class BrioRoutineController {
  constructor(
    private readonly listRoutines: ListRoutinesUseCase,
    private readonly getRoutine: GetRoutineUseCase,
    private readonly saveRoutine: SaveRoutineUseCase,
    private readonly archiveRoutine: ArchiveRoutineUseCase,
    private readonly sendToHevy: SendRoutineToHevyUseCase,
    private readonly syncGarmin: SyncRoutineWithGarminUseCase,
    private readonly previousSets: GetPreviousSetsUseCase,
    private readonly getNotes: GetExerciseNotesUseCase,
    private readonly saveNote: SaveExerciseNoteUseCase,
    private readonly listTemplates: ListRoutineTemplatesUseCase,
    private readonly fromTemplateUseCase: CreateRoutineFromTemplateUseCase,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Mis rutinas, con ejercicios y músculos que trabajan.',
  })
  @ApiOkResponse({ description: 'Rutinas, la última editada primero.' })
  list(@CurrentUser() current: AccessTokenPayload): Promise<Routine[]> {
    return this.listRoutines.execute(current.sub);
  }

  @Get('templates')
  @ApiOperation({ summary: 'Plantillas de rutina (HYROX, híbridas).' })
  @ApiOkResponse({ description: 'Plantillas disponibles.' })
  templates(): RoutineTemplateSummary[] {
    return this.listTemplates.execute();
  }

  @Post('templates/:code')
  @ApiOperation({ summary: 'Crear una rutina mía a partir de una plantilla.' })
  @ApiCreatedResponse({ description: 'Rutina creada.' })
  fromTemplate(
    @CurrentUser() current: AccessTokenPayload,
    @Param('code') code: string,
  ): Promise<Routine> {
    return this.fromTemplateUseCase.execute(current.sub, code);
  }

  @Get('previous-sets')
  @ApiOperation({
    summary: 'Lo que hice la última vez en cada ejercicio (series de trabajo).',
  })
  @ApiOkResponse({ description: 'Por ejercicio: fecha y series.' })
  previous(
    @CurrentUser() current: AccessTokenPayload,
    @Query('exerciseIds') exerciseIds = '',
  ): Promise<PreviousExercise[]> {
    const ids = exerciseIds
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[0-9a-f-]{36}$/i.test(s));
    return this.previousSets.execute(current.sub, ids);
  }

  @Get('exercise-notes')
  @ApiOperation({ summary: 'Mis notas en esos ejercicios.' })
  @ApiOkResponse({ description: 'Solo los ejercicios que tienen nota.' })
  notes(
    @CurrentUser() current: AccessTokenPayload,
    @Query('exerciseIds') exerciseIds = '',
  ): Promise<ExerciseNoteView[]> {
    const ids = exerciseIds
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[0-9a-f-]{36}$/i.test(s));
    return this.getNotes.execute(current.sub, ids);
  }

  @Put('exercise-notes/:exerciseId')
  @ApiOperation({
    summary: 'Guarda mi nota de un ejercicio (vacía, la borra).',
  })
  @ApiOkResponse({ description: 'La nota guardada.' })
  note(
    @CurrentUser() current: AccessTokenPayload,
    @Param('exerciseId', ParseUUIDPipe) exerciseId: string,
    @Body() body: ExerciseNoteDto,
  ): Promise<ExerciseNoteView> {
    return this.saveNote.execute(current.sub, exerciseId, body.note);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Una rutina.' })
  @ApiOkResponse({ description: 'La rutina.' })
  get(
    @CurrentUser() current: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Routine> {
    return this.getRoutine.execute(current.sub, id);
  }

  @Post()
  @ApiOperation({ summary: 'Crear una rutina.' })
  @ApiCreatedResponse({ description: 'Rutina creada.' })
  create(
    @CurrentUser() current: AccessTokenPayload,
    @Body() dto: SaveRoutineDto,
  ): Promise<Routine> {
    return this.saveRoutine.execute(current.sub, dto);
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Sustituir una rutina (nombre, datos y ejercicios).',
  })
  @ApiOkResponse({ description: 'Rutina guardada.' })
  update(
    @CurrentUser() current: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveRoutineDto,
  ): Promise<Routine> {
    return this.saveRoutine.execute(current.sub, dto, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Quitar una rutina (los entrenos hechos con ella se quedan).',
  })
  @ApiNoContentResponse({ description: 'Quitada.' })
  async remove(
    @CurrentUser() current: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.archiveRoutine.execute(current.sub, id);
  }

  @Post(':id/hevy')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Crear o actualizar la rutina en mi Hevy.' })
  @ApiOkResponse({
    description: 'Rutina en Hevy y ejercicios que se han quedado fuera.',
  })
  hevy(
    @CurrentUser() current: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RoutineSentToHevy> {
    return this.sendToHevy.execute(current.sub, id);
  }

  @Post(':id/garmin-sync')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Traer de Garmin el entreno recién hecho y enlazarlo con la rutina.',
  })
  @ApiOkResponse({
    description: 'Resultado de la sincronización y entreno enlazado.',
  })
  garmin(
    @CurrentUser() current: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RoutineGarminSync> {
    return this.syncGarmin.execute(current.sub, id);
  }
}
