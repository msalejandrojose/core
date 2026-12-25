type Config = { get<T>(key: string): T | undefined };

/** Páginas de la web pública; `RSVP_PUBLIC_URL` apunta a una de ellas. */
function webUrl(config: Config, path: string): string {
  const rsvp = config.get<string>('RSVP_PUBLIC_URL');
  return rsvp
    ? new URL(path, rsvp).toString()
    : `${config.get<string>('APP_URL') ?? ''}${path}`;
}

/** El token va detrás de # para que no llegue a los registros. */
export const guestSurveyUrl = (config: Config, token: string) =>
  `${webUrl(config, '/encuesta')}#${token}`;

export const venueReviewsUrl = (config: Config, slug: string) =>
  webUrl(config, `/resenas/${encodeURIComponent(slug)}`);
