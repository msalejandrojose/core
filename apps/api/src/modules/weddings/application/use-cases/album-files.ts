import { createHash, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as QRCode from 'qrcode';
import {
  STORAGE_PORT,
  type StoragePort,
} from '../../../storage/application/ports/storage.port';
import type { AlbumPhoto } from '../ports/wedding-album-repository.port';

/** Lo que vale la URL de una foto. Las pantallas piden otra al recargar. */
const URL_SECONDS = 3600;

export interface AlbumQr {
  /** Lado, en módulos. */
  size: number;
  /** Trazado SVG de los módulos oscuros, en una caja de `size` × `size`. */
  path: string;
}

export const albumKeyHash = (key: string) =>
  createHash('sha256').update(key).digest('hex');

/** Ficheros y enlaces del álbum. */
@Injectable()
export class AlbumFiles {
  constructor(
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    private readonly config: ConfigService,
  ) {}

  async save(
    albumId: string,
    photo: Buffer,
    thumb: Buffer,
  ): Promise<{ id: string; storageKey: string; thumbKey: string }> {
    const id = randomUUID();
    const storageKey = `bodas/album/${albumId}/${id}.jpg`;
    const thumbKey = `bodas/album/${albumId}/${id}-mini.jpg`;
    const contentType = 'image/jpeg';
    try {
      await Promise.all([
        this.storage.put({ key: storageKey, body: photo, contentType }),
        this.storage.put({ key: thumbKey, body: thumb, contentType }),
      ]);
    } catch (e) {
      await this.remove({ storageKey, thumbKey }).catch(() => undefined);
      throw e;
    }
    return { id, storageKey, thumbKey };
  }

  async remove(p: Pick<AlbumPhoto, 'storageKey' | 'thumbKey'>): Promise<void> {
    await Promise.all([
      this.storage.delete(p.storageKey),
      this.storage.delete(p.thumbKey),
    ]);
  }

  read(p: Pick<AlbumPhoto, 'storageKey'>): Promise<Buffer> {
    return this.storage.get(p.storageKey);
  }

  async urls(
    p: Pick<AlbumPhoto, 'storageKey' | 'thumbKey'>,
  ): Promise<{ url: string; thumbUrl: string }> {
    const [url, thumbUrl] = await Promise.all([
      this.storage.getSignedUrl(p.storageKey, URL_SECONDS),
      this.storage.getSignedUrl(p.thumbKey, URL_SECONDS),
    ]);
    return { url, thumbUrl };
  }

  /**
   * El token va detrás de `#`: el navegador no lo manda al pedir la página, así
   * que no queda en registros ni en la cabecera Referer.
   */
  publicUrl(page: 'album' | 'album-cartel' | 'album-descarga', token: string) {
    const rsvp = this.config.get<string>('RSVP_PUBLIC_URL');
    const base = rsvp
      ? new URL(`/${page}`, rsvp).toString()
      : `${this.config.get<string>('APP_URL') ?? ''}/${page}`;
    return `${base}#${token}`;
  }

  qr(url: string): AlbumQr {
    const { size, data } = QRCode.create(url, {
      errorCorrectionLevel: 'M',
    }).modules;
    let path = '';
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        if (!data[y * size + x]) continue;
        const from = x;
        while (x + 1 < size && data[y * size + x + 1]) x++;
        path += `M${from} ${y}h${x - from + 1}v1h-${x - from + 1}z`;
      }
    return { size, path };
  }
}
