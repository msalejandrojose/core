// Textos legales publicados (`GET /wedding-legal/documents/:kind`), sin login.
import { getApiUrl } from './api';

export type LegalKind = 'TERMS' | 'PRIVACY' | 'NOTICE' | 'DPA' | 'RETENTION';

/** Página de cada texto: la misma dirección que pone la API en sus emails. */
export const LEGAL_PAGES: { slug: string; kind: LegalKind; title: string }[] = [
  { slug: 'condiciones', kind: 'TERMS', title: 'Condiciones de uso' },
  { slug: 'privacidad', kind: 'PRIVACY', title: 'Política de privacidad' },
  { slug: 'aviso-legal', kind: 'NOTICE', title: 'Aviso legal' },
  {
    slug: 'encargo',
    kind: 'DPA',
    title: 'Acuerdo de encargo de tratamiento',
  },
  {
    slug: 'conservacion',
    kind: 'RETENTION',
    title: 'Conservación y borrado de datos',
  },
];

export interface LegalBlock {
  type: 'HEADING' | 'PARAGRAPH' | 'ITEM';
  text: string;
}

export interface LegalDocument {
  title: string;
  version: number;
  publishedAt: string;
  blocks: LegalBlock[];
  /** La versión anunciada que la va a sustituir. */
  next: {
    version: number;
    effectiveAt: string;
    changeNote: string | null;
    blocks: LegalBlock[];
  } | null;
}

/** El texto publicado, o `null` si todavía no lo está. */
export async function fetchLegal(
  kind: LegalKind,
): Promise<LegalDocument | null> {
  const res = await fetch(`${getApiUrl()}/wedding-legal/documents/${kind}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status}`);
  return res.json() as Promise<LegalDocument>;
}
