import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import { User } from '../../domain/entities/user.entity';
import { InvalidTokenError } from '../../domain/errors/invalid-token.error';
import { newSecret, sha256Hex } from '../../domain/services/oauth';
import { renderActionEmail } from '../../domain/services/action-email';
import { TOKEN_ISSUER, type TokenIssuerPort } from '../ports/token-issuer.port';
import {
  USER_REPOSITORY,
  type UserRepositoryPort,
} from '../ports/user-repository.port';

/** Lo que dura un enlace de acceso pedido desde la pantalla de login. */
export const MAGIC_LINK_TTL_MS = 30 * 60 * 1000;
/** Lo que dura el enlace de una invitación (la persona puede tardar en verlo). */
export const INVITE_LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface MagicLinkEmail {
  subject: string;
  title: string;
  intro: string;
  cta: string;
}

const LOGIN_EMAIL: MagicLinkEmail = {
  subject: 'Tu enlace para entrar',
  title: 'Entra con un clic',
  intro:
    'Has pedido entrar sin contraseña. Pulsa el botón desde este mismo dispositivo. El enlace caduca en 30 minutos y solo vale una vez.',
  cta: 'Entrar',
};

export interface MagicLinkLoginResult {
  accessToken: string;
  user: User;
}

/**
 * Acceso con enlace por email (sin contraseña). Lo usan sobre todo los novios
 * en la app, pero vale para cualquier usuario activo: el enlace lleva a la
 * app (usuarios APP) o al backoffice (usuarios BACKOFFICE), que canjean el
 * token en `POST /auth/magic-link/verify`.
 *
 * Solo se guarda el SHA-256 del token y cada usuario tiene un único enlace
 * vigente: pedir otro invalida el anterior, y canjearlo lo borra.
 */
@Injectable()
export class MagicLinkUseCase {
  private readonly logger = new Logger(MagicLinkUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepositoryPort,
    @Inject(TOKEN_ISSUER) private readonly tokens: TokenIssuerPort,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    private readonly config: ConfigService,
  ) {}

  /**
   * Envía un enlace de acceso. Responde igual exista o no el email, para no
   * revelar qué cuentas hay.
   */
  async request(email: string): Promise<void> {
    const user = await this.users.findByEmail(email.trim().toLowerCase());
    if (!user || user.isDeactivated()) return;
    await this.send(user, LOGIN_EMAIL, MAGIC_LINK_TTL_MS);
  }

  /**
   * Envía a un usuario ya existente un enlace con un texto propio (p. ej. la
   * invitación de los novios a su app). Devuelve la URL enviada.
   */
  async send(
    user: User,
    email: MagicLinkEmail,
    ttlMs = INVITE_LINK_TTL_MS,
    /** Lo que la app necesita saber al entrar. */
    params: Record<string, string> = {},
  ): Promise<string> {
    const token = newSecret();
    await this.users.setMagicLink(
      user.id,
      sha256Hex(token),
      new Date(Date.now() + ttlMs),
    );
    const query = new URLSearchParams({ ...params, token });
    const url = `${this.baseUrl(user)}?${query.toString()}`;
    const html = renderActionEmail({
      title: email.title,
      intro: email.intro,
      cta: email.cta,
      url,
    });
    try {
      await this.mailer.send({
        to: user.email,
        subject: email.subject,
        html,
        text: `${email.intro}\n\n${email.cta}: ${url}`,
      });
    } catch (err) {
      // El enlace queda guardado: se puede reenviar. No tumbamos la petición
      // que lo originó (p. ej. dar de alta una boda).
      this.logger.error(
        `No se pudo enviar el enlace de acceso a ${user.id}: ${String(err)}`,
      );
    }
    return url;
  }

  /** Canjea el enlace por una sesión. El enlace deja de valer. */
  async verify(token: string): Promise<MagicLinkLoginResult> {
    const user = await this.users.findByMagicLinkTokenHash(sha256Hex(token));
    if (
      !user ||
      user.isDeactivated() ||
      !user.magicLinkExpiresAt ||
      user.magicLinkExpiresAt < new Date()
    ) {
      throw new InvalidTokenError();
    }
    await this.users.setMagicLink(user.id, null, null);
    await this.users.touchLastLogin(user.id);
    const accessToken = await this.tokens.issue({
      sub: user.id,
      email: user.email,
      userType: user.userType,
    });
    return { accessToken, user };
  }

  private baseUrl(user: User): string {
    const key =
      user.userType === 'APP'
        ? 'MAGIC_LINK_APP_URL'
        : 'MAGIC_LINK_BACKOFFICE_URL';
    const fallback = `${this.config.get<string>('APP_URL') ?? 'http://localhost:3000'}/acceso`;
    return (this.config.get<string>(key) || fallback).replace(/\/+$/, '');
  }
}
