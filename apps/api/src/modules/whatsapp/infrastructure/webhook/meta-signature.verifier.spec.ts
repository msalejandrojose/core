import { createHmac } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { MetaSignatureVerifier } from './meta-signature.verifier';

function config(values: Record<string, string | undefined>): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

describe('MetaSignatureVerifier', () => {
  const body = '{"entry":[]}';
  const secret = 'app-secret';
  const signature = `sha256=${createHmac('sha256', secret).update(body, 'utf8').digest('hex')}`;

  it('sin secreto en dev/CI, la verificación queda desactivada (acepta todo)', () => {
    const verifier = new MetaSignatureVerifier(
      config({ NODE_ENV: 'development' }),
    );
    expect(verifier.verify(body)).toBe(true);
  });

  it('sin secreto en producción, rechaza todo', () => {
    const verifier = new MetaSignatureVerifier(
      config({ NODE_ENV: 'production' }),
    );
    expect(verifier.verify(body, signature)).toBe(false);
  });

  it('con secreto, acepta la firma válida y rechaza la inválida', () => {
    const verifier = new MetaSignatureVerifier(
      config({ NODE_ENV: 'production', WHATSAPP_APP_SECRET: secret }),
    );
    expect(verifier.verify(body, signature)).toBe(true);
    expect(verifier.verify(body, 'sha256=00')).toBe(false);
    expect(verifier.verify(body)).toBe(false);
  });
});
