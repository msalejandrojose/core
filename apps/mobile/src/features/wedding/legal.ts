import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { useLoad } from './use-load';

type S = components['schemas'];
export type LegalGate = S['LegalGateDto'];
export type LegalDocument = S['LegalDocumentDto'];
export type LegalKind = LegalDocument['kind'];
export type DataRequestKind = S['CoupleDataRequestDto']['kind'];

/** Texto legal publicado. */
export function useLegalDocument(kind: LegalKind) {
  return useLoad<LegalDocument>(kind, () =>
    apiClient.GET('/wedding-legal/documents/{kind}', {
      params: { path: { kind } },
    }),
  );
}

/** "30 días" o "un año". */
export const retentionLabel = (days: number) =>
  days === 365 ? 'un año' : `${days} días`;
