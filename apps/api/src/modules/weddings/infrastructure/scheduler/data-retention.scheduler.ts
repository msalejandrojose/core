import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { LegalUseCases } from '../../application/use-cases/legal.use-cases';

/**
 * Borra los datos de las bodas cuyo plazo ha pasado. En Cloud Run la API se
 * apaga cuando nadie la usa, así que además del repaso periódico hace uno al
 * arrancar: si a la hora no estaba en marcha, se borra en el siguiente uso.
 */
@Injectable()
export class DataRetentionScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(DataRetentionScheduler.name);

  constructor(private readonly legal: LegalUseCases) {}

  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV !== 'test') void this.run();
  }

  @Cron('*/30 * * * *', { name: 'wedding-data-retention' })
  async run(): Promise<void> {
    try {
      await this.legal.runRetention();
    } catch (e) {
      this.logger.error(`Repaso de borrado de datos fallido: ${String(e)}`);
    }
    try {
      await this.legal.sendNotices();
    } catch (e) {
      this.logger.error(`Avisos de cambios legales fallidos: ${String(e)}`);
    }
  }
}
