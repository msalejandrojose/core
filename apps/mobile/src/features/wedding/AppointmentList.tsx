import {
  IonButton,
  IonItem,
  IonLabel,
  IonList,
  useIonAlert,
} from '@ionic/react';
import { useCallback, useState } from 'react';
import { apiClient } from '@/api/client';
import { toast } from '@/lib/toast';
import { AppointmentModal } from './AppointmentModal';
import { APPOINTMENT_NAME, slotText, type Appointment } from './appointments';
import { apiMessage } from './format';
import { Muted, Pill, SectionTitle, type Tone } from './ui';

const STATUS: Record<Appointment['status'], { label: string; tone: Tone }> = {
  REQUESTED: { label: 'Por confirmar', tone: 'amber' },
  CONFIRMED: { label: 'Confirmada', tone: 'green' },
  DECLINED: { label: 'No puede ser', tone: 'neutral' },
  CANCELLED: { label: 'Cancelada', tone: 'neutral' },
};

/** Las citas próximas de la pareja, en Inicio, y el botón para pedir otra. */
export function AppointmentList({
  items,
  weddingId,
  canAsk,
  onChange,
}: {
  items: Appointment[];
  weddingId: string;
  /** Antes de la boda. */
  canAsk: boolean;
  onChange: () => Promise<unknown>;
}) {
  const [alert] = useIonAlert();
  const open = items.filter((a) => a.status !== 'CANCELLED');
  const [asking, setAsking] = useState(false);
  const close = useCallback(() => setAsking(false), []);
  if (!open.length && !canAsk) return null;

  function cancel(a: Appointment) {
    void alert({
      header: '¿Cancelar la cita?',
      message: `${APPOINTMENT_NAME[a.kind]}, ${slotText(a.startsAt).toLowerCase()}. Avisamos a ${a.placeName}.`,
      buttons: [
        { text: 'No', role: 'cancel' },
        {
          text: 'Cancelar la cita',
          role: 'destructive',
          handler: () => {
            void (async () => {
              const { error } = await apiClient.POST(
                '/wedding-appointments/{id}/cancel',
                { params: { path: { id: a.id } } },
              );
              if (error)
                toast.warning(
                  apiMessage(error, 'No se ha podido cancelar la cita'),
                );
              else toast.success('Cita cancelada');
              await onChange();
            })();
          },
        },
      ],
    });
  }

  return (
    <>
      <SectionTitle
        action={
          canAsk && (
            <IonButton
              size="small"
              fill="clear"
              onClick={() => setAsking(true)}
            >
              Pedir cita
            </IonButton>
          )
        }
      >
        Vuestras citas
      </SectionTitle>
      {!open.length && (
        <Muted>
          Aquí podéis pedir la prueba de menú o una visita a la finca.
        </Muted>
      )}
      <IonList inset style={{ margin: 0 }} hidden={!open.length}>
        {open.map((a) => (
          <IonItem key={a.id} lines="inset">
            <IonLabel className="ion-text-wrap">
              <strong>{APPOINTMENT_NAME[a.kind]}</strong>
              <p>{slotText(a.startsAt)}</p>
              <p>{a.placeName}</p>
              <div style={{ marginTop: 6 }}>
                <Pill tone={STATUS[a.status].tone}>
                  {STATUS[a.status].label}
                </Pill>
              </div>
            </IonLabel>
            {a.canCancel && (
              <IonButton
                slot="end"
                size="small"
                fill="clear"
                onClick={() => cancel(a)}
              >
                Cancelar
              </IonButton>
            )}
          </IonItem>
        ))}
      </IonList>
      <AppointmentModal
        isOpen={asking}
        weddingId={weddingId}
        onClose={close}
        onAsked={onChange}
      />
    </>
  );
}
