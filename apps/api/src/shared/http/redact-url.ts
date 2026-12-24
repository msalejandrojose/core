/**
 * Quita de una ruta (o de un texto que la contenga) los valores que dan acceso
 * por sí solos, para que no acaben en los registros: el token de una
 * invitación de boda, el de un dispositivo o los de `?token=` y similares.
 */
export function redactUrl(text: string): string {
  return text
    .replace(/(\/(?:rsvp|me\/devices)\/)[^/?#\s"'`]+/gi, '$1***')
    .replace(
      /([?&][\w-]*(?:token|code|secret|signature)=)[^&#\s"'`]+/gi,
      '$1***',
    );
}
