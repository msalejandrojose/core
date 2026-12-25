import {
  mustDisclose,
  replyTarget,
  saysNothing,
  sensitiveReason,
  splitMessage,
  unsafeReply,
  type Message,
} from './rules';

const NOW = new Date('2027-01-10T12:00:00Z');
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3600_000);
const msg = (over: Partial<Message>): Message => ({
  author: 'CONTACT',
  kind: 'DIRECT',
  externalId: 'x',
  body: 'hola',
  status: 'RECEIVED',
  answered: false,
  sentAt: ago(1),
  ...over,
});

describe('lo que no le toca al agente', () => {
  it.each([
    '«persona»',
    'persona',
    '¿Puedo hablar con alguien del equipo?',
    'Quiero poner una reclamación',
    'Me habéis cobrado dos veces',
    'Borrad mis datos, por favor',
    'No puedo entrar en la app',
    'Es sobre nuestro contrato',
  ])('pasa a una persona: %s', (t) =>
    expect(sensitiveReason(t)).not.toBeNull(),
  );

  it.each([
    '¿Es gratis?',
    '¿Cuántas personas pueden venir?',
    '¿La finca ve nuestro presupuesto?',
    'Hola, nos casamos en junio, ¿cómo funciona?',
    '¿Los invitados necesitan un enlace?',
    '¿Cómo hablo con la finca desde la app?',
  ])('lo contesta él: %s', (t) => expect(sensitiveReason(t)).toBeNull());
});

it('un comentario con solo emojis o menciones no espera respuesta', () => {
  expect(saysNothing('😍😍')).toBe(true);
  expect(saysNothing('@ana.lopez @luis')).toBe(true);
  expect(saysNothing('@ana mira esto')).toBe(false);
});

describe('lo que ha escrito el agente', () => {
  const known = 'Es gratis. El plan de prueba son 30 €. La web es unaly.es.';
  it('puede decir lo que se le ha contado', () => {
    expect(unsafeReply('Es gratis: 30€ la prueba, en unaly.es', known)).toBe(
      null,
    );
    expect(unsafeReply('Caben 120 invitados en 12 mesas.', known)).toBeNull();
  });
  it('no puede dar otro precio, descuento ni enlace', () => {
    expect(unsafeReply('Os sale por 1.200 €', known)).toMatch(/precio/);
    expect(unsafeReply('Son 45 euros al mes', known)).toMatch(/precio/);
    expect(unsafeReply('Con un 20 % de descuento', known)).toMatch(/precio/);
    expect(unsafeReply('Mirad unaly-bodas.com/oferta', known)).toMatch(
      /enlace/,
    );
  });
});

describe('decir que es una IA', () => {
  const sent = (over: Partial<Message>) =>
    msg({ author: 'AGENT', status: 'SENT', ...over });
  it('al empezar, tras una semana y después de una persona', () => {
    expect(mustDisclose([msg({})], NOW)).toBe(true);
    expect(mustDisclose([sent({ sentAt: ago(24 * 8) })], NOW)).toBe(true);
    expect(mustDisclose([sent({}), sent({ author: 'PERSON' })], NOW)).toBe(
      true,
    );
  });
  it('no en cada mensaje', () =>
    expect(mustDisclose([sent({}), msg({})], NOW)).toBe(false));
  it('si el primero no salió, sí', () =>
    expect(mustDisclose([sent({ status: 'FAILED' })], NOW)).toBe(true));
});

describe('hasta cuándo se puede contestar', () => {
  it('24 horas desde su último privado', () => {
    expect(replyTarget([msg({ sentAt: ago(23) })], NOW)).toEqual({
      to: 'direct',
      until: ago(-1),
    });
    expect(replyTarget([msg({ sentAt: ago(25) })], NOW)).toBeNull();
  });
  it('a un comentario, un privado en siete días', () => {
    const c = msg({ kind: 'COMMENT', externalId: 'c1', sentAt: ago(48) });
    expect(replyTarget([c], NOW)).toMatchObject({
      to: 'comment',
      commentId: 'c1',
    });
    expect(replyTarget([{ ...c, answered: true }], NOW)).toBeNull();
    expect(replyTarget([{ ...c, sentAt: ago(24 * 8) }], NOW)).toBeNull();
  });
});

describe('partir mensajes largos', () => {
  it('por frases, sin perder nada y sin pasar de 1.000 bytes', () => {
    const text = 'Esto es una frase con eñes y tildes. '.repeat(70).trim();
    const parts = splitMessage(text);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) {
      expect(Buffer.byteLength(p)).toBeLessThanOrEqual(1000);
      expect(p.endsWith('.')).toBe(true);
    }
    expect(parts.join(' ')).toBe(text);
  });
  it('sin partir un emoji', () => {
    const parts = splitMessage('💛'.repeat(400));
    expect(parts.join('')).toBe('💛'.repeat(400));
    expect(parts.every((p) => !p.includes('\uFFFD'))).toBe(true);
    expect(parts.every((p) => Buffer.byteLength(p) % 4 === 0)).toBe(true);
  });
});
