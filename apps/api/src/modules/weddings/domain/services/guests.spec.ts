import {
  detailsTemplate,
  fillMessage,
  greetingNames,
  invitationTemplate,
  messageAroundLink,
} from './guests';

const base = {
  coupleNames: 'Lucía y Marcos',
  date: new Date('2027-06-12T00:00:00Z'),
  venueName: 'Finca El Olivar',
  deadline: new Date('2027-04-24T00:00:00Z'),
  alone: false,
  isReminder: false,
};
const URL = 'https://x.test/rsvp?t=1';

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

describe('invitationTemplate', () => {
  it('habla de tú a una persona sola', () => {
    const text = invitationTemplate({ ...base, alone: true });
    expect(text).toContain(
      'Será el sábado 12 de junio de 2027 en Finca El Olivar',
    );
    expect(text).toContain('que estuvieras con nosotros');
    expect(text).toContain('hasta el 24 de abril:\n{enlace}');
  });

  it('habla de vosotros a un grupo, también al recordar', () => {
    const text = invitationTemplate({ ...base, isReminder: true });
    expect(text).toMatch(/^¡Hola, {nombres}! ¿Cómo estáis\?/);
    expect(text).toContain('si podréis venir a nuestra boda');
    expect(text).toMatch(/Lucía y Marcos$/);
  });

  it('sin fecha ni finca no deja huecos', () => {
    const text = invitationTemplate({
      ...base,
      date: null,
      venueName: null,
      deadline: null,
    });
    expect(text).toContain('¡Nos casamos! Nos encantaría');
    expect(text).toContain('en este enlace:');
  });
});

describe('fillMessage', () => {
  const template = invitationTemplate(base);

  it('pone los nombres y el enlace', () => {
    const text = fillMessage(template, ['Ana', 'Leo'], URL);
    expect(text).toMatch(/^¡Hola, Ana y Leo!/);
    expect(text).toContain(`\n${URL}\n`);
    expect(text).not.toMatch(/[{}]/);
  });

  it('saluda sin nombre si el grupo está vacío', () => {
    expect(fillMessage(template, [], URL)).toMatch(/^¡Hola!/);
  });

  it('si se ha borrado el enlace, lo pone al final', () => {
    expect(fillMessage('¿Venís?', ['Ana'], URL)).toBe(`¿Venís?\n\n${URL}`);
    expect(fillMessage(`Aquí: ${URL}`, ['Ana'], URL)).toBe(`Aquí: ${URL}`);
  });
});

describe('messageAroundLink', () => {
  it('parte el mensaje por donde va el botón', () => {
    expect(messageAroundLink(`Hola\n${URL}\n\nUn abrazo`, URL)).toEqual({
      before: 'Hola',
      after: 'Un abrazo',
    });
    expect(messageAroundLink(`Aquí: ${URL}.`, URL)).toEqual({
      before: 'Aquí:',
      after: '',
    });
  });
});

describe('detailsTemplate', () => {
  it('habla de tú a una persona sola', () => {
    expect(detailsTemplate({ alone: true, coupleNames: 'A y B' })).toContain(
      '¡Qué ganas de verte! Aquí tienes',
    );
  });
});
