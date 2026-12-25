import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SurveyMailUseCases } from '../../application/use-cases/survey-mail.use-cases';

/** Manda las encuestas de las bodas del último mes. */
@Injectable()
export class SurveyMailScheduler {
  private readonly logger = new Logger(SurveyMailScheduler.name);
  private running = false;

  constructor(private readonly surveys: SurveyMailUseCases) {}

  // De día: son emails. Cada hora, por si a esa hora la API estaba parada.
  @Cron('40 10-20 * * *', {
    name: 'wedding-survey-mail',
    timeZone: 'Europe/Madrid',
  })
  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.surveys.run();
    } catch (e) {
      this.logger.error(`Envío de encuestas fallido: ${String(e)}`);
    } finally {
      this.running = false;
    }
  }
}
