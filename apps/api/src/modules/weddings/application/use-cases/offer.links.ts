type Config = { get<T>(key: string): T | undefined };

/**
 * La página del presupuesto en la web pública (`RSVP_PUBLIC_URL` apunta a una
 * de ellas). El código va detrás de # para que no llegue a los registros.
 */
export function offerUrl(config: Config, token: string): string {
  return `${offerPage(config, 'presupuesto')}#${token}`;
}

/** Una página de la web pública. */
export function offerPage(config: Config, page: string): string {
  const rsvp = config.get<string>('RSVP_PUBLIC_URL');
  return rsvp
    ? new URL(`/${page}`, rsvp).toString()
    : `${config.get<string>('APP_URL') ?? ''}/${page}`;
}

/** "Presupuesto Finca El Olivar - Berta y Gael.pdf" */
export function offerFileName(
  o: { coupleNames: string; venue: { name: string } },
  signed: boolean,
): string {
  const name = `Presupuesto ${o.venue.name} - ${o.coupleNames}${signed ? ' (firmado)' : ''}`;
  return `${name.replace(/[\\/:*?"<>|\p{Cc}]/gu, ' ').slice(0, 150)}.pdf`;
}
