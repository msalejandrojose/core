import { useEffect, useState } from 'react';
import { IonLabel, IonSegment, IonSegmentButton } from '@ionic/react';
import { useLocation } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { useMoney, type Money } from './money';
import { MoneyExpenses } from './MoneyExpenses';
import { MoneyGifts } from './MoneyGifts';
import { MoneySummary } from './MoneySummary';
import { MoneyVersions } from './MoneyVersions';
import { Screen } from './ui';
import { useMyWedding, type MyWedding } from './use-my-wedding';

export interface MoneyTabProps {
  wedding: MyWedding;
  money: Money;
  setMoney: (m: Money) => void;
  reload: () => Promise<void>;
}

const TABS = [
  { id: 'resumen', label: 'Resumen', Tab: MoneySummary },
  { id: 'gastos', label: 'Gastos', Tab: MoneyExpenses },
  { id: 'versiones', label: 'Versiones', Tab: MoneyVersions },
  { id: 'regalos', label: 'Recibidos', Tab: MoneyGifts },
] as const;
type TabId = (typeof TABS)[number]['id'];

/** Todo el dinero de la boda: qué cuesta, con qué opciones y qué les dan. */
export default function MoneyPage() {
  const wedding = useMyWedding();
  const w = wedding.status === 'ok' ? wedding.wedding : undefined;
  const { data, setData, error, reload } = useMoney(w?.id);
  const [tab, setTab] = useState<TabId>('resumen');
  // Un enlace puede abrir una sección aunque la página ya estuviera montada.
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (pathname !== '/tabs/pagos') return;
    const asked = new URLSearchParams(search).get('ver');
    const found = TABS.find((t) => t.id === asked);
    if (found) setTab(found.id);
  }, [pathname, search]);
  const { Tab } = TABS.find((t) => t.id === tab)!;

  return (
    <Screen title="Dinero" onRefresh={reload} wide>
      {wedding.status === 'none' ? (
        <EmptyState
          title="Aún no tenéis una boda enlazada"
          description="Si una finca os ha mandado un presupuesto, abrid su enlace y guardadlo en vuestra cuenta."
        />
      ) : (
        <>
          <IonSegment
            value={tab}
            aria-label="Secciones de Dinero"
            onIonChange={(e) => setTab(e.detail.value as TabId)}
          >
            {TABS.map((t) => (
              <IonSegmentButton key={t.id} value={t.id}>
                <IonLabel>{t.label}</IonLabel>
              </IonSegmentButton>
            ))}
          </IonSegment>
          {data && w ? (
            <Tab wedding={w} money={data} setMoney={setData} reload={reload} />
          ) : error || wedding.status === 'error' ? (
            <ErrorState onRetry={() => void reload()} />
          ) : (
            <SkeletonList rows={5} />
          )}
        </>
      )}
    </Screen>
  );
}
