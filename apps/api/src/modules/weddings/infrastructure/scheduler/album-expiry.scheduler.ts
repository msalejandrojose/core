import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AlbumUseCases } from '../../application/use-cases/album.use-cases';

/** Avisa a los novios de que su álbum se va a borrar y lo borra a su hora. */
@Injectable()
export class AlbumExpiryScheduler {
  private readonly logger = new Logger(AlbumExpiryScheduler.name);

  constructor(private readonly albums: AlbumUseCases) {}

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
