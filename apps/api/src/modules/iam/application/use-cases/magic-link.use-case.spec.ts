/* eslint-disable @typescript-eslint/require-await, @typescript-eslint/unbound-method -- dobles de prueba con jest.fn */
import type { ConfigService } from '@nestjs/config';
import type { MailerPort } from '../../../mailer/application/ports/mailer.port';
import { User } from '../../domain/entities/user.entity';
import { sha256Hex } from '../../domain/services/oauth';
import type { TokenIssuerPort } from '../ports/token-issuer.port';
import type { UserRepositoryPort } from '../ports/user-repository.port';
import { MagicLinkUseCase } from './magic-link.use-case';

function makeUser(
  type: 'APP' | 'BACKOFFICE',
  expiresAt: Date | null,
  active = true,
) {
  const now = new Date();
  return new User(
    'u1',
    'lucia@correo.es',
    null,
    'Lucía',
    null,
    type,
    active,
    null,
    now,
    now,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    expiresAt,
  );
}

function setup(user: User | null) {
  let storedHash: string | null = null;
  const users = {
    findByEmail: jest.fn(async () => user),
    findByMagicLinkTokenHash: jest.fn(async (h: string) =>
      h === storedHash ? user : null,
    ),
    setMagicLink: jest.fn(async (_id: string, h: string | null) => {
      storedHash = h;
    }),
    touchLastLogin: jest.fn(),
  } as unknown as UserRepositoryPort;
  const tokens = {
    issue: jest.fn(async () => 'jwt'),
    verify: jest.fn(),
  } as TokenIssuerPort;
  const mailer = { send: jest.fn() } as unknown as MailerPort;
  const env: Record<string, string> = {
    MAGIC_LINK_APP_URL: 'https://app.bodas.es/acceso/',
    MAGIC_LINK_BACKOFFICE_URL: 'https://admin.bodas.es/acceso',
  };
  const config = { get: (k: string) => env[k] } as unknown as ConfigService;
  return {
    uc: new MagicLinkUseCase(users, tokens, mailer, config),
    users,
    mailer,
  };
}

const tokenOf = (url: string) =>
  decodeURIComponent(new URL(url).searchParams.get('token')!);

describe('MagicLinkUseCase', () => {
  it('manda a los usuarios de la app a la URL de la app y guarda solo el hash', async () => {
    const user = makeUser('APP', null);
    const { uc, users, mailer } = setup(user);
    const url = await uc.send(user, {
      subject: 's',
      title: 't',
      intro: 'i',
      cta: 'c',
    });
    expect(url.startsWith('https://app.bodas.es/acceso?token=')).toBe(true);
    expect(users.setMagicLink).toHaveBeenCalledWith(
      'u1',
      sha256Hex(tokenOf(url)),
      expect.any(Date),
    );
    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'lucia@correo.es' }),
    );
  });

  it('el backoffice va a su propia URL', async () => {
    const user = makeUser('BACKOFFICE', null);
    const { uc } = setup(user);
    const url = await uc.send(user, {
      subject: 's',
      title: 't',
      intro: 'i',
      cta: 'c',
    });
    expect(url.startsWith('https://admin.bodas.es/acceso?token=')).toBe(true);
  });

  it('no dice si el email existe', async () => {
    const { uc, mailer } = setup(null);
    await expect(uc.request('nadie@correo.es')).resolves.toBeUndefined();
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('canjea un enlace vigente una sola vez', async () => {
    const user = makeUser('APP', new Date(Date.now() + 60_000));
    const { uc, users } = setup(user);
    const url = await uc.send(user, {
      subject: 's',
      title: 't',
      intro: 'i',
      cta: 'c',
    });
    const res = await uc.verify(tokenOf(url));
    expect(res.accessToken).toBe('jwt');
    expect(users.setMagicLink).toHaveBeenLastCalledWith('u1', null, null);
    await expect(uc.verify(tokenOf(url))).rejects.toMatchObject({
      code: 'INVALID_TOKEN',
    });
  });

  it('rechaza un enlace caducado', async () => {
    const user = makeUser('APP', new Date(Date.now() - 1000));
    const { uc } = setup(user);
    const url = await uc.send(user, {
      subject: 's',
      title: 't',
      intro: 'i',
      cta: 'c',
    });
    await expect(uc.verify(tokenOf(url))).rejects.toMatchObject({
      code: 'INVALID_TOKEN',
    });
  });
});
