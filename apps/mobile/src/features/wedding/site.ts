import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { API_BASE_URL } from '@/api/config';
import { shrinkPhoto } from '@/lib/shrink-photo';
import { useLoad } from './use-load';

type S = components['schemas'];
export type Site = S['SiteSettingsDto'];
export type SitePatch = S['UpdateSiteDto'];
export type SitePhoto = S['SitePhotoDto'];
export type SiteChoices = S['SiteChoicesDto'];
export type SiteStyle = Site['style'];

const wedding = (id: string) => ({ params: { path: { id } } });

export function useSite(weddingId: string | undefined) {
  return useLoad<Site>(weddingId, () =>
    apiClient.GET('/weddings/{id}/site', wedding(weddingId!)),
  );
}

export function saveSite(weddingId: string, body: SitePatch) {
  return apiClient.PATCH('/weddings/{id}/site', {
    ...wedding(weddingId),
    body,
  });
}

export function useChoices(weddingId: string | undefined) {
  return useLoad<SiteChoices>(weddingId, () =>
    apiClient.GET('/weddings/{id}/site/choices', wedding(weddingId!)),
  );
}

export function removeAccount(weddingId: string, guestId: string) {
  return apiClient.DELETE('/weddings/{id}/site/accounts/{guestId}', {
    params: { path: { id: weddingId, guestId } },
  });
}

// ── Fotos ────────────────────────────────────────────────────────────────

/** Los dos tamaños, listos para mandar. Falla si el fichero no es una foto. */
export async function photoForm(file: File) {
  const { photo, thumb } = await shrinkPhoto(file);
  const form = new FormData();
  form.append('photo', photo, 'foto.jpg');
  form.append('thumb', thumb, 'mini.jpg');
  // Con ficheros, el cuerpo lo pone el navegador.
  return { body: {} as never, bodySerializer: () => form };
}

export async function addPhoto(weddingId: string, file: File) {
  return apiClient.POST('/weddings/{id}/site/photos', {
    ...wedding(weddingId),
    ...(await photoForm(file)),
  });
}

export async function setCover(weddingId: string, file: File) {
  return apiClient.PUT('/weddings/{id}/site/cover', {
    ...wedding(weddingId),
    ...(await photoForm(file)),
  });
}

export function removeCover(weddingId: string) {
  return apiClient.DELETE('/weddings/{id}/site/cover', wedding(weddingId));
}

const photoPath = (id: string, photoId: string) => ({
  params: { path: { id, photoId } },
});

export function updatePhoto(
  weddingId: string,
  photoId: string,
  body: S['UpdateSitePhotoDto'],
) {
  return apiClient.PATCH('/weddings/{id}/site/photos/{photoId}', {
    ...photoPath(weddingId, photoId),
    body,
  });
}

export function deletePhoto(weddingId: string, photoId: string) {
  return apiClient.DELETE(
    '/weddings/{id}/site/photos/{photoId}',
    photoPath(weddingId, photoId),
  );
}

/** En local la API da direcciones suyas, sin el dominio. */
export const photoUrl = (url: string) =>
  url.startsWith('http') ? url : `${API_BASE_URL}${url}`;

// ── Textos ───────────────────────────────────────────────────────────────

/** Resumen para la portada. */
export function siteHint(s: Site | null): string {
  if (!s) return 'Para vuestros invitados';
  if (!s.isPublished) return 'Sin publicar';
  if (!s.accounts) return 'Publicada';
  return `Publicada · ${s.accounts} ${s.accounts === 1 ? 'cuenta' : 'cuentas'}`;
}

/** Lo que va delante del nombre de la boda: `unaly.example/boda/`. */
export const siteBase = (s: Site) =>
  s.url.replace(/^https?:\/\//, '').slice(0, -s.slug.length);

/** Lo que se escribe, tal como quedará en la dirección. */
export const typedSlug = (v: string) =>
  v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-/, '')
    .slice(0, 60);

export type ChoiceFilter = 'ALL' | 'NONE' | (string & {});

/** Cuántos hay en cada menú, para los filtros. */
export function choiceFilters(
  c: SiteChoices,
): { key: ChoiceFilter; label: string }[] {
  const count = (menuId: string | null) =>
    c.guests.filter((g) => g.menuId === menuId).length;
  const none = count(null);
  return [
    { key: 'ALL', label: 'Todos' },
    ...c.menus
      .map((m) => ({ key: m.id, label: m.name, n: count(m.id) }))
      .filter((m) => m.n)
      .map(({ key, label, n }) => ({ key, label: `${label} ${n}` })),
    ...(none ? [{ key: 'NONE', label: `Sin elegir ${none}` }] : []),
  ];
}

export const filterChoices = (c: SiteChoices, by: ChoiceFilter) =>
  c.guests.filter(
    (g) => by === 'ALL' || (by === 'NONE' ? !g.menuId : g.menuId === by),
  );
