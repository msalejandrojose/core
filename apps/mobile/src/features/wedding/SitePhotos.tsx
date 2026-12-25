import { useRef, useState } from 'react';
import { IonButton, useIonActionSheet, useIonAlert } from '@ionic/react';
import { toast } from '@/lib/toast';
import { apiMessage } from './format';
import {
  addPhoto,
  deletePhoto,
  photoUrl,
  updatePhoto,
  type Site,
  type SitePhoto,
} from './site';
import { Muted } from './ui';

/** Las mismas que admite la API. */
const MAX_PHOTOS = 30;

/** Botón que abre las fotos del móvil. */
export function PhotoInput({
  label,
  disabled,
  multiple,
  onPick,
}: {
  label: string;
  disabled?: boolean;
  multiple?: boolean;
  onPick: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple={multiple}
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          // Que se pueda volver a elegir la misma.
          e.target.value = '';
          if (files.length) onPick(files);
        }}
      />
      <IonButton
        fill="outline"
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        {label}
      </IonButton>
    </>
  );
}

/** Las fotos de los novios: añadir, ordenar, describir y quitar. */
export function SitePhotos({
  weddingId,
  site,
  setSite,
}: {
  weddingId: string;
  site: Site;
  setSite: (s: Site) => void;
}) {
  const [progress, setProgress] = useState('');
  const [sheet] = useIonActionSheet();
  const [alert] = useIonAlert();
  const { photos } = site;

  async function upload(picked: File[]) {
    const files = picked.slice(0, MAX_PHOTOS - photos.length);
    let failed = 0;
    let problem: unknown;
    for (const [i, file] of files.entries()) {
      setProgress(
        files.length > 1
          ? `Subiendo ${i + 1} de ${files.length}…`
          : 'Subiendo…',
      );
      try {
        const { data, error } = await addPhoto(weddingId, file);
        if (data) setSite(data);
        else {
          failed++;
          problem = error;
        }
      } catch {
        failed++;
      }
    }
    setProgress('');
    if (failed)
      toast.warning(
        failed === 1
          ? apiMessage(problem, 'Una foto no se ha podido subir')
          : `${failed} fotos no se han podido subir`,
      );
    else if (files.length < picked.length)
      toast.warning(`Caben ${MAX_PHOTOS} fotos: el resto se ha quedado fuera`);
  }

  async function save(run: ReturnType<typeof updatePhoto>) {
    const { data, error } = await run;
    if (data) setSite(data);
    else toast.warning(apiMessage(error, 'No se pudo guardar'));
  }

  const describe = (p: SitePhoto) =>
    void alert({
      header: 'Pie de foto',
      inputs: [
        {
          name: 'caption',
          type: 'text',
          value: p.caption ?? '',
          placeholder: 'Nuestro primer viaje',
          attributes: { maxlength: 160, 'aria-label': 'Pie de foto' },
        },
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Guardar',
          handler: (v: { caption: string }) =>
            void save(updatePhoto(weddingId, p.id, { caption: v.caption })),
        },
      ],
    });

  const open = (p: SitePhoto, i: number) =>
    void sheet({
      header: p.caption ?? `Foto ${i + 1}`,
      buttons: [
        ...(i > 0
          ? [
              {
                text: 'Ponerla la primera, en grande',
                handler: () =>
                  void save(updatePhoto(weddingId, p.id, { first: true })),
              },
            ]
          : []),
        {
          text: p.caption ? 'Cambiar el pie de foto' : 'Poner un pie de foto',
          role: 'caption',
        },
        {
          text: 'Quitarla de la web',
          role: 'destructive',
          handler: () =>
            void save(
              deletePhoto(weddingId, p.id) as ReturnType<typeof updatePhoto>,
            ),
        },
        { text: 'Cancelar', role: 'cancel' },
      ],
      // Con el menú ya cerrado: si se solapan, Ionic deja la pantalla oculta
      // para los lectores de pantalla.
      onDidDismiss: (e) => {
        if (e.detail.role === 'caption') describe(p);
      },
    });

  return (
    <div className="bodas-card" style={{ display: 'grid', gap: 12 }}>
      {photos.length > 0 ? (
        <div className="bodas-site__photos">
          {photos.map((p, i) => (
            <button
              key={p.id}
              type="button"
              disabled={!site.canEdit}
              aria-label={`Foto ${i + 1}${p.caption ? `: ${p.caption}` : ''}`}
              onClick={() => open(p, i)}
            >
              <img src={photoUrl(p.thumbUrl)} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      ) : (
        <Muted>
          Poned vuestras fotos favoritas. La primera sale en grande.
        </Muted>
      )}
      {site.canEdit && photos.length < MAX_PHOTOS && (
        <PhotoInput
          multiple
          label={progress || 'Añadir fotos'}
          disabled={!!progress}
          onPick={(f) => void upload(f)}
        />
      )}
      <span role="status" className="ion-hide">
        {progress}
      </span>
    </div>
  );
}
