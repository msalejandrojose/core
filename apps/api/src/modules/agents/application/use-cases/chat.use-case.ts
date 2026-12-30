import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  HttpException,
  HttpStatus,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  buildInstructions,
  conversationTitle,
  costUsd,
  effortFor,
  sumUsage,
  type AiAgent,
  type TokenUsage,
} from '../../domain/agents';
import {
  AGENTS_REPOSITORY,
  type AgentData,
  type AgentsRepositoryPort,
  type ConversationRow,
  type MessageRow,
} from '../ports/agents-repository.port';
import {
  LLM_CLIENT,
  type LlmClientPort,
  type LlmInputItem,
  type LlmResponse,
} from '../ports/llm-client.port';
import {
  AgentToolRegistry,
  toolAllowed,
  type ActionPreview,
  type AgentTool,
  type AgentToolContext,
  type ChannelOutcome,
} from '../tool-registry';

/** Rondas máximas de herramientas por mensaje, para no quedarse en bucle. */
const MAX_ROUNDS = 6;
/** Mensajes anteriores que se mandan como contexto. */
const HISTORY = 20;
/** Mensajes que puede mandar alguien sin cuenta en una conversación. */
const VISITOR_MESSAGES = 30;
/** Llamadas al proveedor en 24 h desde la web, entre todas las visitas. */
const PUBLIC_DAILY_LIMIT = 500;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ExtractInput {
  agentCode: string;
  userId: string | null;
  message: string;
  file: { name: string; mimeType: string; data: Buffer };
  /** JSON Schema estricto de la respuesta. */
  schema: Record<string, unknown>;
}

export interface ChatInput {
  agentCode: string;
  userId: string;
  conversationId?: string;
  message: string;
  /** Fotos como data URL. Se mandan al modelo, pero no se guardan. */
  images?: string[];
  timeZone?: string;
}

export interface VisitorChatInput {
  agentCode: string;
  /** Clave de la conversación; sin ella se empieza una nueva. */
  token?: string;
  message: string;
}

export interface TestChatInput {
  /** El agente tal como está en pantalla, aunque no se haya guardado. */
  agent: AgentData;
  agentId: string | null;
  /** Quien prueba. */
  userId: string;
  sampleId: string | null;
  history: { role: 'USER' | 'ASSISTANT'; content: string }[];
  message: string;
}

export interface ChannelChatInput {
  agentCode: string;
  /** Público de ese canal: el agente tiene que ser suyo. */
  audience: string;
  /** Herramientas que tiene siempre, aunque se las quiten en el panel. */
  tools: string[];
  /** Respuestas al día, entre todas las conversaciones. */
  dailyLimit: number;
  history: { role: 'USER' | 'ASSISTANT'; content: string }[];
  message: string;
}

export interface ChannelChatResult extends ChannelOutcome {
  /** `null` si no ha llegado a contestar. */
  reply: string | null;
  /** Todo lo que se le ha contado, para comprobar que no se inventa nada. */
  known: string;
}

export interface TestChatResult {
  reply: string;
  toolsUsed: string[];
  previews: ActionPreview[];
  costUsd: number;
}

interface RunInput {
  agent: AiAgent;
  ctx: AgentToolContext;
  userName: string | null;
  history: Pick<MessageRow, 'role' | 'content' | 'imageCount'>[];
  message: string;
  images: string[];
}

interface RunResult {
  reply: string;
  /** `false` si se quedó sin contestar y `reply` es una disculpa. */
  answered: boolean;
  toolsUsed: string[];
  usage: TokenUsage;
  costUsd: number;
}

export interface ChatResult {
  conversationId: string;
  message: MessageRow;
  usage: TokenUsage;
  costUsd: number;
}

/**
 * Un mensaje de la persona a un agente: monta las instrucciones (agente +
 * skills + contexto), manda el historial, ejecuta las herramientas que pida el
 * modelo (solo las permitidas al agente) y guarda la respuesta. Cada llamada
 * al proveedor queda registrada con sus tokens y su coste.
 */
@Injectable()
export class ChatWithAgentUseCase {
  private readonly logger = new Logger(ChatWithAgentUseCase.name);

  constructor(
    @Inject(AGENTS_REPOSITORY)
    private readonly repo: AgentsRepositoryPort,
    @Inject(LLM_CLIENT)
    private readonly llm: LlmClientPort,
    private readonly registry: AgentToolRegistry,
  ) {}

  async execute(input: ChatInput): Promise<ChatResult> {
    const agent = await this.usableBy(input.agentCode, input.userId);
    const conversation = input.conversationId
      ? await this.repo.findConversation(input.conversationId, input.userId)
      : await this.repo.createConversation(
          agent.id,
          input.userId,
          conversationTitle(input.message),
        );
    return this.reply(agent, conversation, {
      userId: input.userId,
      userName: await this.repo.userFirstName(input.userId),
      message: input.message,
      images: input.images ?? [],
      timeZone: input.timeZone,
    });
  }

  /** El agente, si está encendido y esta persona es de quienes lo usan. */
  async usableBy(code: string, userId: string): Promise<AiAgent> {
    const agent = await this.enabledAgent(code);
    if (
      agent.audience !== null &&
      !(await this.registry.audience(agent.audience)?.includes(userId))
    )
      throw new NotFoundException('AGENT_NOT_FOUND');
    return agent;
  }

  /** Agentes encendidos de una pantalla que esta persona puede usar. */
  async available(
    audience: string,
    placement: string,
    userId: string | null,
  ): Promise<AiAgent[]> {
    const who = this.registry.audience(audience);
    if (!who) return [];
    if (userId === null ? !who.open : !(await who.includes(userId))) return [];
    return (await this.repo.listAgents()).filter(
      (a) =>
        a.enabled &&
        a.model.enabled &&
        a.audience === audience &&
        a.placements.includes(placement),
    );
  }

  /** Un mensaje desde la web pública, sin cuenta y con topes de uso. */
  async visitor(
    input: VisitorChatInput,
  ): Promise<ChatResult & { token: string }> {
    const agent = await this.enabledAgent(input.agentCode);
    if (!agent.audience || !this.registry.audience(agent.audience)?.open)
      throw new NotFoundException('AGENT_NOT_FOUND');
    const limit =
      Number(process.env.AI_PUBLIC_DAILY_LIMIT) || PUBLIC_DAILY_LIMIT;
    const today = await this.repo.countRequests(
      agent.id,
      new Date(Date.now() - DAY_MS),
    );
    if (today >= limit) {
      this.logger.warn(`Tope diario de ${agent.code} alcanzado (${limit}).`);
      throw new HttpException('AI_BUSY', HttpStatus.TOO_MANY_REQUESTS);
    }

    const token = input.token ?? randomBytes(32).toString('hex');
    const conversation = input.token
      ? await this.repo.findVisitorConversation(visitorKey(token))
      : await this.repo.createVisitorConversation(
          agent.id,
          visitorKey(token),
          conversationTitle(input.message),
        );
    if (
      conversation &&
      (await this.repo.countUserMessages(conversation.id)) >= VISITOR_MESSAGES
    )
      throw new HttpException(
        'AI_CONVERSATION_FULL',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    const out = await this.reply(agent, conversation, {
      userId: null,
      userName: null,
      message: input.message,
      images: [],
    });
    return { ...out, token };
  }

  /** La conversación de una clave de la web, para lo que se propuso en ella. */
  async visitorConversationId(token: string): Promise<string | null> {
    const row = await this.repo.findVisitorConversation(visitorKey(token));
    return row?.id ?? null;
  }

  /**
   * Prueba desde el panel con lo que hay en pantalla. No guarda la
   * conversación ni nada de lo que se proponga; solo queda el consumo.
   */
  async test(input: TestChatInput): Promise<TestChatResult> {
    const { modelId, skillIds, ...data } = input.agent;
    const model = await this.repo.findModel(modelId);
    if (!model) throw new BadRequestException('AI_MODEL_NOT_FOUND');
    const skills = await this.repo.listSkills();
    const previews: ActionPreview[] = [];
    const out = await this.run({
      agent: {
        ...data,
        id: input.agentId ?? '',
        model,
        skills: skills.filter((s) => skillIds.includes(s.id)),
      },
      ctx: {
        userId: input.userId,
        timeZone: 'Europe/Madrid',
        agentCode: data.code,
        audience: data.audience,
        test: { sampleId: input.sampleId, previews },
      },
      userName: null,
      history: input.history
        .slice(-HISTORY)
        .map((m) => ({ ...m, imageCount: 0 })),
      message: input.message,
      images: [],
    });
    return {
      reply: out.reply,
      toolsUsed: out.toolsUsed,
      previews,
      costUsd: out.costUsd,
    };
  }

  /**
   * Alguien escribe desde otro canal, que guarda él la conversación. Decide
   * quien llama si la respuesta se envía.
   */
  async channel(input: ChannelChatInput): Promise<ChannelChatResult> {
    const agent = await this.enabledAgent(input.agentCode);
    if (agent.audience !== input.audience)
      throw new NotFoundException('AGENT_NOT_FOUND');
    const today = await this.repo.countRequests(
      agent.id,
      new Date(Date.now() - DAY_MS),
    );
    if (today >= input.dailyLimit) {
      this.logger.warn(
        `Tope diario de ${agent.code} alcanzado (${input.dailyLimit}).`,
      );
      throw new HttpException('AI_BUSY', HttpStatus.TOO_MANY_REQUESTS);
    }
    const outcome: ChannelOutcome = { handoff: null, silent: false };
    const out = await this.run({
      agent: {
        ...agent,
        tools: [...new Set([...agent.tools, ...input.tools])],
      },
      ctx: {
        userId: null,
        timeZone: 'Europe/Madrid',
        agentCode: agent.code,
        audience: agent.audience,
        channel: outcome,
      },
      userName: null,
      history: input.history
        .slice(-HISTORY)
        .map((m) => ({ ...m, imageCount: 0 })),
      message: input.message,
      images: [],
    });
    return {
      ...outcome,
      reply: out.answered ? out.reply : null,
      known: [
        agent.instructions,
        ...agent.skills.filter((s) => s.enabled).map((s) => s.instructions),
      ].join('\n'),
    };
  }

  /** Se le puede pedir algo ahora mismo: encendido y con clave. */
  async isReady(code: string): Promise<boolean> {
    return this.llm.ready() && (await this.isEnabled(code));
  }

  /**
   * Saca datos de un PDF o una foto, con la forma de `schema`. No hay
   * conversación, y se pide al proveedor que no guarde el documento.
   */
  async extract(input: ExtractInput): Promise<unknown> {
    const agent = await this.enabledAgent(input.agentCode);
    const { data, mimeType, name } = input.file;
    const url = `data:${mimeType};base64,${data.toString('base64')}`;
    const response = await this.call(
      agent,
      {
        userId: input.userId,
        timeZone: 'Europe/Madrid',
        agentCode: agent.code,
        audience: agent.audience,
      },
      {
        model: agent.model.modelId,
        instructions: buildInstructions(agent, {
          now: new Date(),
          timeZone: 'Europe/Madrid',
        }),
        input: [
          {
            role: 'user',
            content: input.message,
            ...(mimeType === 'application/pdf'
              ? { files: [{ name, data: url }] }
              : { images: [url] }),
          },
        ],
        tools: [],
        effort: effortFor(agent.model, agent.reasoningEffort),
        maxOutputTokens: agent.maxOutputTokens,
        json: { name: 'datos', schema: input.schema },
        forget: true,
      },
    );
    return JSON.parse(response.text) as unknown;
  }

  async isEnabled(code: string): Promise<boolean> {
    const agent = await this.repo.findAgentByCode(code);
    return !!agent?.enabled && agent.model.enabled;
  }

  private async enabledAgent(code: string): Promise<AiAgent> {
    const agent = await this.repo.findAgentByCode(code);
    if (!agent || !agent.enabled || !agent.model.enabled)
      throw new NotFoundException('AGENT_NOT_FOUND');
    return agent;
  }

  /** Guarda el mensaje, responde y guarda la respuesta. */
  private async reply(
    agent: AiAgent,
    conversation: ConversationRow | null,
    input: {
      userId: string | null;
      userName: string | null;
      message: string;
      images: string[];
      timeZone?: string;
    },
  ): Promise<ChatResult> {
    if (!conversation || conversation.agentId !== agent.id)
      throw new NotFoundException('CONVERSATION_NOT_FOUND');
    const history = await this.repo.listMessages(conversation.id, HISTORY);
    await this.repo.addMessage(
      conversation.id,
      'USER',
      input.message,
      [],
      input.images.length,
    );
    const out = await this.run({
      agent,
      ctx: {
        userId: input.userId,
        timeZone: input.timeZone || 'Europe/Madrid',
        agentCode: agent.code,
        audience: agent.audience,
        conversationId: conversation.id,
      },
      userName: input.userName,
      history,
      message: input.message,
      images: input.images,
    });
    const message = await this.repo.addMessage(
      conversation.id,
      'ASSISTANT',
      out.reply,
      out.toolsUsed,
    );
    await this.repo.touchConversation(conversation.id);
    return {
      conversationId: conversation.id,
      message,
      usage: out.usage,
      costUsd: out.costUsd,
    };
  }

  /** Pregunta al modelo y ejecuta las herramientas que pida hasta que conteste. */
  private async run(input: RunInput): Promise<RunResult> {
    const { agent, ctx } = input;
    const instructions = buildInstructions(agent, {
      now: new Date(),
      timeZone: ctx.timeZone,
      userName: input.userName,
    });
    // Se vuelve a mirar quién lo usa: lo marcado en el panel no basta.
    const tools = agent.tools
      .map((code) => this.registry.get(code))
      .filter((t) => t !== undefined)
      .filter((t) => toolAllowed(t, agent.audience));

    let next: LlmInputItem[] = [
      ...input.history.map((m) => ({
        role: m.role === 'USER' ? ('user' as const) : ('assistant' as const),
        content: m.imageCount
          ? `${m.content}\n(Con ${m.imageCount} foto${m.imageCount > 1 ? 's' : ''} que ya no está${m.imageCount > 1 ? 'n' : ''} disponible${m.imageCount > 1 ? 's' : ''}.)`
          : m.content,
      })),
      { role: 'user', content: input.message, images: input.images },
    ];
    let previousResponseId: string | undefined;
    let usage: TokenUsage = {
      inputTokens: 0,
      cachedInputTokens: 0,
      outputTokens: 0,
      reasoningTokens: 0,
    };
    let cost = 0;
    let reply = '';
    const used = new Set<string>();

    for (let round = 0; round < MAX_ROUNDS; round++) {
      const response = await this.call(agent, ctx, {
        model: agent.model.modelId,
        instructions,
        input: next,
        tools: tools.map((t) => ({
          name: t.code,
          description: t.description,
          parameters: t.parameters,
        })),
        effort: effortFor(agent.model, agent.reasoningEffort),
        maxOutputTokens: agent.maxOutputTokens,
        previousResponseId,
      });
      usage = sumUsage(usage, response.usage);
      cost += costUsd(response.usage, agent.model);

      if (response.functionCalls.length === 0) {
        reply = response.text.trim();
        break;
      }

      next = [];
      for (const fc of response.functionCalls) {
        used.add(fc.name);
        next.push({
          type: 'function_call_output',
          callId: fc.callId,
          output: await this.runTool(tools, fc.name, fc.arguments, ctx),
        });
      }
      previousResponseId = response.id;
    }

    const answered = !!reply;
    if (!answered) {
      reply =
        'No he podido terminar la respuesta. ¿Me lo preguntas de otra forma?';
    }
    return {
      reply,
      answered,
      toolsUsed: [...used],
      usage,
      costUsd: Math.round(cost * 1_000_000) / 1_000_000,
    };
  }

  /** Llama al proveedor y deja constancia de la llamada, vaya bien o mal. */
  private async call(
    agent: AiAgent,
    ctx: AgentToolContext,
    request: Parameters<LlmClientPort['respond']>[0],
  ): Promise<LlmResponse> {
    const started = Date.now();
    const base = {
      agentId: agent.id || null,
      userId: ctx.userId,
      conversationId: ctx.conversationId ?? null,
      provider: agent.model.provider,
      modelId: agent.model.modelId,
      reasoningEffort: request.effort,
    };
    try {
      const response = await this.llm.respond(request);
      await this.repo.logRequest({
        ...base,
        ...response.usage,
        costUsd: costUsd(response.usage, agent.model),
        durationMs: Date.now() - started,
        status: 'OK',
        error: null,
        toolCalls: response.functionCalls.map((f) => f.name),
      });
      return response;
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Fallo del proveedor (${agent.model.modelId}): ${error}`,
      );
      await this.repo.logRequest({
        ...base,
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        reasoningTokens: 0,
        costUsd: 0,
        durationMs: Date.now() - started,
        status: 'ERROR',
        error: error.slice(0, 1000),
        toolCalls: [],
      });
      throw new ServiceUnavailableException('AI_PROVIDER_ERROR');
    }
  }

  /** Ejecuta una herramienta permitida y devuelve su resultado como texto. */
  private async runTool(
    tools: AgentTool[],
    name: string,
    rawArgs: string,
    ctx: AgentToolContext,
  ): Promise<string> {
    const tool = tools.find((t) => t.code === name);
    if (!tool)
      return JSON.stringify({ error: `Herramienta no disponible: ${name}` });
    try {
      const args = rawArgs
        ? (JSON.parse(rawArgs) as Record<string, unknown>)
        : {};
      return JSON.stringify(await tool.run(args, ctx));
    } catch (err) {
      return JSON.stringify({
        error:
          err instanceof Error
            ? err.message
            : 'Error al ejecutar la herramienta',
      });
    }
  }
}

/** Lo que se guarda de la clave: con la base de datos no se puede suplantar. */
function visitorKey(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
