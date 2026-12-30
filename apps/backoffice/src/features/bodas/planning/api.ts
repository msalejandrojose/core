import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import { getAuthToken } from '@/store/auth.store';

type S = components['schemas'];
export type Tasks = S['TasksDto'];
export type Task = S['TaskDto'];
export type VenueTask = S['VenueTaskDto'];
export type TaskPhase = S['TaskPhaseDto'];
export type TaskInput = S['TaskInputDto'];
export type PhaseInput = S['PhaseInputDto'];
export type TaskStatus = Task['status'];
export type PartyRole = Task['responsible'];
export type Timeline = S['TimelineDto'];
export type TimelineItem = S['TimelineItemDto'];
export type TimelineInput = S['TimelineInputDto'];
export type Calendar = S['CalendarDto'];
export type Documents = S['DocumentsDto'];
export type WeddingDocument = S['WeddingDocumentDto'];
export type DocumentKind = WeddingDocument['kind'];

const fail = (fallback: string) => (error: unknown) =>
  toast.error(getApiErrorMessage(error, fallback));

const key = (weddingId: string) => ['weddings', 'planning', weddingId] as const;

const VENUE_TASKS = ['weddings', 'venue-tasks'];

function useInvalidate(weddingId: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: key(weddingId) });
    void qc.invalidateQueries({ queryKey: ['weddings', 'detail', weddingId] });
    void qc.invalidateQueries({ queryKey: ['weddings', 'calendar'] });
    void qc.invalidateQueries({ queryKey: VENUE_TASKS });
  };
}

// ── Tareas ───────────────────────────────────────────────────────────────

export function useTasks(weddingId: string) {
  return useQuery({
    queryKey: [...key(weddingId), 'tasks'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/{id}/tasks', {
        params: { path: { id: weddingId } },
      });
      if (error) throw error;
      return data;
    },
  });
}

/** Lo que le queda por hacer a la finca, en todas sus bodas. */
export function useVenueTasks() {
  return useQuery({
    queryKey: VENUE_TASKS,
    refetchOnMount: 'always',
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-tasks/venue');
      if (error || !data) throw error;
      return data;
    },
  });
}

export function useDefaultPlan(weddingId: string) {
  const invalidate = useInvalidate(weddingId);
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await apiClient.POST(
        '/weddings/{id}/tasks/default-plan',
        { params: { path: { id: weddingId } } },
      );
      if (error) throw error;
      return data;
    },
    onSuccess() {
      invalidate();
      toast.success('Plan creado');
    },
    onError: fail('No se pudo crear el plan'),
  });
}

export function useSaveTask(weddingId: string) {
  const invalidate = useInvalidate(weddingId);
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id?: string;
      body: Partial<TaskInput>;
    }) => {
      const res = id
        ? await apiClient.PATCH('/wedding-tasks/{taskId}', {
            params: { path: { taskId: id } },
            body,
          })
        : await apiClient.POST('/weddings/{id}/tasks', {
            params: { path: { id: weddingId } },
            body: body as TaskInput,
          });
      if (res.error) throw res.error;
      return res.data;
    },
    onSuccess: invalidate,
    onError: fail('No se pudo guardar la tarea'),
  });
}

export function useDeleteTask(weddingId: string) {
  const invalidate = useInvalidate(weddingId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await apiClient.DELETE('/wedding-tasks/{taskId}', {
        params: { path: { taskId: id } },
      });
      if (error) throw error;
    },
    onSuccess() {
      invalidate();
      toast.success('Tarea borrada');
    },
    onError: fail('No se pudo borrar la tarea'),
  });
}

export function useSavePhase(weddingId: string) {
  const invalidate = useInvalidate(weddingId);
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: PhaseInput }) => {
      const res = id
        ? await apiClient.PATCH('/wedding-task-phases/{phaseId}', {
            params: { path: { phaseId: id } },
            body,
          })
        : await apiClient.POST('/weddings/{id}/task-phases', {
            params: { path: { id: weddingId } },
            body,
          });
      if (res.error) throw res.error;
      return res.data;
    },
    onSuccess: invalidate,
    onError: fail('No se pudo guardar la fase'),
  });
}

export function useDeletePhase(weddingId: string) {
  const invalidate = useInvalidate(weddingId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await apiClient.DELETE(
        '/wedding-task-phases/{phaseId}',
        {
          params: { path: { phaseId: id } },
        },
      );
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: fail('No se pudo borrar la fase'),
  });
}

// ── Cronograma ───────────────────────────────────────────────────────────

export function useTimeline(weddingId: string) {
  return useQuery({
    queryKey: [...key(weddingId), 'timeline'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/{id}/timeline', {
        params: { path: { id: weddingId } },
      });
      if (error) throw error;
      return data;
    },
  });
}

export function useSaveTimelineItem(weddingId: string) {
  const invalidate = useInvalidate(weddingId);
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: TimelineInput }) => {
      const res = id
        ? await apiClient.PATCH('/wedding-timeline/{itemId}', {
            params: { path: { itemId: id } },
            body,
          })
        : await apiClient.POST('/weddings/{id}/timeline', {
            params: { path: { id: weddingId } },
            body,
          });
      if (res.error) throw res.error;
      return res.data;
    },
    onSuccess() {
      invalidate();
      toast.success('Cronograma guardado');
    },
    onError: fail('No se pudo guardar'),
  });
}

export function useDeleteTimelineItem(weddingId: string) {
  const invalidate = useInvalidate(weddingId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await apiClient.DELETE('/wedding-timeline/{itemId}', {
        params: { path: { itemId: id } },
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: fail('No se pudo quitar'),
  });
}

// ── Calendario ───────────────────────────────────────────────────────────

export function useCalendar(from: string, to: string) {
  return useQuery({
    queryKey: ['weddings', 'calendar', from, to],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-calendar', {
        params: { query: { from, to } },
      });
      if (error) throw error;
      return data;
    },
  });
}

// ── Documentos ───────────────────────────────────────────────────────────

const apiBase = `${import.meta.env.VITE_API_URL}/v1`;

export function useDocuments(weddingId: string) {
  return useQuery({
    queryKey: [...key(weddingId), 'documents'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/{id}/documents', {
        params: { path: { id: weddingId } },
      });
      if (error) throw error;
      return data;
    },
  });
}

/** Sube el fichero con POST /files y lo enlaza a la boda. */
export function useUploadDocument(weddingId: string) {
  const invalidate = useInvalidate(weddingId);
  return useMutation({
    mutationFn: async ({
      file,
      body,
    }: {
      file: File;
      body: Omit<S['DocumentInputDto'], 'fileId'>;
    }) => {
      const form = new FormData();
      form.append('file', file);
      const token = getAuthToken();
      const res = await fetch(`${apiBase}/files`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (!res.ok) throw new Error('No se pudo subir el fichero');
      const stored = (await res.json()) as { id: string };
      const { data, error } = await apiClient.POST('/weddings/{id}/documents', {
        params: { path: { id: weddingId } },
        body: { ...body, fileId: stored.id },
      });
      if (error) throw error;
      return data;
    },
    onSuccess() {
      invalidate();
      toast.success('Documento subido');
    },
    onError: fail('No se pudo subir el documento'),
  });
}

export function useUpdateDocument(weddingId: string) {
  const invalidate = useInvalidate(weddingId);
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: S['UpdateDocumentDto'];
    }) => {
      const { data, error } = await apiClient.PATCH(
        '/wedding-documents/{docId}',
        {
          params: { path: { docId: id } },
          body,
        },
      );
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
    onError: fail('No se pudo guardar el documento'),
  });
}

export function useDeleteDocument(weddingId: string) {
  const invalidate = useInvalidate(weddingId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await apiClient.DELETE('/wedding-documents/{docId}', {
        params: { path: { docId: id } },
      });
      if (error) throw error;
    },
    onSuccess() {
      invalidate();
      toast.success('Documento borrado');
    },
    onError: fail('No se pudo borrar el documento'),
  });
}

export function useSignDocument(weddingId: string) {
  const invalidate = useInvalidate(weddingId);
  return useMutation({
    mutationFn: async ({
      id,
      decision,
    }: {
      id: string;
      decision: 'SIGNED' | 'DECLINED';
    }) => {
      const { data, error } = await apiClient.POST(
        '/wedding-documents/{docId}/sign',
        {
          params: { path: { docId: id } },
          body: { decision },
        },
      );
      if (error) throw error;
      return data;
    },
    onSuccess(_d, v) {
      invalidate();
      toast.success(
        v.decision === 'SIGNED' ? 'Documento firmado' : 'Firma rechazada',
      );
    },
    onError: fail('No se pudo firmar'),
  });
}

/** Abre el documento en una pestaña nueva con una URL temporal. */
export async function openDocument(id: string) {
  const win = window.open('', '_blank');
  const { data, error } = await apiClient.GET(
    '/wedding-documents/{docId}/view-url',
    {
      params: { path: { docId: id } },
    },
  );
  if (error || !data) {
    win?.close();
    toast.error(getApiErrorMessage(error, 'No se pudo abrir el documento'));
    return;
  }
  if (win) win.location.href = `${apiBase}${data.url}`;
}

// ── Textos ───────────────────────────────────────────────────────────────

export const PARTY_LABEL: Record<PartyRole, string> = {
  PLANNER: 'Organizador',
  VENUE: 'Finca',
  COUPLE: 'Novios',
};

export const PARTY_TONE: Record<PartyRole, 'plum' | 'blue' | 'green'> = {
  PLANNER: 'plum',
  VENUE: 'blue',
  COUPLE: 'green',
};

export const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: 'Por hacer',
  IN_PROGRESS: 'En curso',
  DONE: 'Hecha',
  BLOCKED: 'Bloqueada',
};

export const KIND_LABEL: Record<DocumentKind, string> = {
  CONTRACT: 'Contrato',
  ANNEX: 'Anexo',
  QUOTE: 'Presupuesto',
  INVOICE: 'Factura',
  MENU: 'Menú',
  FLOOR_PLAN: 'Plano',
  OTHER: 'Otro',
};
