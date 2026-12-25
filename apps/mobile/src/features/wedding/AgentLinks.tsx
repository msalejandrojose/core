import { IonIcon, IonItem, IonLabel, IonList } from '@ionic/react';
import { sparklesOutline } from 'ionicons/icons';
import { useAgents, type Placement } from './agents';

/** Entradas a esos agentes. Si no hay ninguno, no sale nada. */
export function AgentLinks({
  placement,
  to,
}: {
  placement: Placement;
  to: string;
}) {
  const { data } = useAgents(placement);
  if (!data?.length) return null;
  return (
    <IonList inset style={{ margin: 0 }}>
      {data.map((a) => (
        <IonItem key={a.code} routerLink={`${to}/${a.code}`} detail>
          <IonIcon slot="start" icon={sparklesOutline} color="primary" />
          <IonLabel className="ion-text-wrap">
            <strong>{a.name}</strong>
            <p>Preguntad lo que cuesta algo o pedid una cita</p>
          </IonLabel>
        </IonItem>
      ))}
    </IonList>
  );
}
