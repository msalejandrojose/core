import { describe, expect, it } from 'vitest';
import { roleOf, viewShare, viewsToShow, weightsOf, zoneWeight } from './muscles-view';

describe('músculos en la silueta', () => {
  const weights = weightsOf([
    { muscle: 'CHEST', weight: 1 },
    { muscle: 'TRICEPS', weight: 0.5 },
    { muscle: 'FRONT_DELT', weight: 0.25 },
  ]);

  it('el papel de cada músculo sale de su peso', () => {
    expect(roleOf(1)).toBe('primary');
    expect(roleOf(0.5)).toBe('secondary');
    expect(roleOf(0.25)).toBe('minor');
  });

  it('una zona vale lo que su músculo más trabajado; sin ninguno, cero', () => {
    expect(zoneWeight(['FRONT_DELT', 'SIDE_DELT'], weights)).toBe(0.25);
    expect(zoneWeight(['CHEST'], weights)).toBe(1);
    expect(zoneWeight(['CALVES'], weights)).toBe(0);
    expect(zoneWeight([], weights)).toBe(0);
  });

  it('cuánto trabajo se ve en una vista', () => {
    const front = { parts: [{ slug: 'chest', muscles: ['CHEST'], d: [] }, { slug: 'abs', muscles: ['ABS'], d: [] }] };
    expect(viewShare(front, weights)).toBe(1);
  });

  it('enseña solo la vista donde se ve casi todo, o las dos si el trabajo se reparte', () => {
    expect(viewsToShow(10, 1)).toEqual(['front']);
    expect(viewsToShow(0.5, 6)).toEqual(['back']);
    expect(viewsToShow(5, 4)).toEqual(['front', 'back']);
    expect(viewsToShow(0, 0)).toEqual(['front', 'back']);
  });
});
