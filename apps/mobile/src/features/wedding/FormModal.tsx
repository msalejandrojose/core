import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonModal,
  IonTitle,
  IonToolbar,
  useIonAlert,
} from '@ionic/react';
import { FormContext } from './form';
import { useBackCloses } from './use-back-closes';

/** Ventana con un formulario: no se cierra perdiendo lo escrito sin avisar. */
export function FormModal({
  isOpen,
  title,
  onClose,
  children,
}: {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const changed = useRef(false);
  const modal = useRef<HTMLIonModalElement>(null);
  const [alert] = useIonAlert();
  const ask = useCallback(() => void modal.current?.dismiss(), []);
  const close = useCallback(() => {
    changed.current = false;
    void modal.current?.dismiss();
  }, []);
  const dirty = useCallback(() => {
    changed.current = true;
  }, []);
  const form = useMemo(() => ({ close, dirty }), [close, dirty]);
  useBackCloses(isOpen, ask);

  const canDismiss = () =>
    new Promise<boolean>((resolve) => {
      if (!changed.current) return resolve(true);
      void alert({
        header: '¿Salir sin guardar?',
        message: 'Se perderá lo que habéis escrito.',
        buttons: [
          { text: 'Seguir editando', role: 'cancel' },
          { text: 'Salir sin guardar', role: 'destructive' },
        ],
        onDidDismiss: (e) => {
          const leave = e.detail.role === 'destructive';
          // Al cerrarse, el modal vuelve a preguntar si puede.
          if (leave) changed.current = false;
          resolve(leave);
        },
      });
    });

  return (
    <IonModal
      ref={modal}
      isOpen={isOpen}
      htmlAttributes={{ 'aria-label': title }}
      canDismiss={canDismiss}
      onDidDismiss={() => {
        changed.current = false;
        onClose();
      }}
    >
      <IonHeader>
        <IonToolbar>
          <IonTitle>{title}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={ask}>Cerrar</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        {isOpen && <FormContext value={form}>{children}</FormContext>}
      </IonContent>
    </IonModal>
  );
}
