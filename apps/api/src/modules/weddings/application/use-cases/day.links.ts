import type { ConfigService } from '@nestjs/config';

/**
 * El enlace de un proveedor. El token va detrás de `#`: el navegador no lo
 * manda al pedir la página, así que no queda en registros ni en la cabecera
 * Referer.
 */
export function supplierDayUrl(config: ConfigService, token: string): string {
  const own = config.get<string>('SUPPLIER_DAY_PUBLIC_URL');
  const rsvp = config.get<string>('RSVP_PUBLIC_URL');
  const base =
    own ??
    (rsvp
      ? new URL('/proveedor', rsvp).toString()
      : `${config.get<string>('APP_URL') ?? ''}/proveedor`);
  return `${base}#${token}`;
}
