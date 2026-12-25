import { Inject, Injectable } from '@nestjs/common';
import {
  InstagramConversationNotFoundError,
  InstagramNotConnectedError,
  InstagramWindowClosedError,
} from '../../domain/errors';
import { replyTarget, type Status, type Target } from '../../domain/rules';
import {
  INSTAGRAM_REPOSITORY,
  type Conversation,
  type ConversationSummary,
  type InstagramRepositoryPort,
} from '../ports/instagram-repository.port';
import { InstagramSender } from './instagram-sender';

const LIST = 100;
const READ = 200;
/** Las conversaciones sin movimiento se borran a los seis meses. */
const KEEP_DAYS = 180;

export interface ConversationView {
  conversation: Conversation;
  /** Cómo se le puede contestar ahora; `null` si Instagram ya no deja. */
  target: Target | null;
}

/** La bandeja del panel: ver, contestar y repartirse las conversaciones. */
@Injectable()
export class InstagramInboxUseCases {
  constructor(
    @Inject(INSTAGRAM_REPOSITORY)
    private readonly repo: InstagramRepositoryPort,
    private readonly sender: InstagramSender,
  ) {}

  list(status?: Status): Promise<ConversationSummary[]> {
    return this.repo.list({ status, limit: LIST });
  }

  waiting(): Promise<number> {
    return this.repo.countWaiting();
  }

  async get(id: string): Promise<ConversationView> {
    const conversation = await this.repo.find(id, READ);
    if (!conversation) throw new InstagramConversationNotFoundError(id);
    return {
      conversation,
      target: replyTarget(conversation.messages, new Date()),
    };
  }

  async read(id: string): Promise<void> {
    await this.repo.markRead(id);
  }

  /** Contesta una persona: desde ahí la lleva ella. */
  async reply(id: string, text: string): Promise<ConversationView> {
    const { conversation, target } = await this.get(id);
    if (!(await this.repo.account())) throw new InstagramNotConnectedError();
    if (!target) throw new InstagramWindowClosedError();
    // Antes de enviar, para que el agente no conteste a la vez.
    if (conversation.status === 'AGENT') await this.repo.setStatus(id, 'HUMAN');
    await this.sender.send(conversation, target, 'PERSON', text);
    await this.repo.setStatus(id, 'HUMAN');
    return this.get(id);
  }

  /** Quién la lleva desde ahora. El agente contesta a lo próximo que escriban. */
  async assign(id: string, to: 'AGENT' | 'HUMAN'): Promise<ConversationView> {
    await this.get(id);
    await this.repo.setStatus(id, to);
    return this.get(id);
  }

  async remove(id: string): Promise<void> {
    if (!(await this.repo.remove(id)))
      throw new InstagramConversationNotFoundError(id);
  }

  forgetOld(now = new Date()): Promise<number> {
    return this.repo.removeOlderThan(
      new Date(now.getTime() - KEEP_DAYS * 24 * 3600_000),
    );
  }
}
