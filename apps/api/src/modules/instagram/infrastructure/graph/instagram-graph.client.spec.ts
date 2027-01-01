import type { ConfigService } from '@nestjs/config';
import { InstagramGraphClient } from './instagram-graph.client';

type Call = { url: URL; init: RequestInit };

/** Un Meta de mentira: contesta según la ruta y apunta lo que le piden. */
function setup(answers: Record<string, unknown>) {
  const calls: Call[] = [];
  jest.spyOn(global, 'fetch').mockImplementation((input, init) => {
    const url = new URL(input as string);
    calls.push({ url, init: init ?? {} });
    const body = answers[url.pathname.replace('/v27.0', '')];
    return Promise.resolve(
      new Response(JSON.stringify(body ?? { error: { message: 'no' } }), {
        status: body ? 200 : 400,
      }),
    );
  });
  const client = new InstagramGraphClient({
    get: () => undefined,
  } as unknown as ConfigService);
  return { client, calls };
}

const auth = (c: Call) =>
  (c.init.headers as Record<string, string>).Authorization;
const ACCOUNTS = '/me/assigned_instagram_accounts';

describe('InstagramGraphClient', () => {
  afterEach(() => jest.restoreAllMocks());

  it('usa la cuenta compartida con la aplicación', async () => {
    const { client, calls } = setup({
      [ACCOUNTS]: { data: [{ id: '178', username: 'unaly.bodas' }] },
    });
    await expect(client.me('clave')).resolves.toEqual({
      igUserId: '178',
      username: 'unaly.bodas',
    });
    expect(calls[0].url.host).toBe('graph.facebook.com');
  });

  it('no elige por su cuenta si hay varias, ni sigue si no hay ninguna', async () => {
    const one = { id: '1', username: 'a' };
    await expect(
      setup({ [ACCOUNTS]: { data: [one, one] } }).client.me('clave'),
    ).rejects.toThrow('varias cuentas');
    await expect(
      setup({ [ACCOUNTS]: { data: [] } }).client.me('clave'),
    ).rejects.toThrow('ninguna cuenta');
  });

  it('pregunta la caducidad con las credenciales de la aplicación', async () => {
    const at = 1_800_000_000;
    const { client, calls } = setup({
      '/app': { id: '942' },
      '/debug_token': { data: { expires_at: at } },
    });
    await expect(client.expiry('clave', 'secreto')).resolves.toEqual(
      new Date(at * 1000),
    );
    expect(auth(calls[1])).toBe('Bearer 942|secreto');
  });

  it('entiende una clave que no caduca', async () => {
    const { client } = setup({
      '/app': { id: '942' },
      '/debug_token': { data: { expires_at: 0 } },
    });
    const at = await client.expiry('clave', 'secreto');
    expect(at.getUTCFullYear()).toBe(2100);
  });

  it('renueva la clave con las credenciales de la aplicación', async () => {
    const { client, calls } = setup({
      '/app': { id: '942' },
      '/oauth/access_token': { access_token: 'nueva', expires_in: 5184000 },
    });
    const r = await client.renew('clave', 'secreto');
    expect(r.accessToken).toBe('nueva');
    expect(Object.fromEntries(calls[1].url.searchParams)).toEqual({
      grant_type: 'fb_exchange_token',
      client_id: '942',
      client_secret: 'secreto',
      set_token_expires_in_60_days: 'true',
      fb_exchange_token: 'clave',
    });
  });
});
