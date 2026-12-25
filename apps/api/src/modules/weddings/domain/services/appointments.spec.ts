import { agendaProblem, freeSlots, type AgendaHour } from './appointments';

// Lunes de 10:00 a 13:00, citas de una hora.
const MONDAY: AgendaHour = {
  weekday: 1,
  startMinute: 600,
  endMinute: 780,
  slotMinutes: 60,
};
const now = new Date('2027-01-08T09:00:00Z'); // viernes
const none = { taken: [], days: new Set<string>() };
const iso = (s: { startsAt: Date }[]) => s.map((x) => x.startsAt.toISOString());

describe('huecos de la agenda', () => {
  it('parte cada tramo en citas, en hora de España', () => {
    expect(iso(freeSlots([MONDAY], none, { now, to: '2027-01-11' }))).toEqual([
      '2027-01-11T09:00:00.000Z',
      '2027-01-11T10:00:00.000Z',
      '2027-01-11T11:00:00.000Z',
    ]);
  });

  it('respeta el cambio de hora', () => {
    const summer = freeSlots([MONDAY], none, {
      now,
      from: '2027-03-29',
      to: '2027-03-29',
    });
    expect(iso(summer)[0]).toBe('2027-03-29T08:00:00.000Z');
  });

  it('quita lo ocupado, aunque solo se pise en parte, y los días de boda', () => {
    const taken = [
      {
        startsAt: new Date('2027-01-11T09:30:00Z'),
        endsAt: new Date('2027-01-11T10:30:00Z'),
      },
    ];
    const range = { now, to: '2027-01-18' };
    expect(
      iso(freeSlots([MONDAY], { taken, days: new Set(['2027-01-18']) }, range)),
    ).toEqual(['2027-01-11T11:00:00.000Z']);
  });

  it('no ofrece nada con menos de 24 horas ni a más de 90 días', () => {
    const sunday = new Date('2027-01-10T10:30:00Z');
    const slots = iso(freeSlots([MONDAY], none, { now: sunday }));
    expect(slots[0]).toBe('2027-01-11T11:00:00.000Z');
    expect(slots.at(-1)! < '2027-04-11').toBe(true);
  });
});

describe('horario', () => {
  it('rechaza tramos al revés, demasiado cortos o que se pisan', () => {
    expect(agendaProblem([MONDAY])).toBeNull();
    expect(agendaProblem([{ ...MONDAY, endMinute: 540 }])).toMatch(/cierre/);
    expect(agendaProblem([{ ...MONDAY, endMinute: 630 }])).toMatch(/no cabe/);
    expect(
      agendaProblem([MONDAY, { ...MONDAY, startMinute: 720, endMinute: 840 }]),
    ).toMatch(/pisan/);
    expect(agendaProblem([MONDAY, { ...MONDAY, weekday: 2 }])).toBeNull();
  });
});
