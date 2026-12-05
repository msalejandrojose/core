import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { useLoad } from './use-load';

export type Task = components['schemas']['TaskDto'];
export type Tasks = components['schemas']['TasksDto'];
export type Docs = components['schemas']['DocumentsDto'];
export type Doc = components['schemas']['WeddingDocumentDto'];

export function useTasks(weddingId: string | undefined) {
  return useLoad<Tasks>(weddingId, () =>
    apiClient.GET('/weddings/{id}/tasks', {
      params: { path: { id: weddingId! } },
    }),
  );
}

export function useDocuments(weddingId: string | undefined) {
  return useLoad<Docs>(weddingId, () =>
    apiClient.GET('/weddings/{id}/documents', {
      params: { path: { id: weddingId! } },
    }),
  );
}
