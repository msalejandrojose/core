import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import type { WeddingContext } from '../api';
import { formatEuros, type Tone } from '../format';

type S = components['schemas'];
export type Offer = S['OfferDto'];
export type OfferListItem = S['OfferListItemDto'];
export type OfferState = Offer['state'];
export type OfferLine = S['OfferLineDto'];
export type OfferEvent = S['OfferEventDto'];
export type OfferInput = Omit<S['CreateOfferDto'], 'venueId'>;
export type OfferPricing = S['OfferPricingDto'];
export type SaveOfferPricing = S['SaveOfferPricingDto'];
export type SignatureNeed = OfferPricing['needs'][number];

const KEY = ['weddings', 'offers'] as const;
const offerKey = (id: string) => [...KEY, 'one', id] as const;
const pricingKey = (venueId: string) => [...KEY, 'pricing', venueId] as const;

/**
 * La finca cuyos presupuestos se ven: la de `?finca=` o, si no, la primera que
 * gestiona la cuenta.
 */
export function useOfferVenue(ctx: WeddingContext) {
  const [params] = useSearchParams();
  const managed = ctx.venues.filter((v) => v.role === 'MANAGER');
  const venueId = params.get('finca') ?? managed[0]?.id ?? '';
  return {
    venueId,
    managed,
    canManage:
      managed.some((v) => v.id === venueId) ||
      (ctx.profiles.includes('PLANNER') &&
        ctx.permissions.areas.venues === 'WRITE'),
  };
}

export const STATE: Record<OfferState, { label: string; tone: Tone }> = {
  DRAFT: { label: 'Borrador', tone: 'neutral' },
  SENT: { label: 'Enviado', tone: 'blue' },
  VIEWED: { label: 'Visto', tone: 'blue' },
  INTERESTED: { label: 'Les interesa', tone: 'amber' },
  ACCEPTED: { label: 'Aceptado', tone: 'green' },
  DECLINED: { label: 'No siguen', tone: 'neutral' },
  EXPIRED: { label: 'Caducado', tone: 'neutral' },
  SIGNED: { label: 'Firmado', tone: 'green' },
  CANCELLED: { label: 'Anulado', tone: 'neutral' },
};

/** Enviado y en pie: aún se puede cambiar, reenviar o pedir firma. */
export const LIVE: OfferState[] = [
  'SENT',
  'VIEWED',
  'INTERESTED',
  'ACCEPTED',
  'DECLINED',
];

const EVENT: Record<OfferEvent['kind'], string> = {
  CREATED: 'Guardado',
  SENT: 'Enviado',
  CHANGED: 'Cambiado',
  VIEWED: 'Lo han abierto',
  INTERESTED: 'Les interesa',
  ACCEPTED: 'Lo han aceptado',
  DECLINED: 'No siguen',
  MESSAGE: 'Han escrito',
  SIGNATURE_ASKED: 'Firma pedida',
  SIGNED: 'Firmado',
  DEPOSIT_PAID: 'Señal recibida',
  ORGANIZATION_TOLD: 'Organización avisada',
  WEDDING_CREATED: 'Boda creada',
  CANCELLED: 'Anulado',
};
export const eventLabel = (e: OfferEvent) =>
  e.kind === 'SENT' && e.text === 'EMAIL'
    ? 'Enviado por correo'
    : EVENT[e.kind];

export const NEED: Record<SignatureNeed, string> = {
  CANCELLATION: 'las condiciones de cancelación',
  PAYMENT: 'las condiciones de pago',
  VENUE_IDENTITY: 'la razón social y el NIF en la ficha de la finca',
};
export const needsText = (needs: SignatureNeed[]) =>
  `Para pedir firma falta poner ${new Intl.ListFormat('es').format(
    needs.map((n) => NEED[n]),
  )}.`;

export const lineMath = (l: OfferLine) =>
  l.perGuest
    ? `${l.quantity} × ${formatEuros(l.unitCents)}`
    : l.kind === 'SPACE'
      ? 'Espacio'
      : 'Precio fijo';

/** La página de la pareja, sin que cuente como vista ni deje contestar. */
export const previewUrl = (o: Offer) => o.url.replace('#', '?vista=finca#');

const failed = (text: string) => (e: unknown) =>
  toast.error(getApiErrorMessage(e, text));

// ── Consultas ────────────────────────────────────────────────────────────

export function useOffers(venueId: string) {
  return useQuery({
    queryKey: [...KEY, 'list', venueId],
    enabled: Boolean(venueId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-offers', {
        params: { query: { venueId } },
      });
      if (error || !data) throw error;
      return data;
    },
  });
}

export function useOffer(id: string | undefined) {
  return useQuery({
    queryKey: offerKey(id ?? ''),
    enabled: Boolean(id),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-offers/{id}', {
        params: { path: { id: id! } },
      });
      if (error || !data) throw error;
      return data;
    },
  });
}

export function useOfferPricing(venueId: string, enabled = true) {
  return useQuery({
    queryKey: pricingKey(venueId),
    enabled: enabled && Boolean(venueId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-offers/pricing/{venueId}',
        { params: { path: { venueId } } },
      );
      if (error || !data) throw error;
      return data;
    },
  });
}

export function useOfferDate(venueId: string, date: string, exceptId?: string) {
  return useQuery({
    queryKey: [...KEY, 'date', venueId, date, exceptId ?? null],
    enabled: Boolean(venueId) && /^[2-9]\d{3}-\d{2}-\d{2}$/.test(date),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-offers/date', {
        params: { query: { venueId, date, exceptId } },
      });
      if (error || !data) throw error;
      return data.status;
    },
  });
}

// ── Cambios ──────────────────────────────────────────────────────────────

/** Guarda la ficha nueva y refresca listas y fechas. */
function useStore() {
  const qc = useQueryClient();
  return (offer?: Offer) => {
    if (offer) qc.setQueryData(offerKey(offer.id), offer);
    for (const part of ['list', 'date'])
      void qc.invalidateQueries({ queryKey: [...KEY, part] });
    void qc.invalidateQueries({ queryKey: ['wedding-venues'] });
  };
}

export function useSavePricing(venueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: SaveOfferPricing) => {
      const { data, error } = await apiClient.PUT(
        '/wedding-offers/pricing/{venueId}',
        { params: { path: { venueId } }, body },
      );
      if (error || !data) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.setQueryData(pricingKey(venueId), data);
      toast.success('Guardado');
    },
    onError: failed('No se pudieron guardar los precios'),
  });
}

/** Crea o cambia; el error lo enseña el formulario. */
export function useSaveOffer(venueId: string) {
  const store = useStore();
  return useMutation({
    mutationFn: async ({
      saved,
      input,
    }: {
      saved: Offer | null;
      input: OfferInput;
    }) => {
      const { data, error } = saved
        ? await apiClient.PUT('/wedding-offers/{id}', {
            params: { path: { id: saved.id } },
            body: { ...input, revision: saved.revision },
          })
        : await apiClient.POST('/wedding-offers', {
            body: { ...input, venueId },
          });
      if (error || !data) throw error;
      return data;
    },
    onSuccess: store,
  });
}

export function useSendOffer() {
  const store = useStore();
  return useMutation({
    mutationFn: async (o: Offer) => {
      const { data, error } = await apiClient.POST(
        '/wedding-offers/{id}/send',
        {
          params: { path: { id: o.id } },
          body: { revision: o.revision },
        },
      );
      if (error || !data) throw error;
      return data;
    },
    onSuccess: store,
  });
}

export function useEmailOffer(id: string) {
  const store = useStore();
  return useMutation({
    mutationFn: async (email: string) => {
      const { data, error } = await apiClient.POST(
        '/wedding-offers/{id}/email',
        { params: { path: { id } }, body: { email } },
      );
      if (error || !data) throw error;
      return data;
    },
    onSuccess: (data, email) => {
      store(data);
      toast.success(`Enviado a ${email}`);
    },
    onError: failed('No se pudo enviar el correo'),
  });
}

export function useAskSignature() {
  const store = useStore();
  return useMutation({
    mutationFn: async (v: { offer: Offer; depositCents: number | null }) => {
      const { data, error } = await apiClient.POST(
        '/wedding-offers/{id}/ask-signature',
        {
          params: { path: { id: v.offer.id } },
          body: { revision: v.offer.revision, depositCents: v.depositCents },
        },
      );
      if (error || !data) throw error;
      return data;
    },
    onSuccess: (data) => {
      store(data);
      toast.success('Ya pueden firmarlo con el mismo enlace');
    },
    onError: failed('No se pudo pedir la firma'),
  });
}

export function useOfferDeposit(id: string) {
  const store = useStore();
  return useMutation({
    mutationFn: async (paid: boolean) => {
      const { data, error } = await apiClient.POST(
        '/wedding-offers/{id}/deposit',
        { params: { path: { id } }, body: { paid } },
      );
      if (error || !data) throw error;
      return data;
    },
    onSuccess: store,
    onError: failed('No se pudo guardar'),
  });
}

export function useTellOrganization(id: string) {
  const store = useStore();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await apiClient.POST(
        '/wedding-offers/{id}/tell',
        {
          params: { path: { id } },
        },
      );
      if (error || !data) throw error;
      return data;
    },
    onSuccess: (data) => {
      store(data);
      toast.success('Organización avisada');
    },
    onError: failed('No se pudo avisar'),
  });
}

export function useCancelOffer(id: string) {
  const store = useStore();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await apiClient.POST(
        '/wedding-offers/{id}/cancel',
        { params: { path: { id } } },
      );
      if (error || !data) throw error;
      return data;
    },
    onSuccess: store,
    onError: failed('No se pudo anular'),
  });
}

export function useRemoveOffer(id: string) {
  const store = useStore();
  return useMutation({
    mutationFn: async () => {
      const { error } = await apiClient.DELETE('/wedding-offers/{id}', {
        params: { path: { id } },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      store();
      toast.success('Presupuesto borrado');
    },
    onError: failed('No se pudo borrar'),
  });
}

export function useOfferPdf(o: Offer) {
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-offers/{id}/pdf', {
        params: { path: { id: o.id } },
        parseAs: 'blob',
      });
      if (error || !data) throw error;
      return data as unknown as Blob;
    },
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Presupuesto ${o.venue.name} - ${o.coupleNames}${o.signature ? ' (firmado)' : ''}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    },
    onError: failed('No se pudo descargar'),
  });
}
