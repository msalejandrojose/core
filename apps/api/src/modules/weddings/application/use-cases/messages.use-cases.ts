import { Inject, Injectable } from '@nestjs/common';
import {
  WeddingInvalidError,
  WeddingNotFoundError,
  WeddingThreadNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  canSeeThread,
  normalizeNewThread,
  roleInThread,
  type PartyRole,
} from '../../domain/services/operations';
import {
  canSeeWedding,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_OPS_REPOSITORY,
  type Message,
  type ThreadFilter,
  type ThreadRow,
  type WeddingOpsRepositoryPort,
} from '../ports/wedding-ops-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';

const MAX_BODY = 5000;

export interface NewThreadInput {
  weddingId?: string | null;
  venueId?: string | null;
  subject?: string | null;
  includesVenue?: boolean;
  includesCouple?: boolean;
  body: string;
  fileId?: string | null;
}

export interface MessageInput {
  body: string;
  fileId?: string | null;
}

export interface ThreadView {
  thread: ThreadRow;
  /** Papel con el que escribe quien consulta. */
  myRole: PartyRole;
  messages: Message[];
}

/**
 * Mensajes entre organizador, finca y novios (fase 6). Cada hilo puede ser de
 * una boda o de una finca; el organizador está siempre y la finca y los novios
 * solo si se les incluye.
 */
@Injectable()
export class MessagesUseCases {
  constructor(
    @Inject(WEDDING_OPS_REPOSITORY)
    private readonly ops: WeddingOpsRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
  ) {}

  async list(
    actor: WeddingActor,
    query: { weddingId?: string; venueId?: string },
  ): Promise<ThreadRow[]> {
    return this.ops.listThreads(actor.userId, this.filter(actor, query));
  }

  async unread(actor: WeddingActor): Promise<number> {
    return this.ops.unreadThreads(actor.userId, this.filter(actor, {}));
  }

  async open(
    actor: WeddingActor,
    threadId: string,
    now = new Date(),
  ): Promise<ThreadView> {
    const { thread, role } = await this.visible(actor, threadId);
    const messages = await this.ops.messages(threadId);
    await this.ops.markRead(threadId, actor.userId, now);
    return { thread: { ...thread, unread: 0 }, myRole: role, messages };
  }

  async create(
    actor: WeddingActor,
    input: NewThreadInput,
  ): Promise<ThreadView> {
    let wedding: { id: string; venueId: string | null } | null = null;
    if (input.weddingId) {
      const w = await this.weddings.findById(input.weddingId);
      wedding = w ? { id: w.id, venueId: w.venue?.id ?? null } : null;
      if (!wedding || !canSeeWedding(actor, wedding))
        throw new WeddingNotFoundError(input.weddingId);
    } else if (!input.venueId) {
      throw new WeddingInvalidError(
        'Elige la boda o la finca de la conversación.',
      );
    }
    const result = normalizeNewThread(actor, {
      wedding,
      venueId: input.venueId ?? null,
      includesVenue: input.includesVenue ?? false,
      includesCouple: input.includesCouple ?? false,
    });
    if (!result.ok) throw new WeddingInvalidError(result.reason);
    const body = this.body(input.body);
    await this.assertFile(input.fileId);
    const id = await this.ops.createThread({
      ...result.thread,
      subject: input.subject?.trim().slice(0, 200) || null,
    });
    const role = roleInThread(actor, result.thread)!;
    await this.ops.addMessage(id, {
      authorId: actor.userId,
      authorRole: role,
      body,
      fileId: input.fileId ?? null,
    });
    return this.open(actor, id);
  }

  async post(
    actor: WeddingActor,
    threadId: string,
    input: MessageInput,
  ): Promise<ThreadView> {
    const { role } = await this.visible(actor, threadId);
    const body = this.body(input.body);
    await this.assertFile(input.fileId);
    await this.ops.addMessage(threadId, {
      authorId: actor.userId,
      authorRole: role,
      body,
      fileId: input.fileId ?? null,
    });
    return this.open(actor, threadId);
  }

  private async visible(actor: WeddingActor, threadId: string) {
    const thread = await this.ops.findThread(threadId, actor.userId);
    if (!thread || !canSeeThread(actor, thread))
      throw new WeddingThreadNotFoundError(threadId);
    return { thread, role: roleInThread(actor, thread)! };
  }

  private filter(
    actor: WeddingActor,
    query: { weddingId?: string; venueId?: string },
  ): ThreadFilter {
    return {
      scope: actor.planner.read
        ? { all: true }
        : {
            all: false,
            venueIds: actor.venues.map((v) => v.venueId),
            coupleWeddingIds: actor.coupleWeddingIds,
          },
      weddingId: query.weddingId,
      venueId: query.venueId,
    };
  }

  private body(s: string): string {
    const v = s.trim();
    if (!v) throw new WeddingInvalidError('El mensaje está vacío.');
    if (v.length > MAX_BODY)
      throw new WeddingInvalidError('El mensaje es demasiado largo.');
    return v;
  }

  private async assertFile(fileId: string | null | undefined) {
    if (fileId && !(await this.ops.fileExists(fileId)))
      throw new WeddingInvalidError('El archivo adjunto no existe.');
  }
}
