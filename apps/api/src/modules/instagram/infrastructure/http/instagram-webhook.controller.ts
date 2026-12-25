import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { Public } from '../../../iam/infrastructure/http/decorators/public.decorator';
import { InstagramAccountUseCases } from '../../application/use-cases/instagram-account.use-cases';
import { InstagramAgentUseCases } from '../../application/use-cases/instagram-agent.use-cases';
import { parseInstagramWebhook } from '../../domain/webhook';

// Webhook público que llama Meta: GET para comprobar que es nuestro y POST con
// lo que escriben. El agente contesta antes de responder a Meta: en Cloud Run,
// al terminar la petición se queda sin procesador. Si Meta se cansa de esperar
// y repite el aviso, no se contesta dos veces.
@Public()
@SkipThrottle()
@ApiExcludeController()
@Controller('webhooks/instagram')
export class InstagramWebhookController {
  constructor(
    private readonly accounts: InstagramAccountUseCases,
    private readonly agent: InstagramAgentUseCases,
  ) {}

  @Get()
  verify(@Query() query: Record<string, string>): string {
    if (
      query['hub.mode'] !== 'subscribe' ||
      query['hub.verify_token'] !== this.accounts.verifyToken()
    )
      throw new ForbiddenException('Verificación del webhook fallida.');
    return String(query['hub.challenge'] ?? '');
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  async receive(
    @Req() req: RawBodyRequest<Request>,
    @Body() body: unknown,
    @Headers('x-hub-signature-256') signature?: string,
  ): Promise<{ received: boolean }> {
    const account = await this.accounts.current();
    if (!account) return { received: false };
    if (!req.rawBody || !this.accounts.signed(account, req.rawBody, signature))
      throw new UnauthorizedException('Firma del webhook inválida.');
    await Promise.all([
      this.agent.receive(account, parseInstagramWebhook(body)),
      this.accounts.renewIfDue(),
    ]);
    return { received: true };
  }
}
