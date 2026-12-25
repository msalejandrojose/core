import { useState } from 'react';
import {
  IonButton,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  useIonAlert,
} from '@ionic/react';
import { openOutline } from 'ionicons/icons';
import { toast } from '@/lib/toast';
import { apiMessage, longDay } from './format';
import { photoUrl, removeCover, setCover, type SiteStyle } from './site';
import { PhotoInput } from './SitePhotos';
import type { SiteTabProps } from './SitePage';
import { Muted } from './ui';
import { useMyWedding } from './use-my-wedding';
import '@fontsource/josefin-sans/600.css';
import '@fontsource/marcellus/400.css';
import '@fontsource/poiret-one/400.css';

const STYLES: { key: SiteStyle; name: string }[] = [
  { key: 'PLUM', name: 'Ciruela' },
  { key: 'OLIVE', name: 'Olivar' },
  { key: 'NIGHT', name: 'Noche' },
];

/** Los tres estilos y la foto de portada. */
export default function SiteLook({
  weddingId,
  site,
  setSite,
  change,
}: SiteTabProps) {
  const mine = useMyWedding();
  const wedding = mine.status === 'ok' ? mine.wedding : null;
  const [busy, setBusy] = useState(false);
  const [alert] = useIonAlert();
  const [a, b] = [wedding?.partnerAName ?? '', wedding?.partnerBName ?? ''];

  async function upload(files: File[]) {
    setBusy(true);
    try {
      const { data, error } = await setCover(weddingId, files[0]);
      if (data) setSite(data);
      else toast.warning(apiMessage(error, 'No se pudo poner la foto'));
    } catch {
      toast.warning('No hemos podido leer esa foto. Probad con otra.');
    }
    setBusy(false);
  }

  const askRemove = () =>
    void alert({
      header: '¿Quitar la foto de portada?',
      message: 'Volverá a salir el dibujo de la finca.',
      buttons: [
        { text: 'Dejarla', role: 'cancel' },
        {
          text: 'Quitarla',
          role: 'destructive',
          handler: () => void remove(),
        },
      ],
    });
  async function remove() {
    const { data, error } = await removeCover(weddingId);
    if (data) setSite(data);
    else toast.warning(apiMessage(error, 'No se pudo quitar'));
  }

  return (
    <>
      <div className="bodas-look" data-style={site.style}>
        <strong>
          {a} &amp;&nbsp;{b}
        </strong>
        {wedding?.date && <span>{longDay(wedding.date)}</span>}
        {site.coverUrl && (
          <img src={photoUrl(site.coverUrl)} alt="Vuestra foto de portada" />
        )}
      </div>
      <div className="bodas-looks" role="group" aria-label="Estilo de la web">
        {STYLES.map((s) => (
          <button
            key={s.key}
            type="button"
            aria-pressed={site.style === s.key}
            disabled={!site.canEdit}
            onClick={() => void change({ style: s.key })}
          >
            <span className="bodas-look" data-style={s.key} aria-hidden="true">
              {a[0]}&amp;{b[0]}
            </span>
            {s.name}
          </button>
        ))}
      </div>
      <IonList inset style={{ margin: 0 }}>
        <IonItem lines="none">
          <IonLabel className="ion-text-wrap">
            <div style={{ fontWeight: 700 }}>Foto de portada</div>
            <Muted>
              {site.coverUrl
                ? 'Sale en grande al abrir la web'
                : 'Ahora sale el dibujo de la finca'}
            </Muted>
            {site.canEdit && (
              <div className="bodas-actions" style={{ marginTop: 10 }}>
                <PhotoInput
                  label={
                    busy
                      ? 'Subiendo…'
                      : site.coverUrl
                        ? 'Cambiarla'
                        : 'Poner la vuestra'
                  }
                  disabled={busy}
                  onPick={(f) => void upload(f)}
                />
                {site.coverUrl && (
                  <IonButton fill="clear" disabled={busy} onClick={askRemove}>
                    Quitarla
                  </IonButton>
                )}
              </div>
            )}
          </IonLabel>
        </IonItem>
      </IonList>
      <IonButton
        fill="outline"
        href={site.previewUrl}
        target="_blank"
        rel="noreferrer"
      >
        <IonIcon slot="start" icon={openOutline} aria-hidden="true" />
        Ver la web así
      </IonButton>
    </>
  );
}
