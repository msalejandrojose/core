import { afterEach, describe, expect, it, vi } from 'vitest';
import { safeFetch } from './client';

describe('safeFetch', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sin red responde un error con mensaje en vez de lanzar', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    const res = await safeFetch(new Request('http://api.test/x'));
    expect(res.ok).toBe(false);
    expect(res.status).toBe(503);
    expect(((await res.json()) as { message: string }).message).toMatch(/conexión/);
  });

  it('con red devuelve la respuesta tal cual', async () => {
    const real = new Response('{}', { status: 200 });
    vi.stubGlobal('fetch', () => Promise.resolve(real));
    expect(await safeFetch(new Request('http://api.test/x'))).toBe(real);
  });
});
