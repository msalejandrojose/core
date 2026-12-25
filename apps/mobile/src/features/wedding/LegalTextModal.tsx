import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonModal,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { longDay } from './format';
import { useLegalDocument, type LegalKind } from './legal';
import { Muted } from './ui';

export interface LegalReading {
  kind: LegalKind;
  title: string;
}

/** Texto legal a pantalla completa. */
export function LegalTextModal({
  reading,
  onClose,
}: {
  reading: LegalReading | null;
  onClose: () => void;
}) {
  return (
    <IonModal
      isOpen={!!reading}
      onDidDismiss={onClose}
      htmlAttributes={{ 'aria-label': reading?.title ?? 'Texto legal' }}
    >
      <IonHeader>
        <IonToolbar>
          <IonTitle>{reading?.title}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose}>Cerrar</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>{reading && <Text kind={reading.kind} />}</IonContent>
    </IonModal>
  );
}

function Text({ kind }: { kind: LegalKind }) {
  const { data, loading } = useLegalDocument(kind);
  return (
    <div className="bodas-legal-text">
      {data ? (
        <>
          <Muted>
            Versión {data.version}.0 · {longDay(data.publishedAt)}
          </Muted>
          {data.blocks.map((b, i) =>
            b.type === 'HEADING' ? (
              <h2 key={i}>{b.text}</h2>
            ) : b.type === 'ITEM' ? (
              <p key={i} className="bodas-legal-item">
                {b.text}
              </p>
            ) : (
              <p key={i}>{b.text}</p>
            ),
          )}
        </>
      ) : loading ? (
        <IonSpinner name="crescent" aria-label="Cargando" />
      ) : (
        <p>
          Este texto todavía no está publicado, o no hay conexión para cargarlo.
        </p>
      )}
    </div>
  );
}
