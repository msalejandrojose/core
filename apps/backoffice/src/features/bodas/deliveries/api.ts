import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import { daysUntil, formatDay, type Tone } from '../format';

type S = components['schemas'];
export type Deliveries = S['DeliveriesDto'];
export type Delivery = S['DeliveryDto'];
export type DeliveryChange = S['DeliveryChangeDto'];
export type DeliverySummary = S['DeliverySummaryDto'];
export type DeliveryKind = Delivery['kind'];

/** Identifica un cambio: si vuelve a cambiar, es otro. */
export const changeKey = (c: DeliveryChange) =>
  JSON.stringify([c.guestId, c.before, c.after]);

export const KIND_LABEL: Record<DeliveryKind, string> = {
  GUESTS: 'Invitados',
  MENUS: 'Menús',
  ALLERGIES: 'Alergias',
  TABLES: 'Mesas',
};

/** Alergias cambiadas: más fuerte que un retraso. */
export const alertPill = 'bg-destructive text-white';

/** Las alergias, lo primero: es lo que no se puede escapar. */
const ORDER: DeliveryKind[] = ['ALLERGIES', 'GUESTS', 'MENUS', 'TABLES'];
export const byPriority = <T extends { kind: DeliveryKind }>(items: T[]): T[] =>
  [...items].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));

export function statusMeta(d: {
  kind: DeliveryKind;
  status: Delivery['status'];
  reopened: boolean;
  changes: number;
  missing: number;
}): { tone: Tone; label: string; alert?: boolean } {
  if (d.changes) {
    const n = d.changes === 1 ? '1 cambio' : `${d.changes} cambios`;
    return {
      tone: 'amber',
      label: d.reopened ? `Reabierto · ${n}` : n,
      alert: d.kind === 'ALLERGIES',
    };
  }
  if (d.status === 'LATE') return { tone: 'plum', label: 'Tarde' };
  if (d.status === 'DELIVERED')
    return d.missing
      ? { tone: 'green', label: `Entregado · faltan ${d.missing}` }
      : { tone: 'green', label: 'Entregado' };
  if (d.reopened) return { tone: 'neutral', label: 'Reabierto' };
  return { tone: 'neutral', label: 'Pendiente' };
}

/** "Hasta el 5 jun 2027 · quedan 4 días" */
export function deadlineText(dueDate: string | null): string {
  const n = daysUntil(dueDate);
  if (n === null) return 'Sin fecha límite: la boda no tiene fecha';
  if (n < 0) return `Era para el ${formatDay(dueDate)}`;
  if (n === 0) return 'El plazo acaba hoy';
  return `Hasta el ${formatDay(dueDate)} · ${n === 1 ? 'queda 1 día' : `quedan ${n} días`}`;
}

const key = (weddingId: string) =>
  ['weddings', 'deliveries', weddingId] as const;

/** Depende de invitados, menús y mesas: al entrar se pregunta siempre. */
export function useDeliveries(weddingId: string, enabled = true) {
  return useQuery({
    queryKey: key(weddingId),
    enabled,
    refetchOnMount: 'always',
    // Se deja abierta en cocina: que lo nuevo salga sin recargar.
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/{id}/deliveries', {
        params: { path: { id: weddingId } },
      });
      if (error) throw error;
      return data;
    },
  });
}

/** El mensaje para los novios con lo que les falta. */
export function useDeliveryReminder(weddingId: string) {
  return useQuery({
    queryKey: [...key(weddingId), 'reminder'],
    // Cada vez que se abre, con lo que falte en ese momento.
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/weddings/{id}/deliveries/reminder',
        { params: { path: { id: weddingId } } },
      );
      if (error || !data) throw error;
      return data;
    },
  });
}

export function useSendDeliveryReminder(weddingId: string) {
  return useMutation({
    mutationFn: async (message: string) => {
      const { error } = await apiClient.POST(
        '/weddings/{id}/deliveries/reminder',
        { params: { path: { id: weddingId } }, body: { message } },
      );
      if (error) throw error;
    },
    onSuccess: () => toast.success('Email enviado a los novios'),
    onError: (e) =>
      toast.error(getApiErrorMessage(e, 'No se pudo enviar el email')),
  });
}

/** Próximas bodas, para la organización o la finca, con el estado de sus cuatro entregas. */
export function useDeliveriesOverview(
  view: 'PLANNER' | 'VENUE',
  enabled = true,
) {
  return useQuery({
    queryKey: ['weddings', 'deliveries', 'overview', view],
    enabled,
    refetchOnMount: 'always',
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-deliveries', {
        params: { query: { view } },
      });
      if (error) throw error;
      return data;
    },
  });
}

type Action =
  | { type: 'deliver'; kind: DeliveryKind }
  | { type: 'reopen'; kind: DeliveryKind }
  | { type: 'acknowledge'; kind: DeliveryKind; revision: string }
  | { type: 'dueDate'; kind: DeliveryKind; dueDate: string | null };

const DONE: Record<Action['type'], string> = {
  deliver: 'Entregado',
  reopen: 'Reabierto',
  acknowledge: 'Cambios vistos',
  dueDate: 'Fecha límite guardada',
};

export function useDeliveryAction(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: Action) => {
      const params = { path: { id: weddingId, kind: a.kind } };
      const res =
        a.type === 'deliver'
          ? await apiClient.POST('/weddings/{id}/deliveries/{kind}', { params })
          : a.type === 'reopen'
            ? await apiClient.DELETE('/weddings/{id}/deliveries/{kind}', {
                params,
              })
            : a.type === 'acknowledge'
              ? await apiClient.POST(
                  '/weddings/{id}/deliveries/{kind}/acknowledge',
                  { params, body: { revision: a.revision } },
                )
              : await apiClient.PUT(
                  '/weddings/{id}/deliveries/{kind}/due-date',
                  { params, body: { dueDate: a.dueDate } },
                );
      if (res.error) throw res.error;
      return res.data;
    },
    onSuccess(data, a) {
      qc.setQueryData(key(weddingId), data);
      void qc.invalidateQueries({
        queryKey: ['weddings', 'deliveries', 'overview'],
      });
      toast.success(DONE[a.type]);
    },
    onError(error) {
      // Si ha cambiado algo mientras se miraba, que se vea lo nuevo.
      void qc.invalidateQueries({ queryKey: key(weddingId) });
      toast.error(getApiErrorMessage(error, 'No se pudo guardar'));
    },
  });
}
