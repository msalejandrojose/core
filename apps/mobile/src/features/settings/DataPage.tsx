import { useState } from 'react';
import { IonItem, IonLabel, IonList, useIonAlert } from '@ionic/react';
import { apiClient } from '@/api/client';
import { toast } from '@/lib/toast';
import { apiMessage, longDay } from '@/features/wedding/format';
import type { DataRequestKind } from '@/features/wedding/legal';
import {
  LegalTextModal,
  type LegalReading,
} from '@/features/wedding/LegalTextModal';
import { Muted, Screen } from '@/features/wedding/ui';

const DOCUMENTS: LegalReading[] = [
  { kind: 'TERMS', title: 'Condiciones de uso' },
  { kind: 'PRIVACY', title: 'Política de privacidad' },
  { kind: 'RETENTION', title: 'Conservación y borrado de datos' },
  { kind: 'NOTICE', title: 'Aviso legal' },
];

/** Vuestros datos: textos legales y pedir una copia o el borrado. */
export default function DataPage() {
  const [reading, setReading] = useState<LegalReading | null>(null);
  const [alert] = useIonAlert();

  async function send(kind: DataRequestKind) {
    const { data, error } = await apiClient.POST('/wedding-legal/my-requests', {
      body: { kind },
    });
    if (error || !data)
      toast.error(apiMessage(error, 'No se ha podido enviar'));
    else
      toast.success(
        `Petición enviada. Os contestaremos por email antes del ${longDay(data.dueDate)}.`,
      );
  }

  function ask(kind: DataRequestKind, header: string, message: string) {
    void alert({
      header,
      message,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Enviar petición',
          role: kind === 'ERASE' ? 'destructive' : undefined,
          handler: () => void send(kind),
        },
      ],
    });
  }

  return (
    <Screen title="Vuestros datos" back="/tabs/settings">
      <IonList inset className="core-group" style={{ margin: 0 }}>
        {DOCUMENTS.map((d) => (
          <IonItem key={d.kind} button detail onClick={() => setReading(d)}>
            <IonLabel className="ion-text-wrap">{d.title}</IonLabel>
          </IonItem>
        ))}
      </IonList>
      <IonList inset className="core-group" style={{ margin: 0 }}>
        <IonItem
          button
          detail
          onClick={() =>
            ask(
              'ACCESS',
              '¿Pedir una copia?',
              'Os la enviaremos por email, con lo que guardamos de vosotros y de la boda.',
            )
          }
        >
          <IonLabel className="ion-text-wrap">
            Pedir una copia de nuestros datos
          </IonLabel>
        </IonItem>
        <IonItem
          button
          detail
          lines="none"
          onClick={() =>
            ask(
              'ERASE',
              '¿Pedir que borremos vuestros datos?',
              'Os escribiremos antes de borrar nada, porque después no se puede recuperar.',
            )
          }
        >
          <IonLabel color="danger" className="ion-text-wrap">
            Pedir que borréis nuestros datos
          </IonLabel>
        </IonItem>
      </IonList>
      <Muted>Contestamos por email en un mes como máximo.</Muted>
      <LegalTextModal reading={reading} onClose={() => setReading(null)} />
    </Screen>
  );
}
