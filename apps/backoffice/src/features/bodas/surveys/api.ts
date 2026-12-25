import type { components } from '@core/api-client';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';

type S = components['schemas'];
export type VenueReviews = S['VenueReviewsDto'];
export type PublicReview = S['PublicReviewDto'];
export type Review = S['ReviewDto'];
export type SurveyRow = S['SurveyRowDto'];
export type SurveyAlert = S['SurveyAlertDto'];
export type SurveyDetail = S['SurveyDetailDto'];
export type SurveyPlan = S['SurveyPlanDto'];
export type SurveyAudience = SurveyPlan['audience'];
export type QuestionKind = S['SurveyQuestionDto']['kind'];
export type SavePlan = S['SaveSurveyPlanDto'];
export type WithdrawalReason = NonNullable<Review['withdrawnReason']>;

export const PAGE = 25;
const KEY = ['weddings', 'surveys'] as const;
const venueKey = (id: string) => [...KEY, 'venue', id] as const;

const failed = (text: string) => (e: unknown) =>
  toast.error(getApiErrorMessage(e, text));

// ── La finca ─────────────────────────────────────────────────────────────

export function useVenueReviews(venueId: string) {
  return useQuery({
    queryKey: venueKey(venueId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-venues/{id}/reviews',
        { params: { path: { id: venueId } } },
      );
      if (error || !data) throw error;
      return data;
    },
  });
}

/** Con el texto vacío, quita la respuesta. */
export function useReplyReview(venueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { reviewId: string; text: string }) => {
      const { data, error } = await apiClient.PUT(
        '/wedding-venues/{id}/reviews/{reviewId}/reply',
        {
          params: { path: { id: venueId, reviewId: input.reviewId } },
          body: { text: input.text },
        },
      );
      if (error || !data) throw error;
      return data;
    },
    onSuccess: (data, { text }) => {
      qc.setQueryData(venueKey(venueId), data);
      toast.success(text ? 'Respuesta publicada' : 'Respuesta quitada');
    },
    onError: failed('No se pudo publicar la respuesta'),
  });
}

// ── La organización ──────────────────────────────────────────────────────

export function useSurveyResponses(page: number) {
  return useQuery({
    queryKey: [...KEY, 'responses', page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-surveys/responses',
        {
          params: { query: { page, limit: PAGE } },
        },
      );
      if (error || !data) throw error;
      return data;
    },
  });
}

export function useWeddingSurvey(weddingId: string) {
  return useQuery({
    queryKey: [...KEY, 'wedding', weddingId],
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-surveys/responses/{weddingId}',
        { params: { path: { weddingId } } },
      );
      if (error || !data) throw error;
      return data;
    },
  });
}

/** "Ya está hablado": el aviso deja de salir para todos. */
export function useHandleAlert() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (weddingId: string) => {
      const { error } = await apiClient.POST(
        '/wedding-surveys/responses/{weddingId}/handled',
        { params: { path: { weddingId } } },
      );
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
    onError: failed('No se pudo guardar'),
  });
}

export function useWithdrawReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      reviewId: string;
      reason: WithdrawalReason;
      note?: string;
    }) => {
      const { reviewId, ...body } = input;
      const { error } = await apiClient.POST(
        '/wedding-surveys/reviews/{reviewId}/withdrawal',
        { params: { path: { reviewId } }, body },
      );
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Reseña retirada. La pareja recibe un correo.');
      return qc.invalidateQueries({ queryKey: KEY });
    },
    onError: failed('No se pudo retirar la reseña'),
  });
}

export function useRestoreReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (reviewId: string) => {
      const { error } = await apiClient.DELETE(
        '/wedding-surveys/reviews/{reviewId}/withdrawal',
        { params: { path: { reviewId } } },
      );
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Reseña publicada otra vez');
      return qc.invalidateQueries({ queryKey: KEY });
    },
    onError: failed('No se pudo publicar la reseña'),
  });
}

export function useSurveyPlans(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, 'plans'],
    enabled,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-surveys/plans');
      if (error || !data) throw error;
      return data;
    },
  });
}

export function useSavePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { audience: SurveyAudience; body: SavePlan }) => {
      const { data, error } = await apiClient.PUT(
        '/wedding-surveys/plans/{audience}',
        { params: { path: { audience: input.audience } }, body: input.body },
      );
      if (error || !data) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.setQueryData([...KEY, 'plans'], data);
      toast.success('Encuesta guardada');
    },
    onError: failed('No se pudo guardar la encuesta'),
  });
}

// ── Textos ───────────────────────────────────────────────────────────────

const decimal = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
/** 4,3 */
export const rate = (n: number) => decimal.format(n);

export const count = (n: number, one: string, many: string) =>
  `${n.toLocaleString('es-ES', { useGrouping: true })} ${n === 1 ? one : many}`;

export const stars = (n: number) => count(n, 'estrella', 'estrellas');

/** "2026-12" → "diciembre de 2026" */
export const monthText = (month: string) =>
  new Date(`${month}-15T12:00:00`).toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  });

export const WITHDRAWAL: Record<WithdrawalReason, string> = {
  INSULTS: 'Tiene insultos',
  PERSONAL_DATA: 'Cuenta datos de otras personas',
  NOT_REAL: 'No es de una boda real',
  REQUESTED: 'Lo pide la pareja',
};

export const KIND_LABEL: Record<QuestionKind, string> = {
  STARS: 'Estrellas',
  TEXT: 'Texto',
  YES_NO: 'Sí o no',
};
