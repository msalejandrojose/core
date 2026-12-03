import { Inject, Injectable } from '@nestjs/common';
import type { Food } from '../../domain/entities/food.entity';
import type { MealType } from '../../domain/entities/meal-entry.entity';
import { dayInTimezone } from '../../domain/services/calendar';
import {
  seasonFor,
  seasonSection,
  type ActiveSeason,
} from '../../domain/services/seasons';
import {
  MEAL_SECTIONS,
  type FoodSection,
} from '../../domain/services/typical-foods';
import {
  BRIO_FOOD_REPOSITORY,
  type BrioFoodRepositoryPort,
} from '../ports/brio-food-repository.port';

export interface FoodSectionView {
  code: string;
  label: string;
  icon: string;
  foods: Food[];
  /**
   * `world`: cocinas del mundo, que la app pinta en su propio bloque.
   * `season`: lo típico de la temporada (Navidad, verano…), arriba del todo.
   */
  group: 'world' | 'season' | null;
}

export interface SeasonView {
  season: ActiveSeason;
  /** Algunos de sus platos, para enseñarlos en el aviso. */
  foods: Food[];
}

/** Sin día: hoy en España, que es para quien está pensado el calendario. */
const DEFAULT_TIMEZONE = 'Europe/Madrid';
const today = () => dayInTimezone(new Date(), DEFAULT_TIMEZONE);

/**
 * Secciones de lo típico de un momento del día, con sus platos del catálogo.
 * Si el día cae en una temporada (Navidad, Semana Santa, verano…), su sección
 * va la primera.
 */
@Injectable()
export class TypicalFoodsUseCase {
  constructor(
    @Inject(BRIO_FOOD_REPOSITORY)
    private readonly foods: BrioFoodRepositoryPort,
  ) {}

  async execute(mealType: MealType, day?: string): Promise<FoodSectionView[]> {
    const season = seasonFor(day ?? today());
    const sections: FoodSection[] = [
      ...(season ? [seasonSection(season, mealType)] : []),
      ...MEAL_SECTIONS[mealType],
    ];
    const byName = await this.byName(sections.flatMap((s) => s.foods));
    return sections
      .map((s) => ({
        code: s.code,
        label: s.label,
        icon: s.icon,
        group: s.group ?? null,
        foods: s.foods.map((n) => byName.get(n)).filter((f): f is Food => !!f),
      }))
      .filter((s) => s.foods.length > 0);
  }

  /** La temporada de un día con unos cuantos de sus platos (los dulces y los de comida). */
  async season(day?: string, limit = 6): Promise<SeasonView | null> {
    const season = seasonFor(day ?? today());
    if (!season) return null;
    // Alternando merienda y comida: así salen dulces y platos, no solo turrones.
    const snack = season.meals.SNACK;
    const lunch = season.meals.LUNCH;
    const mixed: string[] = [];
    for (let i = 0; i < Math.max(snack.length, lunch.length); i++)
      mixed.push(...[snack[i], lunch[i]].filter((n): n is string => !!n));
    const names = [...new Set(mixed)];
    const byName = await this.byName(names);
    const foods = names
      .map((n) => byName.get(n))
      .filter((f): f is Food => !!f)
      .slice(0, limit);
    return { season, foods };
  }

  private async byName(names: readonly string[]): Promise<Map<string, Food>> {
    const unique = [...new Set(names)];
    return new Map(
      (await this.foods.findGlobalByNames(unique)).map((f) => [f.name, f]),
    );
  }
}
