import { Inject, Injectable } from '@nestjs/common';
import { FileViewTokenService } from '../../../storage/infrastructure/http/file-view-token.service';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
  WeddingThreadNotFoundError,
} from '../../domain/errors/wedding.errors';
import { CATERER_ACCOUNTS } from '../../domain/services/active-roles';
import { catererCanOpen } from '../../domain/services/caterer';
import {
  canSeeThread,
  normalizeNewThread,
  plannerOnThread,
  roleInThread,
  type NewThread,
  type PartyRole,
} from '../../domain/services/operations';
import {
  canSeeWedding,
  plannerCan,
  plannerSeesAll,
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
import { NoticesUseCases } from './notices.use-cases';

const MAX_BODY = 5000;

export interface NewThreadInput {
  weddingId?: string | null;
  venueId?: string | null;
  subject?: string | null;
  includesVenue?: boolean;
  includesCouple?: boolean;
  includesCaterer?: boolean;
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
 * Mensajes entre organizador, finca, novios y catering (fase 6). Cada hilo
 * puede ser de una boda o de una finca; el organizador está siempre y los
 * demás solo si se les incluye.
 */
@Injectable()
export class MessagesUseCases {
  constructor(
    @Inject(WEDDING_OPS_REPOSITORY)
    private readonly ops: WeddingOpsRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    private readonly viewTokens: FileViewTokenService,
    private readonly notices: NoticesUseCases,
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
    await this.notices.threadRead(actor.userId, threadId, now);
    return { thread: { ...thread, unread: 0 }, myRole: role, messages };
  }

  async create(
    actor: WeddingActor,
    input: NewThreadInput,
    now = new Date(),
  ): Promise<ThreadView> {
    let wedding: NewThread['wedding'] = null;
    if (input.weddingId) {
      const w = await this.weddings.findById(input.weddingId);
      wedding = w
        ? {
            id: w.id,
            venueId: w.venue?.id ?? null,
            catererId: w.caterer?.id ?? null,
          }
        : null;
      if (
        !w ||
        !wedding ||
        !(canSeeWedding(actor, wedding) || catererCanOpen(actor, w, now))
      )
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
      includesCaterer: CATERER_ACCOUNTS && (input.includesCaterer ?? false),
    });
    if (!result.ok) throw new WeddingInvalidError(result.reason);
    const body = this.body(input.body);
    await this.assertFile(actor, input.fileId);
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
    await this.notify(actor, id, body);
    return this.open(actor, id);
  }

  async post(
    actor: WeddingActor,
    threadId: string,
    input: MessageInput,
  ): Promise<ThreadView> {
    const { thread, role } = await this.visible(actor, threadId);
    if (
      role === 'PLANNER' &&
      !plannerOnThread(actor, thread.weddingId, 'WRITE')
    )
      throw new WeddingForbiddenError('thread.post');
    const body = this.body(input.body);
    await this.assertFile(actor, input.fileId);
    await this.ops.addMessage(threadId, {
      authorId: actor.userId,
      authorRole: role,
      body,
      fileId: input.fileId ?? null,
    });
    await this.notify(actor, threadId, body);
    return this.open(actor, threadId);
  }

  /** URL temporal para abrir el adjunto de un mensaje (quien ve el hilo). */
  async fileUrl(
    actor: WeddingActor,
    threadId: string,
    messageId: string,
  ): Promise<string> {
    await this.visible(actor, threadId);
    const msg = (await this.ops.messages(threadId)).find(
      (m) => m.id === messageId,
    );
    if (!msg?.file)
      throw new WeddingInvalidError('Ese mensaje no tiene adjunto.');
    return `/files/view?token=${this.viewTokens.issue(msg.file.id, 600)}`;
  }

  private async notify(actor: WeddingActor, threadId: string, body: string) {
    const thread = await this.ops.findThread(threadId, actor.userId);
    if (thread) await this.notices.message(thread, actor.userId, body);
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
      scope:
        plannerCan(actor, 'messages', 'READ') && plannerSeesAll(actor)
          ? { all: true }
          : {
              all: false,
              venueIds: actor.venues.map((v) => v.venueId),
              coupleWeddingIds: actor.coupleWeddingIds,
              plannerWeddingIds: plannerCan(actor, 'messages', 'READ')
                ? (actor.planner.onlyWeddingIds ?? [])
                : [],
              catererIds: actor.catererIds ?? [],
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

  /**
   * Solo se adjuntan ficheros propios (el organizador, cualquiera): si no,
   * con el id de un fichero ajeno se podría ver a través del mensaje.
   */
  private async assertFile(
    actor: WeddingActor,
    fileId: string | null | undefined,
  ) {
    const owner =
      plannerCan(actor, 'weddings', 'WRITE') && plannerSeesAll(actor)
        ? undefined
        : actor.userId;
    if (fileId && !(await this.ops.fileExists(fileId, owner)))
      throw new WeddingInvalidError('El archivo adjunto no existe.');
  }
}
