import { describe, expect, it } from 'vitest';
import {
  chosenGroups,
  countPeople,
  gaps,
  noChoices,
  type GuestSheet,
} from './guest-sheet';

const group = (name: string, n = 1, more = {}) => ({
  name,
  allowedPlusOnes: 0,
  contactPhone: '600111222',
  guests: Array.from({ length: n }, (_, i) => ({ firstName: `${name}${i}` })),
  ...more,
});
const sheet = {
  groups: [
    { ...group('Gil', 3), split: null },
    { ...group('Trabajo', 10), split: [group('P', 4), group('Q', 6)] },
    { ...group('Pueblo', 41), split: [group('R', 41)] },
  ],
  existing: [group('Ana')],
  missing: [],
  warnings: [],
  ignored: [],
} as unknown as GuestSheet;

describe('chosenGroups', () => {
  it('separa los grupos grandes y deja fuera a los que ya están', () => {
    const out = chosenGroups(sheet, noChoices);
    expect(out.map((g) => g.name)).toEqual(['Gil', 'P', 'Q', 'R']);
    // La API rechaza lo que no conoce.
    expect(out.some((g) => 'split' in g)).toBe(false);
    expect(countPeople(out)).toBe(54);
  });

  it('respeta lo elegido, salvo que no quepa en una invitación', () => {
    const out = chosenGroups(sheet, {
      side: 'PARTNER_A',
      removed: new Set([0]),
      whole: new Set([1, 2]),
      again: new Set([0]),
    });
    expect(out.map((g) => g.name)).toEqual(['Trabajo', 'R', 'Ana']);
    expect(out.every((g) => g.side === 'PARTNER_A')).toBe(true);
  });

  it('dice lo que falta', () => {
    expect(gaps([group('Gil')] as never)).toEqual([]);
    expect(
      gaps([
        group('Gil', 1, { contactPhone: null, allowedPlusOnes: 2 }),
      ] as never),
    ).toEqual(['1 invitación sin móvil ni email', '2 acompañantes sin nombre']);
  });
});
