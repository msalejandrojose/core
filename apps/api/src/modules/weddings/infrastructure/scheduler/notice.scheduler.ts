import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { NoticesUseCases } from '../../application/use-cases/notices.use-cases';

/** Avisos de plazos y pagos vencidos, y emails que quedaron por mandar. */
@Injectable()
export class NoticeScheduler {
  private readonly logger = new Logger(NoticeScheduler.name);

  constructor(private readonly notices: NoticesUseCases) {}

  @Cron('*/5 * * * *', { name: 'wedding-notices' })
  async run(): Promise<void> {
    try {
      await this.notices.tick();
    } catch (e) {
      this.logger.error(`Repaso de avisos fallido: ${String(e)}`);
    }
  }
}
