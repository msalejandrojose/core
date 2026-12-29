import {
  IonButton,
  IonList,
  IonModal,
  useIonViewWillEnter,
} from '@ionic/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { shrinkPhoto } from '@/lib/shrink-photo';
import { toast } from '@/lib/toast';
import { photoBlob, useAlbum } from './album';
import { useSite } from './site';
import { PhotoInput } from './SitePhotos';
import {
  daysTo,
  kindsNow,
  markSeen,
  openKind,
  STORY_KINDS,
  STORY_NAMES,
  STORY_PHOTOS,
  storyOffer,
  weddingStory,
  type StoryKind,
} from './story';
import type { Story } from './story-draw';
import {
  canDownloadStory,
  canShareStory,
  downloadStory,
  shareStory,
} from './story-share';
import { StoryAlbumModal } from './StoryAlbumModal';
import { StoryCanvas } from './StoryCanvas';
import { Muted, Screen, Switch } from './ui';
import { useBackCloses } from './use-back-closes';
import { useMyWedding, type MyWedding } from './use-my-wedding';

/** Historia de Instagram: se elige, se ajusta y se comparte. */
export default function StoryPage() {
  const state = useMyWedding();
  if (state.status === 'ok')
    return <StoryEditor key={state.wedding.id} wedding={state.wedding} />;
  return (
    <Screen title="Vuestra historia" back="/tabs/home/web?ver=compartir">
      {state.status === 'loading' ? (
        <SkeletonList rows={4} />
      ) : state.status === 'error' ? (
        <ErrorState onRetry={() => window.location.reload()} />
      ) : (
        <EmptyState title="Aún no tenéis una boda enlazada" />
      )}
    </Screen>
  );
}

async function openImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Las primeras del álbum: antes, las que han marcado como favoritas. */
async function firstPhotos(weddingId: string, max: number): Promise<string[]> {
  const ids: string[] = [];
  for (const view of ['FAVORITES', 'ALL'] as const) {
    if (ids.length >= max) break;
    const { data } = await apiClient.GET('/weddings/{id}/album/photos', {
      params: { path: { id: weddingId }, query: { view, limit: max } },
    });
    for (const p of data?.data ?? []) if (!ids.includes(p.id)) ids.push(p.id);
  }
  return ids.slice(0, max);
}

const NO_PHOTOS: HTMLImageElement[] = [];

/** La misma mientras no cambie nada: cada historia nueva se vuelve a dibujar. */
function useStory(
  wedding: MyWedding,
  kind: StoryKind,
  siteUrl: string | undefined,
  {
    place,
    signed,
    photos,
  }: { place: string | null; signed: boolean; photos: HTMLImageElement[] },
): Story {
  return useMemo(() => {
    const story = weddingStory(wedding, kind, siteUrl);
    return { ...story, place, photos, sign: signed ? story.sign : null };
  }, [wedding, kind, siteUrl, place, signed, photos]);
}

function StoryEditor({ wedding }: { wedding: MyWedding }) {
  const weddingId = wedding.id;
  const days = daysTo(wedding.date);
  const site = useSite(weddingId);
  const album = useAlbum(weddingId);
  const inAlbum = album.data?.photos ?? 0;

  const asked = new URLSearchParams(useLocation().search).get('tipo');
  const kinds = kindsNow(days);
  const [picked, setPicked] = useState<StoryKind | null>(null);
  const kind = openKind(days, inAlbum, picked ?? asked);
  const max = STORY_PHOTOS[kind];

  const [withPlace, setWithPlace] = useState(false);
  const [withLink, setWithLink] = useState(false);
  const [withSign, setWithSign] = useState(true);
  const [photos, setPhotos] = useState<
    Partial<Record<StoryKind, HTMLImageElement[]>>
  >({});
  const [loading, setLoading] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [image, setImage] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);

  useIonViewWillEnter(() => {
    void site.reload();
    void album.reload();
  }, [weddingId]);

  const setKindPhotos = useCallback(
    async (k: StoryKind, blobs: () => Promise<(Blob | null)[]>) => {
      setLoading(true);
      try {
        const got = await Promise.allSettled(
          (await blobs()).map((b) =>
            b ? openImage(b) : Promise.reject(new Error('sin foto')),
          ),
        );
        const ok = got.flatMap((r) =>
          r.status === 'fulfilled' ? [r.value] : [],
        );
        if (ok.length) setPhotos((now) => ({ ...now, [k]: ok }));
        if (ok.length < got.length)
          toast.warning(
            ok.length
              ? 'Una foto no se ha podido abrir'
              : 'No se pudo abrir la foto',
          );
      } catch {
        toast.warning('No se pudo abrir la foto');
      } finally {
        setLoading(false);
      }
    },
    [],
  );
  const fromAlbum = useCallback(
    (k: StoryKind, ids: string[]) =>
      setKindPhotos(k, () =>
        Promise.all(ids.map((id) => photoBlob(weddingId, id))),
      ),
    [setKindPhotos, weddingId],
  );
  const fromPhone = (files: File[]) =>
    void setKindPhotos(kind, () =>
      Promise.all(
        files.slice(0, max).map(async (f) => {
          try {
            return (await shrinkPhoto(f)).photo;
          } catch {
            return null;
          }
        }),
      ),
    );

  // La de dar las gracias empieza ya con fotos del álbum.
  const filled = useRef(false);
  useEffect(() => {
    if (kind !== 'THANKS' || !inAlbum || filled.current) return;
    filled.current = true;
    void firstPhotos(weddingId, STORY_PHOTOS.THANKS)
      .then((ids) => (ids.length ? fromAlbum('THANKS', ids) : undefined))
      .catch(() => undefined);
  }, [kind, inAlbum, weddingId, fromAlbum]);

  const venue = wedding.venue?.name ?? null;
  const placeable = !!venue && (kind === 'ANNOUNCE' || kind === 'MARRIED');
  const siteUrl = site.data?.url;
  const showPlace = placeable && withPlace;
  const current = photos[kind];
  const story = useStory(wedding, kind, siteUrl, {
    place: showPlace ? venue : null,
    signed: withSign,
    photos: current ?? NO_PHOTOS,
  });
  const thumbs = useMemo(
    () => STORY_KINDS.map((k) => weddingStory(wedding, k, siteUrl)),
    [wedding, siteUrl],
  );
  // La imagen de antes no vale mientras se dibuja la nueva.
  useEffect(() => setImage(null), [story]);

  const linkable = !!site.data?.isPublished && site.data.access === 'ANYONE';
  const linkNote = !site.data
    ? 'Un enlace para tocar dentro de la historia'
    : !site.data.isPublished
      ? 'Podréis cuando la publiquéis'
      : linkable
        ? 'Un enlace para tocar dentro de la historia'
        : 'Ahora solo entran vuestros invitados';
  const share = canShareStory();
  const download = canDownloadStory();

  async function send() {
    if (!image) return;
    setBusy(true);
    try {
      if (!(await shareStory(image))) return;
      setLinkOpen(false);
      // Ya la han usado: no se vuelve a ofrecer en Inicio.
      const offer = storyOffer({
        days,
        published: true,
        photos: inAlbum,
        seen: [],
      });
      if (offer?.kind === kind) markSeen(weddingId, offer.key);
    } catch {
      toast.warning(
        'No se pudo abrir el menú de compartir',
        download ? 'Guardad la imagen y subidla desde Instagram.' : undefined,
      );
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    if (!withLink || !linkable || !siteUrl) return send();
    // Instagram no deja que otra app ponga el enlace: se copia y se pega.
    try {
      await navigator.clipboard.writeText(siteUrl);
    } catch {
      toast.warning('No se pudo copiar: mantened pulsada la dirección');
    }
    setLinkOpen(true);
  }

  const save = () => {
    if (!image) return;
    downloadStory(image);
    toast.success('Imagen descargada');
  };

  const ready = !!image && !loading && !busy;
  return (
    <Screen
      title="Vuestra historia"
      back="/tabs/home/web?ver=compartir"
      footer={
        <>
          <div className="bodas-story__send">
            {download && (
              <IonButton
                fill={share ? 'outline' : 'solid'}
                disabled={!ready}
                onClick={save}
              >
                {share ? 'Guardar' : 'Descargar la imagen'}
              </IonButton>
            )}
            {share && (
              <IonButton disabled={!ready} onClick={() => void start()}>
                Subir a Instagram
              </IonButton>
            )}
          </div>
          <p className="bodas-story__hint">
            {!share
              ? 'Para subirla directamente, abrid Unaly en el móvil.'
              : download
                ? 'En el menú, elegid Instagram y después Historia.'
                : 'En el menú, elegid Instagram y después Historia. También podéis guardar la imagen.'}
          </p>
        </>
      }
    >
      <div className="bodas-story">
        <div className="bodas-story__preview" aria-busy={loading}>
          <StoryCanvas
            story={story}
            label={`Vista previa: ${STORY_NAMES[kind]}, ${wedding.title}`}
            onImage={setImage}
          />
        </div>
        <div
          className="bodas-story__kinds"
          role="group"
          aria-label="Qué queréis contar"
        >
          {thumbs.map((t) => {
            const now = kinds.includes(t.kind);
            // Pasada la boda, las de antes sobran.
            if (!now && days !== null && days < 0) return null;
            return (
              <button
                key={t.kind}
                type="button"
                disabled={!now}
                aria-pressed={t.kind === kind}
                onClick={() => setPicked(t.kind)}
              >
                <StoryCanvas story={t} width={126} />
                <span>
                  {STORY_NAMES[t.kind]}
                  {!now && (
                    <small>
                      {t.kind === 'COUNTDOWN'
                        ? 'Falta la fecha'
                        : 'Tras la boda'}
                    </small>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {max > 0 && (
        <div className="bodas-card" style={{ display: 'grid', gap: 10 }}>
          <strong>{max === 1 ? 'La foto' : `Las fotos, hasta ${max}`}</strong>
          <div className="bodas-actions">
            {inAlbum > 0 && (
              <IonButton
                fill="outline"
                disabled={loading}
                onClick={() => setChoosing(true)}
              >
                De vuestro álbum
              </IonButton>
            )}
            <PhotoInput
              label="Del móvil"
              multiple={max > 1}
              disabled={loading}
              onPick={fromPhone}
            />
          </div>
          <Muted>
            Si salen más personas, preguntadles antes de publicarla, sobre todo
            si hay niños.
          </Muted>
        </div>
      )}

      <IonList inset style={{ margin: 0 }}>
        {placeable && (
          <Switch
            title="Decir dónde es"
            note={`${venue}. Lo verá todo el que os siga`}
            checked={withPlace}
            disabled={false}
            onChange={setWithPlace}
          />
        )}
        {share && (
          <Switch
            title="Añadir vuestra web"
            note={linkNote}
            checked={withLink && linkable}
            disabled={!linkable}
            onChange={setWithLink}
          />
        )}
        <Switch
          title="Firma de Unaly"
          note="Pequeña, abajo. Podéis quitarla"
          checked={withSign}
          disabled={false}
          onChange={setWithSign}
        />
      </IonList>

      {max > 0 && (
        <StoryAlbumModal
          isOpen={choosing}
          weddingId={weddingId}
          max={max}
          onClose={() => setChoosing(false)}
          onPick={(ids) => void fromAlbum(kind, ids)}
        />
      )}
      <LinkModal
        isOpen={linkOpen}
        url={siteUrl ?? ''}
        ready={ready}
        onClose={() => setLinkOpen(false)}
        onSend={() => void send()}
      />
    </Screen>
  );
}

function LinkModal({
  isOpen,
  url,
  ready,
  onClose,
  onSend,
}: {
  isOpen: boolean;
  url: string;
  ready: boolean;
  onClose: () => void;
  onSend: () => void;
}) {
  const modal = useRef<HTMLIonModalElement>(null);
  const dismiss = useCallback(() => void modal.current?.dismiss(), []);
  useBackCloses(isOpen, dismiss);
  return (
    <IonModal
      ref={modal}
      className="bodas-story-link"
      isOpen={isOpen}
      onDidDismiss={onClose}
      breakpoints={[0, 1]}
      initialBreakpoint={1}
    >
      <div className="bodas-story-link__body">
        <h2>Pegad el enlace en Instagram</h2>
        <p>Ya está copiado. Instagram no deja ponerlo desde aquí:</p>
        <ol>
          <li>
            Con la historia abierta, tocad el icono de stickers y elegid{' '}
            <strong>Enlace</strong>.
          </li>
          <li>Pegadlo y colocadlo donde queráis.</li>
        </ol>
        <span className="bodas-site__url">{url}</span>
        <IonButton expand="block" disabled={!ready} onClick={onSend}>
          Seguir
        </IonButton>
        <IonButton expand="block" fill="clear" onClick={dismiss}>
          Volver
        </IonButton>
      </div>
    </IonModal>
  );
}
