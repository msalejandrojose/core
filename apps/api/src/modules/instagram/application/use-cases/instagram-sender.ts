import { Inject, Injectable } from '@nestjs/common';
import {
  InstagramNotConnectedError,
  InstagramTooLongError,
} from '../../domain/errors';
import { splitMessage, type Target } from '../../domain/rules';
import {
  INSTAGRAM_GRAPH,
  type InstagramGraphPort,
} from '../ports/instagram-graph.port';
import {
  INSTAGRAM_REPOSITORY,
  type InstagramRepositoryPort,
} from '../ports/instagram-repository.port';

/** Envía a una persona y lo deja escrito en su conversación. */
@Injectable()
export class InstagramSender {
  constructor(
    @Inject(INSTAGRAM_REPOSITORY)
    private readonly repo: InstagramRepositoryPort,
    @Inject(INSTAGRAM_GRAPH) private readonly graph: InstagramGraphPort,
  ) {}

  async send(
    conversation: { id: string; contactId: string },
    target: Target,
    author: 'AGENT' | 'PERSON',
    text: string,
  ): Promise<void> {
    const account = await this.repo.account();
    if (!account) throw new InstagramNotConnectedError();
    const parts = splitMessage(text);
    if (target.to === 'comment' && parts.length > 1)
      throw new InstagramTooLongError();
    for (const part of parts) {
      // Se apunta antes de enviar: si algo falla a medias, no se repite.
      const id = await this.repo.startSending(
        conversation.id,
        author,
        part,
        new Date(),
      );
      let sent: Awaited<ReturnType<InstagramGraphPort['send']>>;
      try {
        sent = await this.graph.send(
          account.accessToken,
          account.igUserId,
          target.to === 'direct'
            ? { id: conversation.contactId }
            : { comment_id: target.commentId },
          part,
        );
      } catch (e) {
        await this.repo.finishSending(id, 'FAILED');
        await this.repo.setError(
          `No se pudo enviar un mensaje. ${e instanceof Error ? e.message : ''}`.trim(),
        );
        throw e;
      }
      await this.repo.finishSending(id, sent);
      if (target.to === 'comment') {
        await this.repo.markCommentAnswered(target.commentId);
        if (sent.recipientId && sent.recipientId !== conversation.contactId)
          await this.repo.setContactId(conversation.id, sent.recipientId);
      }
    }
    if (account.lastError) await this.repo.setError(null);
  }
}
