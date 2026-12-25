/** Cabecera para bajar un fichero con su nombre, también con acentos. */
export const attachment = (name: string) =>
  `attachment; filename="${name
    .normalize('NFD')
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/["\\]/g, '')}"; filename*=UTF-8''${encodeURIComponent(name)}`;
