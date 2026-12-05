import { useCallback, useEffect, useState } from 'react';
import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';

export type GuestList = components['schemas']['GuestListDto'];
export type GuestGroup = components['schemas']['GuestGroupDto'];
export type Guest = components['schemas']['GuestDto'];

/** Invitados de la boda de los novios, con recarga tras cada cambio. */
export function useGuests(weddingId: string | undefined) {
  const [data, setData] = useState<GuestList | null>(null);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    if (!weddingId) return;
    const { data: list, error: err } = await apiClient.GET(
      '/weddings/{id}/guests',
      { params: { path: { id: weddingId } } },
    );
    if (err || !list) setError(true);
    else {
      setError(false);
      setData(list);
    }
  }, [weddingId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, reload };
}

/** Una persona por línea; "(niño)" o "(bebé)" al final marca la edad. */
export function parsePeople(text: string) {
  return text
    .split(/\r?\n|,/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = /\s*\((niñ[oa]|bebé|bebe)\)\s*$/i.exec(line);
      const clean = line.replace(/\s*\((niñ[oa]|bebé|bebe)\)\s*$/i, '');
      const [firstName, ...rest] = clean.split(/\s+/);
      return {
        firstName,
        lastName: rest.join(' ') || null,
        ageGroup: (m
          ? /beb/i.test(m[1])
            ? 'BABY'
            : 'CHILD'
          : 'ADULT') as Guest['ageGroup'],
      };
    });
}

export const RSVP_LABEL: Record<Guest['rsvpStatus'], string> = {
  PENDING: 'Sin respuesta',
  ATTENDING: 'Asiste',
  DECLINED: 'No asiste',
};
