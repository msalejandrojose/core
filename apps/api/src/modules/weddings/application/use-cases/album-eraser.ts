import { Inject, Injectable } from '@nestjs/common';
import {
  WEDDING_ALBUM_REPOSITORY,
  type Album,
  type WeddingAlbumRepositoryPort,
} from '../ports/wedding-album-repository.port';
import {
  WEDDING_LEGAL_REPOSITORY,
  type WeddingLegalRepositoryPort,
} from '../ports/wedding-legal-repository.port';
import { AlbumFiles } from './album-files';

const BATCH = 50;

/**
 * Borra un álbum entero. Los ficheros van primero: si algo falla, sus claves
 * siguen en la base de datos y se repite en el siguiente repaso.
 */
@Injectable()
export class AlbumEraser {
  constructor(
    @Inject(WEDDING_ALBUM_REPOSITORY)
    private readonly albums: WeddingAlbumRepositoryPort,
    @Inject(WEDDING_LEGAL_REPOSITORY)
    private readonly legal: WeddingLegalRepositoryPort,
    private readonly files: AlbumFiles,
  ) {}

  /**
   * Al cumplir su plazo. Si los datos de la boda ya se borraron, los novios
   * seguían ahí solo por el álbum: se van con él.
   */
  async expire(album: Album, now: Date): Promise<void> {
    await this.eraseFiles(album);
    await this.legal.eraseCoupleLeft(album.weddingId);
    await this.albums.purge(album.id, now);
  }

  /** Antes de eliminar entera la boda: después no quedarían las claves. */
  async beforeDestroying(weddingId: string): Promise<void> {
    const album = await this.albums.find(weddingId);
    if (album) await this.eraseFiles(album);
  }

  private async eraseFiles(album: Album): Promise<void> {
    for (;;) {
      const { items } = await this.albums.photos(
        album.id,
        {},
        { limit: BATCH },
      );
      if (!items.length) return;
      for (const p of items) {
        await this.files.remove(p);
        await this.albums.deletePhoto(p.id);
      }
    }
  }
}
