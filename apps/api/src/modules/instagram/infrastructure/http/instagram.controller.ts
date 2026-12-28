import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { RequiresPermission } from '../../../iam/infrastructure/http/decorators/requires-permission.decorator';
import { InstagramAccountUseCases } from '../../application/use-cases/instagram-account.use-cases';
import { InstagramInboxUseCases } from '../../application/use-cases/instagram-inbox.use-cases';
import {
  AssignInstagramDto,
  ConnectInstagramDto,
  InstagramAccountDto,
  InstagramConversationDetailDto,
  InstagramConversationDto,
  InstagramConversationsQueryDto,
  InstagramWaitingDto,
  ReplyInstagramDto,
} from './dto/instagram.dto';

// Instagram de Unaly en el panel. Con el permiso de los agentes: es de
// administración, y aquí se ve la clave que hay que pegar en Meta.
const SECTION = 'ai.agents';

@ApiTags('instagram')
@RequiresPermission(SECTION, 'WRITE')
@Controller('admin/instagram')
export class InstagramController {
  constructor(
    private readonly accounts: InstagramAccountUseCases,
    private readonly inbox: InstagramInboxUseCases,
  ) {}

  @Get('account')
  @ApiOperation({ summary: 'La cuenta conectada y cómo conectarla' })
  @ApiOkResponse({ type: InstagramAccountDto })
  async account(): Promise<InstagramAccountDto> {
    return InstagramAccountDto.from(await this.accounts.view());
  }

  @Put('account')
  @ApiOperation({ summary: 'Conectar la cuenta (sustituye a la que hubiera)' })
  @ApiOkResponse({ type: InstagramAccountDto })
  async connect(
    @Body() body: ConnectInstagramDto,
  ): Promise<InstagramAccountDto> {
    return InstagramAccountDto.from(await this.accounts.connect(body));
  }

  @Delete('account')
  @ApiOperation({ summary: 'Desconectar la cuenta' })
  @ApiOkResponse({ type: InstagramAccountDto })
  async disconnect(): Promise<InstagramAccountDto> {
    return InstagramAccountDto.from(await this.accounts.disconnect());
  }

  @Get('waiting')
  @ApiOperation({ summary: 'Cuántas conversaciones esperan a una persona' })
  @ApiOkResponse({ type: InstagramWaitingDto })
  async waiting(): Promise<InstagramWaitingDto> {
    return { waiting: await this.inbox.waiting() };
  }

  @Get('conversations')
  @ApiOperation({ summary: 'Conversaciones, la más reciente primero' })
  @ApiOkResponse({ type: [InstagramConversationDto] })
  async list(
    @Query() q: InstagramConversationsQueryDto,
  ): Promise<InstagramConversationDto[]> {
    return (await this.inbox.list(q.status)).map((c) =>
      InstagramConversationDto.from(c),
    );
  }

  @Get('conversations/:id')
  @ApiOperation({ summary: 'Una conversación con sus mensajes' })
  @ApiOkResponse({ type: InstagramConversationDetailDto })
  async get(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<InstagramConversationDetailDto> {
    return InstagramConversationDetailDto.of(await this.inbox.get(id));
  }

  @Post('conversations/:id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Marcar como leída' })
  @ApiNoContentResponse()
  async read(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.inbox.read(id);
  }

  @Post('conversations/:id/reply')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Contestar. El agente deja de escribir.' })
  @ApiOkResponse({ type: InstagramConversationDetailDto })
  async reply(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReplyInstagramDto,
  ): Promise<InstagramConversationDetailDto> {
    return InstagramConversationDetailDto.of(
      await this.inbox.reply(id, body.body),
    );
  }

  @Put('conversations/:id/assignee')
  @ApiOperation({ summary: 'Quién la lleva: el agente o una persona' })
  @ApiOkResponse({ type: InstagramConversationDetailDto })
  async assign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AssignInstagramDto,
  ): Promise<InstagramConversationDetailDto> {
    return InstagramConversationDetailDto.of(
      await this.inbox.assign(id, body.to),
    );
  }

  @Delete('conversations/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Borrar la conversación de Unaly' })
  @ApiNoContentResponse()
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.inbox.remove(id);
  }
}
