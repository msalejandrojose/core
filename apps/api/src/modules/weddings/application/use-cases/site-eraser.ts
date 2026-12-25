import { Inject, Injectable } from '@nestjs/common';
import {
  STORAGE_PORT,
  type StoragePort,
} from '../../../storage/application/ports/storage.port';
import {
  WEDDING_SITE_REPOSITORY,
  type WeddingSiteRepositoryPort,
} from '../ports/wedding-site-repository.port';

/**
 * Borra del almacenamiento las fotos de la web de una boda. Va antes de borrar
 * sus datos: si falla, siguen apuntadas y se puede volver a intentar.
 */
@Injectable()
export class SiteEraser {
  constructor(
    @Inject(WEDDING_SITE_REPOSITORY)
    private readonly sites: WeddingSiteRepositoryPort,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  async beforeErasing(weddingId: string): Promise<void> {
    for (const key of await this.sites.fileKeys(weddingId))
      await this.storage.delete(key);
  }
}
