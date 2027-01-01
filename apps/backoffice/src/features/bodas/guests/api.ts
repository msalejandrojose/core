import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';

type S = components['schemas'];
export type GuestList = S['GuestListDto'];
export type GuestSummary = S['GuestSummaryDto'];
export type GuestGroup = S['GuestGroupDto'];
export type Guest = S['GuestDto'];
export type GuestInput = S['GuestInputDto'];
export type GuestGroupInput = S['GuestGroupInputDto'];
export type UpdateGuestGroup = S['UpdateGuestGroupDto'];
export type UpdateGuest = S['UpdateGuestDto'];
export type SendInvitationsBody = S['SendInvitationsDto'];
export type SendResult = S['SendResultDto'];
export type Allergen = S['AllergenDto'];
export type Portal = S['PortalSettingsDto'];
export type PortalPatch = S['UpdatePortalDto'];

const fail = (fallback: string) => (error: unknown) =>
  toast.error(getApiErrorMessage(error, fallback));

const key = (weddingId: string) => ['weddings', 'guests', weddingId] as const;

/** Tras cualquier cambio: la lista y los contadores de la ficha de la boda. */
function useRefresh(weddingId: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: key(weddingId) });
    void qc.invalidateQueries({ queryKey: ['weddings', 'detail', weddingId] });
    void qc.invalidateQueries({ queryKey: ['weddings', 'list'] });
  };
}

export function useGuests(weddingId: string | undefined) {
  return useQuery({
    queryKey: key(weddingId ?? ''),
    enabled: !!weddingId,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/{id}/guests', {
        params: { path: { id: weddingId! } },
      });
      if (error) throw error;
      return data;
    },
  });
}

export function useAllergens() {
  return useQuery({
    queryKey: ['wedding-allergens'],
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-allergens');
      if (error) throw error;
      return data;
    },
  });
}

export function useCreateGroup(weddingId: string) {
  const refresh = useRefresh(weddingId);
  return useMutation({
    mutationFn: async (body: GuestGroupInput) => {
      const { data, error } = await apiClient.POST(
        '/weddings/{id}/guest-groups',
        {
          params: { path: { id: weddingId } },
          body,
        },
      );
      if (error) throw error;
      return data;
    },
    onSuccess() {
      refresh();
      toast.success('Grupo añadido');
    },
    onError: fail('No se pudo añadir el grupo'),
  });
}

export function useImportGroups(weddingId: string) {
  const refresh = useRefresh(weddingId);
  return useMutation({
    mutationFn: async (groups: GuestGroupInput[]) => {
      const { data, error } = await apiClient.POST(
        '/weddings/{id}/guest-groups/import',
        { params: { path: { id: weddingId } }, body: { groups } },
      );
      if (error) throw error;
      return data;
    },
    onSuccess(data) {
      refresh();
      toast.success(
        `${data?.guests ?? 0} invitados añadidos en ${data?.groups ?? 0} grupos`,
      );
    },
    onError: fail('No se pudo importar la lista'),
  });
}

/** Lee un Excel o un CSV sin guardar nada. */
export function useReadGuestFile(weddingId: string) {
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append('file', file);
      const { data, error } = await apiClient.POST(
        '/weddings/{id}/guest-groups/read-file',
        {
          params: { path: { id: weddingId } },
          body: {} as never,
          bodySerializer: () => form,
        },
      );
      if (error || !data)
        throw new Error(
          getApiErrorMessage(error, 'No se pudo leer el archivo'),
        );
      return data;
    },
  });
}

export function useUpdateGroup(weddingId: string) {
  const refresh = useRefresh(weddingId);
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: UpdateGuestGroup;
    }) => {
      const { data, error } = await apiClient.PATCH('/guest-groups/{groupId}', {
        params: { path: { groupId: id } },
        body,
      });
      if (error) throw error;
      return data;
    },
    onSuccess() {
      refresh();
      toast.success('Grupo guardado');
    },
    onError: fail('No se pudo guardar el grupo'),
  });
}

export function useDeleteGroup(weddingId: string) {
  const refresh = useRefresh(weddingId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await apiClient.DELETE('/guest-groups/{groupId}', {
        params: { path: { groupId: id } },
      });
      if (error) throw error;
    },
    onSuccess() {
      refresh();
      toast.success('Grupo borrado');
    },
    onError: fail('No se pudo borrar el grupo'),
  });
}

export function useRegenerateLink(weddingId: string) {
  const refresh = useRefresh(weddingId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await apiClient.POST(
        '/guest-groups/{groupId}/regenerate-link',
        { params: { path: { groupId: id } } },
      );
      if (error) throw error;
      return data;
    },
    onSuccess() {
      refresh();
      toast.success('Enlace nuevo creado. El anterior ya no vale.');
    },
    onError: fail('No se pudo cambiar el enlace'),
  });
}

export function useAddGuest(weddingId: string) {
  const refresh = useRefresh(weddingId);
  return useMutation({
    mutationFn: async ({
      groupId,
      body,
    }: {
      groupId: string;
      body: GuestInput;
    }) => {
      const { data, error } = await apiClient.POST(
        '/guest-groups/{groupId}/guests',
        {
          params: { path: { groupId } },
          body,
        },
      );
      if (error) throw error;
      return data;
    },
    onSuccess() {
      refresh();
      toast.success('Invitado añadido');
    },
    onError: fail('No se pudo añadir el invitado'),
  });
}

export function useUpdateGuest(weddingId: string) {
  const refresh = useRefresh(weddingId);
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateGuest }) => {
      const { data, error } = await apiClient.PATCH('/guests/{guestId}', {
        params: { path: { guestId: id } },
        body,
      });
      if (error) throw error;
      return data;
    },
    onSuccess() {
      refresh();
    },
    onError: fail('No se pudo guardar el invitado'),
  });
}

export function useDeleteGuest(weddingId: string) {
  const refresh = useRefresh(weddingId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await apiClient.DELETE('/guests/{guestId}', {
        params: { path: { guestId: id } },
      });
      if (error) throw error;
    },
    onSuccess() {
      refresh();
      toast.success('Invitado quitado');
    },
    onError: fail('No se pudo quitar el invitado'),
  });
}

export function useSendInvitations(weddingId: string) {
  const refresh = useRefresh(weddingId);
  return useMutation({
    mutationFn: async (body: SendInvitationsBody) => {
      const { data, error } = await apiClient.POST(
        '/weddings/{id}/invitations/send',
        {
          params: { path: { id: weddingId } },
          body,
        },
      );
      if (error) throw error;
      return data;
    },
    onSuccess: refresh,
    onError: fail('No se pudieron enviar las invitaciones'),
  });
}

/**
 * Los mensajes ya escritos, sin enviar ni apuntar nada. Cada tanda puede llevar
 * su mensaje cambiado a mano.
 */
export function usePreparedMessages(
  weddingId: string,
  kind: 'invite' | 'remind' | 'details' | 'diets',
  channel: 'WHATSAPP' | 'EMAIL',
  batches: { ids: string[]; message?: string }[],
  enabled = true,
) {
  return useQuery({
    queryKey: ['weddings', 'messages', weddingId, kind, channel, batches],
    enabled: enabled && batches.some((b) => b.ids.length > 0),
    // Una foto del momento: al abrir cada uno no se vuelve a pedir.
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () => {
      const all = await Promise.all(
        batches.map(async ({ ids, message }) => {
          const { data, error } = await apiClient.POST(
            '/weddings/{id}/invitations/send',
            {
              params: { path: { id: weddingId } },
              body: {
                channel,
                groupIds: ids,
                reminder: kind === 'remind',
                details: kind === 'details',
                diets: kind === 'diets',
                prepare: true,
                message,
              },
            },
          );
          if (error || !data) throw error;
          return data;
        }),
      );
      return all.flat();
    },
  });
}

const portalKey = (weddingId: string) =>
  ['weddings', 'guest-portal', weddingId] as const;

/** Lo que ven los invitados en su enlace. */
export function usePortal(weddingId: string, enabled: boolean) {
  return useQuery({
    queryKey: portalKey(weddingId),
    enabled,
    // Cuenta menús, mesas y momentos, que se cambian en otras pestañas.
    refetchOnMount: 'always',
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/weddings/{id}/guest-portal',
        { params: { path: { id: weddingId } } },
      );
      if (error) throw error;
      return data;
    },
  });
}

export function useUpdatePortal(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: PortalPatch) => {
      const { data, error } = await apiClient.PATCH(
        '/weddings/{id}/guest-portal',
        { params: { path: { id: weddingId } }, body },
      );
      if (error) throw error;
      return data;
    },
    onSuccess(data, body) {
      qc.setQueryData(portalKey(weddingId), data);
      // Los momentos son los del cronograma.
      if (body.moments)
        void qc.invalidateQueries({
          queryKey: ['weddings', 'planning', weddingId],
        });
      toast.success('Guardado');
    },
    onError: fail('No se pudo guardar'),
  });
}
