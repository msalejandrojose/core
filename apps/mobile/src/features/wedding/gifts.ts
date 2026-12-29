import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { euros } from './format';
import { photoForm } from './site';
import { useLoad } from './use-load';

type S = components['schemas'];
export type GiftList = S['GiftListDto'];
export type Gift = S['GiftDto'];
export type Contribution = S['GiftContributionDto'];
export type GiftListPatch = S['UpdateGiftListDto'];
export type GiftBody = S['SaveGiftDto'];

const wedding = (id: string) => ({ params: { path: { id } } });
const item = (id: string, giftId: string) => ({
  params: { path: { id, giftId } },
});
const given = (id: string, contributionId: string) => ({
  params: { path: { id, contributionId } },
});

export function useGifts(weddingId: string | undefined) {
  return useLoad<GiftList>(weddingId, () =>
    apiClient.GET('/weddings/{id}/gifts', wedding(weddingId!)),
  );
}

export const saveGiftList = (weddingId: string, body: GiftListPatch) =>
  apiClient.PATCH('/weddings/{id}/gifts', { ...wedding(weddingId), body });

export const addGift = (weddingId: string, body: GiftBody) =>
  apiClient.POST('/weddings/{id}/gifts/items', { ...wedding(weddingId), body });

export const saveGift = (weddingId: string, giftId: string, body: GiftBody) =>
  apiClient.PUT('/weddings/{id}/gifts/items/{giftId}', {
    ...item(weddingId, giftId),
    body,
  });

export const putGiftFirst = (weddingId: string, giftId: string) =>
  apiClient.POST(
    '/weddings/{id}/gifts/items/{giftId}/first',
    item(weddingId, giftId),
  );

export const removeGift = (weddingId: string, giftId: string) =>
  apiClient.DELETE(
    '/weddings/{id}/gifts/items/{giftId}',
    item(weddingId, giftId),
  );

export const setGiftPhoto = async (
  weddingId: string,
  giftId: string,
  file: File,
) =>
  apiClient.PUT('/weddings/{id}/gifts/items/{giftId}/photo', {
    ...item(weddingId, giftId),
    ...(await photoForm(file)),
  });

export const removeGiftPhoto = (weddingId: string, giftId: string) =>
  apiClient.DELETE(
    '/weddings/{id}/gifts/items/{giftId}/photo',
    item(weddingId, giftId),
  );

export const markContribution = (
  weddingId: string,
  contributionId: string,
  body: S['MarkContributionDto'],
) =>
  apiClient.PATCH('/weddings/{id}/gifts/contributions/{contributionId}', {
    ...given(weddingId, contributionId),
    body,
  });

/** Los que apuntan ellos: un sobre, una vajilla… */
export const noteGift = (weddingId: string, body: S['NoteGiftDto']) =>
  apiClient.POST('/weddings/{id}/gifts/contributions', {
    ...wedding(weddingId),
    body,
  });

export const updateNoted = (
  weddingId: string,
  contributionId: string,
  body: S['NoteGiftDto'],
) =>
  apiClient.PUT('/weddings/{id}/gifts/contributions/{contributionId}', {
    ...given(weddingId, contributionId),
    body,
  });

export const removeContribution = (weddingId: string, contributionId: string) =>
  apiClient.DELETE(
    '/weddings/{id}/gifts/contributions/{contributionId}',
    given(weddingId, contributionId),
  );

// ── Textos ───────────────────────────────────────────────────────────────

export const METHOD_LABEL = {
  CASH: 'Sobre',
  BIZUM: 'Bizum',
  TRANSFER: 'Transferencia',
};

export const pendingOf = (l: GiftList) =>
  l.contributions.filter((c) => c.pending);

/** Resumen para la portada. */
export function giftsHint(l: GiftList | null): { text: string; hot: boolean } {
  if (!l) return { text: 'Para la luna de miel o la casa', hot: false };
  const pending = pendingOf(l).length;
  if (pending) return { text: `${pending} por comprobar`, hot: true };
  if (l.missing === 'GIFTS') return { text: 'Sin empezar', hot: false };
  if (l.missing === 'ACCOUNT') return { text: 'Falta la cuenta', hot: true };
  if (!l.isVisible) return { text: 'Falta publicar la web', hot: false };
  if (l.receivedCents)
    return { text: `${euros(l.receivedCents)} recibidos`, hot: false };
  return { text: 'La ven vuestros invitados', hot: false };
}

/** Cómo va un regalo, para la lista. */
export function giftNote(g: Gift): string {
  if (g.kind === 'THING')
    return g.takenBy
      ? `Lo regala: ${g.takenBy}`
      : 'Libre, lo compra una persona';
  if (g.priceCents === null)
    return g.raisedCents ? `${euros(g.raisedCents)}, sin límite` : 'Sin límite';
  return g.taken
    ? `Conseguido, ${euros(g.raisedCents)}`
    : `${euros(g.raisedCents)} de ${euros(g.priceCents)}`;
}

/** «1.250,50» → 125050; `null` si está vacío y `undefined` si no se entiende. */
export function centsOf(text: string): number | null | undefined {
  const clean = text.replace(/[\s€]/g, '');
  if (!clean) return null;
  // El punto separa los miles: «1.250» son mil doscientos cincuenta.
  if (!/^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(clean)) return undefined;
  const cents = Math.round(
    Number(clean.replace(/\./g, '').replace(',', '.')) * 100,
  );
  return cents >= 100 && cents <= 10_000_000 ? cents : undefined;
}

export const priceText = (cents: number | null) =>
  cents === null
    ? ''
    : (cents / 100).toFixed(cents % 100 ? 2 : 0).replace('.', ',');
