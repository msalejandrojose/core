import { dietText, hasNeeds, menuFitsDiet, type DietInfo } from './diet';
import { autoAssignMenus } from './menus';

const g = (over: Partial<DietInfo> = {}): DietInfo => ({
  allergens: [],
  severeAllergy: false,
  diet: null,
  isPregnant: false,
  dietaryNotes: null,
  ...over,
});

describe('necesidades de un invitado', () => {
  it('sin nada no hay texto ni necesidad', () => {
    expect(dietText(g({ dietaryNotes: '  ' }))).toBeNull();
    expect(hasNeeds(g({ dietaryNotes: '  ' }))).toBe(false);
  });

  it('lo de antes se escribe igual: si no, saldrían cambios falsos', () => {
    expect(
      dietText(
        g({
          allergens: [{ name: 'Marisco' }, { name: 'Gluten' }],
          dietaryNotes: 'Sin picante ',
        }),
      ),
    ).toBe('Gluten, Marisco, Sin picante');
  });

  it('lo grave va delante y todo sale en una línea', () => {
    expect(
      dietText(
        g({
          allergens: [{ name: 'Marisco' }],
          severeAllergy: true,
          diet: 'VEGAN',
          isPregnant: true,
          dietaryNotes: 'Servir aparte',
        }),
      ),
    ).toBe('Alergia grave: Marisco, Vegano, Embarazo, Servir aparte');
    expect(dietText(g({ severeAllergy: true }))).toBe('Alergia grave');
  });

  it('cada dato cuenta como necesidad por sí solo', () => {
    expect(hasNeeds(g({ diet: 'PESCATARIAN' }))).toBe(true);
    expect(hasNeeds(g({ isPregnant: true }))).toBe(true);
    expect(hasNeeds(g({ severeAllergy: true }))).toBe(true);
  });

  it('un menú vegetariano no vale para un vegano', () => {
    expect(menuFitsDiet('VEGAN', 'VEGETARIAN')).toBe(false);
    expect(menuFitsDiet('VEGETARIAN', 'VEGAN')).toBe(true);
    expect(menuFitsDiet(null, 'ADULT')).toBe(true);
  });

  it('el reparto de menús mira la dieta marcada', () => {
    const base = {
      ageGroup: 'ADULT' as const,
      menuId: null,
      rsvpStatus: 'ATTENDING' as const,
      dietaryNotes: null,
    };
    expect(
      autoAssignMenus(
        [
          { ...base, id: 'a', diet: 'VEGETARIAN' },
          { ...base, id: 'b', diet: 'VEGAN' },
          { ...base, id: 'c', diet: 'PESCATARIAN' },
        ],
        [
          { id: 'adulto', kind: 'ADULT' },
          { id: 'veg', kind: 'VEGETARIAN' },
        ],
      ).map((x) => x.menuId),
    ).toEqual(['veg', 'veg', 'adulto']);
  });
});
