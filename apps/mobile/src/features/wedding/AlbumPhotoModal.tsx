import { IonIcon, IonModal, useIonAlert } from '@ionic/react';
import {
  closeOutline,
  downloadOutline,
  eyeOffOutline,
  eyeOutline,
  heart,
  heartOutline,
  trashOutline,
} from 'ionicons/icons';
import { useCallback, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { toast } from '@/lib/toast';
import {
  deletePhoto,
  photoBlob,
  photoUrl,
  updatePhoto,
  type AlbumPhoto,
} from './album';
import { apiMessage, dateTime } from './format';
import { useBackCloses } from './use-back-closes';

/** Al carrete con el menú de compartir; en el ordenador, descarga normal. */
async function save(weddingId: string, photo: AlbumPhoto) {
  const name = `${photo.guest.name}.jpg`;
  const blob = await photoBlob(weddingId, photo.id);
  if (!blob) {
    toast.warning('No se pudo descargar la foto');
    return;
  }
  const file = new File([blob], name, { type: 'image/jpeg' });
  const touch = window.matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  if (Capacitor.isNativePlatform()) {
    // La app de Android no descarga: se abre fuera y se guarda desde allí.
    window.open(photoUrl(photo.url), '_blank');
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Una foto del álbum a pantalla completa, con lo que podéis hacer con ella. */
export function AlbumPhotoModal({
  photo,
  weddingId,
  onMove,
  onClose,
  onChanged,
}: {
  photo: AlbumPhoto | null;
  weddingId: string;
  onMove: (step: 1 | -1) => void;
  onClose: () => void;
  /** `gone`: ya no va en la lista que se está viendo (oculta, mostrada o borrada). */
  onChanged: (photo: AlbumPhoto, gone: boolean) => void;
}) {
  const modal = useRef<HTMLIonModalElement>(null);
  const dismiss = useCallback(() => void modal.current?.dismiss(), []);
  useBackCloses(!!photo, dismiss);
  const [alert] = useIonAlert();
  const [busy, setBusy] = useState(false);
  const startX = useRef<number | null>(null);

  async function run(
    action: () => Promise<{ error?: unknown }>,
    done: () => void,
  ) {
    setBusy(true);
    try {
      const { error } = await action();
      if (error) toast.warning(apiMessage(error, 'No se pudo guardar'));
      else done();
    } catch {
      toast.warning('Sin conexión: no se ha guardado');
    } finally {
      setBusy(false);
    }
  }

  function toggleFavorite(p: AlbumPhoto) {
    const next = { ...p, favorite: !p.favorite };
    void run(
      () => updatePhoto(weddingId, p.id, { favorite: next.favorite }),
      () => onChanged(next, false),
    );
  }

  function toggleVisible(p: AlbumPhoto) {
    const show = p.status !== 'VISIBLE';
    void run(
      () => updatePhoto(weddingId, p.id, { visible: show }),
      () => {
        toast.success(
          show
            ? 'La foto vuelve a verse en el álbum.'
            : 'Foto oculta. Solo la veis vosotros.',
        );
        onChanged({ ...p, status: show ? 'VISIBLE' : 'HIDDEN' }, true);
        dismiss();
      },
    );
  }

  function remove(p: AlbumPhoto) {
    void alert({
      header: '¿Borrar la foto para siempre?',
      message: 'Desaparece del álbum y no se puede recuperar.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Borrar',
          role: 'destructive',
          handler: () => {
            void run(
              () => deletePhoto(weddingId, p.id),
              () => {
                toast.success('Foto borrada para siempre.');
                onChanged(p, true);
                dismiss();
              },
            );
          },
        },
      ],
    });
  }

  return (
    <IonModal
      ref={modal}
      isOpen={!!photo}
      className="bodas-photo-modal"
      onDidDismiss={onClose}
      htmlAttributes={{ 'aria-label': 'Foto del álbum' }}
    >
      {photo && (
        <div
          className="bodas-photo"
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') onMove(-1);
            if (e.key === 'ArrowRight') onMove(1);
          }}
        >
          <div className="bodas-photo__top">
            <button type="button" aria-label="Cerrar foto" onClick={dismiss}>
              <IonIcon icon={closeOutline} aria-hidden="true" />
            </button>
            <div>
              <strong>{photo.guest.name}</strong>
              <span>{dateTime(photo.at)}</span>
            </div>
          </div>
          <div
            className="bodas-photo__image"
            onTouchStart={(e) => {
              startX.current =
                e.touches.length === 1 ? e.touches[0].clientX : null;
            }}
            onTouchEnd={(e) => {
              if (startX.current === null) return;
              const dx = e.changedTouches[0].clientX - startX.current;
              startX.current = null;
              if (Math.abs(dx) > 60) onMove(dx > 0 ? -1 : 1);
            }}
          >
            <img
              key={photo.id}
              src={photoUrl(photo.url)}
              alt={`Foto de ${photo.guest.name}`}
              style={{ backgroundImage: `url("${photoUrl(photo.thumbUrl)}")` }}
            />
          </div>
          <div className="bodas-photo__actions">
            {photo.status === 'HIDDEN' ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => remove(photo)}
              >
                <IonIcon icon={trashOutline} aria-hidden="true" />
                Borrar
              </button>
            ) : (
              <button
                type="button"
                aria-pressed={photo.favorite}
                disabled={busy}
                onClick={() => toggleFavorite(photo)}
              >
                <IonIcon
                  icon={photo.favorite ? heart : heartOutline}
                  aria-hidden="true"
                />
                Favorita
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => toggleVisible(photo)}
            >
              <IonIcon
                icon={photo.status === 'VISIBLE' ? eyeOffOutline : eyeOutline}
                aria-hidden="true"
              />
              {photo.status === 'VISIBLE' ? 'Ocultar' : 'Mostrar'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                save(weddingId, photo)
                  .catch(() => toast.warning('No se pudo descargar la foto'))
                  .finally(() => setBusy(false));
              }}
            >
              <IonIcon icon={downloadOutline} aria-hidden="true" />
              Descargar
            </button>
          </div>
        </div>
      )}
    </IonModal>
  );
}
