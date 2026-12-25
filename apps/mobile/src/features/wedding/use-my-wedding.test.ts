import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/api/client', () => ({
  apiClient: { GET: vi.fn() },
  onLegalPending: vi.fn(),
}));

import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/auth.store';
import { useWeddingStore } from './use-my-wedding';

const GET = (apiClient as unknown as { GET: ReturnType<typeof vi.fn> }).GET;
const login = (id: string) =>
  useAuthStore.setState({ user: { id } as never, isAuthenticated: true });
const wedding = (id: string) => (path: string) =>
  Promise.resolve({
    data:
      path === '/weddings/me'
        ? {
            profiles: ['COUPLE'],
            weddings: [{ id }],
            legal: { pending: [], retentionDays: null },
          }
        : { id, title: id },
  });

describe('useWeddingStore', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: null });
    useWeddingStore.setState({
      state: { status: 'loading' },
      legal: null,
      loading: null,
    });
    GET.mockReset();
  });

  it('al cerrar sesión no queda la boda anterior', async () => {
    login('a');
    GET.mockImplementation(wedding('boda-a'));
    await useWeddingStore.getState().load();
    expect(useWeddingStore.getState().state.status).toBe('ok');
    useAuthStore.getState().logout();
    expect(useWeddingStore.getState().state).toEqual({ status: 'loading' });
  });

  it('con textos por aceptar no carga la boda; al aceptarlos, sí', async () => {
    login('a');
    const legal = { pending: [{ id: 'd1' }], retentionDays: 30 };
    GET.mockResolvedValue({
      data: { profiles: ['COUPLE'], weddings: [{ id: 'boda-a' }], legal },
    });
    await useWeddingStore.getState().load();
    expect(GET).toHaveBeenCalledTimes(1);
    expect(useWeddingStore.getState()).toMatchObject({
      legal,
      state: { status: 'loading' },
    });
    GET.mockImplementation(wedding('boda-a'));
    await useWeddingStore.getState().load(true);
    expect(useWeddingStore.getState()).toMatchObject({
      legal: null,
      state: { status: 'ok' },
    });
  });

  it('una carga a medias de la cuenta anterior no pisa a la nueva', async () => {
    login('a');
    let release = () => {};
    GET.mockImplementation(async (path: string) => {
      await new Promise<void>((r) => (release = r));
      return wedding('boda-a')(path);
    });
    const old = useWeddingStore.getState().load();
    login('b');
    GET.mockImplementation(wedding('boda-b'));
    await useWeddingStore.getState().load();
    release();
    await old;
    expect(useWeddingStore.getState().state).toMatchObject({
      status: 'ok',
      wedding: { id: 'boda-b' },
    });
  });
});
