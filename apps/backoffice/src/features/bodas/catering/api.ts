import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';

type S = components['schemas'];
export type Dish = S['DishDto'];
export type DishInput = S['DishInputDto'];
export type Menu = S['MenuDto'];
export type MenuInput = S['MenuInputDto'];
export type WeddingMenus = S['WeddingMenusDto'];
export type KitchenSheet = S['KitchenSheetDto'];
export type Table = S['TableDto'];
export type TableInput = S['TableInputDto'];
export type Seating = S['SeatingDto'];
export type SeatGuest = S['SeatGuestDto'];
export type SeatAssignment = S['SeatAssignmentDto'];
export type DishCourse = Dish['course'];
export type MenuKind = Menu['kind'];
export type TableShape = Table['shape'];

const fail = (fallback: string) => (error: unknown) =>
  toast.error(getApiErrorMessage(error, fallback));

// ── Carta de la finca ────────────────────────────────────────────────────

const venueKey = (venueId: string) =>
  ['wedding-venues', 'carta', venueId] as const;

function useRefreshVenue(venueId: string) {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: venueKey(venueId) });
}

export function useDishes(venueId: string) {
  return useQuery({
    queryKey: [...venueKey(venueId), 'dishes'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-venues/{id}/dishes',
        {
          params: { path: { id: venueId } },
        },
      );
      if (error) throw error;
      return data;
    },
  });
}

export function useCatalogMenus(venueId: string) {
  return useQuery({
    queryKey: [...venueKey(venueId), 'menus'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-venues/{id}/menus',
        {
          params: { path: { id: venueId } },
        },
      );
      if (error) throw error;
      return data;
    },
  });
}

export function useSaveDish(venueId: string) {
  const refresh = useRefreshVenue(venueId);
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: DishInput }) => {
      const res = id
        ? await apiClient.PATCH('/wedding-dishes/{dishId}', {
            params: { path: { dishId: id } },
            body,
          })
        : await apiClient.POST('/wedding-venues/{id}/dishes', {
            params: { path: { id: venueId } },
            body,
          });
      if (res.error) throw res.error;
      return res.data;
    },
    onSuccess() {
      refresh();
      toast.success('Plato guardado');
    },
    onError: fail('No se pudo guardar el plato'),
  });
}

/** Confirma los alérgenos de un plato tal como están. */
export function useReviewDish(venueId: string) {
  const refresh = useRefreshVenue(venueId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await apiClient.PATCH('/wedding-dishes/{dishId}', {
        params: { path: { dishId: id } },
        body: { allergensReviewed: true },
      });
      if (error) throw error;
    },
    onSuccess() {
      refresh();
      toast.success('Alérgenos revisados');
    },
    onError: fail('No se pudo marcar como revisado'),
  });
}

export function useRemoveDish(venueId: string) {
  const refresh = useRefreshVenue(venueId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await apiClient.DELETE('/wedding-dishes/{dishId}', {
        params: { path: { dishId: id } },
      });
      if (error) throw error;
    },
    onSuccess() {
      refresh();
      toast.success('Plato quitado');
    },
    onError: fail('No se pudo quitar el plato'),
  });
}

/** Crea un menú de la carta, o de una boda si se pasa weddingId. Con id edita. */
export function useSaveMenu(opts: { venueId?: string; weddingId?: string }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id?: string;
      body: Partial<MenuInput> & { fromMenuId?: string };
    }) => {
      if (id) {
        const { data, error } = await apiClient.PATCH(
          '/wedding-menus/{menuId}',
          {
            params: { path: { menuId: id } },
            body,
          },
        );
        if (error) throw error;
        return data;
      }
      if (opts.weddingId) {
        const { data, error } = await apiClient.POST('/weddings/{id}/menus', {
          params: { path: { id: opts.weddingId } },
          body,
        });
        if (error) throw error;
        return data;
      }
      const { data, error } = await apiClient.POST(
        '/wedding-venues/{id}/menus',
        {
          params: { path: { id: opts.venueId! } },
          body: body as MenuInput,
        },
      );
      if (error) throw error;
      return data;
    },
    onSuccess() {
      if (opts.venueId)
        void qc.invalidateQueries({ queryKey: venueKey(opts.venueId) });
      if (opts.weddingId) invalidateWedding(qc, opts.weddingId);
      toast.success('Menú guardado');
    },
    onError: fail('No se pudo guardar el menú'),
  });
}

export function useDeleteMenu(opts: { venueId?: string; weddingId?: string }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await apiClient.DELETE('/wedding-menus/{menuId}', {
        params: { path: { menuId: id } },
      });
      if (error) throw error;
    },
    onSuccess() {
      if (opts.venueId)
        void qc.invalidateQueries({ queryKey: venueKey(opts.venueId) });
      if (opts.weddingId) invalidateWedding(qc, opts.weddingId);
      toast.success('Menú borrado');
    },
    onError: fail('No se pudo borrar el menú'),
  });
}

// ── Menús de la boda y cocina ────────────────────────────────────────────

const weddingKey = (weddingId: string) =>
  ['weddings', 'catering', weddingId] as const;

function invalidateWedding(
  qc: ReturnType<typeof useQueryClient>,
  weddingId: string,
) {
  void qc.invalidateQueries({ queryKey: weddingKey(weddingId) });
  void qc.invalidateQueries({ queryKey: ['weddings', 'guests', weddingId] });
}

export function useWeddingMenus(weddingId: string) {
  return useQuery({
    queryKey: [...weddingKey(weddingId), 'menus'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/{id}/menus', {
        params: { path: { id: weddingId } },
      });
      if (error) throw error;
      return data;
    },
  });
}

export function useKitchen(weddingId: string) {
  return useQuery({
    queryKey: [...weddingKey(weddingId), 'kitchen'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/{id}/kitchen', {
        params: { path: { id: weddingId } },
      });
      if (error) throw error;
      return data;
    },
  });
}

export function useAutoAssign(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await apiClient.POST(
        '/weddings/{id}/menus/auto-assign',
        { params: { path: { id: weddingId } } },
      );
      if (error) throw error;
      return data;
    },
    onSuccess(data) {
      invalidateWedding(qc, weddingId);
      const n = data?.assigned ?? 0;
      toast.success(
        n
          ? `Menú puesto a ${n} invitados`
          : 'Todos los invitados ya tenían menú',
      );
    },
    onError: fail('No se pudieron asignar los menús'),
  });
}

export function useAssignMenu(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      guestId,
      menuId,
    }: {
      guestId: string;
      menuId: string | null;
    }) => {
      const { error } = await apiClient.PATCH('/guests/{guestId}', {
        params: { path: { guestId } },
        body: { menuId },
      });
      if (error) throw error;
    },
    onSuccess: () => invalidateWedding(qc, weddingId),
    onError: fail('No se pudo cambiar el menú'),
  });
}

export function useSendToKitchen(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await apiClient.POST(
        '/weddings/{id}/kitchen/send',
        {
          params: { path: { id: weddingId } },
        },
      );
      if (error) throw error;
      return data;
    },
    onSuccess(data) {
      invalidateWedding(qc, weddingId);
      toast.success(
        data?.emailedTo
          ? `Enviado a cocina (${data.emailedTo})`
          : 'Marcado como enviado. La finca no tiene email: pásales la hoja impresa.',
      );
    },
    onError: fail('No se pudo enviar a cocina'),
  });
}

// ── Mesas ────────────────────────────────────────────────────────────────

export function useSeating(weddingId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...weddingKey(weddingId), 'seating'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/{id}/seating', {
        params: { path: { id: weddingId } },
      });
      if (error) throw error;
      return data;
    },
  });
}

export function useSaveTable(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id?: string;
      body: Partial<TableInput>;
    }) => {
      const res = id
        ? await apiClient.PATCH('/wedding-tables/{tableId}', {
            params: { path: { tableId: id } },
            body,
          })
        : await apiClient.POST('/weddings/{id}/tables', {
            params: { path: { id: weddingId } },
            body: body as TableInput,
          });
      if (res.error) throw res.error;
      return res.data;
    },
    onSuccess(saved) {
      // Ya en su sitio: si se espera a recargar, la mesa salta a donde estaba.
      if (saved)
        qc.setQueryData<Seating>(
          [...weddingKey(weddingId), 'seating'],
          (old) =>
            old && {
              ...old,
              tables: old.tables.some((t) => t.id === saved.id)
                ? old.tables.map((t) => (t.id === saved.id ? saved : t))
                : [...old.tables, saved],
            },
        );
      invalidateWedding(qc, weddingId);
    },
    onError: fail('No se pudo guardar la mesa'),
  });
}

export function useDeleteTable(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await apiClient.DELETE('/wedding-tables/{tableId}', {
        params: { path: { tableId: id } },
      });
      if (error) throw error;
    },
    onSuccess() {
      invalidateWedding(qc, weddingId);
      toast.success('Mesa quitada');
    },
    onError: fail('No se pudo quitar la mesa'),
  });
}

export function useSeat(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (assignments: SeatAssignment[]) => {
      const { data, error } = await apiClient.PUT('/weddings/{id}/seating', {
        params: { path: { id: weddingId } },
        body: { assignments },
      });
      if (error) throw error;
      return data;
    },
    onSuccess(data) {
      if (data) qc.setQueryData([...weddingKey(weddingId), 'seating'], data);
      void qc.invalidateQueries({
        queryKey: [...weddingKey(weddingId), 'kitchen'],
      });
    },
    onError: fail('No se pudo sentar al invitado'),
  });
}

// ── Textos ───────────────────────────────────────────────────────────────

export const COURSE_LABEL: Record<DishCourse, string> = {
  APPETIZER: 'Aperitivo',
  STARTER: 'Entrante',
  MAIN: 'Principal',
  DESSERT: 'Postre',
  CHILDREN: 'Infantil',
  OTHER: 'Otro',
};

export const KIND_LABEL: Record<MenuKind, string> = {
  ADULT: 'Adultos',
  CHILD: 'Infantil',
  VEGETARIAN: 'Vegetariano',
  VEGAN: 'Vegano',
  GLUTEN_FREE: 'Sin gluten',
  OTHER: 'Otro',
};

export const SHAPE_LABEL: Record<TableShape, string> = {
  ROUND: 'Redonda',
  SQUARE: 'Cuadrada',
  RECTANGULAR: 'Larga',
  IMPERIAL: 'Imperial',
};

export const euros = (cents: number | null | undefined) =>
  cents === null || cents === undefined
    ? null
    : (cents / 100).toLocaleString('es-ES', {
        style: 'currency',
        currency: 'EUR',
      });

/** El plano y quién va en cada mesa, en PDF para imprimir. */
export function useSeatingPdf(w: { id: string; title: string }) {
  return useMutation({
    mutationFn: async (needs: boolean) => {
      const { data, error } = await apiClient.GET(
        '/weddings/{id}/seating/pdf',
        {
          params: {
            path: { id: w.id },
            query: { needs: needs ? 'true' : 'false' },
          },
          parseAs: 'blob',
        },
      );
      if (error || !data) throw error;
      return data as unknown as Blob;
    },
    onSuccess(blob, needs) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Mesas ${w.title}${needs ? '' : ' (sin alergias)'}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('PDF descargado: ábrelo para imprimirlo');
    },
    onError: fail('No se pudo preparar el PDF'),
  });
}
