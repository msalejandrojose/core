import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InstagramAccountUseCases } from '../../application/use-cases/instagram-account.use-cases';
import { InstagramAgentUseCases } from '../../application/use-cases/instagram-agent.use-cases';
import { InstagramInboxUseCases } from '../../application/use-cases/instagram-inbox.use-cases';

@Injectable()
export class InstagramScheduler {
  private readonly logger = new Logger(InstagramScheduler.name);
  private busy = false;

  constructor(
    private readonly agent: InstagramAgentUseCases,
    private readonly account: InstagramAccountUseCases,
    private readonly inbox: InstagramInboxUseCases,
  ) {}

  /** Contesta lo que se quedó a medias. */
  @Cron(CronExpression.EVERY_MINUTE, { name: 'instagram-resume' })
  async resume(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.agent.resume();
    } catch (e) {
      this.logger.error(`Repaso de Instagram fallido: ${String(e)}`);
    } finally {
      this.busy = false;
    }
  }

  @Cron('37 4 * * *', { name: 'instagram-daily' })
  async daily(): Promise<void> {
    try {
      await this.account.renewIfDue();
      const n = await this.inbox.forgetOld();
      if (n) this.logger.log(`Borradas ${n} conversaciones de Instagram.`);
    } catch (e) {
      this.logger.error(`Repaso diario de Instagram fallido: ${String(e)}`);
    }
  }
}
