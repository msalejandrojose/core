import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { Public } from '../../../iam/infrastructure/http/decorators/public.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import {
  AGENTS_REPOSITORY,
  type AgentsRepositoryPort,
} from '../../application/ports/agents-repository.port';
import { ChatWithAgentUseCase } from '../../application/use-cases/chat.use-case';
import {
  AiConversationDto,
  AiMessageDto,
  AvailableAgentDto,
  AvailableAgentsQueryDto,
  ChatRequestDto,
  ChatResponseDto,
  PublicChatRequestDto,
  PublicChatResponseDto,
} from './dto/agents.dto';

@ApiTags('ai')
@Auth()
@Controller('ai/agents')
export class AvailableAgentsController {
  constructor(private readonly chat: ChatWithAgentUseCase) {}

  @Get()
  @ApiOperation({ summary: 'Agentes que puedo usar en una pantalla' })
  @ApiOkResponse({ type: [AvailableAgentDto] })
  async list(
    @CurrentUser() current: AccessTokenPayload,
    @Query() q: AvailableAgentsQueryDto,
  ): Promise<AvailableAgentDto[]> {
    return (
      await this.chat.available(q.audience, q.placement, current.sub)
    ).map((a) => AvailableAgentDto.from(a));
  }
}

/** Agentes de la web pública, sin cuenta. */
@ApiTags('ai')
@Public()
@Controller('public/ai/agents')
export class PublicAgentsController {
  constructor(private readonly chat: ChatWithAgentUseCase) {}

  @Get()
  @ApiOperation({ summary: 'Agentes de una página de la web' })
  @ApiOkResponse({ type: [AvailableAgentDto] })
  async list(
    @Query() q: AvailableAgentsQueryDto,
  ): Promise<AvailableAgentDto[]> {
    return (await this.chat.available(q.audience, q.placement, null)).map((a) =>
      AvailableAgentDto.from(a),
    );
  }

  @Post(':code/chat')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Mandar un mensaje sin cuenta' })
  @ApiOkResponse({ type: PublicChatResponseDto })
  async send(
    @Param('code') code: string,
    @Body() body: PublicChatRequestDto,
  ): Promise<PublicChatResponseDto> {
    const out = await this.chat.visitor({
      agentCode: code,
      token: body.token,
      message: body.message,
    });
    return { token: out.token, message: AiMessageDto.from(out.message) };
  }
}

// Lo que usa la app: hablar con un agente por su código y ver las
// conversaciones propias.
@ApiTags('ai')
@Auth()
@Controller('ai/agents/:code')
export class AgentsController {
  constructor(
    private readonly chat: ChatWithAgentUseCase,
    @Inject(AGENTS_REPOSITORY) private readonly repo: AgentsRepositoryPort,
  ) {}

  @Post('chat')
  @ApiOperation({
    summary: 'Mandar un mensaje al agente y recibir su respuesta',
  })
  @ApiOkResponse({ type: ChatResponseDto })
  async send(
    @CurrentUser() current: AccessTokenPayload,
    @Param('code') code: string,
    @Body() body: ChatRequestDto,
  ): Promise<ChatResponseDto> {
    const out = await this.chat.execute({
      agentCode: code,
      userId: current.sub,
      conversationId: body.conversationId,
      message: body.message,
      images: body.images,
      timeZone: body.timeZone,
    });
    return {
      conversationId: out.conversationId,
      message: AiMessageDto.from(out.message),
    };
  }

  @Get('conversations')
  @ApiOperation({
    summary: 'Mis conversaciones con este agente (las más recientes primero)',
  })
  @ApiOkResponse({ type: [AiConversationDto] })
  async conversations(
    @CurrentUser() current: AccessTokenPayload,
    @Param('code') code: string,
  ): Promise<AiConversationDto[]> {
    const agent = await this.chat.usableBy(code, current.sub);
    const rows = await this.repo.listConversations(agent.id, current.sub, 30);
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  @Get('conversations/:id/messages')
  @ApiOkResponse({ type: [AiMessageDto] })
  async messages(
    @CurrentUser() current: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AiMessageDto[]> {
    const conv = await this.repo.findConversation(id, current.sub);
    if (!conv) throw new NotFoundException('CONVERSATION_NOT_FOUND');
    return (await this.repo.listMessages(id, 200)).map((x) =>
      AiMessageDto.from(x),
    );
  }

  @Delete('conversations/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() current: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    if (!(await this.repo.deleteConversation(id, current.sub))) {
      throw new NotFoundException('CONVERSATION_NOT_FOUND');
    }
  }
}
