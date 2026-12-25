import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { OffersUseCases } from '../../application/use-cases/offers.use-cases';

/** Borra los presupuestos viejos: llevan datos de parejas que no son clientes. */
@Injectable()
export class OfferPrivacyScheduler {
  private readonly logger = new Logger(OfferPrivacyScheduler.name);

  constructor(private readonly offers: OffersUseCases) {}

  @Cron('47 4 * * *', { name: 'wedding-offer-privacy' })
  async run(): Promise<void> {
    try {
      await this.offers.forgetOld();
    } catch (e) {
      this.logger.error(`Repaso de presupuestos fallido: ${String(e)}`);
    }
  }
}
