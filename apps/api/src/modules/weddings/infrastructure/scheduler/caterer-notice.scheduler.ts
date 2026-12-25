import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CatererUseCases } from '../../application/use-cases/caterer.use-cases';

/**
 * Avisa a los caterings cuando les entregan las alergias y cuando cambian
 * después (como mucho un email por hora y boda).
 */
@Injectable()
export class CatererNoticeScheduler {
  private readonly logger = new Logger(CatererNoticeScheduler.name);

  constructor(private readonly caterers: CatererUseCases) {}

  @Cron('5-59/10 * * * *', { name: 'wedding-caterer-notices' })
  async run(): Promise<void> {
    try {
      await this.caterers.notifyPending();
    } catch (e) {
      this.logger.error(`Repaso de avisos a caterings fallido: ${String(e)}`);
    }
  }
}
