import type { ConfigService } from '@nestjs/config';
import type { MailerPort } from '../../../mailer/application/ports/mailer.port';
import type { UserRepositoryPort } from '../ports/user-repository.port';
import { RequestPasswordResetUseCase } from './request-password-reset.use-case';

async function linkFor(userType: string, env: Record<string, string>) {
  const send = jest.fn<Promise<void>, [{ text: string }]>(() =>
    Promise.resolve(),
  );
  await new RequestPasswordResetUseCase(
    {
      findByEmail: () =>
        Promise.resolve({ id: 'u', email: 'a@t.dev', userType }),
      updateTokens: () => Promise.resolve(),
    } as unknown as UserRepositoryPort,
    { send },
    { get: (k: string) => env[k] } as unknown as ConfigService,
  ).execute(' A@t.dev ');
  return /https?:\S+(?=\?token=\w+)/.exec(send.mock.calls[0][0].text)?.[0];
}

describe('RequestPasswordResetUseCase', () => {
  const env = {
    APP_URL: 'https://api.t.dev',
    MAGIC_LINK_APP_URL: 'https://app.t.dev/acceso',
    MAGIC_LINK_BACKOFFICE_URL: 'https://admin.t.dev/acceso',
  };

  it('lleva a la pantalla de la app o del backoffice, no a la API', async () => {
    expect(await linkFor('APP', env)).toBe('https://app.t.dev/reset-password');
    expect(await linkFor('BACKOFFICE', env)).toBe(
      'https://admin.t.dev/reset-password',
    );
  });

  it('sin esas direcciones usa APP_URL, como antes', async () => {
    expect(await linkFor('APP', { APP_URL: env.APP_URL })).toBe(
      'https://api.t.dev/auth/reset-password',
    );
  });
});
