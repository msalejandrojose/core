import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { toast } from '@/lib/toast';
import { apiMessage } from './format';
import { useLoad } from './use-load';

type S = components['schemas'];
export type Guide = S['OnboardingGuideDto'];
export type GuideCouple = S['OnboardingCoupleDto'];
type Change = Omit<S['ChangeOnboardingDto'], 'view' | 'scopeId'>;

/** Primeros pasos de los novios. `guide` es `null` si no hay nada que enseñar. */
export function useOnboarding(weddingId: string | undefined) {
  const load = useLoad<S['OnboardingDto']>(weddingId, () =>
    apiClient.GET('/wedding-onboarding', {
      params: { query: { view: 'COUPLE' } },
    }),
  );

  /** Devuelve si se ha podido guardar. */
  async function change(body: Change): Promise<boolean> {
    if (!weddingId) return false;
    try {
      const { data, error } = await apiClient.PATCH('/wedding-onboarding', {
        body: { view: 'COUPLE', scopeId: weddingId, ...body },
      });
      if (data) {
        load.setData(data);
        return true;
      }
      toast.warning(apiMessage(error, 'No se pudo guardar'));
    } catch {
      toast.warning('No se pudo guardar. Revisad la conexión.');
    }
    return false;
  }

  return { guide: load.data?.guide ?? null, reload: load.reload, change };
}

export interface CoupleStep {
  title: string;
  why: string;
  cta: string;
  /** Sin él, el paso se hace en la propia tarjeta. */
  to?: string;
}

/** Textos de cada paso. El nombre de la pareja sale en el primero. */
export function coupleSteps(c: GuideCouple): Record<string, CoupleStep> {
  return {
    pareja: {
      title: `Que entre también ${c.partnerName}`,
      why: 'Le llega un email con su enlace. Los dos veis y cambiáis lo mismo.',
      cta: `Invitar a ${c.partnerName}`,
    },
    invitados: {
      title: 'Añadid a vuestra gente',
      why: 'Empezad por las dos familias. Poned a cada familia junta: recibirá una sola invitación.',
      cta: 'Añadir la primera familia',
      to: '/tabs/invitados?nueva=1',
    },
    web: {
      title: 'Dadle vuestro aire a la web',
      why: 'La fecha y el lugar ya están puestos. Elegid un estilo y una foto; nadie la ve hasta que la publiquéis.',
      cta: 'Elegir estilo y foto',
      to: '/tabs/home/web?ver=estilo',
    },
    tareas: {
      title: 'Mirad qué viene después',
      why: 'Vuestras tareas están ordenadas por meses, desde hoy hasta la boda.',
      cta: 'Ver nuestras tareas',
      to: '/tabs/tareas',
    },
  };
}
