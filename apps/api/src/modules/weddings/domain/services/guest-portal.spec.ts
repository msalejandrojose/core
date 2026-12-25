import {
  calendarEvent,
  googleCalendarUrl,
  icsFile,
  mapsUrl,
  weddingOver,
} from './guest-portal';

const date = new Date('2027-06-12T00:00:00Z');
const at = (iso: string) => new Date(iso);
const base = { title: 'Boda de Lucía y Pablo', location: 'Finca, Toledo' };

describe('portal del invitado', () => {
  it('los detalles siguen durante la tornaboda y se retiran después', () => {
    expect(weddingOver(date, at('2027-06-13T20:00:00Z'))).toBe(false);
    expect(weddingOver(date, at('2027-06-14T00:00:00Z'))).toBe(true);
    expect(weddingOver(null)).toBe(false);
  });

  it('el mapa usa las coordenadas si las hay y, si no, la dirección', () => {
    expect(mapsUrl({ name: 'X', latitude: 39.8, longitude: -4 })).toContain(
      'query=39.8%2C-4',
    );
    expect(mapsUrl({ name: 'El Olivar', city: 'Toledo' })).toContain(
      'query=El%20Olivar%2C%20Toledo',
    );
    expect(mapsUrl({})).toBeNull();
  });

  it('sin horas, la cita es del día entero; sin fecha, no hay', () => {
    expect(calendarEvent({ ...base, date: null, moments: [] })).toBeNull();
    const e = calendarEvent({ ...base, date, moments: [] })!;
    expect(e.allDay).toBe(true);
    expect(googleCalendarUrl(e)).toContain('dates=20270612%2F20270613');
  });

  it('con horas, va del primer al último momento de ese día', () => {
    const e = calendarEvent({
      ...base,
      date,
      moments: [
        { title: 'Cena', startsAt: at('2027-06-12T19:00:00Z'), endsAt: null },
        {
          title: 'Ceremonia',
          startsAt: at('2027-06-12T16:00:00Z'),
          endsAt: at('2027-06-12T17:00:00Z'),
        },
        {
          title: 'Baile',
          startsAt: at('2027-06-12T22:00:00Z'),
          endsAt: at('2027-06-13T04:00:00Z'),
        },
        // Preboda y tornaboda: van aparte.
        {
          title: 'Preboda',
          startsAt: at('2027-06-11T18:00:00Z'),
          endsAt: null,
        },
        {
          title: 'Tornaboda',
          startsAt: at('2027-06-13T11:00:00Z'),
          endsAt: null,
        },
      ],
    })!;
    expect([e.start, e.end].map((d) => d.toISOString())).toEqual([
      '2027-06-12T16:00:00.000Z',
      '2027-06-13T04:00:00.000Z',
    ]);
    // En hora de España.
    expect(e.program).toEqual(['18:00 Ceremonia', '21:00 Cena', '00:00 Baile']);
    expect(icsFile(e, { uid: 'u', url: 'x' })).toContain(
      'DESCRIPTION:18:00 Ceremonia\\n21:00 Cena',
    );
  });

  it('el archivo escapa el texto y parte las líneas largas', () => {
    const e = calendarEvent({
      title: 'Boda; de Ñoño, y\nAna',
      location: 'Ñ'.repeat(120),
      date,
      moments: [],
    })!;
    const ics = icsFile(e, { uid: 'u', url: 'https://x.test/rsvp?t=1' });
    expect(ics).toContain('SUMMARY:Boda\\; de Ñoño\\, y\\nAna\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270612\r\n');
    for (const l of ics.split('\r\n'))
      expect(Buffer.byteLength(l)).toBeLessThanOrEqual(75);
    expect(ics.replace(/\r\n /g, '')).toContain('Ñ'.repeat(120));
  });
});
