import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';

type S = components['schemas'];
export type TeamView = S['TeamViewDto'];
export type TeamMember = S['TeamMemberDto'];
export type TeamRole = S['TeamRoleDto'];
export type TeamRoleCode = TeamRole['code'];
export type TeamAreas = S['PlannerAreasDto'];
export type InviteTeamBody = S['InviteTeamMemberDto'];

const KEY = ['wedding-team'] as const;

const fail = (fallback: string) => (error: unknown) =>
  toast.error(getApiErrorMessage(error, fallback));

export function useTeam(enabled = true) {
  return useQuery({
    queryKey: KEY,
    enabled,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-team');
      if (error) throw error;
      return data;
    },
  });
}

function useTeamMutation<T>(
  fn: (v: T) => Promise<unknown>,
  ok: string,
  ko: string,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess() {
      void qc.invalidateQueries({ queryKey: KEY });
      // Las bodas que lleva cambian lo que ve en listados y fichas.
      void qc.invalidateQueries({ queryKey: ['weddings'] });
      toast.success(ok);
    },
    onError: fail(ko),
  });
}

export function useInviteTeamMember() {
  return useTeamMutation(
    async (body: InviteTeamBody) => {
      const { data, error } = await apiClient.POST('/wedding-team', { body });
      if (error) throw error;
      return data;
    },
    'Invitación enviada por email',
    'No se pudo invitar',
  );
}

export function useChangeTeamRole() {
  return useTeamMutation(
    async ({ userId, role }: { userId: string; role: TeamRoleCode }) => {
      const { error } = await apiClient.PATCH('/wedding-team/{userId}', {
        params: { path: { userId } },
        body: { role },
      });
      if (error) throw error;
    },
    'Rol cambiado',
    'No se pudo cambiar el rol',
  );
}

export function useRemoveTeamMember() {
  return useTeamMutation(
    async (userId: string) => {
      const { error } = await apiClient.DELETE('/wedding-team/{userId}', {
        params: { path: { userId } },
      });
      if (error) throw error;
    },
    'Acceso retirado',
    'No se pudo quitar el acceso',
  );
}

export function useResendTeamInvite() {
  return useTeamMutation(
    async (userId: string) => {
      const { error } = await apiClient.POST('/wedding-team/{userId}/resend', {
        params: { path: { userId } },
      });
      if (error) throw error;
    },
    'Enlace reenviado',
    'No se pudo reenviar',
  );
}

export function useTeamWedding() {
  return useTeamMutation(
    async ({
      userId,
      weddingId,
      add,
    }: {
      userId: string;
      weddingId: string;
      add: boolean;
    }) => {
      const params = { path: { userId, weddingId } };
      const { error } = add
        ? await apiClient.POST('/wedding-team/{userId}/weddings/{weddingId}', {
            params,
          })
        : await apiClient.DELETE(
            '/wedding-team/{userId}/weddings/{weddingId}',
            { params },
          );
      if (error) throw error;
    },
    'Bodas actualizadas',
    'No se pudo cambiar la boda',
  );
}

// ── Etiquetas de la matriz de permisos ───────────────────────────────────

export const PLATFORM_ADMIN = 'admin';

/** Las filas de la tabla de permisos del prototipo. */
export function permissionRows(role: Pick<TeamRole, 'areas' | 'allWeddings'>) {
  const a = role.areas;
  const edit = (l: string) =>
    l === 'WRITE' ? 'Editar' : l === 'READ' ? 'Ver' : 'No';
  const yes = (l: string) =>
    l === 'WRITE' ? 'Sí' : l === 'READ' ? 'Solo leer' : 'No';
  const weddings =
    a.weddings === 'WRITE'
      ? role.allWeddings
        ? 'Todas'
        : 'Las suyas'
      : role.allWeddings
        ? 'Solo ver'
        : 'Las suyas, solo ver';
  return [
    { label: 'Ver y editar bodas', value: weddings },
    { label: 'Invitados y plano de mesas', value: edit(a.guests) },
    { label: 'Presupuestos, pagos y facturas', value: edit(a.finance) },
    { label: 'Fincas y contratos', value: edit(a.venues) },
    { label: 'Mensajes con novios y fincas', value: yes(a.messages) },
    { label: 'Gestionar equipo', value: yes(a.team) },
  ];
}

/** El admin de la plataforma tiene todo, como el Administrador. */
export const PLATFORM_ADMIN_ROLE: Pick<
  TeamRole,
  'name' | 'description' | 'areas' | 'allWeddings'
> = {
  name: 'Administrador de la plataforma',
  description: 'Acceso total. Se gestiona en Ajustes avanzados › Usuarios.',
  allWeddings: true,
  areas: {
    weddings: 'WRITE',
    guests: 'WRITE',
    finance: 'WRITE',
    venues: 'WRITE',
    messages: 'WRITE',
    team: 'WRITE',
  },
};
