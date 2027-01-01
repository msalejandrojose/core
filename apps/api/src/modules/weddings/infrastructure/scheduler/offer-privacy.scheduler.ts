import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { OffersUseCases } from '../../application/use-cases/offers.use-cases';

/** Borra los presupuestos viejos: llevan datos de parejas que no son clientes. */
@Injectable()
export class OfferPrivacyScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(OfferPrivacyScheduler.name);

  constructor(private readonly offers: OffersUseCases) {}

  /** La API se apaga sin uso: lo que no se borró entonces, al arrancar. */
  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV !== 'test') void this.run();
  }

  @Cron('47 * * * *', { name: 'wedding-offer-privacy' })
  async run(): Promise<void> {
    try {
      await this.offers.forgetOld();
    } catch (e) {
      this.logger.error(`Repaso de presupuestos fallido: ${String(e)}`);
    }
  }
}
