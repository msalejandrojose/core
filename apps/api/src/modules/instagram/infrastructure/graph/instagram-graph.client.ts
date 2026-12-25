import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  InstagramGraphPort,
  Recipient,
} from '../../application/ports/instagram-graph.port';
import { InstagramRejectedError } from '../../domain/errors';

const DEFAULT_URL = 'https://graph.instagram.com';
const VERSION = 'v25.0';
const TIMEOUT_MS = 10_000;
const FIELDS = 'messages,comments';
/** Lo que se contesta desde la app de Instagram, para que el agente se aparte. */
const ECHOES = 'message_echoes';

type Json = Record<string, unknown>;

/** API de Instagram con inicio de sesión de Instagram (sin página de Facebook). */
@Injectable()
export class InstagramGraphClient implements InstagramGraphPort {
  constructor(private readonly config: ConfigService) {}

  async me(token: string) {
    const r = await this.call(token, 'GET', '/me?fields=user_id,username');
    const igUserId = idOf(r.user_id);
    if (!igUserId || typeof r.username !== 'string')
      throw new InstagramRejectedError('no es de una cuenta profesional.');
    return { igUserId, username: r.username };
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

  async renew(token: string) {
    // Esta ruta solo admite la clave en la dirección, y va sin versión.
    const q = new URLSearchParams({
      grant_type: 'ig_refresh_token',
      access_token: token,
    });
    const r = await this.request(`/refresh_access_token?${q}`, {});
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
