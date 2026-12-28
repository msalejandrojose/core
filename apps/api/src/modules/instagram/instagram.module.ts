import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AgentsModule } from '../agents/agents.module';
import { IamModule } from '../iam/iam.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WeddingsModule } from '../weddings/weddings.module';
import { INSTAGRAM_GRAPH } from './application/ports/instagram-graph.port';
import { INSTAGRAM_NOTIFIER } from './application/ports/instagram-notifier.port';
import { INSTAGRAM_REPOSITORY } from './application/ports/instagram-repository.port';
import { InstagramAccountUseCases } from './application/use-cases/instagram-account.use-cases';
import {
  InstagramAgentUseCases,
  WAIT_MS,
} from './application/use-cases/instagram-agent.use-cases';
import { InstagramInboxUseCases } from './application/use-cases/instagram-inbox.use-cases';
import { InstagramSender } from './application/use-cases/instagram-sender';
import { InstagramGraphClient } from './infrastructure/graph/instagram-graph.client';
import { InstagramWebhookController } from './infrastructure/http/instagram-webhook.controller';
import { InstagramController } from './infrastructure/http/instagram.controller';
import { PrismaInstagramRepository } from './infrastructure/persistence/prisma-instagram.repository';
import { InstagramScheduler } from './infrastructure/scheduler/instagram.scheduler';
import { WeddingInstagramNotifier } from './infrastructure/wedding-instagram.notifier';

/**
 * El Instagram de Unaly: un agente contesta las dudas de privados y
 * comentarios, y lo delicado lo pasa a una persona, que contesta desde el
 * panel o desde la app de Instagram. El cifrado de claves es el de
 * `NotificationsModule`.
 */
@Module({
  imports: [AgentsModule, IamModule, NotificationsModule, WeddingsModule],
  controllers: [InstagramWebhookController, InstagramController],
  providers: [
    { provide: INSTAGRAM_REPOSITORY, useClass: PrismaInstagramRepository },
    { provide: INSTAGRAM_GRAPH, useClass: InstagramGraphClient },
    { provide: INSTAGRAM_NOTIFIER, useClass: WeddingInstagramNotifier },
    {
      provide: WAIT_MS,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        Number(config.get('INSTAGRAM_WAIT_MS') ?? 3000),
    },
    InstagramSender,
    InstagramAccountUseCases,
    InstagramAgentUseCases,
    InstagramInboxUseCases,
    InstagramScheduler,
  ],
})
export class InstagramModule {}
