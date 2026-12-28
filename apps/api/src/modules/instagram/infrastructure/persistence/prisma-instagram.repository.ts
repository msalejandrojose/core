import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import {
  SECRET_CIPHER,
  type SecretCipherPort,
} from '../../../notifications/application/ports/secret-cipher.port';
import type {
  Account,
  Conversation,
  ConversationSummary,
  Incoming,
  InstagramRepositoryPort,
} from '../../application/ports/instagram-repository.port';
import { UNSENT, type Status } from '../../domain/rules';

// Por cuándo llegaron: el reloj de Meta puede ir por detrás del nuestro, y un
// mensaje parecería anterior a una respuesta que no lo tuvo en cuenta.
const newestFirst = [
  { createdAt: 'desc' },
  { sentAt: 'desc' },
] satisfies Prisma.InstagramMessageOrderByWithRelationInput[];

const isDuplicate = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

@Injectable()
export class PrismaInstagramRepository implements InstagramRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(SECRET_CIPHER) private readonly cipher: SecretCipherPort,
  ) {}

  // ── Cuenta ────────────────────────────────────────────────────────────

  async account(): Promise<Account | null> {
    const a = await this.prisma.instagramAccount.findFirst();
    return (
      a && {
        igUserId: a.igUserId,
        username: a.username,
        accessToken: this.cipher.decrypt(a.accessToken),
        appSecret: this.cipher.decrypt(a.appSecret),
        tokenExpiresAt: a.tokenExpiresAt,
        tokenTriedAt: a.tokenTriedAt,
        lastError: a.lastError,
      }
    );
  }

  async saveAccount(
    account: Omit<Account, 'lastError' | 'tokenTriedAt'>,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.instagramAccount.deleteMany(),
      this.prisma.instagramAccount.create({
        data: {
          ...account,
          accessToken: this.cipher.encrypt(account.accessToken),
          appSecret: this.cipher.encrypt(account.appSecret),
        },
      }),
    ]);
  }

  async renewToken(
    accessToken: string,
    tokenExpiresAt: Date,
    now: Date,
  ): Promise<void> {
    await this.prisma.instagramAccount.updateMany({
      data: {
        accessToken: this.cipher.encrypt(accessToken),
        tokenExpiresAt,
        tokenTriedAt: now,
        lastError: null,
      },
    });
  }

  async renewFailed(error: string, now: Date): Promise<void> {
    await this.prisma.instagramAccount.updateMany({
      data: { lastError: error.slice(0, 500), tokenTriedAt: now },
    });
  }

  async setError(error: string | null): Promise<void> {
    await this.prisma.instagramAccount.updateMany({
      data: { lastError: error?.slice(0, 500) ?? null },
    });
  }

  async removeAccount(): Promise<void> {
    await this.prisma.instagramAccount.deleteMany();
  }

  // ── Lo que llega ──────────────────────────────────────────────────────

  async receive(m: Incoming): Promise<{ id: string; repeated: boolean }> {
    const seen = await this.prisma.instagramMessage.findUnique({
      where: { externalId: m.externalId },
      select: { conversationId: true },
    });
    if (seen) return { id: seen.conversationId, repeated: true };
    const { id } = await this.conversationOf(m.contactId, m.username);
    try {
      await this.prisma.$transaction([
        this.prisma.instagramMessage.create({
          data: {
            conversationId: id,
            author: 'CONTACT',
            kind: m.kind,
            externalId: m.externalId,
            body: m.body,
            status: 'RECEIVED',
            sentAt: m.at,
          },
        }),
        this.prisma.instagramConversation.update({
          where: { id },
          data: {
            inbound: { increment: 1 },
            unread: { increment: 1 },
            lastMessageAt: m.at,
            ...(m.username ? { username: m.username } : {}),
          },
        }),
        this.prisma.instagramConversation.updateMany({
          where: { id, status: 'AGENT', pendingSince: null },
          data: { pendingSince: new Date() },
        }),
      ]);
    } catch (e) {
      // Meta ha mandado el mismo aviso dos veces a la vez.
      if (isDuplicate(e)) return { id, repeated: true };
      throw e;
    }
    return { id, repeated: false };
  }

  async recordFromApp(m: Omit<Incoming, 'username' | 'kind'>): Promise<void> {
    const { id } = await this.conversationOf(m.contactId, null);
    try {
      await this.prisma.$transaction([
        this.prisma.instagramMessage.create({
          data: {
            conversationId: id,
            author: 'PERSON',
            externalId: m.externalId,
            body: m.body,
            status: 'SENT',
            sentAt: m.at,
          },
        }),
        this.prisma.instagramConversation.update({
          where: { id },
          data: {
            status: 'HUMAN',
            reason: null,
            unread: 0,
            pendingSince: null,
            lastMessageAt: m.at,
          },
        }),
      ]);
    } catch (e) {
      if (!isDuplicate(e)) throw e;
    }
  }

  async matchSent(
    externalId: string,
    body: string,
    since: Date,
  ): Promise<boolean> {
    const known = await this.prisma.instagramMessage.findUnique({
      where: { externalId },
      select: { id: true },
    });
    if (known) return true;
    const own = await this.prisma.instagramMessage.findFirst({
      where: {
        author: { not: 'CONTACT' },
        status: { in: ['SENDING', 'FAILED'] },
        externalId: null,
        sentAt: { gte: since },
        body,
      },
      orderBy: newestFirst,
      select: { id: true },
    });
    if (own) await this.finishSending(own.id, { externalId });
    return !!own;
  }

  async forgetMessage(externalId: string): Promise<void> {
    await this.prisma.instagramMessage.updateMany({
      where: { externalId },
      data: { body: UNSENT },
    });
  }

  // ── Conversaciones ────────────────────────────────────────────────────

  async list(filter: {
    status?: Status;
    limit: number;
  }): Promise<ConversationSummary[]> {
    const rows = await this.prisma.instagramConversation.findMany({
      where: { status: filter.status },
      orderBy: { lastMessageAt: 'desc' },
      take: filter.limit,
      include: { messages: { orderBy: newestFirst, take: 1 } },
    });
    return rows.map(({ messages, ...c }) => ({
      ...c,
      lastMessage: messages[0] ?? null,
    }));
  }

  countWaiting(): Promise<number> {
    return this.prisma.instagramConversation.count({
      where: { status: 'WAITING' },
    });
  }

  async find(id: string, messages: number): Promise<Conversation | null> {
    const row = await this.prisma.instagramConversation.findUnique({
      where: { id },
      include: { messages: { orderBy: newestFirst, take: messages } },
    });
    return row && { ...row, messages: row.messages.reverse() };
  }

  async setProfile(
    id: string,
    profile: { username: string | null; name: string | null },
  ): Promise<void> {
    await this.prisma.instagramConversation.updateMany({
      where: { id },
      data: {
        username: profile.username?.slice(0, 64),
        name: profile.name?.slice(0, 160),
      },
    });
  }

  async setContactId(id: string, contactId: string): Promise<void> {
    const taken = await this.prisma.instagramConversation.findUnique({
      where: { contactId },
      select: { id: true },
    });
    if (!taken)
      await this.prisma.instagramConversation.updateMany({
        where: { id },
        data: { contactId },
      });
  }

  async markRead(id: string): Promise<void> {
    await this.prisma.instagramConversation.updateMany({
      where: { id },
      data: { unread: 0 },
    });
  }

  async setStatus(id: string, status: Status): Promise<void> {
    await this.prisma.instagramConversation.updateMany({
      where: { id },
      data: { status, reason: null, pendingSince: null, unread: 0 },
    });
  }

  async handOff(id: string, reason: string): Promise<boolean> {
    const { count } = await this.prisma.instagramConversation.updateMany({
      where: { id, status: 'AGENT' },
      data: {
        status: 'WAITING',
        reason: reason.slice(0, 300),
        pendingSince: null,
      },
    });
    return count > 0;
  }

  async remove(id: string): Promise<boolean> {
    const { count } = await this.prisma.instagramConversation.deleteMany({
      where: { id },
    });
    return count > 0;
  }

  async removeOlderThan(before: Date): Promise<number> {
    const { count } = await this.prisma.instagramConversation.deleteMany({
      where: { lastMessageAt: { lt: before } },
    });
    return count;
  }

  // ── Turnos ────────────────────────────────────────────────────────────

  async claim(id: string, now: Date, until: Date): Promise<boolean> {
    const { count } = await this.prisma.instagramConversation.updateMany({
      where: {
        id,
        status: 'AGENT',
        pendingSince: { not: null },
        OR: [{ claimedUntil: null }, { claimedUntil: { lt: now } }],
      },
      data: { claimedUntil: until },
    });
    return count > 0;
  }

  async release(id: string, inbound: number): Promise<boolean> {
    const { count } = await this.prisma.instagramConversation.updateMany({
      where: { id, inbound },
      data: { claimedUntil: null, pendingSince: null },
    });
    return count > 0;
  }

  async stuck(before: Date, now: Date): Promise<string[]> {
    const rows = await this.prisma.instagramConversation.findMany({
      where: {
        status: 'AGENT',
        pendingSince: { lt: before },
        OR: [{ claimedUntil: null }, { claimedUntil: { lt: now } }],
      },
      select: { id: true },
      take: 20,
    });
    return rows.map((r) => r.id);
  }

  // ── Envíos ────────────────────────────────────────────────────────────

  async startSending(
    conversationId: string,
    author: 'AGENT' | 'PERSON',
    body: string,
    at: Date,
  ): Promise<string> {
    const [row] = await this.prisma.$transaction([
      this.prisma.instagramMessage.create({
        data: { conversationId, author, body, status: 'SENDING', sentAt: at },
        select: { id: true },
      }),
      this.prisma.instagramConversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: at },
      }),
    ]);
    return row.id;
  }

  async finishSending(
    id: string,
    result: { externalId: string } | 'FAILED',
  ): Promise<void> {
    await this.prisma.instagramMessage.updateMany({
      where: { id },
      data:
        result === 'FAILED'
          ? { status: 'FAILED' }
          : { status: 'SENT', externalId: result.externalId },
    });
  }

  async markCommentAnswered(externalId: string): Promise<void> {
    await this.prisma.instagramMessage.updateMany({
      where: { externalId },
      data: { answered: true },
    });
  }

  /** La de esa persona; si es la primera vez que escribe, una nueva. */
  private async conversationOf(contactId: string, username: string | null) {
    const where = { contactId };
    const select = { id: true };
    const row = await this.prisma.instagramConversation.findUnique({
      where,
      select,
    });
    if (row) return row;
    try {
      return await this.prisma.instagramConversation.create({
        data: { contactId, username },
        select,
      });
    } catch (e) {
      if (!isDuplicate(e)) throw e;
      return this.prisma.instagramConversation.findUniqueOrThrow({
        where,
        select,
      });
    }
  }
}
