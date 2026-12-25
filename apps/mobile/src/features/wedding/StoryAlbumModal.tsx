import {
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonModal,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { checkmarkCircle } from 'ionicons/icons';
import { useCallback, useRef, useState } from 'react';
import { ErrorState, SkeletonList } from '@/components/ux';
import { photoUrl, useAlbumPhotos } from './album';
import { useBackCloses } from './use-back-closes';

/** Elegir fotos del álbum de los invitados. */
export function StoryAlbumModal({
  isOpen,
  weddingId,
  max,
  onClose,
  onPick,
}: {
  isOpen: boolean;
  weddingId: string;
  max: number;
  onClose: () => void;
  onPick: (photoIds: string[]) => void;
}) {
  const modal = useRef<HTMLIonModalElement>(null);
  const dismiss = useCallback(() => void modal.current?.dismiss(), []);
  useBackCloses(isOpen, dismiss);
  return (
    <IonModal ref={modal} isOpen={isOpen} onDidDismiss={onClose}>
      <Picker
        weddingId={weddingId}
        max={max}
        onClose={dismiss}
        onPick={(ids) => {
          onPick(ids);
          dismiss();
        }}
      />
    </IonModal>
  );
}

function Picker({
  weddingId,
  max,
  onClose,
  onPick,
}: {
  weddingId: string;
  max: number;
  onClose: () => void;
  onPick: (photoIds: string[]) => void;
}) {
  const { list, error, reload, more } = useAlbumPhotos(weddingId, 'ALL');
  const [ids, setIds] = useState<string[]>([]);
  // Con el cupo lleno, la nueva entra por la más antigua.
  const toggle = (id: string) =>
    setIds((now) =>
      now.includes(id) ? now.filter((x) => x !== id) : [...now, id].slice(-max),
    );
  return (
    <>
      <IonHeader>
        <IonToolbar>
          <IonTitle>
            {max === 1 ? 'Elegid una foto' : `Elegid hasta ${max} fotos`}
          </IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose}>Cerrar</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {!list ? (
          error ? (
            <ErrorState onRetry={() => void reload()} />
          ) : (
            <SkeletonList rows={4} />
          )
        ) : (
          <div className="bodas-site__photos bodas-story__pick">
            {list.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={ids.includes(p.id)}
                aria-label={`Foto de ${p.guest.name}`}
                onClick={() => toggle(p.id)}
              >
                <img src={photoUrl(p.thumbUrl)} alt="" loading="lazy" />
                <IonIcon icon={checkmarkCircle} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        {more && (
          <IonButton expand="block" fill="clear" onClick={() => void more()}>
            Ver más fotos
          </IonButton>
        )}
      </IonContent>
      <IonFooter className="bodas-footer">
        <IonButton
          expand="block"
          disabled={!ids.length}
          onClick={() => onPick(ids)}
        >
          {ids.length > 1 ? `Usar estas ${ids.length}` : 'Usar esta'}
        </IonButton>
      </IonFooter>
    </>
  );
}
