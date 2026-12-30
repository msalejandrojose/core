import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { QuoteReadingUseCases } from '../../application/use-cases/quote-reading.use-cases';

/** Lee los presupuestos que se quedaron en la cola al cerrar la app. */
@Injectable()
export class QuoteReadingScheduler {
  private readonly logger = new Logger(QuoteReadingScheduler.name);

  constructor(private readonly readings: QuoteReadingUseCases) {}

  @Cron(CronExpression.EVERY_MINUTE, { name: 'wedding-quote-readings' })
  async run(): Promise<void> {
    try {
      await this.readings.tick();
    } catch (e) {
      this.logger.error(
        `Repaso de presupuestos por leer fallido: ${String(e)}`,
      );
    }
  }
}
