import { useCallback, useEffect, useRef, useState } from 'react';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonInput,
  IonModal,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { apiClient } from '@/api/client';
import { ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import {
  APPOINTMENT_NAME,
  slotsByDay,
  type AppointmentOption,
} from './appointments';
import { apiMessage } from './format';
import { Muted } from './ui';
import { useBackCloses } from './use-back-closes';
import { useLoad } from './use-load';

/** Pedir una prueba de menú o una visita: se elige el día y una hora libre. */
export function AppointmentModal({
  isOpen,
  weddingId,
  onClose,
  onAsked,
}: {
  isOpen: boolean;
  weddingId: string;
  onClose: () => void;
  onAsked: () => Promise<unknown>;
}) {
  const modal = useRef<HTMLIonModalElement>(null);
  const dismiss = useCallback(() => void modal.current?.dismiss(), []);
  useBackCloses(isOpen, dismiss);
  return (
    <IonModal
      ref={modal}
      isOpen={isOpen}
      htmlAttributes={{ 'aria-label': 'Pedir una cita' }}
      onDidDismiss={onClose}
    >
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={dismiss}>Cancelar</IonButton>
          </IonButtons>
          <IonTitle>Pedir una cita</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {isOpen && (
          <AskForm weddingId={weddingId} onClose={dismiss} onAsked={onAsked} />
        )}
      </IonContent>
    </IonModal>
  );
}

function AskForm({
  weddingId,
  onClose,
  onAsked,
}: {
  weddingId: string;
  onClose: () => void;
  onAsked: () => Promise<unknown>;
}) {
  const { data, error, reload } = useLoad<AppointmentOption[]>(weddingId, () =>
    apiClient.GET('/wedding-appointments/options', {
      params: { query: { weddingId } },
    }),
  );
  const [picked, setPicked] = useState<AppointmentOption['kind']>();
  const [day, setDay] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [people, setPeople] = useState('2');
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  if (!data)
    return error ? (
      <ErrorState onRetry={() => void reload()} />
    ) : (
      <SkeletonList rows={4} />
    );

  // La primera que tenga huecos, mientras no se elija otra.
  const option =
    data.find((o) => o.kind === picked) ??
    data.find((o) => o.slots.length) ??
    data[0];
  const days = slotsByDay(option?.slots ?? []);
  const current = days.find((d) => d.day === day) ?? days[0];
  // Si alguien coge el hueco mientras tanto, deja de estar elegido.
  const slot = current?.hours.find((h) => h.at === startsAt)?.at;

  async function ask() {
    if (!option || !slot) return;
    const n = Number(people);
    if (people.trim() && (!Number.isInteger(n) || n < 1 || n > 50)) {
      toast.warning('Escribid cuántas personas vais, entre 1 y 50.');
      return;
    }
    setBusy(true);
    const res = await apiClient
      .POST('/wedding-appointments', {
        body: {
          weddingId,
          kind: option.kind,
          startsAt: slot,
          people: people.trim() ? n : null,
        },
      })
      .catch(() => ({ data: undefined, error: undefined }));
    if (res.data) {
      toast.success(
        `Cita pedida. Os avisamos cuando ${res.data.placeName} la confirme.`,
      );
      await onAsked();
      if (alive.current) onClose();
      return;
    }
    toast.warning(apiMessage(res.error, 'No se ha podido pedir la cita'));
    await reload();
    if (alive.current) setBusy(false);
  }

  return (
    <div className="bodas-form" style={{ display: 'grid', gap: 18 }}>
      <fieldset className="bodas-chips">
        <legend>Para qué</legend>
        {data.map((o) => (
          <button
            key={o.kind}
            type="button"
            aria-pressed={o === option}
            onClick={() => setPicked(o.kind)}
          >
            {APPOINTMENT_NAME[o.kind]}
          </button>
        ))}
      </fieldset>
      {!option || !current ? (
        <div role="status">
          <p style={{ marginTop: 0 }}>{option?.problem}</p>
          <IonButton
            fill="outline"
            routerLink="/tabs/mensajes"
            onClick={onClose}
          >
            Escribir a la organización
          </IonButton>
        </div>
      ) : (
        <>
          <IonSelect
            className="core-field"
            label={`Día, con ${option.placeName}`}
            labelPlacement="stacked"
            fill="outline"
            interface="action-sheet"
            cancelText="Cancelar"
            value={current.day}
            onIonChange={(e) => setDay(e.detail.value as string)}
          >
            {days.map((d) => (
              <IonSelectOption key={d.day} value={d.day}>
                {d.day}
              </IonSelectOption>
            ))}
          </IonSelect>
          <fieldset className="bodas-chips">
            <legend>Hora</legend>
            {current.hours.map((h) => (
              <button
                key={h.at}
                type="button"
                aria-pressed={h.at === slot}
                onClick={() => setStartsAt(h.at)}
              >
                {h.label}
              </button>
            ))}
          </fieldset>
          <IonInput
            className="core-field"
            label="Cuántas personas vais"
            labelPlacement="stacked"
            fill="outline"
            inputmode="numeric"
            maxlength={2}
            value={people}
            onIonInput={(e) => setPeople(e.detail.value ?? '')}
          />
          <div style={{ display: 'grid', gap: 8 }}>
            <IonButton
              expand="block"
              disabled={!slot || busy}
              onClick={() => void ask()}
            >
              {busy
                ? 'Pidiendo…'
                : slot
                  ? 'Pedir esta cita'
                  : 'Elegid una hora'}
            </IonButton>
            <Muted>
              {option.placeName} la confirma y os avisamos. Podéis cancelarla
              desde Inicio.
            </Muted>
          </div>
        </>
      )}
    </div>
  );
}
