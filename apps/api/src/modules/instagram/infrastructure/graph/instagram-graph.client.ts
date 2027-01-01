import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  InstagramGraphPort,
  Recipient,
} from '../../application/ports/instagram-graph.port';
import { InstagramRejectedError } from '../../domain/errors';

const DEFAULT_URL = 'https://graph.facebook.com';
const VERSION = 'v27.0';
const TIMEOUT_MS = 10_000;
const FIELDS = 'messages,comments';
/** Lo que se contesta desde la app de Instagram, para que el agente se aparte. */
const ECHOES = 'message_echoes';

/** Meta dice 0 cuando la clave no caduca. */
const NEVER = new Date('2100-01-01T00:00:00Z');

type Json = Record<string, unknown>;

/**
 * API de Instagram con inicio de sesión unificado, la única que Meta ofrece a
 * las aplicaciones nuevas. No hace falta página de Facebook.
 */
@Injectable()
export class InstagramGraphClient implements InstagramGraphPort {
  constructor(private readonly config: ConfigService) {}

  async me(token: string) {
    const r = await this.call(
      token,
      'GET',
      '/me/assigned_instagram_accounts?fields=id,username',
    );
    const accounts = (Array.isArray(r.data) ? r.data : []) as Json[];
    if (accounts.length > 1)
      throw new InstagramRejectedError(
        'el token da acceso a varias cuentas. Genera uno solo para la de Unaly.',
      );
    const igUserId = idOf(accounts[0]?.id);
    const username = accounts[0]?.username;
    if (!igUserId || typeof username !== 'string')
      throw new InstagramRejectedError(
        'el token no da acceso a ninguna cuenta profesional.',
      );
    return { igUserId, username };
  }

  async expiry(token: string, appSecret: string) {
    const appId = await this.appId(token);
    // Con la clave secreta de la aplicación: si no es la suya, falla aquí y no
    // al recibir el primer aviso.
    const r = await this.call(
      `${appId}|${appSecret}`,
      'GET',
      `/debug_token?${new URLSearchParams({ input_token: token })}`,
    );
    const at = Number((r.data as Json | undefined)?.expires_at);
    if (!Number.isFinite(at))
      throw new InstagramRejectedError('no ha dicho cuándo caduca el token.');
    return at > 0 ? new Date(at * 1000) : NEVER;
  }

  async subscribe(token: string, igUserId: string) {
    const ask = (fields: string) =>
      this.call(
        token,
        'POST',
        `/${igUserId}/subscribed_apps?subscribed_fields=${fields}`,
      );
    // Según la página de Meta, los ecos van aparte o dentro de `messages`: si
    // no admite el campo, la cuenta se conecta igual.
    await ask(`${FIELDS},${ECHOES}`).catch(() => ask(FIELDS));
  }

  async unsubscribe(token: string, igUserId: string) {
    await this.call(token, 'DELETE', `/${igUserId}/subscribed_apps`);
  }

  async renew(token: string, appSecret: string) {
    // Meta pide aquí las claves en la dirección.
    const q = new URLSearchParams({
      grant_type: 'fb_exchange_token',
      client_id: await this.appId(token),
      client_secret: appSecret,
      set_token_expires_in_60_days: 'true',
      fb_exchange_token: token,
    });
    const r = await this.request(`/${VERSION}/oauth/access_token?${q}`, {});
    if (typeof r.access_token !== 'string')
      throw new InstagramRejectedError('no ha devuelto una clave nueva.');
    return {
      accessToken: r.access_token,
      expiresAt: new Date(Date.now() + (Number(r.expires_in) || 0) * 1000),
    };
  }

  async profile(token: string, contactId: string) {
    const r = await this.call(
      token,
      'GET',
      `/${encodeURIComponent(contactId)}?fields=name,username`,
    );
    return {
      username: typeof r.username === 'string' ? r.username : null,
      name: typeof r.name === 'string' ? r.name : null,
    };
  }

  async send(
    token: string,
    igUserId: string,
    recipient: Recipient,
    text: string,
  ) {
    const r = await this.call(token, 'POST', `/${igUserId}/messages`, {
      recipient,
      message: { text },
    });
    const externalId = idOf(r.message_id);
    if (!externalId)
      throw new InstagramRejectedError('no ha confirmado el envío.');
    return { externalId, recipientId: idOf(r.recipient_id) };
  }

  /** La aplicación de Meta que dio la clave. */
  private async appId(token: string): Promise<string> {
    const id = idOf((await this.call(token, 'GET', '/app?fields=id')).id);
    if (!id) throw new InstagramRejectedError('no reconoce la aplicación.');
    return id;
  }

  private call(
    token: string,
    method: string,
    path: string,
    body?: Json,
  ): Promise<Json> {
    return this.request(`/${VERSION}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body && JSON.stringify(body),
    });
  }

  private async request(path: string, init: RequestInit): Promise<Json> {
    const base = this.config.get<string>('INSTAGRAM_GRAPH_URL') || DEFAULT_URL;
    let res: Response;
    try {
      res = await fetch(base + path, {
        ...init,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      // Sin el detalle: la dirección puede llevar la clave.
      throw new InstagramRejectedError('no responde.');
    }
    const data = (await res.json().catch(() => ({}))) as Json;
    if (!res.ok) {
      const error = data.error as { message?: unknown } | undefined;
      throw new InstagramRejectedError(
        typeof error?.message === 'string'
          ? error.message
          : `error ${res.status}.`,
      );
    }
    return data;
  }
}

const idOf = (v: unknown): string | null =>
  typeof v === 'string' || typeof v === 'number' ? String(v) : null;
