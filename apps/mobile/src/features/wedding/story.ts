import { daysUntil, parseDay } from './format';
import type { Story } from './story-draw';

export type StoryKind = 'ANNOUNCE' | 'COUNTDOWN' | 'MARRIED' | 'THANKS';

export const STORY_NAMES: Record<StoryKind, string> = {
  ANNOUNCE: 'Nos casamos',
  COUNTDOWN: 'Cuenta atrás',
  MARRIED: 'El día después',
  THANKS: 'Gracias',
};

export const STORY_KINDS = Object.keys(STORY_NAMES) as StoryKind[];

/** Fotos que caben en cada historia. */
export const STORY_PHOTOS: Record<StoryKind, number> = {
  ANNOUNCE: 0,
  COUNTDOWN: 0,
  MARRIED: 1,
  THANKS: 3,
};

/** Días que faltan; negativo si ya ha pasado y `null` sin fecha. */
export const daysTo = (date: string | null | undefined) =>
  date ? daysUntil(date) : null;

/** Las que tienen sentido hoy: antes de la boda unas y después otras. */
export function kindsNow(days: number | null): StoryKind[] {
  if (days === null) return ['ANNOUNCE'];
  return days >= 0 ? ['ANNOUNCE', 'COUNTDOWN'] : ['MARRIED', 'THANKS'];
}

/** Con la que se abre la pantalla. */
export function defaultKind(days: number | null, photos: number): StoryKind {
  if (days === null || days > 100) return 'ANNOUNCE';
  if (days >= 0) return 'COUNTDOWN';
  return days < -7 && photos > 0 ? 'THANKS' : 'MARRIED';
}

/** La que han pedido, si toca hoy; si no, la de siempre. */
export const openKind = (
  days: number | null,
  photos: number,
  wanted: string | null,
): StoryKind =>
  kindsNow(days).find((k) => k === wanted) ?? defaultKind(days, photos);

export interface StoryOffer {
  kind: StoryKind;
  /** Lo que se recuerda si dicen que no. */
  key: string;
  text: string;
}

/** Días en los que se propone la cuenta atrás, con margen por si no entran. */
const COUNTDOWNS: { key: string; from: number; to: number }[] = [
  { key: 'd100', from: 100, to: 97 },
  { key: 'd30', from: 30, to: 28 },
  { key: 'd7', from: 7, to: 6 },
  { key: 'd1', from: 1, to: 1 },
];

/** La historia que toca ofrecer en Inicio, si toca alguna. */
export function storyOffer({
  days,
  published,
  photos,
  seen,
}: {
  days: number | null;
  /** Ya han enseñado la web: la boda no es un secreto. */
  published: boolean;
  photos: number;
  seen: string[];
}): StoryOffer | null {
  if (days === null) return null;
  const offer = ((): StoryOffer | null => {
    if (days > 100)
      return published
        ? {
            kind: 'ANNOUNCE',
            key: 'announce',
            text: 'Os hemos preparado una historia para anunciar la boda.',
          }
        : null;
    if (days >= 0) {
      const now = COUNTDOWNS.find((c) => days <= c.from && days >= c.to);
      return now
        ? {
            kind: 'COUNTDOWN',
            key: now.key,
            text:
              days === 1
                ? 'Os hemos preparado la historia de la víspera.'
                : `Os hemos preparado la historia de los ${days} días.`,
          }
        : null;
    }
    if (days >= -7)
      return {
        kind: 'MARRIED',
        key: 'married',
        text: 'Os hemos preparado una historia para contar que ya os habéis casado.',
      };
    if (days >= -45 && photos > 0)
      return {
        kind: 'THANKS',
        key: 'thanks',
        text: 'Os hemos preparado una historia para dar las gracias, con fotos de vuestro álbum.',
      };
    return null;
  })();
  return offer && !seen.includes(offer.key) ? offer : null;
}

/** "12 de diciembre"; con el año si no es el de ahora. */
export function storyDay(date: string, now = new Date()): string {
  const d = parseDay(date);
  return d.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
}

/** El dominio que se lee en la firma. */
export function storyHost(siteUrl: string | undefined): string {
  try {
    return new URL(siteUrl ?? '').host;
  } catch {
    return 'unaly.ajly.online';
  }
}

/** La historia con lo que ya se sabe de la boda, sin lugar ni fotos. */
export function weddingStory(
  wedding: { title: string; date: string | null },
  kind: StoryKind,
  siteUrl: string | undefined,
): Story {
  return {
    kind,
    names: wedding.title,
    day: wedding.date ? storyDay(wedding.date) : null,
    days: daysTo(wedding.date),
    place: null,
    sign: storyHost(siteUrl),
    photos: [],
  };
}

// ── Lo que ya han dicho que no (o ya han hecho) ──────────────────────────

const seenKey = (weddingId: string) => `unaly.stories.${weddingId}`;

export function readSeen(weddingId: string): string[] {
  try {
    const v: unknown = JSON.parse(
      localStorage.getItem(seenKey(weddingId)) ?? '[]',
    );
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function markSeen(weddingId: string, key: string): string[] {
  const seen = [...new Set([...readSeen(weddingId), key])];
  try {
    localStorage.setItem(seenKey(weddingId), JSON.stringify(seen));
  } catch {
    // Sin sitio o en privado: se volverá a ofrecer.
  }
  return seen;
}
