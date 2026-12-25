import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { WeddingSurveyLinkError } from '../../domain/errors/wedding.errors';

/** Enlace de la encuesta de un invitado: solo vale para contestarla. */
@Injectable()
export class SurveyTokenService {
  constructor(
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
  ) {}

  issue(guestId: string): string {
    // La encuesta se cierra a los 30 días de la boda: caduca más tarde para que
    // el enlace pueda decir que ya está cerrada.
    return this.jwt.sign(
      { g: guestId },
      { secret: this.secret(), expiresIn: '90d' },
    );
  }

  verify(token: string): string {
    try {
      return this.jwt.verify<{ g: string }>(token, { secret: this.secret() }).g;
    } catch {
      throw new WeddingSurveyLinkError();
    }
  }

  /** Propio: estos tokens no valen para nada más, ni los demás aquí. */
  private secret(): string {
    return `${this.config.getOrThrow<string>('JWT_SECRET')}:bodas-encuesta`;
  }
}
