import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AlbumUseCases } from '../../application/use-cases/album.use-cases';
import { localHour } from '../../domain/services/reminders';

/** Avisa a los novios de que su álbum se va a borrar y lo borra a su hora. */
@Injectable()
export class AlbumExpiryScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(AlbumExpiryScheduler.name);

  constructor(private readonly albums: AlbumUseCases) {}

  /** La API se apaga sin uso: si se quedó algo por hacer, al arrancar. */
  onApplicationBootstrap(): void {
    const hour = localHour(new Date());
    if (process.env.NODE_ENV !== 'test' && hour >= 9 && hour <= 20)
      void this.run();
  }

  // De día: son emails. Cada hora, por si a esa hora la API estaba parada.
  @Cron('20 9-20 * * *', {
    name: 'wedding-album-expiry',
    timeZone: 'Europe/Madrid',
  })
  async run(): Promise<void> {
    try {
      await this.albums.expire();
    } catch (e) {
      this.logger.error(`Repaso de álbumes fallido: ${String(e)}`);
    }
  }
}
