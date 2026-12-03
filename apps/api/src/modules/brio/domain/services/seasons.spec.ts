import { TYPICAL_FOODS } from '../../../../seeds/brio-foods.data';
import { easterSunday, SEASONS, seasonFor, seasonSection } from './seasons';

const MEALS = ['BREAKFAST', 'SNACK', 'LUNCH', 'DINNER'] as const;

describe('temporadas de la comida', () => {
  it('calcula el Domingo de Resurrección', () => {
    expect(easterSunday(2019)).toBe('2019-04-21');
    expect(easterSunday(2024)).toBe('2024-03-31');
    expect(easterSunday(2025)).toBe('2025-04-20');
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
    expect(easterSunday(2038)).toBe('2038-04-25');
  });

  it('Navidad cruza de año: del 1 de diciembre a Reyes', () => {
    expect(seasonFor('2026-11-30')?.code).toBe('otono');
    expect(seasonFor('2026-12-01')).toMatchObject({
      code: 'navidad',
      startsOn: '2026-12-01',
      endsOn: '2027-01-06',
    });
    expect(seasonFor('2027-01-06')).toMatchObject({
      code: 'navidad',
      startsOn: '2026-12-01',
    });
    expect(seasonFor('2027-01-07')?.code).toBe('invierno');
  });

  it('Semana Santa y Carnaval se mueven con la Pascua', () => {
    // 2026: Pascua el 5 de abril → Viernes de Dolores 27/3, Lunes de Pascua 6/4.
    expect(seasonFor('2026-03-26')?.code).toBe('primavera');
    expect(seasonFor('2026-03-27')?.code).toBe('semana-santa');
    expect(seasonFor('2026-04-06')?.code).toBe('semana-santa');
    expect(seasonFor('2026-04-07')?.code).toBe('primavera');
    // Jueves Lardero 12/2 → Miércoles de Ceniza 18/2 (San Valentín gana el 13 y el 14).
    expect(seasonFor('2026-02-12')?.code).toBe('carnaval');
    expect(seasonFor('2026-02-14')?.code).toBe('san-valentin');
    expect(seasonFor('2026-02-18')?.code).toBe('carnaval');
    expect(seasonFor('2026-02-19')?.code).toBe('invierno');
    // 2027: Pascua el 28/3 → Semana Santa del 19/3 al 29/3.
    expect(seasonFor('2027-03-19')?.code).toBe('semana-santa');
  });

  it('las fiestas ganan a la estación en la que caen', () => {
    expect(seasonFor('2026-06-23')?.code).toBe('san-juan');
    expect(seasonFor('2026-07-15')?.code).toBe('verano');
    expect(seasonFor('2026-10-31')?.code).toBe('halloween');
    expect(seasonFor('2026-11-01')?.code).toBe('halloween');
    expect(seasonFor('2026-11-03')?.code).toBe('otono');
  });

  it('todos los días del año tienen temporada', () => {
    for (const year of [2026, 2027, 2028]) {
      const d = new Date(Date.UTC(year, 0, 1));
      while (d.getUTCFullYear() === year) {
        const day = d.toISOString().slice(0, 10);
        expect(seasonFor(day) ? day : `sin temporada: ${day}`).toBe(day);
        d.setUTCDate(d.getUTCDate() + 1);
      }
    }
  });

  it('cada plato de temporada existe en el catálogo que se siembra', () => {
    const known = new Set([
      ...TYPICAL_FOODS.map((f) => f.name),
      // Del catálogo básico de seed-brio.ts.
      'Yogur natural',
    ]);
    for (const s of SEASONS)
      for (const meal of MEALS)
        for (const n of s.meals[meal])
          expect(known.has(n) ? n : `falta (${s.code}): ${n}`).toBe(n);
  });

  it('cada temporada sugiere al menos cuatro platos en cada momento del día', () => {
    for (const s of SEASONS)
      for (const meal of MEALS) {
        const section = seasonSection(s, meal);
        expect(section.group).toBe('season');
        expect(section.foods.length).toBeGreaterThanOrEqual(4);
      }
  });
});
