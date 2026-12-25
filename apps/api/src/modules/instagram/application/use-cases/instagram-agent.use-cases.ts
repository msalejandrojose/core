import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AgentToolRegistry,
  type AgentToolContext,
  type ChannelOutcome,
} from '../../../agents/application/tool-registry';
import { ChatWithAgentUseCase } from '../../../agents/application/use-cases/chat.use-case';
import {
  HANDOFF_TOOL,
  INSTAGRAM_AGENT,
  INSTAGRAM_AUDIENCE,
  SILENT_TOOL,
} from '../../domain/agent';
import {
  ASK_FOR_PERSON,
  HANDOFF_TEXT,
  INTRO,
  mustDisclose,
  NO_TEXT,
  replyTarget,
  saysNothing,
  sensitiveReason,
  unsafeReply,
} from '../../domain/rules';
import type { InstagramEvent } from '../../domain/webhook';
import {
  INSTAGRAM_GRAPH,
  type InstagramGraphPort,
} from '../ports/instagram-graph.port';
import {
  INSTAGRAM_NOTIFIER,
  type InstagramNotifierPort,
} from '../ports/instagram-notifier.port';
import {
  INSTAGRAM_REPOSITORY,
  type Account,
  type Conversation,
  type InstagramRepositoryPort,
} from '../ports/instagram-repository.port';
import { InstagramSender } from './instagram-sender';

/** Mucha gente escribe en varios mensajes seguidos: se contestan juntos. */
export const WAIT_MS = Symbol('INSTAGRAM_WAIT_MS');
/** Lo que se tarda como mucho en contestar antes de que lo retome otro. */
const CLAIM_MS = 2 * 60_000;
const MAX_ROUNDS = 4;
/** Mensajes de la conversación que se miran. */
const READ = 60;
/** Respuestas del agente a una persona en 24 h. */
const PER_PERSON = 20;
const DAILY_LIMIT = 500;
const DAY = 24 * 3600_000;

type Decision =
  | { do: 'nothing' }
  | { do: 'send'; text: string }
  /** `tell`: se le dice que le contestará alguien. */
  | { do: 'handoff'; reason: string; tell: boolean };

const handoff = (reason: string, tell = true): Decision => ({
  do: 'handoff',
  reason,
  tell,
});

/**
 * Contesta en Instagram. Las dudas, el agente; lo delicado lo pasa a una
 * persona y deja de escribir hasta que se la devuelvan.
 */
@Injectable()
export class InstagramAgentUseCases implements OnModuleInit {
  private readonly logger = new Logger(InstagramAgentUseCases.name);

  constructor(
    @Inject(INSTAGRAM_REPOSITORY)
    private readonly repo: InstagramRepositoryPort,
    @Inject(INSTAGRAM_GRAPH) private readonly graph: InstagramGraphPort,
    @Inject(INSTAGRAM_NOTIFIER)
    private readonly notifier: InstagramNotifierPort,
    @Inject(WAIT_MS) private readonly waitMs: number,
    private readonly sender: InstagramSender,
    private readonly chat: ChatWithAgentUseCase,
    private readonly registry: AgentToolRegistry,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    this.registry.registerAudience({
      code: INSTAGRAM_AUDIENCE,
      label: 'Instagram',
      placements: [{ code: 'inbox', label: 'Privados y comentarios' }],
      // Solo le habla quien escribe a nuestra cuenta, nunca desde la app.
      includes: () => Promise.resolve(false),
    });
    this.registry.registerConnector({
      code: 'instagram',
      label: 'Instagram',
      description: 'Contestar a quien escribe a la cuenta de Unaly.',
    });
    const audiences = { [INSTAGRAM_AUDIENCE]: { confirms: null } };
    this.registry.register({
      code: HANDOFF_TOOL,
      connector: 'instagram',
      label: 'Pasar a una persona',
      audiences,
      description:
        'Pasa la conversación al equipo y deja de contestar. Úsala con precios a medida, quejas, datos de una boda o de una cuenta, compromisos, colaboraciones o prensa, y siempre que no sepas la respuesta. No escribas nada más después.',
      parameters: {
        type: 'object',
        properties: {
          motivo: {
            type: 'string',
            description: 'En pocas palabras, para el equipo.',
          },
        },
        required: ['motivo'],
        additionalProperties: false,
      },
      run: (args, ctx) => {
        const reason =
          typeof args.motivo === 'string' && args.motivo.trim()
            ? args.motivo.trim().slice(0, 300)
            : 'El agente no sabe contestar';
        return outcome(ctx, 'Pasaría la conversación a una persona', reason, {
          handoff: reason,
        });
      },
    });
    this.registry.register({
      code: SILENT_TOOL,
      connector: 'instagram',
      label: 'Dejar sin contestar',
      audiences,
      description:
        'Cuando no hace falta respuesta: un halago o una mención en un comentario, un «gracias» de despedida o publicidad. No escribas nada más después.',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      run: (_args, ctx) =>
        outcome(ctx, 'No contestaría', 'No hace falta respuesta.', {
          silent: true,
        }),
    });
  }

  /** Guarda lo que avisa Meta y contesta a lo que toque. */
  async receive(account: Account, events: InstagramEvent[]): Promise<void> {
    const answer = new Set<string>();
    for (const e of events) {
      if (e.accountId !== account.igUserId) {
        this.logger.warn('Aviso de una cuenta que no es la conectada.');
        continue;
      }
      if (e.type === 'unsent') {
        await this.repo.forgetMessage(e.externalId);
        continue;
      }
      if (e.type === 'echo') {
        await this.echo(e);
        continue;
      }
      if (e.type === 'comment' && saysNothing(e.text)) continue;
      const { id, repeated } = await this.repo.receive({
        contactId: e.contactId,
        username: e.type === 'comment' ? e.username : null,
        kind: e.type === 'comment' ? 'COMMENT' : 'DIRECT',
        externalId: e.externalId,
        body: e.text ?? NO_TEXT,
        at: e.at,
      });
      if (!repeated) await this.arrived(account, id);
      answer.add(id);
    }
    await Promise.all([...answer].map((id) => this.answer(id)));
  }

  /** Lo que se quedó a medias (p. ej. si se reinició el servidor). */
  async resume(now = new Date()): Promise<void> {
    if (!(await this.repo.account())) return;
    const ids = await this.repo.stuck(new Date(now.getTime() - 60_000), now);
    for (const id of ids) await this.answer(id);
  }

  /** Contesta una conversación, si la lleva el agente. No falla nunca. */
  async answer(id: string): Promise<void> {
    if (this.waitMs) await new Promise((ok) => setTimeout(ok, this.waitMs));
    try {
      const now = new Date();
      const until = new Date(now.getTime() + CLAIM_MS);
      if (!(await this.repo.claim(id, now, until))) return;
      for (let round = 1; ; round++) {
        const c = await this.repo.find(id, READ);
        if (!c) return;
        const last = round === MAX_ROUNDS;
        if (c.status === 'AGENT') await this.turn(c, last);
        if ((await this.repo.release(id, c.inbound)) || last) return;
      }
    } catch (e) {
      this.logger.error(`No se pudo contestar en Instagram: ${text(e)}`);
    }
  }

  private async turn(c: Conversation, last: boolean): Promise<void> {
    const decision = await this.decide(c);
    if (decision.do === 'nothing') return;
    const now = await this.repo.find(c.id, 1);
    // Mientras pensaba, la ha cogido una persona o han escrito algo más.
    if (now?.status !== 'AGENT' || (now.inbound !== c.inbound && !last)) return;
    if (decision.do === 'handoff') {
      await this.passOn(c, decision.reason, decision.tell);
      return;
    }
    const at = new Date();
    const target = replyTarget(c.messages, at);
    if (!target) return;
    const intro = mustDisclose(c.messages, at)
      ? `${INTRO} ${ASK_FOR_PERSON}\n\n`
      : '';
    try {
      await this.sender.send(c, target, 'AGENT', intro + decision.text);
    } catch (e) {
      this.logger.warn(`Respuesta sin enviar: ${text(e)}`);
      await this.passOn(c, 'No se ha podido enviar la respuesta', false);
    }
  }

  private async decide(c: Conversation): Promise<Decision> {
    const ours = c.messages.findLastIndex(
      (m) => m.author !== 'CONTACT' && m.status !== 'FAILED',
    );
    // El servidor se paró justo al enviar: no se sabe si le llegó.
    if (c.messages[ours]?.status === 'SENDING')
      return handoff('Puede que la última respuesta no saliera', false);
    const asked = c.messages
      .slice(ours + 1)
      .filter((m) => m.author === 'CONTACT');
    if (!asked.length) return { do: 'nothing' };
    const now = new Date();
    if (!replyTarget(c.messages, now))
      return handoff('Se ha pasado el plazo para contestar', false);
    const message = asked.map((m) => m.body).join('\n');
    const reason = asked.some((m) => m.body === NO_TEXT)
      ? 'Ha mandado una foto, un audio u otro archivo'
      : sensitiveReason(message);
    if (reason) return handoff(reason, await this.isOn());
    const today = c.messages.filter(
      (m) => m.author === 'AGENT' && now.getTime() - m.sentAt.getTime() < DAY,
    );
    if (today.length >= PER_PERSON)
      return handoff('Lleva muchos mensajes seguidos con el agente');

    try {
      const comment = asked.every((m) => m.kind === 'COMMENT');
      const out = await this.chat.channel({
        agentCode: INSTAGRAM_AGENT,
        audience: INSTAGRAM_AUDIENCE,
        tools: [HANDOFF_TOOL, SILENT_TOOL],
        dailyLimit:
          Number(this.config.get('AI_INSTAGRAM_DAILY_LIMIT')) || DAILY_LIMIT,
        history: c.messages.slice(0, ours + 1).map((m) => ({
          role: m.author === 'CONTACT' ? 'USER' : 'ASSISTANT',
          content: m.body,
        })),
        message: comment
          ? `(Comentario público en una publicación nuestra. Le contestas por privado y solo puedes mandarle un mensaje.)\n${message}`
          : message,
      });
      if (out.handoff) return handoff(out.handoff);
      if (out.silent) return { do: 'nothing' };
      if (!out.reply) return handoff('El agente no ha sabido contestar');
      const unsafe = unsafeReply(out.reply, out.known);
      return unsafe ? handoff(unsafe) : { do: 'send', text: out.reply };
    } catch (e) {
      if (e instanceof NotFoundException) return handoff(OFF, false);
      this.logger.warn(`El agente no ha contestado: ${text(e)}`);
      return handoff('El agente no ha podido contestar');
    }
  }

  /** Apagado no escribe nada, tampoco que le contestará alguien. */
  private isOn(): Promise<boolean> {
    return this.chat.isEnabled(INSTAGRAM_AGENT);
  }

  private async passOn(
    c: Conversation,
    reason: string,
    tell: boolean,
  ): Promise<void> {
    if (!(await this.repo.handOff(c.id, reason))) return;
    await this.notifier.waiting({ id: c.id, who: nameOf(c), reason });
    const at = new Date();
    const target = replyTarget(c.messages, at);
    // A un comentario solo se le puede escribir una vez: que lo haga la persona.
    if (!tell || target?.to !== 'direct') return;
    const intro = mustDisclose(c.messages, at) ? `${INTRO} ` : '';
    await this.sender
      .send(c, target, 'AGENT', intro + HANDOFF_TEXT)
      .catch((e) => this.logger.warn(`Aviso sin enviar: ${text(e)}`));
  }

  /** Pone nombre a quien escribe y avisa si la lleva una persona. */
  private async arrived(account: Account, id: string): Promise<void> {
    const c = await this.repo.find(id, 1);
    if (!c) return;
    if (!c.username) {
      try {
        const p = await this.graph.profile(account.accessToken, c.contactId);
        await this.repo.setProfile(id, p);
        Object.assign(c, p);
      } catch (e) {
        this.logger.warn(`Sin nombre de quien escribe: ${text(e)}`);
      }
    }
    if (c.status !== 'AGENT')
      await this.notifier.waiting({
        id,
        who: nameOf(c),
        reason: 'Ha vuelto a escribir',
      });
  }

  /** Lo que sale de nuestra cuenta: lo nuestro o lo escrito en Instagram. */
  private async echo(
    e: Extract<InstagramEvent, { type: 'echo' }>,
  ): Promise<void> {
    const body = e.text ?? NO_TEXT;
    const recent = new Date(Date.now() - CLAIM_MS);
    if (await this.repo.matchSent(e.externalId, body, recent)) return;
    await this.repo.recordFromApp({
      contactId: e.contactId,
      externalId: e.externalId,
      body,
      at: e.at,
    });
  }
}

const OFF = 'El agente está apagado';

export const nameOf = (c: {
  username: string | null;
  name: string | null;
}): string => (c.username ? `@${c.username}` : (c.name ?? 'Alguien'));

function outcome(
  ctx: AgentToolContext,
  title: string,
  line: string,
  change: Partial<ChannelOutcome>,
): Promise<unknown> {
  if (ctx.channel) Object.assign(ctx.channel, change);
  ctx.test?.previews.push({ title, lines: [line] });
  return Promise.resolve({ hecho: true, nota: 'No escribas nada más.' });
}

const text = (e: unknown) => (e instanceof Error ? e.message : String(e));
