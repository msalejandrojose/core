import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { WeddingAlbumDownloadExpiredError } from '../../domain/errors/wedding.errors';

export interface AlbumDownload {
  weddingId: string;
  userId: string;
}

/**
 * Enlace de descarga que va en el email: vale una semana y solo mientras quien
 * lo pidió siga teniendo acceso (se comprueba al usarlo).
 */
@Injectable()
export class AlbumDownloadTokenService {
  constructor(
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
  ) {}

  issue(d: AlbumDownload): string {
    return this.jwt.sign(
      { w: d.weddingId, u: d.userId },
      { secret: this.secret(), expiresIn: '7d' },
    );
  }

  verify(token: string): AlbumDownload {
    try {
      const p = this.jwt.verify<{ w: string; u: string }>(token, {
        secret: this.secret(),
      });
      return { weddingId: p.w, userId: p.u };
    } catch {
      throw new WeddingAlbumDownloadExpiredError();
    }
  }

  /** Propio: estos tokens no valen para nada más, ni los demás aquí. */
  private secret(): string {
    return `${this.config.getOrThrow<string>('JWT_SECRET')}:bodas-album`;
  }
}
