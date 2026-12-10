import { describe, expect, it } from 'vitest';
import type { Exercise } from '../performance/perf.api';
import { editDistance, hasExactName, nameScore, searchExercises } from './search';

const ex = (name: string, description: string | null = null): Exercise => ({
  id: name,
  code: null,
  name,
  isBodyweight: false,
  description,
  steps: [],
  ownerUserId: null,
  customized: false,
  muscles: [],
});

const LIST = [
  ex('Press francés', 'Tumbado, bajas una barra hacia la frente.'),
  ex('Good morning con barra', 'En algunos gimnasios lo llaman «buenos días».'),
  ex('Press de banca', 'Tumbado en un banco plano.'),
];

describe('buscar ejercicios', () => {
  it('no distingue tildes ni mayúsculas', () => {
    expect(searchExercises(LIST, 'press frances').map((e) => e.name)).toEqual(['Press francés']);
    expect(searchExercises(LIST, 'PRESS').map((e) => e.name)).toEqual(['Press francés', 'Press de banca']);
  });

  it('encuentra también por la descripción, detrás de los que coinciden en el nombre', () => {
    expect(searchExercises(LIST, 'buenos dias').map((e) => e.name)).toEqual(['Good morning con barra']);
    expect(searchExercises(LIST, 'banca').map((e) => e.name)).toEqual(['Press de banca']);
    expect(searchExercises(LIST, 'tumbado').map((e) => e.name)).toEqual(['Press francés', 'Press de banca']);
  });

  it('sin búsqueda devuelve todos', () => {
    expect(searchExercises(LIST, '  ')).toHaveLength(3);
  });

  it('perdona letras que faltan, sobran o van cambiadas', () => {
    const list = [ex('Sentadilla'), ex('Press de banca'), ex('Dominadas'), ex('Peso muerto'), ex('Remo con barra')];
    expect(searchExercises(list, 'sentadila')[0].name).toBe('Sentadilla');
    expect(searchExercises(list, 'sentadlla')[0].name).toBe('Sentadilla');
    expect(searchExercises(list, 'pres banca')[0].name).toBe('Press de banca');
    expect(searchExercises(list, 'dominads')[0].name).toBe('Dominadas');
    expect(searchExercises(list, 'pesso muerto')[0].name).toBe('Peso muerto');
    expect(searchExercises(list, 'domiandas')[0].name).toBe('Dominadas');
    expect(searchExercises(list, 'peso muetro')[0].name).toBe('Peso muerto');
  });

  it('con el principio mal escrito también sugiere', () => {
    expect(searchExercises([ex('Sentadilla búlgara')], 'sentadl')[0].name).toBe('Sentadilla búlgara');
    expect(searchExercises([ex('Sentadilla búlgara')], 'sentadlla bul')[0].name).toBe('Sentadilla búlgara');
  });

  it('no sugiere lo que no se parece ni con palabras cortas', () => {
    const list = [ex('Sentadilla'), ex('Remo con barra')];
    expect(searchExercises(list, 'zzzz')).toEqual([]);
    expect(searchExercises(list, 'rem')).toEqual([list[1]]);
    expect(searchExercises(list, 'xyz')).toEqual([]);
  });

  it('lo que está tal cual va antes que lo aproximado', () => {
    const list = [ex('Sentadilla frontal'), ex('Sentadila goblet'), ex('Press militar')];
    expect(searchExercises(list, 'sentadilla').map((e) => e.name)).toEqual(['Sentadilla frontal', 'Sentadila goblet']);
  });

  it('distingue lo exacto de lo aproximado', () => {
    const list = [ex('Sentadilla')];
    expect(hasExactName(list, 'sentadilla')).toBe(true);
    expect(hasExactName(list, 'sentadila')).toBe(false);
  });

  it('distancia de edición', () => {
    expect(editDistance('sentadila', 'sentadilla', 2)).toBe(1);
    expect(editDistance('abc', 'acb', 2)).toBe(1);
    expect(editDistance('abc', 'xyz', 1)).toBeGreaterThan(1);
    expect(nameScore('Sentadilla', 'zzzz')).toBe(0);
  });
});
