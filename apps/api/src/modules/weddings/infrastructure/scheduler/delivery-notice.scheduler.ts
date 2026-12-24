import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DeliveriesUseCases } from '../../application/use-cases/deliveries.use-cases';

/**
 * Avisa a las fincas de los cambios de alergias que quedaron en espera (como
 * mucho un email por hora y boda) o cuyo email falló.
 */
@Injectable()
export class DeliveryNoticeScheduler {
  private readonly logger = new Logger(DeliveryNoticeScheduler.name);

  constructor(private readonly deliveries: DeliveriesUseCases) {}

  @Cron('*/10 * * * *', { name: 'wedding-delivery-notices' })
  async run(): Promise<void> {
    try {
      await this.deliveries.notifyPending();
    } catch (e) {
      this.logger.error(`Repaso de avisos a fincas fallido: ${String(e)}`);
    }
  }
}
