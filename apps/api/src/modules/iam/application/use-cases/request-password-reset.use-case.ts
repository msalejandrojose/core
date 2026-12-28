import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import { renderActionEmail } from '../../domain/services/action-email';
import {
  USER_REPOSITORY,
  type UserRepositoryPort,
} from '../ports/user-repository.port';

@Injectable()
export class RequestPasswordResetUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepositoryPort,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    private readonly config: ConfigService,
  ) {}

  async execute(email: string): Promise<void> {
    // Siempre responder 200 aunque el email no exista (no revelar existencia de cuentas).
    const user = await this.users.findByEmail(email.trim().toLowerCase());
    if (!user) return;

    const token = randomBytes(48).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 h

    await this.users.updateTokens(user.id, {
      passwordResetToken: token,
      passwordResetExpiresAt: expiresAt,
    });

    const resetUrl = `${this.pageUrl(user.userType)}?token=${token}`;

    const title = 'Elige tu contraseña';
    const intro =
      'Has pedido una contraseña nueva para tu cuenta. El enlace caduca en 1 hora.';

    await this.mailer.send({
      to: user.email,
      subject: 'Restablece tu contraseña',
      html: renderActionEmail({
        title,
        intro,
        cta: 'Elegir contraseña',
        url: resetUrl,
      }),
      text: `${intro}\n\nElegir contraseña: ${resetUrl}`,
    });
  }

  /**
   * La pantalla está en la app o en el backoffice, según la cuenta: en el mismo
   * sitio al que lleva el enlace de acceso. `APP_URL` puede ser solo la API.
   */
  private pageUrl(userType: 'APP' | 'BACKOFFICE'): string {
    const access = this.config.get<string>(
      userType === 'APP' ? 'MAGIC_LINK_APP_URL' : 'MAGIC_LINK_BACKOFFICE_URL',
    );
    if (access) return new URL('/reset-password', access).toString();
    const base = this.config.get<string>('APP_URL') ?? 'http://localhost:3000';
    return `${base}/auth/reset-password`;
  }
}
