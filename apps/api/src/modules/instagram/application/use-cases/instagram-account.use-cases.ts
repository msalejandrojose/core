import { createHmac, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  INSTAGRAM_GRAPH,
  type InstagramGraphPort,
} from '../ports/instagram-graph.port';
import {
  INSTAGRAM_REPOSITORY,
  type Account,
  type InstagramRepositoryPort,
} from '../ports/instagram-repository.port';

const DAY = 24 * 3600_000;
/** Las claves duran 60 días: se renuevan a la mitad. */
const RENEW_WITHIN = 30 * DAY;

export interface AccountView {
  username: string | null;
  lastError: string | null;
  /** Lo que hay que pegar en el panel de Meta. */
  verifyToken: string;
  /** Hay clave del proveedor de IA: sin ella el agente no contesta. */
  aiReady: boolean;
}

/** Conectar la cuenta de Instagram y mantener viva su clave. */
@Injectable()
export class InstagramAccountUseCases {
  private readonly logger = new Logger(InstagramAccountUseCases.name);
  private renewing = false;

  constructor(
    @Inject(INSTAGRAM_REPOSITORY)
    private readonly repo: InstagramRepositoryPort,
    @Inject(INSTAGRAM_GRAPH) private readonly graph: InstagramGraphPort,
    private readonly config: ConfigService,
  ) {}

  current(): Promise<Account | null> {
    return this.repo.account();
  }

  /** Sale del secreto de la API: no hay que guardarlo ni elegirlo. */
  verifyToken(): string {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_SECRET'))
      .update('instagram-webhook')
      .digest('hex')
      .slice(0, 40);
  }

  async view(): Promise<AccountView> {
    const a = await this.repo.account();
    return {
      username: a?.username ?? null,
      lastError: a?.lastError ?? null,
      verifyToken: this.verifyToken(),
      aiReady: !!this.config.get<string>('OPENAI_API_KEY'),
    };
  }

  async connect(input: {
    accessToken: string;
    appSecret: string;
  }): Promise<AccountView> {
    const accessToken = input.accessToken.trim();
    const me = await this.graph.me(accessToken);
    await this.graph.subscribe(accessToken, me.igUserId);
    await this.repo.saveAccount({
      ...me,
      accessToken,
      // Meta no dice cuánto le queda a la clave que da su panel: con esta
      // fecha se renueva en cuanto se puede, al día siguiente.
      tokenExpiresAt: new Date(Date.now() + 2 * DAY),
      appSecret: input.appSecret.trim(),
    });
    return this.view();
  }

  async disconnect(): Promise<AccountView> {
    const a = await this.repo.account();
    if (a) {
      // Si la clave ya no vale, se desconecta igual.
      await this.graph
        .unsubscribe(a.accessToken, a.igUserId)
        .catch((e) => this.logger.warn(`No se pudo dar de baja: ${text(e)}`));
      await this.repo.removeAccount();
    }
    return this.view();
  }

  /** El aviso lo ha firmado Meta con el secreto de nuestra app. */
  signed(account: Account, rawBody: Buffer, header?: string): boolean {
    if (!header?.startsWith('sha256=')) return false;
    const given = Buffer.from(header.slice('sha256='.length), 'hex');
    const own = createHmac('sha256', account.appSecret)
      .update(rawBody)
      .digest();
    return given.length === own.length && timingSafeEqual(given, own);
  }

  /** Meta solo renueva claves con más de un día. Se intenta una vez al día. */
  async renewIfDue(now = new Date()): Promise<void> {
    if (this.renewing) return;
    this.renewing = true;
    try {
      const a = await this.repo.account();
      if (
        !a ||
        a.tokenExpiresAt.getTime() - now.getTime() > RENEW_WITHIN ||
        now.getTime() - a.tokenTriedAt.getTime() < DAY
      )
        return;
      try {
        const next = await this.graph.renew(a.accessToken);
        await this.repo.renewToken(next.accessToken, next.expiresAt, now);
      } catch (e) {
        this.logger.error(`No se pudo renovar la clave: ${text(e)}`);
        await this.repo.renewFailed(
          'No hemos podido renovar la conexión. Si deja de funcionar, vuelve a conectarla.',
          now,
        );
      }
    } finally {
      this.renewing = false;
    }
  }
}

const text = (e: unknown) => (e instanceof Error ? e.message : String(e));
