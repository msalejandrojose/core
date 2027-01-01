/* eslint-disable @typescript-eslint/require-await -- dobles de prueba */
import type { AiAgent } from '../../domain/agents';
import type { AgentsRepositoryPort } from '../ports/agents-repository.port';
import type { LlmClientPort, LlmRequest } from '../ports/llm-client.port';
import { AgentToolRegistry } from '../tool-registry';
import { AgentsAdminUseCases, type AgentInput } from './agents-admin.use-cases';
import { ChatWithAgentUseCase } from './chat.use-case';

const agent = (over: Partial<AiAgent>): AiAgent => ({
  id: 'a1',
  code: 'a',
  name: 'A',
  description: null,
  instructions: 'i',
  model: {
    id: 'm1',
    provider: 'OPENAI',
    modelId: 'gpt',
    label: 'GPT',
    inputPricePerM: 0,
    cachedInputPricePerM: 0,
    outputPricePerM: 0,
    efforts: ['low'],
    enabled: true,
    sortOrder: 0,
  },
  reasoningEffort: 'low',
  maxOutputTokens: 100,
  tools: ['prices', 'hours'],
  audience: 'COUPLE',
  placements: ['budget'],
  skills: [],
  enabled: true,
  ...over,
});

function setup(
  current: AiAgent,
  opts: { messages?: number; today?: number } = {},
) {
  const registry = new AgentToolRegistry();
  registry.registerAudience({
    code: 'COUPLE',
    label: 'Novios',
    placements: [{ code: 'budget', label: 'Presupuesto' }],
    includes: async (u) => u === 'novia',
  });
  registry.registerAudience({
    code: 'PUBLIC',
    label: 'Web',
    placements: [{ code: 'home', label: 'Portada' }],
    open: true,
    includes: async () => false,
  });
  const run = jest.fn(async () => ({}));
  const base = { description: '', parameters: {}, run };
  registry.register({
    ...base,
    code: 'prices',
    label: 'Precios',
    audiences: { COUPLE: { confirms: null } },
  });
  registry.register({
    ...base,
    code: 'hours',
    label: 'Huecos',
    audiences: { COUPLE: { confirms: null }, PUBLIC: { confirms: null } },
  });
  const requests: LlmRequest[] = [];
  const conversation = {
    id: 'c1',
    agentId: 'a1',
    title: '',
    updatedAt: new Date(),
  };
  const repo = {
    findAgentByCode: async () => current,
    findAgent: async () => current,
    listAgents: async () => [current],
    findModel: async () => current.model,
    listSkills: async () => [],
    updateAgent: jest.fn(async () => current),
    userFirstName: async () => null,
    createConversation: jest.fn(async () => conversation),
    createVisitorConversation: jest.fn(async () => conversation),
    findVisitorConversation: jest.fn(async () => conversation),
    countUserMessages: async () => opts.messages ?? 0,
    countRequests: async () => opts.today ?? 0,
    listMessages: async () => [],
    addMessage: jest.fn(async () => ({})),
    touchConversation: async () => {},
    logRequest: async () => {},
  };
  const llm: LlmClientPort = {
    ready: () => true,
    respond: async (r) => {
      requests.push(r);
      return {
        id: 'r',
        text: 'ok',
        functionCalls: [],
        output: [],
        usage: {
          inputTokens: 0,
          cachedInputTokens: 0,
          outputTokens: 0,
          reasoningTokens: 0,
        },
      };
    },
  };
  const port = repo as unknown as AgentsRepositoryPort;
  return {
    repo,
    requests,
    chat: new ChatWithAgentUseCase(port, llm, registry),
    admin: new AgentsAdminUseCases(port, registry),
  };
}

const input = (over: Partial<AgentInput>): AgentInput => ({
  code: 'a',
  name: 'A',
  description: null,
  instructions: 'i',
  modelId: 'm1',
  reasoningEffort: 'low',
  maxOutputTokens: 100,
  tools: [],
  skillIds: [],
  enabled: true,
  ...over,
});

describe('quién puede usar cada agente', () => {
  it('nadie habla con el agente de otro tipo de persona', async () => {
    const { chat } = setup(agent({}));
    const say = (userId: string) =>
      chat.execute({ agentCode: 'a', userId, message: 'hola' });
    await expect(say('otra')).rejects.toThrow('AGENT_NOT_FOUND');
    await expect(say('novia')).resolves.toBeDefined();
  });

  it('sin cuenta solo se habla con los de la web', async () => {
    const { chat } = setup(agent({}));
    await expect(
      chat.visitor({ agentCode: 'a', message: 'hola' }),
    ).rejects.toThrow('AGENT_NOT_FOUND');
    expect(await chat.available('COUPLE', 'budget', null)).toEqual([]);
    expect(await chat.available('COUPLE', 'budget', 'novia')).toHaveLength(1);
  });

  it('una herramienta que no es de su público no llega al modelo aunque esté marcada', async () => {
    const { chat, requests } = setup(agent({ audience: 'PUBLIC' }));
    await chat.visitor({ agentCode: 'a', message: 'hola' });
    expect(requests[0].tools.map((t) => t.name)).toEqual(['hours']);
  });

  it('la web tiene tope por conversación y por día, y no guarda la clave', async () => {
    const open = agent({ audience: 'PUBLIC' });
    const full = setup(open, { messages: 30 });
    await expect(
      full.chat.visitor({ agentCode: 'a', message: 'x', token: 'k' }),
    ).rejects.toThrow('AI_CONVERSATION_FULL');
    const busy = setup(open, { today: 500 });
    await expect(
      busy.chat.visitor({ agentCode: 'a', message: 'x' }),
    ).rejects.toThrow('AI_BUSY');
    const ok = setup(open);
    const { token } = await ok.chat.visitor({ agentCode: 'a', message: 'x' });
    expect(token).toHaveLength(64);
    expect(
      JSON.stringify(ok.repo.createVisitorConversation.mock.calls),
    ).not.toContain(token);
  });
});

describe('guardar y probar un agente', () => {
  it('no deja dar a un público lo que no puede ver ni una pantalla ajena', async () => {
    const { admin } = setup(agent({}));
    const save = (over: Partial<AgentInput>) =>
      admin.updateAgent('a1', input(over));
    await expect(
      save({ audience: 'PUBLIC', placements: ['home'], tools: ['prices'] }),
    ).rejects.toThrow('Precios');
    await expect(
      save({ audience: 'PUBLIC', placements: ['budget'] }),
    ).rejects.toThrow('pantalla');
    await expect(save({ audience: 'OTRO' })).rejects.toThrow('persona');
  });

  it('sin público ni pantallas, conserva los que tenía', async () => {
    const { admin, repo } = setup(agent({}));
    await admin.updateAgent('a1', input({ tools: ['prices'] }));
    expect(repo.updateAgent).toHaveBeenCalledWith(
      'a1',
      expect.objectContaining({ audience: 'COUPLE', placements: ['budget'] }),
    );
  });

  it('probar no guarda la conversación', async () => {
    const { admin, chat, repo } = setup(agent({}));
    const out = await chat.test({
      agent: await admin.prepareTest('a1', input({ tools: ['prices'] })),
      agentId: 'a1',
      userId: 'admin',
      sampleId: null,
      history: [],
      message: 'hola',
    });
    expect(out.reply).toBe('ok');
    expect(repo.createConversation).not.toHaveBeenCalled();
    expect(repo.addMessage).not.toHaveBeenCalled();
  });
});
