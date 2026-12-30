import { chairs, seatPositions } from './floor-plan';

describe('plano', () => {
  it('pone una silla por plaza en todas las formas', () => {
    for (const shape of ['ROUND', 'SQUARE', 'RECTANGULAR', 'IMPERIAL'] as const)
      for (const seats of [1, 7, 10])
        expect(seatPositions({ shape, seats })).toHaveLength(seats);
  });

  it('respeta los asientos y coloca al resto en los huecos', () => {
    const g = (id: string, seatNumber: number | null) => ({ id, seatNumber });
    expect(
      chairs(3, [g('a', null), g('b', 1), g('c', 9)]).map((x) => x?.id),
    ).toEqual(['b', 'a', 'c']);
  });
});
