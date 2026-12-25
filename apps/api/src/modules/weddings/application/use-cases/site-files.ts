import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  STORAGE_PORT,
  type StoragePort,
} from '../../../storage/application/ports/storage.port';
import { WeddingInvalidError } from '../../domain/errors/wedding.errors';
import { cleanJpeg } from '../../domain/services/jpeg';
import type { SitePhoto } from '../ports/wedding-site-repository.port';

/** Lo que vale la URL de una foto. Al recargar la página se pide otra. */
const URL_SECONDS = 6 * 3600;
const MAX_SIDE = 4096;

export type SavedPhoto = Omit<SitePhoto, 'caption'>;

/** Las fotos de la web de cada boda. */
@Injectable()
export class SiteFiles {
  private readonly logger = new Logger(SiteFiles.name);

  constructor(@Inject(STORAGE_PORT) private readonly storage: StoragePort) {}

  async save(
    weddingId: string,
    photo: Buffer,
    thumb: Buffer,
  ): Promise<SavedPhoto> {
    const [big, small] = [clean(photo), clean(thumb)];
    const id = randomUUID();
    const storageKey = `bodas/web/${weddingId}/${id}.jpg`;
    const thumbKey = `bodas/web/${weddingId}/${id}-mini.jpg`;
    const contentType = 'image/jpeg';
    try {
      await Promise.all([
        this.storage.put({ key: storageKey, body: big.data, contentType }),
        this.storage.put({ key: thumbKey, body: small.data, contentType }),
      ]);
    } catch (e) {
      await this.remove([storageKey, thumbKey]);
      throw e;
    }
    return { id, storageKey, thumbKey, width: big.width, height: big.height };
  }

  /** Ya no se enseñan: si el storage falla, no estropea lo demás. */
  async remove(keys: string[]): Promise<void> {
    const results = await Promise.allSettled(
      keys.map((k) => this.storage.delete(k)),
    );
    results.forEach((r, i) => {
      if (r.status === 'rejected')
        this.logger.error(`No se pudo borrar ${keys[i]}: ${String(r.reason)}`);
    });
  }

  url(key: string): Promise<string> {
    return this.storage.getSignedUrl(key, URL_SECONDS);
  }

  async photo(p: SitePhoto) {
    const [url, thumbUrl] = await Promise.all([
      this.url(p.storageKey),
      this.url(p.thumbKey),
    ]);
    return {
      id: p.id,
      caption: p.caption,
      width: p.width,
      height: p.height,
      url,
      thumbUrl,
    };
  }
}

export type SitePhotoView = Awaited<ReturnType<SiteFiles['photo']>>;

/** Sin la ubicación ni los demás datos que guarda el móvil. */
function clean(file: Buffer) {
  const jpeg = cleanJpeg(file);
  if (!jpeg || Math.max(jpeg.width, jpeg.height) > MAX_SIDE)
    throw new WeddingInvalidError(
      'No hemos podido leer esa foto. Prueba otra.',
    );
  return jpeg;
}
