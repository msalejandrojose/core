import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { AccountView } from '../../../application/use-cases/instagram-account.use-cases';
import type { ConversationView } from '../../../application/use-cases/instagram-inbox.use-cases';
import type {
  ConversationRow,
  ConversationSummary,
  MessageRow,
} from '../../../application/ports/instagram-repository.port';
import type { Author, Status } from '../../../domain/rules';

const STATUSES = ['AGENT', 'WAITING', 'HUMAN'] as const;

export class InstagramAccountDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Cuenta conectada, sin arroba.',
  })
  username!: string | null;
  @ApiProperty({ type: String, nullable: true }) lastError!: string | null;
  @ApiProperty({ description: 'Para el webhook, en el panel de Meta.' })
  verifyToken!: string;
  @ApiProperty({ description: 'Hay clave de IA para que conteste el agente.' })
  aiReady!: boolean;

  static from(v: AccountView): InstagramAccountDto {
    return { ...v };
  }
}

export class ConnectInstagramDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  @MaxLength(1000)
  accessToken!: string;
  @ApiProperty()
  @IsString()
  @MinLength(16)
  @MaxLength(200)
  appSecret!: string;
}

export class InstagramMessageDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['CONTACT', 'AGENT', 'PERSON'] }) author!: Author;
  @ApiProperty({ enum: ['DIRECT', 'COMMENT'] }) kind!: MessageRow['kind'];
  @ApiProperty() body!: string;
  @ApiProperty({ enum: ['RECEIVED', 'SENDING', 'SENT', 'FAILED'] })
  status!: MessageRow['status'];
  @ApiProperty() sentAt!: Date;

  static from(m: MessageRow): InstagramMessageDto {
    return {
      id: m.id,
      author: m.author,
      kind: m.kind,
      body: m.body,
      status: m.status,
      sentAt: m.sentAt,
    };
  }
}

export class InstagramConversationDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: String, nullable: true }) username!: string | null;
  @ApiProperty({ type: String, nullable: true }) name!: string | null;
  @ApiProperty({ enum: STATUSES }) status!: Status;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Por qué la tiene que mirar una persona.',
  })
  reason!: string | null;
  @ApiProperty() unread!: number;
  @ApiProperty() lastMessageAt!: Date;
  @ApiProperty({ type: InstagramMessageDto, nullable: true })
  lastMessage!: InstagramMessageDto | null;

  static from(c: ConversationSummary): InstagramConversationDto {
    return {
      ...head(c),
      lastMessage: c.lastMessage && InstagramMessageDto.from(c.lastMessage),
    };
  }
}

export class InstagramConversationDetailDto extends InstagramConversationDto {
  @ApiProperty({ type: [InstagramMessageDto] })
  messages!: InstagramMessageDto[];
  @ApiProperty({
    enum: ['direct', 'comment'],
    nullable: true,
    description:
      'Cómo se le puede contestar: con libertad, con un único privado a su comentario, o ya no.',
  })
  canReply!: 'direct' | 'comment' | null;
  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'Hasta cuándo deja Instagram contestar.',
  })
  replyUntil!: Date | null;

  static of(v: ConversationView): InstagramConversationDetailDto {
    const messages = v.conversation.messages.map((m) =>
      InstagramMessageDto.from(m),
    );
    return {
      ...head(v.conversation),
      lastMessage: messages[messages.length - 1] ?? null,
      messages,
      canReply: v.target?.to ?? null,
      replyUntil: v.target?.until ?? null,
    };
  }
}

const head = (c: ConversationRow) => ({
  id: c.id,
  username: c.username,
  name: c.name,
  status: c.status,
  reason: c.reason,
  unread: c.unread,
  lastMessageAt: c.lastMessageAt,
});

export class InstagramConversationsQueryDto {
  @ApiPropertyOptional({ enum: STATUSES })
  @IsOptional()
  @IsIn(STATUSES)
  status?: Status;
}

export class InstagramWaitingDto {
  @ApiProperty({ description: 'Conversaciones que esperan a una persona.' })
  waiting!: number;
}

export class ReplyInstagramDto {
  @ApiProperty({ maxLength: 1000 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  body!: string;
}

export class AssignInstagramDto {
  @ApiProperty({ enum: ['AGENT', 'HUMAN'] })
  @IsIn(['AGENT', 'HUMAN'])
  to!: 'AGENT' | 'HUMAN';
}
