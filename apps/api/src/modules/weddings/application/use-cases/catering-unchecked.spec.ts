import type { DietInfo } from '../../domain/services/diet';
import type { Menu } from '../ports/wedding-catering-repository.port';
import { CateringUseCases, uncheckedReason } from './catering.use-cases';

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
    allergensReviewedAt: null,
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

  it('con una alergia, avisa de los platos que nadie ha revisado', () => {
    const menu = {
      kind: 'ADULT' as const,
      dishes: [
        dish('Croquetas'),
        dish('Lubina', { allergens: [{ ...gluten, id: 'p' }] }),
        dish('Ensalada', { allergensReviewedAt: new Date() }),
      ],
    };
    const g = guest({ allergens: [gluten] });
    const why = 'alérgenos sin revisar: Croquetas y Lubina';
    expect(uncheckedReason(g, menu)).toBe(why);
    expect(uncheckedReason({ ...g, severeAllergy: true }, menu)).toBe(why);
    // Sin alergias da igual.
    expect(uncheckedReason(guest(), menu)).toBeNull();
  });

  it('no repite toda la carta si no hay ninguno revisado', () => {
    const menu = {
      kind: 'ADULT' as const,
      dishes: [dish('Croquetas'), dish('Lubina')],
    };
    expect(uncheckedReason(guest({ allergens: [gluten] }), menu)).toBe(
      'ningún plato de su menú tiene los alérgenos revisados',
    );
  });

  it('con todo revisado, no hay nada que mirar a mano', () => {
    const menu = {
      kind: 'ADULT' as const,
      dishes: [dish('Ensalada', { allergensReviewedAt: new Date() })],
    };
    expect(uncheckedReason(guest({ allergens: [gluten] }), menu)).toBeNull();
  });
});

describe('marcar los alérgenos de un plato como revisados', () => {
  const actor = {
    userId: 'gema',
    planner: { read: false, write: false },
    venues: [{ venueId: 'v1', role: 'MANAGER' as const }],
    coupleWeddingIds: [],
  };
  const past = new Date('2026-01-01');
  const setup = (over: Partial<MenuDish> = {}) => {
    const updateDish = jest.fn();
    const stored = dish('Lubina', {
      id: 'd1',
      venueId: 'v1',
      allergens: [gluten],
      allergensReviewedAt: null,
      ...over,
    });
    const repo = { findDish: () => Promise.resolve(stored), updateDish };
    const uc = new CateringUseCases(
      repo as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    return { uc, updateDish };
  };
  const cleared = { allergensReviewedAt: null, allergensReviewedById: null };

  it('apunta quién y cuándo', async () => {
    const { uc, updateDish } = setup();
    await uc.updateDish(actor, 'd1', { allergensReviewed: true });
    expect(updateDish).toHaveBeenCalledWith('d1', {
      allergensReviewedAt: expect.any(Date) as Date,
      allergensReviewedById: 'gema',
    });
  });

  it('cambiar los alérgenos lo deja sin revisar', async () => {
    const { uc, updateDish } = setup({ allergensReviewedAt: past });
    await uc.updateDish(actor, 'd1', { allergenIds: ['g', 'leche'] });
    expect(updateDish).toHaveBeenCalledWith('d1', {
      allergenIds: ['g', 'leche'],
      ...cleared,
    });
  });

  it('cambiar otra cosa conserva la revisión y su fecha', async () => {
    const { uc, updateDish } = setup({ allergensReviewedAt: past });
    await uc.updateDish(actor, 'd1', {
      name: 'Lubina asada',
      allergenIds: ['g'],
      allergensReviewed: true,
    });
    expect(updateDish).toHaveBeenCalledWith('d1', {
      name: 'Lubina asada',
      allergenIds: ['g'],
    });
  });

  it('se puede deshacer', async () => {
    const { uc, updateDish } = setup({ allergensReviewedAt: past });
    await uc.updateDish(actor, 'd1', { allergensReviewed: false });
    expect(updateDish).toHaveBeenCalledWith('d1', cleared);
  });
});

describe('el email a cocina', () => {
  it('distingue «sin alérgenos» de «sin revisar»', async () => {
    const send = jest.fn().mockResolvedValue(undefined);
    const wedding = {
      id: 'w1',
      title: 'Ana y Leo',
      date: null,
      venue: { id: 'v1', name: 'El Olivar' },
    };
    const menu = {
      id: 'm1',
      name: 'Menú',
      kind: 'ADULT',
      sentToKitchenAt: null,
      dishes: [
        dish('Croquetas', { course: 'STARTER' }),
        dish('Lubina', { course: 'MAIN', allergens: [gluten] }),
        dish('Sorbete', { course: 'DESSERT', allergensReviewedAt: new Date() }),
      ],
    };
    const none = () => Promise.resolve([]);
    const uc = new CateringUseCases(
      {
        listMenus: () => Promise.resolve([menu]),
        markSentToKitchen: none,
        listSeatGuests: none,
        listTables: none,
        listResponseNotes: none,
      } as never,
      { findById: () => Promise.resolve(wedding) } as never,
      {
        findById: () => Promise.resolve({ email: 'cocina@test.dev' }),
      } as never,
      { send },
      { record: none } as never,
    );
    await uc.sendToKitchen(
      {
        userId: 'gema',
        planner: { read: false, write: false },
        venues: [{ venueId: 'v1', role: 'MANAGER' }],
        coupleWeddingIds: [],
      },
      'w1',
    );
    const { text } = (send.mock.calls as [{ text: string }][])[0][0];
    expect(text).toContain('Croquetas [alérgenos sin revisar]');
    expect(text).toContain('Lubina [Gluten · alérgenos sin revisar]');
    expect(text).toContain('Sorbete [sin alérgenos]');
  });
});
