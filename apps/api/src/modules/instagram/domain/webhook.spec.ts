import { parseInstagramWebhook } from './webhook';

const NOW = new Date('2027-01-10T12:00:00Z');
const wrap = (entry: object) => ({
  object: 'instagram',
  entry: [{ id: 'us', time: NOW.getTime() / 1000 - 60, ...entry }],
});
const dm = (message: object, from = 'ana', to = 'us') =>
  wrap({
    messaging: [
      {
        sender: { id: from },
        recipient: { id: to },
        timestamp: NOW.getTime() - 1000,
        message,
      },
    ],
  });

describe('avisos de Instagram', () => {
  it('un privado', () =>
    expect(parseInstagramWebhook(dm({ mid: 'm1', text: 'Hola' }), NOW)).toEqual(
      [
        {
          type: 'message',
          accountId: 'us',
          contactId: 'ana',
          externalId: 'm1',
          text: 'Hola',
          at: new Date(NOW.getTime() - 1000),
        },
      ],
    ));

  it('una foto llega sin texto', () =>
    expect(
      parseInstagramWebhook(dm({ mid: 'm1', attachments: [{}] }), NOW),
    ).toMatchObject([{ type: 'message', text: null }]));

  it('lo que sale de nuestra cuenta es de la conversación del otro', () =>
    expect(
      parseInstagramWebhook(
        dm({ mid: 'm2', text: 'Hola', is_echo: true }, 'us', 'ana'),
        NOW,
      ),
    ).toMatchObject([{ type: 'echo', contactId: 'ana' }]));

  it('un mensaje anulado', () =>
    expect(
      parseInstagramWebhook(dm({ mid: 'm1', is_deleted: true }), NOW),
    ).toEqual([{ type: 'unsent', accountId: 'us', externalId: 'm1' }]));

  it('un comentario, pero no los nuestros', () => {
    const comment = (id: string) => ({
      field: 'comments',
      value: { id: 'c1', text: '¿Precio?', from: { id, username: 'ana' } },
    });
    expect(
      parseInstagramWebhook(wrap({ changes: [comment('ana')] }), NOW),
    ).toMatchObject([
      {
        type: 'comment',
        contactId: 'ana',
        username: 'ana',
        at: new Date(NOW.getTime() - 60_000),
      },
    ]);
    expect(
      parseInstagramWebhook(wrap({ changes: [comment('us')] }), NOW),
    ).toEqual([]);
  });

  it('lo que no entiende lo ignora', () => {
    for (const p of [null, 'x', {}, { object: 'page', entry: [{}] }])
      expect(parseInstagramWebhook(p, NOW)).toEqual([]);
    expect(parseInstagramWebhook(wrap({ messaging: [{}] }), NOW)).toEqual([]);
  });
});
