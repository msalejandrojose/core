import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AppointmentsUseCases } from '../../application/use-cases/appointments.use-cases';

/** Olvida el email de quien pidió una visita desde la web, pasado un tiempo. */
@Injectable()
export class AppointmentPrivacyScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(AppointmentPrivacyScheduler.name);

  constructor(private readonly appointments: AppointmentsUseCases) {}

  /** La API se apaga sin uso: lo que no se borró entonces, al arrancar. */
  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV !== 'test') void this.run();
  }

  @Cron('37 * * * *', { name: 'wedding-appointment-privacy' })
  async run(): Promise<void> {
    try {
      await this.appointments.forgetContacts();
    } catch (e) {
      this.logger.error(`Repaso de visitas fallido: ${String(e)}`);
    }
  }
}
