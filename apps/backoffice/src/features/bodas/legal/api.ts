import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import { workbook } from '../catering/xlsx';
import { openViewUrl } from '../finance/api';

type S = components['schemas'];
export type LegalOverview = S['LegalOverviewDto'];
export type LegalSettings = S['LegalSettingsDto'];
export type LegalDocumentStatus = S['LegalDocumentStatusDto'];
export type LegalKind = LegalDocumentStatus['kind'];
export type LegalBlock = S['LegalBlockDto'];
export type AgreementParty = S['AgreementPartyDto'];
export type DataRequest = S['DataRequestDto'];
export type RetentionWedding = S['RetentionWeddingDto'];

const KEY = ['wedding-legal'] as const;

const fail = (fallback: string) => (error: unknown) =>
  toast.error(getApiErrorMessage(error, fallback));

/** Las versiones se numeran 1, 2, 3… y se enseñan como 1.0, 2.0, 3.0. */
export const versionName = (v: number) => `${v}.0`;

export function useLegal(enabled: boolean) {
  return useQuery({
    queryKey: KEY,
    enabled,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-legal');
      if (error) throw error;
      return data;
    },
  });
}

/** Texto publicado, el que se lee antes de aceptar. */
export function useLegalDocument(kind: LegalKind | null) {
  return useQuery({
    queryKey: ['legal-document', kind],
    enabled: kind !== null,
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-legal/documents/{kind}',
        { params: { path: { kind: kind! } } },
      );
      if (error) throw error;
      return data;
    },
  });
}

export function useLegalDraft(kind: LegalKind) {
  return useQuery({
    queryKey: [...KEY, 'draft', kind],
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-legal/documents/{kind}/draft',
        { params: { path: { kind } } },
      );
      if (error) throw error;
      return data;
    },
  });
}

/** Acepta los textos pendientes y recarga el perfil: ya se puede entrar. */
export function useAcceptLegal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (documentIds: string[]) => {
      const { error } = await apiClient.POST('/wedding-legal/accept', {
        body: { documentIds },
      });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ['weddings', 'me'] });
    },
    onError: fail('No se ha podido guardar'),
  });
}

function useLegalMutation<T>(
  fn: (v: T) => Promise<{ error?: unknown }>,
  ok: string,
  ko: string,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: T) => {
      const { error } = await fn(v);
      if (error) throw error;
    },
    onSuccess() {
      void qc.invalidateQueries({ queryKey: KEY });
      void qc.invalidateQueries({ queryKey: ['legal-document'] });
      // Publicar o retirar una boda cambia lo que se ve fuera de aquí.
      void qc.invalidateQueries({ queryKey: ['weddings'] });
      toast.success(ok);
    },
    onError: fail(ko),
  });
}

export const useSaveLegalSettings = () =>
  useLegalMutation(
    (body: LegalSettings) => apiClient.PUT('/wedding-legal/settings', { body }),
    'Datos guardados',
    'No se han podido guardar los datos',
  );

export const useSaveLegalDraft = (kind: LegalKind) =>
  useLegalMutation(
    (source: string) =>
      apiClient.PUT('/wedding-legal/documents/{kind}/draft', {
        params: { path: { kind } },
        body: { source },
      }),
    'Borrador guardado',
    'No se ha podido guardar el borrador',
  );

export const usePublishLegal = (kind: LegalKind) =>
  useLegalMutation(
    (body: S['PublishLegalDto']) =>
      apiClient.POST('/wedding-legal/documents/{kind}/publish', {
        params: { path: { kind } },
        body,
      }),
    'Texto publicado',
    'No se ha podido publicar',
  );

export const useSendAgreement = () =>
  useLegalMutation(
    (partyId: string) =>
      apiClient.POST('/wedding-legal/agreements/{partyId}/send', {
        params: { path: { partyId } },
      }),
    'Acuerdo enviado por email',
    'No se ha podido enviar',
  );

export const useSignAgreement = () =>
  useLegalMutation(
    ({ partyId, ...body }: S['SignAgreementDto'] & { partyId: string }) =>
      apiClient.POST('/wedding-legal/agreements/{partyId}', {
        params: { path: { partyId } },
        body,
      }),
    'Acuerdo registrado',
    'No se ha podido registrar',
  );

export const useTrashWedding = () =>
  useLegalMutation(
    ({ id, reason }: { id: string; reason: string }) =>
      apiClient.POST('/weddings/{id}/trash', {
        params: { path: { id } },
        body: { reason: reason || null },
      }),
    'Boda retirada. Está en la papelera, en Legal.',
    'No se ha podido retirar',
  );

export const useRestoreWedding = () =>
  useLegalMutation(
    (id: string) =>
      apiClient.POST('/wedding-legal/trash/{id}/restore', {
        params: { path: { id } },
      }),
    'Boda restaurada',
    'No se ha podido restaurar',
  );

export const useDestroyWedding = () =>
  useLegalMutation(
    (id: string) =>
      apiClient.DELETE('/wedding-legal/trash/{id}', {
        params: { path: { id } },
      }),
    'Boda eliminada',
    'No se ha podido eliminar',
  );

export const useCreateDataRequest = () =>
  useLegalMutation(
    (body: S['CreateDataRequestDto']) =>
      apiClient.POST('/wedding-legal/requests', { body }),
    'Petición apuntada',
    'No se ha podido apuntar',
  );

export const useResolveDataRequest = () =>
  useLegalMutation(
    ({ id, ...body }: S['ResolveDataRequestDto'] & { id: string }) =>
      apiClient.POST('/wedding-legal/requests/{id}/resolve', {
        params: { path: { id } },
        body,
      }),
    'Petición cerrada',
    'No se ha podido cerrar',
  );

/** Borra a la persona; la API dice si se le ha podido avisar. */
export function useEraseFromRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await apiClient.POST(
        '/wedding-legal/requests/{id}/erase',
        { params: { path: { id } } },
      );
      if (error) throw error;
      return data!.notified;
    },
    onSuccess(notified) {
      void qc.invalidateQueries({ queryKey: KEY });
      void qc.invalidateQueries({ queryKey: ['weddings'] });
      if (notified) toast.success('Datos borrados y persona avisada');
      else
        toast.info('Datos borrados. No se le ha avisado por email: hazlo tú.');
    },
    onError: fail('No se han podido borrar los datos'),
  });
}

export function useRequestData(id: string | null) {
  return useQuery({
    queryKey: [...KEY, 'request-data', id],
    enabled: id !== null,
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-legal/requests/{id}/data',
        { params: { path: { id: id! } } },
      );
      if (error) throw error;
      return data;
    },
  });
}

export function useGuestSearch(q: string) {
  return useQuery({
    queryKey: [...KEY, 'guests', q],
    enabled: q.trim().length >= 2,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-legal/guests', {
        params: { query: { q } },
      });
      if (error) throw error;
      return data;
    },
  });
}

/** Lo que se guarda de un email: contactos de la web, visitas y cuenta. */
export function useFindPerson() {
  return useMutation({
    mutationFn: async (email: string) => {
      const { data, error } = await apiClient.POST(
        '/wedding-legal/people/search',
        { body: { email } },
      );
      if (error) throw error;
      return { email, ...data! };
    },
    onError: fail('No se ha podido buscar'),
  });
}

export const useErasePerson = () =>
  useLegalMutation(
    (email: string) =>
      apiClient.POST('/wedding-legal/people/erase', { body: { email } }),
    'Datos borrados',
    'No se han podido borrar los datos',
  );

export function useErasableVenues() {
  return useQuery({
    queryKey: [...KEY, 'venues'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-legal/venues');
      if (error) throw error;
      return data;
    },
  });
}

export const useEraseVenue = () =>
  useLegalMutation(
    (id: string) =>
      apiClient.DELETE('/wedding-legal/venues/{id}', {
        params: { path: { id } },
      }),
    'Finca borrada',
    'No se ha podido borrar la finca',
  );

/** Abre el acuerdo firmado. */
export function openAgreement(partyId: string, version: number) {
  return openViewUrl(() =>
    apiClient.GET('/wedding-legal/agreements/{partyId}/{version}/view-url', {
      params: { path: { partyId, version } },
    }),
  );
}

/** Descarga en Excel todo lo que se va a borrar de la boda. */
export function useExportWedding() {
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await apiClient.GET('/weddings/{id}/export', {
        params: { path: { id } },
      });
      if (error || !data) throw error;
      const blob = new Blob(
        [
          workbook(
            data.sheets.map(({ name, rows }) => ({
              name,
              title: data.title,
              widths: (rows[0] ?? []).map((_, i) =>
                Math.min(
                  50,
                  Math.max(...rows.map((r) => (r[i] ?? '').length)) + 3,
                ),
              ),
              rows,
            })),
          ),
        ],
        {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Copia-${data.title.replace(/[^\p{L}\p{N}]+/gu, '-')}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    },
    onError: fail('No se ha podido exportar'),
  });
}
