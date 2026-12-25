/** `MAGIC_LINK_APP_URL` apunta a la página de acceso: vale su origen. */
export function coupleAppUrl(
  config: { get<T>(key: string): T | undefined },
  path: string,
): string {
  const base =
    config.get<string>('MAGIC_LINK_APP_URL') ??
    config.get<string>('APP_URL') ??
    'http://localhost:3000';
  return new URL(path, base).toString();
}
