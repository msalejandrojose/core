import type { DietInfo } from '../../domain/services/diet';
import type { Menu } from '../ports/wedding-catering-repository.port';
import { uncheckedReason } from './catering.use-cases';

type MenuDish = Menu['dishes'][number];

const guest = (over: Partial<DietInfo> = {}): DietInfo => ({
  allergens: [],
  severeAllergy: false,
  diet: null,
  isPregnant: false,
  dietaryNotes: null,
  ...over,
});
const dish = (name: string, over: Partial<MenuDish> = {}) =>
  ({
    name,
    isVegetarian: false,
    isVegan: false,
    allergens: [],
    ...over,
  }) as MenuDish;
const gluten = { id: 'g', code: 'gluten', name: 'Gluten' };

describe('lo que la cocina tiene que mirar a mano', () => {
  it('avisa de un plato sin marcar dentro de un menú vegetariano', () => {
    const menu = {
      kind: 'VEGETARIAN' as const,
      dishes: [
        dish('Ensalada', { isVegetarian: true }),
        dish('Arroz con gambas'),
      ],
    };
    expect(uncheckedReason(guest({ diet: 'VEGETARIAN' }), menu)).toBe(
      'sin marcar como vegetariano: Arroz con gambas',
    );
  });

  it('con una alergia grave, avisa de los platos sin alérgenos marcados', () => {
    const menu = {
      kind: 'ADULT' as const,
      dishes: [
        dish('Croquetas'),
        dish('Lubina', { allergens: [{ ...gluten, id: 'p' }] }),
      ],
    };
    const g = guest({ severeAllergy: true, allergens: [gluten] });
    expect(uncheckedReason(g, menu)).toBe('sin alérgenos marcados: Croquetas');
    expect(uncheckedReason({ ...g, severeAllergy: false }, menu)).toBeNull();
  });
});
