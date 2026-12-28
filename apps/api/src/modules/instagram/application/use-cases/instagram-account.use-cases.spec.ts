import { createHmac } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import type { InstagramGraphPort } from '../ports/instagram-graph.port';
import type {
  Account,
  InstagramRepositoryPort,
} from '../ports/instagram-repository.port';
import { InstagramAccountUseCases } from './instagram-account.use-cases';

const DAY = 24 * 3600_000;
const NOW = new Date('2027-01-10T10:00:00Z');
const account = (over: Partial<Account> = {}): Account => ({
  igUserId: 'ig',
  username: 'unaly',
  accessToken: 'vieja',
  tokenExpiresAt: new Date(NOW.getTime() + 20 * DAY),
  appSecret: 'secreto',
  lastError: null,
  tokenTriedAt: new Date(NOW.getTime() - 2 * DAY),
  ...over,
});

function setup(a: Account | null) {
  const repo = {
    account: jest.fn().mockResolvedValue(a),
    renewToken: jest.fn(),
    renewFailed: jest.fn(),
  };
  const graph = {
    renew: jest
      .fn()
      .mockResolvedValue({ accessToken: 'nueva', expiresAt: NOW }),
  };
  const useCase = new InstagramAccountUseCases(
    repo as unknown as InstagramRepositoryPort,
    graph as unknown as InstagramGraphPort,
    { getOrThrow: () => 'jwt' } as unknown as ConfigService,
  );
  return { useCase, repo, graph };
}

describe('InstagramAccountUseCases', () => {
  it('solo acepta avisos firmados con el secreto de la app', () => {
    const { useCase } = setup(null);
    const raw = Buffer.from('{"a":1}');
    const sign = (secret: string) =>
      `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`;
    expect(useCase.signed(account(), raw, sign('secreto'))).toBe(true);
    expect(useCase.signed(account(), raw, sign('otro'))).toBe(false);
    expect(useCase.signed(account(), raw, 'sha256=zz')).toBe(false);
    expect(useCase.signed(account(), raw)).toBe(false);
  });

  it('renueva la clave cuando le queda menos de un mes', async () => {
    const t = setup(account());
    await t.useCase.renewIfDue(NOW);
    expect(t.repo.renewToken).toHaveBeenCalledWith('nueva', NOW, NOW);
  });

  it('no la renueva si le queda mucho o ya lo ha intentado hoy', async () => {
    for (const over of [
      { tokenExpiresAt: new Date(NOW.getTime() + 50 * DAY) },
      { tokenTriedAt: new Date(NOW.getTime() - DAY / 2) },
    ]) {
      const t = setup(account(over));
      await t.useCase.renewIfDue(NOW);
      expect(t.graph.renew).not.toHaveBeenCalled();
    }
  });

  it('si no puede renovarla, lo dice en el panel', async () => {
    const t = setup(account());
    t.graph.renew.mockRejectedValue(new Error('no'));
    await t.useCase.renewIfDue(NOW);
    expect(t.repo.renewFailed).toHaveBeenCalled();
  });
});
