import { useCallback, useRef, useEffect } from 'react';
import { useIonViewWillEnter } from '@ionic/react';
import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { euros, longDay } from './format';
import type { Tone } from './ui';
import { useLoad } from './use-load';

type S = components['schemas'];
export type Agreement = S['WeddingAgreementDto'];
export type AgreementItem = S['AgreementItemDto'];
export type AgreementItemBody = S['SaveAgreementItemDto'];
export type Section = AgreementItem['section'];

export const SECTIONS: { id: Section; title: string; example: string }[] = [
  {
    id: 'INCLUDED',
    title: 'Qué incluye',
    example: 'Cinco horas de música y las luces',
  },
  { id: 'EXTRA', title: 'Se paga aparte', example: 'Cada hora de más' },
  {
    id: 'DEADLINE',
    title: 'Pagos y fechas',
    example: 'Último día para cambiar el número de invitados',
  },
  {
    id: 'OTHER',
    title: 'Otras condiciones',
    example: 'Si llueve, se monta en el salón sin coste',
  },
];

export const STATE: Record<Agreement['state'], { label: string; tone: Tone }> =
  {
    DRAFT: { label: 'Sin mandar', tone: 'neutral' },
    SENT: { label: 'Falta su sí', tone: 'blue' },
    ASKED: { label: 'Pide un cambio', tone: 'amber' },
    CHANGED: { label: 'Falta mandarlo otra vez', tone: 'amber' },
    AGREED: { label: 'Confirmado por los dos', tone: 'green' },
  };

/** Al volver a la pantalla se mira otra vez: puede haber contestado. */
function useFresh<T extends { reload: () => Promise<void> }>(loaded: T): T {
  const latest = useRef(loaded.reload);
  useEffect(() => {
    latest.current = loaded.reload;
  });
  useIonViewWillEnter(useCallback(() => void latest.current(), []));
  return loaded;
}

export const useAgreements = (weddingId: string | undefined) =>
  useFresh(
    useLoad<Agreement[]>(weddingId, () =>
      apiClient.GET('/weddings/{id}/agreements', {
        params: { path: { id: weddingId! } },
      }),
    ),
  );

export const useAgreement = (agreementId: string) =>
  useFresh(
    useLoad<Agreement>(agreementId, () =>
      apiClient.GET('/wedding-agreements/{agreementId}', one(agreementId)),
    ),
  );

const one = (agreementId: string) => ({ params: { path: { agreementId } } });
const itemOf = (agreementId: string, itemId: string) => ({
  params: { path: { agreementId, itemId } },
});

export const createAgreement = (
  weddingId: string,
  body: S['NewAgreementDto'],
) =>
  apiClient.POST('/weddings/{id}/agreements', {
    params: { path: { id: weddingId } },
    body,
  });
export const saveAgreement = (id: string, body: S['SaveAgreementDto']) =>
  apiClient.PATCH('/wedding-agreements/{agreementId}', { ...one(id), body });
export const removeAgreement = (id: string) =>
  apiClient.DELETE('/wedding-agreements/{agreementId}', one(id));
export const sendAgreement = (a: Agreement) =>
  apiClient.POST('/wedding-agreements/{agreementId}/send', {
    ...one(a.id),
    body: { revision: a.revision },
  });
export const saveAgreementItem = (
  id: string,
  itemId: string | null,
  body: AgreementItemBody,
) =>
  itemId
    ? apiClient.PUT('/wedding-agreements/{agreementId}/items/{itemId}', {
        ...itemOf(id, itemId),
        body,
      })
    : apiClient.POST('/wedding-agreements/{agreementId}/items', {
        ...one(id),
        body,
      });
export const removeAgreementItem = (id: string, itemId: string) =>
  apiClient.DELETE(
    '/wedding-agreements/{agreementId}/items/{itemId}',
    itemOf(id, itemId),
  );

/** "1.500 € · 1 de marzo de 2027" */
export const itemDetails = (
  i: Pick<AgreementItem, 'amountCents' | 'dueDate'>,
): string =>
  [
    i.amountCents === null ? null : euros(i.amountCents),
    i.dueDate && longDay(i.dueDate),
  ]
    .filter(Boolean)
    .join(' · ');

/** Lo que se le escribe al proveedor, según si ya lo había visto. */
export function messageFor(a: Agreement): string {
  const again = a.events.some((e) => e.kind === 'CHANGED');
  return [
    `Hola, ${a.name}.`,
    again
      ? 'Hemos cambiado algo de lo acordado para nuestra boda. ¿Nos confirmas que ahora está bien?'
      : 'Hemos puesto por escrito lo que hablamos para nuestra boda. ¿Nos confirmas que está bien? Si algo no es así, lo puedes decir ahí mismo.',
    a.url,
  ].join('\n\n');
}

/** Con móvil de España o con prefijo se abre su chat; si no, se elige allí. */
export function whatsappUrl(phone: string | null, text: string): string {
  const digits = (phone ?? '').replace(/[^\d+]/g, '').replace(/^00/, '+');
  const to = /^[67]\d{8}$/.test(digits)
    ? `34${digits}`
    : /^\+\d{8,15}$/.test(digits)
      ? digits.slice(1)
      : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

export const pendingAgreements = (all: Agreement[]) =>
  all.filter((a) => a.state !== 'AGREED').length;
