import { detailsText, greetingNames, invitationText } from './guests';

const base = {
  coupleNames: 'Lucía y Marcos',
  date: new Date('2027-06-12T00:00:00Z'),
  venueName: 'Finca El Olivar',
  deadline: new Date('2027-04-24T00:00:00Z'),
  url: 'https://x.test/rsvp?t=1',
  isReminder: false,
};

describe('greetingNames', () => {
  it('une los nombres y resume los grupos grandes', () => {
    expect(greetingNames(['Ana'])).toBe('Ana');
    expect(greetingNames(['Ana', 'Leo'])).toBe('Ana y Leo');
    expect(greetingNames(['A', 'B', 'C', 'D'])).toBe('A, B, C y D');
    expect(greetingNames(['Ana', 'Leo', 'Marta', 'Iván', 'Pau'])).toBe(
      'Ana, Leo, Marta y 2 más',
    );
  });
});

describe('invitationText', () => {
  it('habla de tú a una persona sola', () => {
    const text = invitationText({ ...base, guestNames: ['Rubén'] });
    expect(text).toContain('¡Hola, Rubén!');
    expect(text).toContain('que nos acompañaras');
    expect(text).toContain('Confirma hasta el 24 de abril aquí: https://');
  });

  it('habla de vosotros a un grupo, también al recordar', () => {
    const text = invitationText({
      ...base,
      guestNames: ['Ana', 'Leo'],
      isReminder: true,
    });
    expect(text).toContain('¡Hola, Ana y Leo! Os recordamos');
    expect(text).toContain('Podéis confirmar hasta el 24 de abril aquí');
  });

  it('saluda sin nombre si el grupo está vacío', () => {
    expect(invitationText({ ...base, guestNames: [] })).toMatch(/^¡Hola! /);
  });
});

describe('detailsText', () => {
  it('saluda por los nombres y habla de tú a una persona sola', () => {
    const base = { coupleNames: 'Ana y Leo', url: 'https://x.test/r' };
    expect(detailsText({ ...base, guestNames: ['Rubén'] })).toBe(
      '¡Hola, Rubén! Ya puedes ver todos los detalles de la boda de Ana y Leo aquí: https://x.test/r',
    );
    expect(detailsText({ ...base, guestNames: ['Rubén', 'Eva'] })).toContain(
      '¡Hola, Rubén y Eva! Ya podéis ver',
    );
  });
});
