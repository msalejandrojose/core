import { NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { AgentToolRegistry } from '../../../agents/application/tool-registry';
import type {
  ChannelChatResult,
  ChatWithAgentUseCase,
} from '../../../agents/application/use-cases/chat.use-case';
import { HANDOFF_TEXT, INTRO, NO_TEXT } from '../../domain/rules';
import type { InstagramGraphPort } from '../ports/instagram-graph.port';
import type {
  Account,
  Conversation,
  InstagramRepositoryPort,
  MessageRow,
} from '../ports/instagram-repository.port';
import { InstagramAgentUseCases } from './instagram-agent.use-cases';
import { InstagramSender } from './instagram-sender';

const ACCOUNT: Account = {
  igUserId: 'ig',
  username: 'unaly',
  accessToken: 't',
  tokenExpiresAt: new Date(),
  appSecret: 's',
  lastError: null,
  tokenTriedAt: new Date(),
};

const message = (over: Partial<MessageRow> = {}): MessageRow => ({
  id: 'm',
  author: 'CONTACT',
  kind: 'DIRECT',
  externalId: 'x',
  body: '¿Qué es Unaly?',
  status: 'RECEIVED',
  answered: false,
  sentAt: new Date(),
  ...over,
});

function setup(messages: MessageRow[], chat: Partial<ChannelChatResult> = {}) {
  const c: Conversation = {
    id: 'c1',
    contactId: 'ana',
    username: 'ana',
    name: null,
    status: 'AGENT',
    reason: null,
    unread: 1,
    lastMessageAt: new Date(),
    inbound: 1,
    messages,
  };
  const repo = {
    account: jest.fn().mockResolvedValue(ACCOUNT),
    setError: jest.fn(),
    claim: jest.fn().mockResolvedValue(true),
    release: jest.fn((_id: string, seen: number) =>
      Promise.resolve(seen === c.inbound),
    ),
    find: jest.fn(() => Promise.resolve({ ...c, messages: [...c.messages] })),
    handOff: jest.fn((_id: string, reason: string) => {
      if (c.status !== 'AGENT') return Promise.resolve(false);
      Object.assign(c, { status: 'WAITING', reason });
      return Promise.resolve(true);
    }),
    startSending: jest.fn((_id, author: 'AGENT', body: string, at: Date) => {
      const id = `s${c.messages.length}`;
      c.messages.push(
        message({ id, author, body, status: 'SENDING', sentAt: at }),
      );
      return Promise.resolve(id);
    }),
    finishSending: jest.fn((id: string, r: unknown) => {
      const m = c.messages.find((x) => x.id === id)!;
      m.status = r === 'FAILED' ? 'FAILED' : 'SENT';
      return Promise.resolve();
    }),
    markCommentAnswered: jest.fn(),
    setContactId: jest.fn(),
  };
  const send = jest
    .fn()
    .mockResolvedValue({ externalId: 'e', recipientId: null });
  const channel = jest.fn().mockResolvedValue({
    reply: 'Es una app para bodas.',
    known: '',
    handoff: null,
    silent: false,
    ...chat,
  });
  const isEnabled = jest.fn().mockResolvedValue(true);
  const waiting = jest.fn();
  const graph = { send } as unknown as InstagramGraphPort;
  const port = repo as unknown as InstagramRepositoryPort;
  const agent = new InstagramAgentUseCases(
    port,
    graph,
    { waiting },
    0,
    new InstagramSender(port, graph),
    { channel, isEnabled } as unknown as ChatWithAgentUseCase,
    new AgentToolRegistry(),
    { get: () => undefined } as unknown as ConfigService,
  );
  const sent = () => (send.mock.calls as string[][]).map((x) => x[3]);
  return { agent, c, repo, send, sent, channel, isEnabled, waiting };
}

describe('InstagramAgentUseCases', () => {
  it('contesta una duda y dice que es una IA', async () => {
    const t = setup([message()]);
    await t.agent.answer('c1');
    expect(t.sent()).toHaveLength(1);
    expect(t.sent()[0]).toContain(INTRO);
    expect(t.sent()[0]).toContain('Es una app para bodas.');
    expect(t.c.status).toBe('AGENT');
  });

  it('lo delicado no llega al modelo: avisa, lo pasa y se calla', async () => {
    const t = setup([message({ body: 'Esto es una estafa' })]);
    await t.agent.answer('c1');
    expect(t.channel).not.toHaveBeenCalled();
    expect(t.sent()).toEqual([`${INTRO} ${HANDOFF_TEXT}`]);
    expect(t.waiting).toHaveBeenCalledTimes(1);
    await t.agent.answer('c1');
    expect(t.sent()).toHaveLength(1);
  });

  it.each([
    ['el agente la pasa', { handoff: 'Pide precio', reply: 'x' }],
    ['no ha contestado', { reply: null }],
    ['se inventa un precio', { reply: 'Cuesta 49 €' }],
  ])('pasa a una persona si %s', async (_name, chat) => {
    const t = setup([message()], chat);
    await t.agent.answer('c1');
    expect(t.c.status).toBe('WAITING');
    expect(t.sent()).toEqual([`${INTRO} ${HANDOFF_TEXT}`]);
  });

  it('no escribe si no hace falta respuesta', async () => {
    const t = setup([message()], { silent: true });
    await t.agent.answer('c1');
    expect(t.send).not.toHaveBeenCalled();
    expect(t.c.status).toBe('AGENT');
  });

  it('apagado no escribe nada, tampoco con algo delicado', async () => {
    for (const body of ['Hola', 'Quiero reclamar']) {
      const t = setup([message({ body })]);
      t.channel.mockRejectedValue(new NotFoundException());
      t.isEnabled.mockResolvedValue(false);
      await t.agent.answer('c1');
      expect(t.send).not.toHaveBeenCalled();
      expect(t.c.status).toBe('WAITING');
    }
  });

  it('una foto la mira una persona', async () => {
    const t = setup([message({ body: NO_TEXT })]);
    await t.agent.answer('c1');
    expect(t.channel).not.toHaveBeenCalled();
    expect(t.c.status).toBe('WAITING');
  });

  it('si la coge una persona mientras piensa, no escribe', async () => {
    const t = setup([message()]);
    t.channel.mockImplementation(() => {
      t.c.status = 'HUMAN';
      return Promise.resolve({ reply: 'Hola', known: '' });
    });
    await t.agent.answer('c1');
    expect(t.send).not.toHaveBeenCalled();
  });

  it('si llega otro mensaje mientras piensa, contesta a los dos juntos', async () => {
    const t = setup([message()]);
    t.channel.mockImplementationOnce(() => {
      t.c.inbound++;
      t.c.messages.push(message({ body: '¿Y para fincas?' }));
      return Promise.resolve({ reply: 'Vieja', known: '' });
    });
    await t.agent.answer('c1');
    expect(t.channel).toHaveBeenCalledTimes(2);
    expect(t.channel).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: '¿Qué es Unaly?\n¿Y para fincas?' }),
    );
    expect(t.sent()).toHaveLength(1);
    expect(t.sent()[0]).not.toContain('Vieja');
  });

  it('si el envío falla, lo pasa sin insistir', async () => {
    const t = setup([message()]);
    t.send.mockRejectedValue(new Error('no'));
    await t.agent.answer('c1');
    expect(t.send).toHaveBeenCalledTimes(1);
    expect(t.c.status).toBe('WAITING');
    expect(t.c.messages[1].status).toBe('FAILED');
  });

  it('si el servidor se paró al enviar, no lo repite', async () => {
    const t = setup([
      message(),
      message({ author: 'AGENT', status: 'SENDING' }),
    ]);
    await t.agent.answer('c1');
    expect(t.send).not.toHaveBeenCalled();
    expect(t.c.status).toBe('WAITING');
  });

  it('a un comentario delicado no le gasta el único privado', async () => {
    const t = setup([message({ kind: 'COMMENT', body: 'Qué estafa' })]);
    await t.agent.answer('c1');
    expect(t.send).not.toHaveBeenCalled();
    expect(t.c.status).toBe('WAITING');
  });

  it('a un comentario le contesta por privado', async () => {
    const t = setup([message({ kind: 'COMMENT', externalId: 'com1' })]);
    await t.agent.answer('c1');
    expect(t.send).toHaveBeenCalledWith(
      't',
      'ig',
      { comment_id: 'com1' },
      expect.any(String),
    );
    expect(t.repo.markCommentAnswered).toHaveBeenCalledWith('com1');
  });
});
