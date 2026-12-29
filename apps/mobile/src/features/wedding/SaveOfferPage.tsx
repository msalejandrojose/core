import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IonButton, IonInput, useIonRouter } from '@ionic/react';
import { useLocation } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage, euros } from './format';
import { splitNames } from './money';
import { Muted, Screen } from './ui';
import { useLoad } from './use-load';
import { useMyWedding, useWeddingStore } from './use-my-wedding';

/**
 * Llegan desde el enlace de una finca. Con boda, el presupuesto se suma a sus
 * fincas; sin ella, se estrena con los nombres de los dos.
 */
export default function SaveOfferPage() {
  const [token] = useState(
    // La página sigue montada al irse a otra: se queda con el suyo.
    new URLSearchParams(useLocation().search).get('presupuesto') ?? '',
  );
  const wedding = useMyWedding();
  const loadWedding = useWeddingStore((s) => s.load);
  const legal = useWeddingStore((s) => s.legal);
  const router = useIonRouter();
  const offer = useLoad(token || undefined, () =>
    apiClient.GET('/couple-offer', { headers: { 'X-Offer-Token': token } }),
  );
  const [names, setNames] = useState<[string, string]>();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const sent = useRef(false);
  const [a, b] = names ?? splitNames(offer.data?.coupleNames ?? '');

  async function save(partnerAName?: string, partnerBName?: string) {
    setSaving(true);
    setProblem('');
    try {
      const { data, error } = await apiClient.POST('/wedding-saved-offers', {
        body: { token, partnerAName, partnerBName },
      });
      if (!data)
        return setProblem(apiMessage(error, 'No se ha podido guardar'));
      // Ya tienen boda: que lo sepan las demás pantallas.
      await loadWedding(true);
      toast.success('Guardado en vuestra cuenta');
      router.push(`/tabs/pagos/finca/${data.quoteId}`, 'root', 'replace');
    } catch {
      setProblem('Sin conexión: no se ha guardado. Probad otra vez.');
    } finally {
      setSaving(false);
    }
  }

  // Con boda no hay nada que preguntar.
  const ready = wedding.status === 'ok' && !legal && !!token;
  useEffect(() => {
    if (!ready || sent.current) return;
    sent.current = true;
    void save();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const shell = (children: ReactNode) => (
    <Screen title="Guardar el presupuesto" back="/tabs/home">
      {children}
    </Screen>
  );
  if (!token || offer.error)
    return shell(
      <EmptyState
        title="Este enlace no funciona"
        description="Puede que la finca haya borrado el presupuesto. Pedidle el enlace otra vez."
      />,
    );
  if (wedding.status === 'error')
    return shell(<ErrorState onRetry={() => void loadWedding(true)} />);
  if (problem && wedding.status === 'ok')
    return shell(
      <EmptyState
        title="No se ha guardado"
        description={problem}
        actionLabel="Probar otra vez"
        onAction={() => void save()}
      />,
    );
  if (wedding.status !== 'none' || !offer.data)
    return shell(<SkeletonList rows={4} />);

  return shell(
    <>
      <div className="bodas-card bodas-money-total">
        <Muted>{offer.data.venueName}</Muted>
        <span className="bodas-big">{euros(offer.data.totalCents)}</span>
        <Muted>IVA incluido · {offer.data.guests} invitados</Muted>
      </div>
      <p style={{ margin: '0 4px' }}>
        ¿Quiénes os casáis? Con esto os hacemos sitio para guardar este
        presupuesto y compararlo con otros.
      </p>
      <div className="bodas-form bodas-money-form">
        <IonInput
          className="core-field"
          label="Tu nombre"
          labelPlacement="stacked"
          fill="outline"
          autocapitalize="words"
          maxlength={120}
          value={a}
          onIonInput={(e) => setNames([e.detail.value ?? '', b])}
        />
        <IonInput
          className="core-field"
          label="El de tu pareja"
          labelPlacement="stacked"
          fill="outline"
          autocapitalize="words"
          maxlength={120}
          value={b}
          onIonInput={(e) => setNames([a, e.detail.value ?? ''])}
        />
        <div role="alert" className="bodas-problem">
          {problem}
        </div>
        <IonButton
          expand="block"
          disabled={saving || !a.trim() || !b.trim()}
          onClick={() => void save(a, b)}
        >
          Guardar el presupuesto
        </IonButton>
        <Muted>
          La finca no ve vuestra cuenta ni los presupuestos de otras. Solo sabrá
          lo que le contestéis.
        </Muted>
      </div>
    </>,
  );
}
