/** Palabras de una búsqueda, sin los nexos entre los dos nombres. */
export function searchWords(q: string | undefined): string[] {
  return (q ?? '').split(/[\s&]+/).filter((w) => w && !/^[ye]$/i.test(w));
}
