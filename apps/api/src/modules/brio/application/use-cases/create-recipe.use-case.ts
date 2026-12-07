import { Inject, Injectable } from '@nestjs/common';
import type { Food } from '../../domain/entities/food.entity';
import { BrioFoodNotFoundError } from '../../domain/errors/brio-food-not-found.error';
import {
  recipeNutrition,
  type RecipeNutrition,
} from '../../domain/services/recipe';
import {
  BRIO_FOOD_REPOSITORY,
  type BrioFoodRepositoryPort,
} from '../ports/brio-food-repository.port';

/** Etiqueta de la ración por defecto de una receta: así se reconocen. */
export const RECIPE_SERVING_LABEL = '1 ración';

export interface CreateRecipeInput {
  userId: string;
  name: string;
  servings: number;
  ingredients: { foodId: string; grams: number }[];
}

/** ¿Es lo mismo? Misma ración y mismos valores por 100 g (con un margen por los redondeos). */
export function sameRecipe(
  existing: Food,
  nutrition: RecipeNutrition,
): boolean {
  const serving = existing.servings?.find((s) => s.isDefault);
  const close = (a: number | undefined, b: number, tol: number) =>
    typeof a === 'number' && Math.abs(a - b) <= tol;
  return (
    close(serving?.grams, nutrition.servingGrams, 1) &&
    close(existing.kcalPer100, nutrition.kcalPer100, 1) &&
    close(existing.proteinPer100G, nutrition.proteinPer100G, 0.2) &&
    close(existing.carbsPer100G, nutrition.carbsPer100G, 0.2) &&
    close(existing.fatPer100G, nutrition.fatPer100G, 0.2)
  );
}

/**
 * Guarda una receta como alimento propio (`source = USER`): sus valores por
 * 100 g salen de los ingredientes y su ración por defecto es «1 ración».
 * Después se apunta como cualquier otro alimento. Son privadas de cada persona
 * (`ownerUserId`), no del catálogo compartido.
 *
 * Si ya tiene una igual (mismos ingredientes y cantidades, aunque el nombre
 * cambie o los ingredientes vengan en otro orden) no crea otra: devuelve esa.
 * Sin esto, cada vez que configuraba la misma tostada se duplicaba la receta.
 */
@Injectable()
export class CreateRecipeUseCase {
  constructor(
    @Inject(BRIO_FOOD_REPOSITORY)
    private readonly foods: BrioFoodRepositoryPort,
  ) {}

  async execute(
    input: CreateRecipeInput,
  ): Promise<{ food: Food; nutrition: RecipeNutrition }> {
    const ingredients = await Promise.all(
      input.ingredients.map(async (i) => {
        const food = await this.foods.findVisibleTo(i.foodId, input.userId);
        if (!food) throw new BrioFoodNotFoundError(i.foodId);
        return { ...food, grams: i.grams };
      }),
    );
    const nutrition = recipeNutrition(ingredients, input.servings);
    const mine = await this.foods.findOwnRecipes(
      input.userId,
      RECIPE_SERVING_LABEL,
    );
    const already = mine.find((r) => sameRecipe(r, nutrition));
    if (already) return { food: already, nutrition };
    const food = await this.foods.create({
      ownerUserId: input.userId,
      name: input.name.trim().slice(0, 200),
      brand: null,
      barcode: null,
      isLiquid: false,
      kcalPer100: nutrition.kcalPer100,
      proteinPer100G: nutrition.proteinPer100G,
      carbsPer100G: nutrition.carbsPer100G,
      fatPer100G: nutrition.fatPer100G,
      servings: [
        {
          label: RECIPE_SERVING_LABEL,
          grams: nutrition.servingGrams,
          isDefault: true,
        },
      ],
    });
    return { food, nutrition };
  }
}
