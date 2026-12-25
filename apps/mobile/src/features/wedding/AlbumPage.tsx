import {
  IonButton,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonSegment,
  IonSegmentButton,
  IonToggle,
  useIonAlert,
  useIonViewWillEnter,
} from '@ionic/react';
import {
  downloadOutline,
  heart,
  printOutline,
  shareOutline,
} from 'ionicons/icons';
import { useRef, useState, type ReactNode } from 'react';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import {
  albumSummary,
  changeAlbumLink,
  deletePhoto,
  longDay,
  photosWord,
  photoUrl,
  requestAlbumDownload,
  saveAlbum,
  updatePhoto,
  useAlbum,
  useAlbumPhotos,
  type Album,
  type AlbumPatch,
  type AlbumPhoto,
  type AlbumView,
} from './album';
import { AlbumPhotoModal } from './AlbumPhotoModal';
import { apiMessage, dateTime } from './format';
import { Muted, Screen, SectionTitle } from './ui';
import { useMyWedding } from './use-my-wedding';

type Tab = 'photos' | 'review' | 'qr';

/** El álbum que llenan los invitados con el QR de las mesas. */
export default function AlbumPage() {
  const wedding = useMyWedding();
  const weddingId = wedding.status === 'ok' ? wedding.wedding.id : undefined;
  const { data, setData, error, reload } = useAlbum(weddingId);
  const [tab, setTab] = useState<Tab>('photos');
  const [view, setView] = useState<Exclude<AlbumView, 'REVIEW'>>('ALL');
  const photos = useAlbumPhotos(weddingId, tab === 'review' ? 'REVIEW' : view);
  const [alert] = useIonAlert();
  const [asking, setAsking] = useState(false);

  const reloadAll = () => Promise.all([reload(), photos.reload()]);
  useIonViewWillEnter(() => {
    if (weddingId) void reloadAll();
  });

  async function download() {
    if (!weddingId) return;
    setAsking(true);
    try {
      const { data: sent, error: problem } =
        await requestAlbumDownload(weddingId);
      if (!sent) {
        toast.warning(apiMessage(problem, 'No se pudo preparar la descarga'));
        return;
      }
      void alert({
        header: 'Vuestras fotos, listas',
        message: `Hemos mandado a ${sent.email} el enlace para descargar ${sent.photos === 1 ? 'la foto' : `las ${photosWord(sent.photos)}`}. Vale 7 días y se abre mejor en un ordenador.`,
        buttons: [
          {
            text: 'Abrirlo aquí',
            handler: () => void window.open(sent.url, '_blank'),
          },
          { text: 'Entendido', role: 'cancel' },
        ],
      });
    } catch {
      toast.warning('Sin conexión: probad otra vez');
    } finally {
      setAsking(false);
    }
  }

  const shell = (children: ReactNode) => (
    <Screen
      title="Vuestro álbum"
      back="/tabs/home"
      onRefresh={reloadAll}
      end={
        data && data.photos > 0 ? (
          <IonButton
            aria-label="Descargar todas las fotos"
            disabled={asking}
            onClick={() => void download()}
          >
            <IonIcon slot="icon-only" icon={downloadOutline} />
          </IonButton>
        ) : undefined
      }
    >
      {children}
    </Screen>
  );
  if (wedding.status === 'none')
    return shell(<EmptyState title="No tenéis una boda enlazada" />);
  if (error && !data)
    return shell(<ErrorState onRetry={() => void reload()} />);
  if (!data || !weddingId) return shell(<SkeletonList rows={6} />);
  if (data.purgedAt)
    return shell(
      <EmptyState
        title="El álbum ya se ha borrado"
        description={`Se guardó seis meses y se borró el ${longDay(data.purgedAt)}, como os avisamos.`}
      />,
    );

  return shell(
    <>
      <Muted>{albumSummary(data)}</Muted>
      <IonSegment
        value={tab}
        onIonChange={(e) => setTab(e.detail.value as Tab)}
      >
        <IonSegmentButton value="photos">
          <IonLabel>Fotos</IonLabel>
        </IonSegmentButton>
        <IonSegmentButton value="review">
          <IonLabel>
            Por revisar{data.review ? ` (${data.review})` : ''}
          </IonLabel>
        </IonSegmentButton>
        <IonSegmentButton value="qr">
          <IonLabel>QR y ajustes</IonLabel>
        </IonSegmentButton>
      </IonSegment>

      {tab === 'qr' ? (
        <Settings weddingId={weddingId} data={data} setData={setData} />
      ) : photos.error && !photos.list ? (
        <ErrorState onRetry={() => void photos.reload()} />
      ) : !photos.list ? (
        <SkeletonList rows={5} />
      ) : tab === 'review' ? (
        <Review
          weddingId={weddingId}
          list={photos.list}
          more={photos.more}
          onDone={(id) => {
            photos.setList((l) => l && l.filter((p) => p.id !== id));
            void reload();
          }}
        />
      ) : (
        <Photos
          weddingId={weddingId}
          data={data}
          list={photos.list}
          more={photos.more}
          view={view}
          onView={setView}
          onShare={() => setTab('qr')}
          onChanged={(photo, gone) => {
            photos.setList(
              (l) =>
                l &&
                (gone
                  ? l.filter((p) => p.id !== photo.id)
                  : l.map((p) => (p.id === photo.id ? photo : p))),
            );
            void reload();
          }}
        />
      )}
    </>,
  );
}

// ── Fotos ────────────────────────────────────────────────────────────────

function Photos({
  weddingId,
  data,
  list,
  more,
  view,
  onView,
  onShare,
  onChanged,
}: {
  weddingId: string;
  data: Album;
  list: AlbumPhoto[];
  more?: () => Promise<void>;
  view: AlbumView;
  onView: (v: Exclude<AlbumView, 'REVIEW'>) => void;
  onShare: () => void;
  onChanged: (photo: AlbumPhoto, gone: boolean) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const at = list.findIndex((p) => p.id === open);
  const chips = [
    { key: 'ALL', label: 'Todas' },
    { key: 'FAVORITES', label: `Favoritas (${data.favorites})` },
    { key: 'HIDDEN', label: `Ocultas (${data.hidden})` },
  ] as const;

  function move(step: 1 | -1) {
    const to = list[at + step];
    if (to) setOpen(to.id);
    if (at + step >= list.length - 5) void more?.();
  }

  return (
    <>
      <div className="bodas-chips" role="group" aria-label="Qué fotos ver">
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={view === c.key}
            onClick={() => onView(c.key)}
          >
            {c.label}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        view === 'ALL' ? (
          <EmptyState
            title="Aún no hay fotos"
            description="Poned el QR en las mesas o mandad el enlace: lo que suban los invitados saldrá aquí."
            actionLabel="Ver el QR y el enlace"
            onAction={onShare}
          />
        ) : (
          <EmptyState
            title={view === 'HIDDEN' ? 'Ninguna oculta' : 'Ninguna favorita'}
            description={
              view === 'HIDDEN'
                ? 'Las que ocultéis solo las veréis vosotros, aquí.'
                : 'Abrid una foto y tocad el corazón para guardarla aquí.'
            }
          />
        )
      ) : (
        <div className="bodas-album">
          {list.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-label={`Ver la foto de ${p.guest.name}${p.favorite ? ', favorita' : ''}`}
              onClick={() => setOpen(p.id)}
            >
              <img src={photoUrl(p.thumbUrl)} alt="" loading="lazy" />
              {p.favorite && (
                <span>
                  <IonIcon icon={heart} aria-hidden="true" />
                </span>
              )}
            </button>
          ))}
        </div>
      )}
      {more && (
        <IonButton fill="outline" onClick={() => void more()}>
          Ver más fotos
        </IonButton>
      )}
      <AlbumPhotoModal
        photo={list[at] ?? null}
        weddingId={weddingId}
        onMove={move}
        onClose={() => setOpen(null)}
        onChanged={onChanged}
      />
    </>
  );
}

// ── Por revisar ──────────────────────────────────────────────────────────

function Review({
  weddingId,
  list,
  more,
  onDone,
}: {
  weddingId: string;
  list: AlbumPhoto[];
  more?: () => Promise<void>;
  onDone: (id: string) => void;
}) {
  const [alert] = useIonAlert();
  const [busy, setBusy] = useState<string | null>(null);

  async function run(
    id: string,
    action: () => Promise<{ error?: unknown }>,
    text: string,
  ) {
    setBusy(id);
    try {
      const { error } = await action();
      if (error) {
        toast.warning(apiMessage(error, 'No se pudo guardar'));
        return;
      }
      toast.success(text);
      onDone(id);
    } catch {
      toast.warning('Sin conexión: no se ha guardado');
    } finally {
      setBusy(null);
    }
  }

  if (!list.length)
    return (
      <EmptyState
        title="Nada por revisar"
        description="Os avisaremos si alguien pide quitar una foto."
      />
    );
  return (
    <>
      {list.map((p) => {
        const reported = p.status === 'REPORTED';
        return (
          <article key={p.id} className="bodas-review">
            <img
              src={photoUrl(p.url)}
              alt={`Foto de ${p.guest.name}`}
              width={p.width}
              height={p.height}
              loading="lazy"
            />
            <div>
              <strong>
                {reported
                  ? 'Un invitado ha pedido quitarla. Ya está oculta para todos.'
                  : 'Espera a que la aprobéis.'}
              </strong>
              <Muted>
                La subió {p.guest.name} el {dateTime(p.at)}
              </Muted>
              <div className="bodas-review__actions">
                <IonButton
                  fill={reported ? 'outline' : 'solid'}
                  disabled={busy === p.id}
                  onClick={() =>
                    void run(
                      p.id,
                      () => updatePhoto(weddingId, p.id, { visible: true }),
                      reported
                        ? 'La foto vuelve a verse en el álbum.'
                        : 'Foto publicada.',
                    )
                  }
                >
                  {reported ? 'Volver a mostrar' : 'Publicar'}
                </IonButton>
                <IonButton
                  fill={reported ? 'solid' : 'outline'}
                  disabled={busy === p.id}
                  onClick={() =>
                    void alert({
                      header: '¿Borrar la foto para siempre?',
                      message: 'Desaparece del álbum y no se puede recuperar.',
                      buttons: [
                        { text: 'Cancelar', role: 'cancel' },
                        {
                          text: 'Borrar',
                          role: 'destructive',
                          handler: () =>
                            void run(
                              p.id,
                              () => deletePhoto(weddingId, p.id),
                              'Foto borrada para siempre.',
                            ),
                        },
                      ],
                    })
                  }
                >
                  Borrar foto
                </IonButton>
              </div>
            </div>
          </article>
        );
      })}
      {more && (
        <IonButton fill="outline" onClick={() => void more()}>
          Ver más
        </IonButton>
      )}
    </>
  );
}

// ── QR y ajustes ─────────────────────────────────────────────────────────

function Settings({
  weddingId,
  data,
  setData,
}: {
  weddingId: string;
  data: Album;
  setData: (a: Album) => void;
}) {
  const [alert] = useIonAlert();
  // Con dos toques seguidos, la respuesta del primero no deshace el segundo.
  const last = useRef(0);

  async function change(next: Partial<Album>, body: AlbumPatch) {
    const turn = ++last.current;
    setData({ ...data, ...next });
    let problem: unknown;
    try {
      const res = await saveAlbum(weddingId, body);
      if (res.data) {
        if (turn === last.current) setData(res.data);
        return;
      }
      problem = res.error;
    } catch {
      problem = { message: 'Sin conexión: no se ha guardado' };
    }
    toast.warning(apiMessage(problem, 'No se pudo guardar'));
    setData(data);
  }

  async function share() {
    const text =
      'Subid aquí vuestras fotos de la boda y mirad las de los demás';
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Nuestro álbum de boda',
          text: data.guestsSeeAll
            ? text
            : 'Subid aquí vuestras fotos de la boda',
          url: data.url,
        });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(data.url);
      toast.success('Enlace copiado');
    } catch {
      toast.warning('No se pudo copiar: mantened pulsado el enlace');
    }
  }

  function changeLink() {
    void alert({
      header: '¿Cambiar el enlace y el QR?',
      message:
        'El QR y el enlace de ahora dejarán de funcionar: tendréis que imprimir los carteles otra vez. Las fotos no se tocan.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Cambiar',
          role: 'destructive',
          handler: () => {
            changeAlbumLink(weddingId)
              .then((res) => {
                if (res.data) {
                  last.current++;
                  setData(res.data);
                  toast.success('Enlace y QR nuevos');
                } else
                  toast.warning(
                    apiMessage(res.error, 'No se pudo cambiar el enlace'),
                  );
              })
              .catch(() => toast.warning('Sin conexión: no se ha cambiado'));
          },
        },
      ],
    });
  }

  const { size, path } = data.qr;
  return (
    <>
      <div className="bodas-card bodas-qr">
        <svg
          viewBox={`-2 -2 ${size + 4} ${size + 4}`}
          role="img"
          aria-label="Código QR del álbum"
          shapeRendering="crispEdges"
        >
          <path
            d={`M-2 -2h${size + 4}v${size + 4}h-${size + 4}z`}
            fill="#fff"
          />
          <path d={path} fill="#1f1b1a" />
        </svg>
        <span className="bodas-qr__url">
          {data.url.replace(/^https?:\/\//, '')}
        </span>
        <div className="bodas-review__actions">
          <IonButton onClick={() => void share()}>
            <IonIcon slot="start" icon={shareOutline} aria-hidden="true" />
            Compartir
          </IonButton>
          <IonButton
            fill="outline"
            href={data.posterUrl}
            target="_blank"
            rel="noreferrer"
          >
            <IonIcon slot="start" icon={printOutline} aria-hidden="true" />
            Cartel
          </IonButton>
        </div>
      </div>

      <SectionTitle>Cómo funciona vuestro álbum</SectionTitle>
      <IonList inset style={{ margin: 0 }}>
        <Switch
          title="Aceptar fotos nuevas"
          note={
            data.uploadsUntil
              ? `Hasta el ${longDay(data.uploadsUntil)}, 30 días después de la boda`
              : 'Hasta 30 días después de la boda'
          }
          checked={data.acceptsPhotos}
          onChange={(acceptsPhotos) =>
            void change({ acceptsPhotos }, { acceptsPhotos })
          }
        />
        <Switch
          title="Revisar antes de publicar"
          note="Nadie ve una foto hasta que la aprobéis"
          checked={data.reviewFirst}
          onChange={(reviewFirst) =>
            void change({ reviewFirst }, { reviewFirst })
          }
        />
        <Switch
          title="Los invitados ven todas"
          note="Si lo quitáis, cada uno ve solo las suyas"
          checked={data.guestsSeeAll}
          onChange={(guestsSeeAll) =>
            void change({ guestsSeeAll }, { guestsSeeAll })
          }
        />
        <Switch
          title="La organización puede ver las fotos"
          note="Si no, solo ve el QR y cuántas hay. La finca y el catering, nunca"
          checked={!!data.plannerAccessAt}
          onChange={(plannerAccess) =>
            void change(
              {
                plannerAccessAt: plannerAccess
                  ? new Date().toISOString()
                  : null,
              },
              { plannerAccess },
            )
          }
        />
      </IonList>

      <p style={{ margin: '0 4px', fontSize: 'var(--fs-md)' }}>
        <strong>
          {data.deletesAt
            ? `Guardamos el álbum hasta el ${longDay(data.deletesAt)}.`
            : 'Guardamos el álbum seis meses después de la boda.'}
        </strong>{' '}
        Os avisaremos un mes antes y una semana antes para que lo descarguéis.
        Después se borra.
      </p>
      <IonButton fill="clear" onClick={changeLink}>
        Cambiar el enlace y el QR
      </IonButton>
    </>
  );
}

function Switch({
  title,
  note,
  checked,
  onChange,
}: {
  title: string;
  note: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <IonItem lines="inset">
      <IonToggle
        className="bodas-switch"
        checked={checked}
        justify="space-between"
        onIonChange={(e) => onChange(e.detail.checked)}
      >
        <div style={{ padding: '10px 0' }}>
          <div style={{ fontWeight: 700 }}>{title}</div>
          <Muted>{note}</Muted>
        </div>
      </IonToggle>
    </IonItem>
  );
}
