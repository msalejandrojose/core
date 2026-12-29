import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { PermissionLevel } from '@core/shared-types';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import { GROUP_ORDER, isUnused, maxFor, SECTION_COPY } from './copy';
import {
  needsRank,
  type Catalog,
  type Grants,
  type Own,
  type RoleChain,
  type Section,
  type Special,
} from './model';

const PAGE = 100;

/** El catálogo entero: con los permisos especiales ya no cabe en una página. */
async function fetchSections() {
  for (let page = 1, all = []; ; page++) {
    const { data, error } = await apiClient.GET('/api-sections', {
      params: { query: { page, limit: PAGE, sort: 'code', order: 'asc' } },
    });
    if (error) throw error;
    if (!data) return all;
    all.push(...data.data);
    if (data.data.length < PAGE) return all;
  }
}

type SectionRow = Awaited<ReturnType<typeof fetchSections>>[number];

function toCatalog(rows: SectionRow[]): Catalog {
  const sections = new Map<string, Section>();
  const specials: Special[] = [];
  for (const r of rows) {
    if (isUnused(r.code)) continue;
    if (r.requiredLevel && r.parentSectionId) {
      specials.push({
        id: r.id,
        code: r.code,
        name: r.name,
        sectionId: r.parentSectionId,
        needs: needsRank(r.requiredLevel),
      });
      continue;
    }
    const copy = SECTION_COPY[r.code];
    sections.set(r.id, {
      id: r.id,
      code: r.code,
      // «Bodas · Equipo» sale ya dentro de Bodas: basta con «Equipo».
      name: copy?.name ?? r.name.split(' · ').at(-1)!,
      help: copy?.help ?? r.description ?? '',
      parentId: r.parentSectionId,
      max: maxFor(r.code),
    });
  }
  // Por el orden en que las cuenta `copy.ts`; las demás, detrás y por nombre.
  const codes = Object.keys(SECTION_COPY);
  const order = (list: string[]) => (a: Section, b: Section) => {
    const at = (s: Section) => {
      const i = list.indexOf(s.code);
      return i < 0 ? list.length : i;
    };
    return at(a) - at(b) || a.name.localeCompare(b.name, 'es');
  };
  const sorted = [...sections.values()].sort(order(codes));
  const root = sorted.find((s) => s.code === 'root');
  return {
    sections: new Map(sorted.map((s) => [s.id, s])),
    specials: specials.sort((a, b) => a.needs - b.needs),
    groups: sorted
      .filter((s) => !s.parentId || s.parentId === root?.id)
      .sort(order(GROUP_ORDER)),
  };
}

export function useCatalog() {
  return useQuery({
    queryKey: ['api-sections', 'catalog'],
    queryFn: async () => toCatalog(await fetchSections()),
    staleTime: 1000 * 60 * 5,
  });
}

const toGrants = (
  rows: { apiSectionId: string; level: PermissionLevel }[] = [],
): Grants => Object.fromEntries(rows.map((r) => [r.apiSectionId, r.level]));

/** `[rol, su padre, …]`, cada uno con lo que lleva puesto. */
async function fetchChain(roleId: string): Promise<RoleChain> {
  const chain: RoleChain = [];
  let next: string | null = roleId;
  while (next && !chain.some((r) => r.id === next)) {
    const { parentId, ...role } = await fetchRole(next);
    chain.push(role);
    next = parentId;
  }
  return chain;
}

async function fetchRole(id: string) {
  const [role, grants] = await Promise.all([
    apiClient.GET('/roles/{id}', { params: { path: { id } } }),
    apiClient.GET('/roles/{roleId}/permissions', {
      params: { path: { roleId: id } },
    }),
  ]);
  if (role.error) throw role.error;
  if (grants.error) throw grants.error;
  return {
    id,
    name: role.data!.name,
    parentId: role.data!.parentRoleId,
    grants: toGrants(grants.data),
  };
}

const chainKey = (roleId: string) => ['role-chain', roleId] as const;

export function useRoleChains(roleIds: string[]) {
  return useQueries({
    queries: roleIds.map((id) => ({
      queryKey: chainKey(id),
      queryFn: () => fetchChain(id),
    })),
    combine: (qs) => ({
      data: qs.every((q) => q.data) ? qs.map((q) => q.data!) : undefined,
      isError: qs.some((q) => q.isError),
      refetch: () => qs.forEach((q) => void q.refetch()),
    }),
  });
}

export function useUserGrants(userId: string) {
  return useQuery({
    queryKey: ['user-permissions', userId],
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/users/{userId}/permissions',
        { params: { path: { userId } } },
      );
      if (error) throw error;
      return Object.fromEntries(
        (data ?? []).map((r) => [
          r.apiSectionId,
          { level: r.level, max: r.maxLevel },
        ]),
      ) as Own;
    },
  });
}

export interface PermissionChange {
  sectionId: string;
  level: PermissionLevel | null;
  /** Solo cuenta en un usuario: lo que pase de aquí, denegado. */
  maxLevel: PermissionLevel | null;
}

/** Guarda todos los cambios a la vez: o entran todos o ninguno. */
export function useSavePermissions(kind: 'role' | 'user', id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (changes: PermissionChange[]) => {
      const body = { changes };
      const { error } =
        kind === 'role'
          ? await apiClient.PUT('/roles/{roleId}/permissions', {
              params: { path: { roleId: id } },
              body,
            })
          : await apiClient.PUT('/users/{userId}/permissions', {
              params: { path: { userId: id } },
              body,
            });
      if (error) throw error;
    },
    async onSuccess() {
      // Esperar a lo guardado: si no, la pantalla volvería un instante atrás.
      await qc.invalidateQueries({
        queryKey: kind === 'role' ? ['role-chain'] : ['user-permissions', id],
      });
      toast.success('Permisos guardados');
    },
    onError(error) {
      toast.error(
        getApiErrorMessage(error, 'No se han podido guardar los permisos'),
      );
    },
  });
}
