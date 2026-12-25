import { describe, expect, it } from 'vitest';
import { slotsByDay } from './appointments';

describe('slotsByDay', () => {
  it('agrupa las horas por día, en hora de España', () => {
    expect(
      slotsByDay([
        '2027-01-09T10:00:00.000Z',
        '2027-01-09T11:30:00.000Z',
        '2027-07-10T22:30:00.000Z',
      ]),
    ).toEqual([
      {
        day: 'Sábado, 9 de enero',
        hours: [
          { at: '2027-01-09T10:00:00.000Z', label: '11:00' },
          { at: '2027-01-09T11:30:00.000Z', label: '12:30' },
        ],
      },
      {
        day: 'Domingo, 11 de julio',
        hours: [{ at: '2027-07-10T22:30:00.000Z', label: '00:30' }],
      },
    ]);
  });
});
