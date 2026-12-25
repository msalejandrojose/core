import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AppointmentsUseCases } from '../../application/use-cases/appointments.use-cases';

/** Olvida el email de quien pidió una visita desde la web, pasado un tiempo. */
@Injectable()
export class AppointmentPrivacyScheduler {
  private readonly logger = new Logger(AppointmentPrivacyScheduler.name);

  constructor(private readonly appointments: AppointmentsUseCases) {}

  @Cron('37 4 * * *', { name: 'wedding-appointment-privacy' })
  async run(): Promise<void> {
    try {
      await this.appointments.forgetContacts();
    } catch (e) {
      this.logger.error(`Repaso de visitas fallido: ${String(e)}`);
    }
  }
}
