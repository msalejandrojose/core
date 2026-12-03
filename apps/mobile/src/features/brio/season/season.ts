import { useEffect, useState } from 'react';
import { brioApi, type Season } from '../api';
import { SEASON_THEMES } from './season-themes';

/**
 * «Hasta el 6 de enero», «Solo hoy»… para el aviso de temporada. Las
 * estaciones duran meses: se dicen «de temporada», sin fecha.
 */
export function seasonWhen(season: Pick<Season, 'kind' | 'endsOn'>, today: string): string {
  if (season.kind === 'season') return 'De temporada';
  if (season.endsOn === today) return 'Solo hoy';
  const end = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(`${season.endsOn}T12:00:00Z`),
  );
  return `Hasta el ${end}`;
}

/** Temporadas ya pedidas, por día: cambia pocas veces al año, no hace falta volver a pedirla. */
const cache = new Map<string, Season | null>();

/** La temporada de un día (`YYYY-MM-DD`), o null mientras llega o si la API no responde. */
export function useSeason(day: string | null): Season | null {
  // Solo sirve para repintar cuando llega: el dato vive en `cache`.
  const [, setLoaded] = useState(0);
  useEffect(() => {
    if (!day || cache.has(day)) return;
    let alive = true;
    brioApi
      .season(day)
      .then((s) => {
        cache.set(day, s ?? null);
        if (alive) setLoaded((n) => n + 1);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [day]);
  return day ? (cache.get(day) ?? null) : null;
}

/** Colores de la temporada como variables, para el aviso y el bloque de «Añadir comida». */
export function seasonStyle(season: Pick<Season, 'code'>): React.CSSProperties {
  const t = SEASON_THEMES[season.code];
  return { '--season-bg': t.bg, '--season-ink': t.ink, '--season-accent': t.accent } as React.CSSProperties;
}
