import { User } from '../../domain/entities/user.entity';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error';
import type { PasswordHasherPort } from '../ports/password-hasher.port';
import type { TokenIssuerPort } from '../ports/token-issuer.port';
import type { UserRepositoryPort } from '../ports/user-repository.port';
import { LoginUseCase } from './login.use-case';

const user = new User(
  'u1',
  'lucia@ejemplo.test',
  'hash',
  'Lucía',
  'Olmo',
  'APP',
  true,
  null,
  new Date('2026-01-01T00:00:00.000Z'),
  new Date('2026-01-01T00:00:00.000Z'),
);

function setup(passwordOk: boolean) {
  const touchLastLogin = jest.fn().mockResolvedValue(undefined);
  const users = {
    findByEmail: jest.fn().mockResolvedValue(user),
    touchLastLogin,
  } as unknown as UserRepositoryPort;
  const hasher = {
    verify: jest.fn().mockResolvedValue(passwordOk),
  } as unknown as PasswordHasherPort;
  const tokens = {
    issue: jest.fn().mockResolvedValue('jwt'),
  } as unknown as TokenIssuerPort;
  return { login: new LoginUseCase(users, hasher, tokens), touchLastLogin };
}

describe('LoginUseCase', () => {
  it('apunta la última entrada al acertar la contraseña', async () => {
    const { login, touchLastLogin } = setup(true);
    await login.execute({ email: user.email, password: 'x' });
    expect(touchLastLogin).toHaveBeenCalledWith('u1');
  });

  it('no la apunta si la contraseña falla', async () => {
    const { login, touchLastLogin } = setup(false);
    await expect(
      login.execute({ email: user.email, password: 'x' }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(touchLastLogin).not.toHaveBeenCalled();
  });
});
