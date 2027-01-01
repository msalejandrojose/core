import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  AGENTS_REPOSITORY,
  type AgentsRepositoryPort,
} from '../../application/ports/agents-repository.port';

const KEEP_DAYS = 30;

/** Las conversaciones de la web, sin cuenta, se borran a los 30 días. */
@Injectable()
export class VisitorPurgeScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(VisitorPurgeScheduler.name);

  constructor(
    @Inject(AGENTS_REPOSITORY) private readonly repo: AgentsRepositoryPort,
  ) {}

  /** La API se apaga sin uso: lo que no se borró entonces, al arrancar. */
  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV !== 'test') void this.run();
  }

  @Cron('27 * * * *', { name: 'ai-visitor-purge' })
  async run(): Promise<void> {
    const before = new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000);
    const n = await this.repo.purgeVisitorConversations(before);
    if (n) this.logger.log(`Borradas ${n} conversaciones de la web.`);
  }
}
