import { SandwichBuilderUseCase } from '../../application/use-cases/sandwich-builder.use-case';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { SearchFoodsUseCase } from '../../application/use-cases/search-foods.use-case';
import {
  TypicalFoodsUseCase,
  type FoodSectionView,
} from '../../application/use-cases/typical-foods.use-case';
import { CreateFoodUseCase } from '../../application/use-cases/create-food.use-case';
import { LogMealEntryUseCase } from '../../application/use-cases/log-meal-entry.use-case';
import { UpdateMealEntryUseCase } from '../../application/use-cases/update-meal-entry.use-case';
import { DeleteMealEntryUseCase } from '../../application/use-cases/delete-meal-entry.use-case';
import { GetMealHabitsUseCase } from '../../application/use-cases/get-meal-habits.use-case';
import { MealHabitsResponseDto } from './dto/meal-habits.response.dto';
import { CreateFoodDto } from './dto/create-food.dto';
import { FoodResponseDto } from './dto/food.response.dto';
import { LogMealDto } from './dto/log-meal.dto';
import { UpdateMealDto } from './dto/update-meal.dto';
import { MealEntryResponseDto } from './dto/meal-entry.response.dto';
import { SeasonResponseDto } from './dto/season.response.dto';
import {
  DayQueryDto,
  MealHabitsQueryDto,
  SearchFoodsQueryDto,
  TypicalFoodsQueryDto,
} from './dto/queries.dto';

@ApiTags('brio')
@Auth()
@Controller('brio')
export class BrioNutritionController {
  constructor(
    private readonly searchFoods: SearchFoodsUseCase,
    private readonly createFood: CreateFoodUseCase,
    private readonly typicalFoods: TypicalFoodsUseCase,
    private readonly sandwichBuilderUseCase: SandwichBuilderUseCase,
    private readonly logMeal: LogMealEntryUseCase,
    private readonly updateMeal: UpdateMealEntryUseCase,
    private readonly deleteMeal: DeleteMealEntryUseCase,
    private readonly mealHabits: GetMealHabitsUseCase,
  ) {}

  @Get('meals/habits')
  @ApiOperation({
    summary:
      'Lo de siempre, frecuentes y recientes de un momento del día (últimos 90 días).',
  })
  @ApiOkResponse({ type: MealHabitsResponseDto })
  async habits(
    @CurrentUser() current: AccessTokenPayload,
    @Query() query: MealHabitsQueryDto,
  ): Promise<MealHabitsResponseDto> {
    const habits = await this.mealHabits.execute(current.sub, query.mealType);
    return MealHabitsResponseDto.from(habits);
  }

  @Get('foods/sandwich-builder')
  @ApiOperation({
    summary:
      'Creador de bocatas y tostadas: bases de pan (con sus gramos) e ingredientes agrupados.',
  })
  async sandwichBuilder(): Promise<{
    bases: {
      code: string;
      kind: string;
      label: string;
      grams: number;
      food: FoodResponseDto;
    }[];
    groups: { code: string; label: string; foods: FoodResponseDto[] }[];
  }> {
    const view = await this.sandwichBuilderUseCase.execute();
    return {
      bases: view.bases.map((b) => ({
        ...b,
        food: FoodResponseDto.from(b.food),
      })),
      groups: view.groups.map((g) => ({
        ...g,
        foods: g.foods.map((f) => FoodResponseDto.from(f)),
      })),
    };
  }

  @Get('foods/typical')
  @ApiOperation({
    summary:
      'Secciones de lo típico de un momento del día (café, tostadas, bollería…) con sus platos. Si el día cae en una temporada (Navidad, Semana Santa, verano…), su sección va la primera.',
  })
  async typical(@Query() query: TypicalFoodsQueryDto): Promise<
    {
      code: string;
      label: string;
      icon: string;
      group: 'world' | 'season' | null;
      foods: FoodResponseDto[];
    }[]
  > {
    const sections: FoodSectionView[] = await this.typicalFoods.execute(
      query.mealType,
      query.day,
    );
    return sections.map((s) => ({
      ...s,
      foods: s.foods.map((f) => FoodResponseDto.from(f)),
    }));
  }

  @Get('foods/season')
  @ApiOperation({
    summary:
      'La temporada de un día (Navidad, Carnaval, Semana Santa, verano, Halloween…) con algunos de sus platos típicos.',
  })
  @ApiOkResponse({ type: SeasonResponseDto })
  async season(@Query() query: DayQueryDto): Promise<SeasonResponseDto | null> {
    const view = await this.typicalFoods.season(query.day);
    return view ? SeasonResponseDto.from(view) : null;
  }

  @Get('foods')
  @ApiOperation({
    summary: 'Buscar alimentos por texto o por código de barras.',
  })
  @ApiOkResponse({ type: [FoodResponseDto] })
  async foods(
    @CurrentUser() current: AccessTokenPayload,
    @Query() query: SearchFoodsQueryDto,
  ): Promise<FoodResponseDto[]> {
    const foods = await this.searchFoods.execute({
      userId: current.sub,
      query: query.q,
      barcode: query.barcode,
      limit: query.limit,
    });
    return foods.map((item) => FoodResponseDto.from(item));
  }

  @Post('foods')
  @ApiOperation({ summary: 'Crear un alimento propio (solo lo veo yo).' })
  @ApiCreatedResponse({ type: FoodResponseDto })
  async newFood(
    @CurrentUser() current: AccessTokenPayload,
    @Body() body: CreateFoodDto,
  ): Promise<FoodResponseDto> {
    const food = await this.createFood.execute({
      ownerUserId: current.sub,
      name: body.name,
      brand: body.brand ?? null,
      barcode: body.barcode ?? null,
      isLiquid: body.isLiquid ?? false,
      kcalPer100: body.kcalPer100,
      proteinPer100G: body.proteinPer100G,
      carbsPer100G: body.carbsPer100G,
      fatPer100G: body.fatPer100G,
      servings: (body.servings ?? []).map((s) => ({
        label: s.label,
        grams: s.grams,
        isDefault: s.isDefault ?? false,
      })),
    });
    return FoodResponseDto.from(food);
  }

  @Post('meals')
  @ApiOperation({
    summary: 'Registrar comida (del catálogo o rápida) y refrescar el día.',
  })
  @ApiCreatedResponse({ type: MealEntryResponseDto })
  @ApiNotFoundResponse({ description: 'BRIO_FOOD_NOT_FOUND.' })
  async meal(
    @CurrentUser() current: AccessTokenPayload,
    @Body() body: LogMealDto,
  ): Promise<MealEntryResponseDto> {
    const entry = await this.logMeal.execute({
      userId: current.sub,
      loggedOn: body.loggedOn,
      mealType: body.mealType,
      foodId: body.foodId,
      servingId: body.servingId,
      quantity: body.quantity,
      customName: body.customName,
      kcal: body.kcal,
      proteinG: body.proteinG,
      carbsG: body.carbsG,
      fatG: body.fatG,
    });
    return MealEntryResponseDto.from(entry);
  }

  @Patch('meals/:id')
  @ApiOperation({
    summary:
      'Corregir una entrada: cantidad y momento del día (y nombre/kcal si es un registro rápido).',
  })
  @ApiOkResponse({ type: MealEntryResponseDto })
  @ApiNotFoundResponse({ description: 'BRIO_MEAL_ENTRY_NOT_FOUND.' })
  async editMeal(
    @CurrentUser() current: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateMealDto,
  ): Promise<MealEntryResponseDto> {
    const entry = await this.updateMeal.execute(id, current.sub, body);
    return MealEntryResponseDto.from(entry);
  }

  @Delete('meals/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Borrar una entrada de mi diario.' })
  @ApiNoContentResponse({ description: 'Entrada borrada.' })
  @ApiNotFoundResponse({ description: 'BRIO_MEAL_ENTRY_NOT_FOUND.' })
  async removeMeal(
    @CurrentUser() current: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.deleteMeal.execute(id, current.sub);
  }
}
