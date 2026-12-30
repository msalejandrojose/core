import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  IonButton,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonSegment,
  IonSegmentButton,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  useIonViewWillEnter,
} from '@ionic/react';
import { closeOutline, star, starOutline } from 'ionicons/icons';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage, hour } from './format';
import {
  acceptSongs,
  addMoment,
  deadlines,
  djLine,
  markSong,
  removeMoment,
  saveMoment,
  saveMusic,
  useMusic,
  wanted,
  type Moment,
  type MomentBody,
  type Music,
  type MusicPatch,
  type Song,
} from './music';
import { Muted, Screen, SectionTitle, Switch } from './ui';
import { useBackCloses } from './use-back-closes';
import { useMyWedding } from './use-my-wedding';

type Tab = 'asked' | 'moments' | 'dj';

interface TabProps {
  weddingId: string;
  data: Music;
  /** Guarda y, si falla, dice por qué. */
  run: (send: () => Promise<Sent>, now?: Music) => Promise<boolean>;
}
type Sent = { data?: Music; error?: unknown };

/** La música: lo que piden los invitados, sus canciones y lo que va al DJ. */
export default function MusicPage() {
  const wedding = useMyWedding();
  const weddingId = wedding.status === 'ok' ? wedding.wedding.id : undefined;
  const { data, setData, error, reload } = useMusic(weddingId);
  const [tab, setTab] = useState<Tab>('asked');
  const [asDj, setAsDj] = useState(false);
  const leaveDj = useCallback(() => setAsDj(false), []);
  useBackCloses(asDj, leaveDj);

  useIonViewWillEnter(() => {
    if (weddingId) void reload();
  }, [weddingId]);

  const shell = (children: ReactNode) => (
    <Screen
      title="Música"
      back="/tabs/home"
      onRefresh={reload}
      end={
        data ? (
          <IonButton onClick={() => setAsDj(true)}>Ver como DJ</IonButton>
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
  if (asDj) return <AsDj data={data} onBack={leaveDj} />;

  /** `now` se ve ya; si no se guarda, vuelve a lo de antes. */
  async function run(send: () => Promise<Sent>, now?: Music) {
    const before = data;
    if (now) setData(now);
    try {
      const res = await send();
      if (res.data) {
        setData(res.data);
        return true;
      }
      toast.warning(apiMessage(res.error, 'No se pudo guardar'));
    } catch {
      toast.warning('Sin conexión: no se ha guardado');
    }
    if (now) setData(before);
    return false;
  }

  const props: TabProps = { weddingId, data, run };
  return shell(
    <>
      <p className="bodas-music__dj">{djLine(data)}</p>
      <IonSegment
        value={tab}
        onIonChange={(e) => setTab(e.detail.value as Tab)}
      >
        <IonSegmentButton value="asked">
          <IonLabel>Pedidas</IonLabel>
        </IonSegmentButton>
        <IonSegmentButton value="moments">
          <IonLabel>Momentos</IonLabel>
        </IonSegmentButton>
        <IonSegmentButton value="dj">
          <IonLabel>Para el DJ</IonLabel>
        </IonSegmentButton>
      </IonSegment>
      {tab === 'asked' && <Asked {...props} onRules={() => setTab('dj')} />}
      {tab === 'moments' && <Moments {...props} />}
      {tab === 'dj' && <ForDj {...props} />}
    </>,
  );
}

const Text = ({ children }: { children: ReactNode }) => (
  <p className="bodas-music__text">{children}</p>
);

// ── Pedidas ──────────────────────────────────────────────────────────────

function Asked({
  weddingId,
  data,
  run,
  onRules,
}: TabProps & { onRules: () => void }) {
  const [passing, setPassing] = useState(false);
  if (!data.songs.length && !data.waiting.length && !data.removed.length)
    return data.state === 'OFF' ? (
      <EmptyState
        title="Los invitados no pueden pedir"
        description="Lo tenéis apagado. Podéis cambiarlo cuando queráis."
        actionLabel="Cambiarlo"
        onAction={onRules}
      />
    ) : (
      <EmptyState
        title="Aún no han pedido ninguna"
        description="Pueden pedir hasta tres canciones al confirmar que vienen y, si publicáis vuestra web, también allí."
      />
    );
  const mark = (s: Song, body: Parameters<typeof markSong>[2], now?: Music) =>
    run(() => markSong(weddingId, s.id, body), now);
  return (
    <>
      <Text>
        Lo que piden los invitados os llega aquí. Al DJ solo le llega lo que le
        paséis vosotros.
      </Text>
      {data.waiting.length > 0 && (
        <>
          <SectionTitle>Por mirar</SectionTitle>
          <ul className="bodas-card bodas-music__rows">
            {data.waiting.map((s) => (
              <li key={s.id}>
                <SongText song={s} />
                <div className="bodas-music__buttons">
                  <button
                    type="button"
                    aria-label={`Pasar ${s.title} al DJ`}
                    onClick={() => void mark(s, { accepted: true })}
                  >
                    Pasar al DJ
                  </button>
                  <button
                    type="button"
                    aria-label={`Quitar ${s.title}`}
                    onClick={() => void mark(s, { removed: true })}
                  >
                    Quitar
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {data.waiting.length > 1 && (
            <IonButton
              expand="block"
              fill="outline"
              disabled={passing}
              onClick={async () => {
                setPassing(true);
                await run(() =>
                  acceptSongs(
                    weddingId,
                    data.waiting.map((s) => s.id),
                  ),
                );
                setPassing(false);
              }}
            >
              Pasar las {data.waiting.length} al DJ
            </IonButton>
          )}
        </>
      )}
      {data.songs.length > 0 && <SectionTitle>Para el DJ</SectionTitle>}
      {data.songs.length > 0 && (
        <ul className="bodas-card bodas-music__rows">
          {data.songs.map((s) => (
            <li key={s.id}>
              <SongText song={s} />
              <div className="bodas-music__buttons">
                <button
                  type="button"
                  aria-pressed={s.mustPlay}
                  aria-label={`Que no falte ${s.title}`}
                  onClick={() => {
                    const mustPlay = !s.mustPlay;
                    void mark(
                      s,
                      { mustPlay },
                      {
                        ...data,
                        songs: data.songs.map((x) =>
                          x.id === s.id ? { ...x, mustPlay } : x,
                        ),
                      },
                    );
                  }}
                >
                  <IonIcon
                    icon={s.mustPlay ? star : starOutline}
                    aria-hidden="true"
                  />
                  Que no falte
                </button>
                <button
                  type="button"
                  aria-label={`Quitar ${s.title}`}
                  onClick={() => void mark(s, { removed: true })}
                >
                  Quitar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {data.removed.length > 0 && (
        <>
          <SectionTitle>Quitadas</SectionTitle>
          <Text>No avisamos a quien las pidió.</Text>
          <ul className="bodas-card bodas-music__rows">
            {data.removed.map((s) => (
              <li key={s.id} className="bodas-music__row">
                <div>
                  <strong>{s.title}</strong>
                  <Muted>
                    {s.isBanned
                      ? 'Está en «Que no suene»'
                      : [s.artist, s.by && `de ${s.by}`]
                          .filter(Boolean)
                          .join(', ')}
                  </Muted>
                </div>
                {!s.isBanned && (
                  <button
                    type="button"
                    className="bodas-music__button"
                    aria-label={`Devolver ${s.title}`}
                    onClick={() => void mark(s, { removed: false })}
                  >
                    Devolver
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** La canción, de quién es y lo que le han escrito. */
const SongText = ({ song: s }: { song: Song }) => (
  <>
    <div className="bodas-gift-head">
      <strong>{s.title}</strong>
      <span className="bodas-music__votes">{wanted(s.votes)}</span>
    </div>
    <Muted>{[s.artist, s.by && `de ${s.by}`].filter(Boolean).join(', ')}</Muted>
    {s.notes.map((n, i) => (
      <p key={i} className="bodas-gift-message">
        «{n.text}»{s.notes.length > 1 && `, de ${n.who}`}
      </p>
    ))}
  </>
);

// ── Momentos ─────────────────────────────────────────────────────────────

const NEW = 'nuevo';

function Moments({ weddingId, data, run }: TabProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const save = async (send: () => Promise<Sent>) => {
    if (await run(send)) setEditing(null);
  };
  return (
    <>
      <Text>
        Vuestras canciones para cada momento. Las horas salen del programa.
      </Text>
      {(data.moments.length > 0 || editing === NEW) && (
        <ul className="bodas-card bodas-music__rows">
          {data.moments.map((m) =>
            editing === m.key ? (
              <li key={m.key}>
                <MomentForm
                  moment={m}
                  program={data.program}
                  onSave={(body) =>
                    save(() => saveMoment(weddingId, m.key, body))
                  }
                  onCancel={() => setEditing(null)}
                  onRemove={() => save(() => removeMoment(weddingId, m.key))}
                />
              </li>
            ) : (
              <li key={m.key} className="bodas-music__row">
                <span className="bodas-music__hour">{m.at && hour(m.at)}</span>
                <div>
                  <Muted>{m.name}</Muted>
                  <strong data-missing={!m.song || undefined}>
                    {m.song ?? 'Sin elegir'}
                  </strong>
                  {m.tip && <span>{m.tip}</span>}
                </div>
                <button
                  type="button"
                  className="bodas-music__button"
                  aria-label={`${m.song ? 'Cambiar' : 'Elegir'} la canción de ${m.name}`}
                  onClick={() => setEditing(m.key)}
                >
                  {m.song ? 'Cambiar' : 'Elegir'}
                </button>
              </li>
            ),
          )}
          {editing === NEW && (
            <li>
              <MomentForm
                program={data.program}
                onSave={(body) => save(() => addMoment(weddingId, body))}
                onCancel={() => setEditing(null)}
              />
            </li>
          )}
        </ul>
      )}
      {editing !== NEW && (
        <IonButton
          expand="block"
          fill="outline"
          onClick={() => setEditing(NEW)}
        >
          Añadir otro momento
        </IonButton>
      )}
    </>
  );
}

function MomentForm({
  moment: m,
  program,
  onSave,
  onCancel,
  onRemove,
}: {
  /** Sin él, uno nuevo. */
  moment?: Moment;
  program: Music['program'];
  onSave: (body: MomentBody) => Promise<void>;
  onCancel: () => void;
  onRemove?: () => Promise<void>;
}) {
  const named = !m || m.isCustom;
  const [name, setName] = useState(m?.name ?? '');
  const [itemId, setItemId] = useState(m?.itemId ?? '');
  const [song, setSong] = useState(m?.song ?? '');
  const [tip, setTip] = useState(m?.tip ?? '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const during = async (send: () => Promise<void>) => {
    setBusy(true);
    await send();
    setBusy(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (named && !name.trim()) return setProblem('Poned qué momento es.');
    void during(() =>
      onSave({
        ...(named && { name, itemId: itemId || null }),
        song: song || null,
        tip: tip || null,
      }),
    );
  };
  return (
    <form className="bodas-form bodas-music__form" onSubmit={submit}>
      {named ? (
        <>
          <IonInput
            className="core-field"
            label="Qué momento es"
            labelPlacement="stacked"
            fill="outline"
            autocapitalize="sentences"
            maxlength={120}
            placeholder="Lanzar el ramo"
            value={name}
            onIonInput={(e) => {
              setName(e.detail.value ?? '');
              setProblem('');
            }}
          />
          <IonSelect
            className="core-field"
            label="Cuándo, según el programa"
            labelPlacement="stacked"
            fill="outline"
            interface="action-sheet"
            cancelText="Cancelar"
            value={itemId}
            onIonChange={(e) => setItemId(e.detail.value as string)}
          >
            <IonSelectOption value="">Sin hora</IonSelectOption>
            {program.map((i) => (
              <IonSelectOption key={i.id} value={i.id}>
                {`${hour(i.at)} ${i.title}`}
              </IonSelectOption>
            ))}
          </IonSelect>
        </>
      ) : (
        <strong>
          {m.at && `${hour(m.at)} `}
          {m.name}
        </strong>
      )}
      <IonInput
        className="core-field"
        label="Canción y artista"
        labelPlacement="stacked"
        fill="outline"
        autocapitalize="sentences"
        maxlength={200}
        value={song}
        onIonInput={(e) => setSong(e.detail.value ?? '')}
      />
      <IonInput
        className="core-field"
        label="Algo que deba saber el DJ"
        labelPlacement="stacked"
        fill="outline"
        autocapitalize="sentences"
        maxlength={300}
        placeholder="Desde el estribillo"
        value={tip}
        onIonInput={(e) => setTip(e.detail.value ?? '')}
      />
      <div role="alert" className="bodas-problem">
        {problem}
      </div>
      <div className="bodas-music__buttons">
        <button type="submit" aria-pressed="true" disabled={busy}>
          Listo
        </button>
        <button type="button" disabled={busy} onClick={onCancel}>
          Cancelar
        </button>
      </div>
      {onRemove && (
        <IonButton
          fill="clear"
          color="danger"
          size="small"
          disabled={busy}
          onClick={() => void during(onRemove)}
        >
          Quitar este momento
        </IonButton>
      )}
    </form>
  );
}

// ── Para el DJ ───────────────────────────────────────────────────────────

function ForDj({ weddingId, data, run }: TabProps) {
  const save = (body: MusicPatch) =>
    run(() => saveMusic(weddingId, body), { ...data, ...body });
  const [ban, setBan] = useState('');
  const was = data.djNote ?? '';
  const [note, setNote] = useState(was);
  const [saving, setSaving] = useState(false);
  // Guardado, o cambiado desde el otro móvil: lo último.
  useEffect(() => setNote(was), [was]);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!ban.trim()) return;
    if (
      await run(() =>
        saveMusic(weddingId, { banned: [...data.banned, ban.trim()] }),
      )
    )
      setBan('');
  };
  return (
    <>
      <section className="bodas-card bodas-form bodas-music__form">
        <h3>Que no suene</h3>
        {data.banned.length > 0 && (
          <div className="bodas-music__bans">
            {data.banned.map((b) => (
              <button
                key={b}
                type="button"
                className="bodas-music__button"
                aria-label={`Quitar ${b} de lo que no debe sonar`}
                onClick={() =>
                  void run(() =>
                    saveMusic(weddingId, {
                      banned: data.banned.filter((x) => x !== b),
                    }),
                  )
                }
              >
                {b}
                <IonIcon icon={closeOutline} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        <form className="bodas-music__add" onSubmit={(e) => void add(e)}>
          <IonInput
            className="core-field"
            label="Canción, artista o estilo"
            labelPlacement="stacked"
            fill="outline"
            autocapitalize="sentences"
            maxlength={120}
            value={ban}
            onIonInput={(e) => setBan(e.detail.value ?? '')}
          />
          <button type="submit" className="bodas-music__button">
            Añadir
          </button>
        </form>
      </section>

      <section className="bodas-card bodas-form bodas-music__form">
        <h3>Cómo queréis la fiesta</h3>
        <IonTextarea
          className="core-field"
          aria-label="Cómo queréis la fiesta"
          fill="outline"
          autoGrow
          autocapitalize="sentences"
          rows={4}
          maxlength={1000}
          placeholder="Primera hora para todos, que hay abuelos y niños. A partir de las 22:00, reguetón sin miedo."
          value={note}
          onIonInput={(e) => setNote(e.detail.value ?? '')}
        />
        {note.trim() !== was && (
          <IonButton
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              if (await run(() => saveMusic(weddingId, { djNote: note }))) {
                setNote(note.trim());
                toast.success('Guardado');
              }
              setSaving(false);
            }}
          >
            Guardar
          </IonButton>
        )}
      </section>

      <SectionTitle>Las peticiones de los invitados</SectionTitle>
      <IonList inset style={{ margin: 0 }}>
        <Switch
          title="Los invitados pueden pedir"
          note="Hasta tres canciones por invitación"
          checked={data.guestsCanAsk}
          disabled={false}
          onChange={(guestsCanAsk) => void save({ guestsCanAsk })}
        />
        {data.guestsCanAsk && (
          <>
            <IonItem lines="inset">
              <IonSelect
                className="bodas-music__until"
                label="Hasta cuándo"
                interface="action-sheet"
                cancelText="Cancelar"
                value={data.deadlineDays}
                onIonChange={(e) =>
                  void save({
                    deadlineDays: e.detail.value as MusicPatch['deadlineDays'],
                  })
                }
              >
                {deadlines(data.date).map((d) => (
                  <IonSelectOption key={d.days} value={d.days}>
                    {d.label}
                  </IonSelectOption>
                ))}
              </IonSelect>
            </IonItem>
            <Switch
              title="Ven lo que piden los demás"
              note="Pueden sumarse a una canción. No ven quién la pidió"
              checked={data.showRequests}
              disabled={false}
              onChange={(showRequests) => void save({ showRequests })}
            />
            <Switch
              title="Pedir también en la fiesta"
              note="Le llegan al DJ al momento, sin pasar por vosotros"
              checked={data.openAtParty}
              disabled={false}
              onChange={(openAtParty) => void save({ openAtParty })}
            />
          </>
        )}
      </IonList>
    </>
  );
}

// ── Ver como DJ ──────────────────────────────────────────────────────────

/**
 * Lo que le llega al DJ, sin abrir su enlace: allí podría salir alguna sorpresa
 * de la organización.
 */
function AsDj({ data, onBack }: { data: Music; onBack: () => void }) {
  const { preview: p } = data;
  return (
    <Screen title="Lo que ve el DJ" onBack={onBack}>
      {p.banned.length > 0 && (
        <section className="bodas-card bodas-music__form">
          <h3>Que no suene</h3>
          <strong>{p.banned.join(', ')}</strong>
        </section>
      )}
      {p.note && (
        <section className="bodas-card bodas-music__form">
          <h3>Cómo quieren la fiesta</h3>
          <p className="bodas-gift-message">{p.note}</p>
        </section>
      )}
      {p.moments.length > 0 && (
        <>
          <SectionTitle>Momentos</SectionTitle>
          <ul className="bodas-card bodas-music__rows">
            {p.moments.map((m, i) => (
              <li key={i} className="bodas-music__row">
                <span className="bodas-music__hour">{m.at && hour(m.at)}</span>
                <div>
                  <Muted>{m.name}</Muted>
                  <strong>{m.song ?? 'Sin elegir todavía'}</strong>
                  {m.tip && <span>{m.tip}</span>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <SectionTitle>Canciones</SectionTitle>
      {p.songs?.length ? (
        <ul className="bodas-card bodas-music__rows">
          {p.songs.map((s) => (
            <li key={s.id}>
              {s.mustPlay && (
                <span className="bodas-music__must">Que no falte</span>
              )}
              <strong>{s.title}</strong>
              <Muted>
                {[s.artist, `${s.votes} ${s.votes === 1 ? 'voto' : 'votos'}`]
                  .filter(Boolean)
                  .join(', ')}
              </Muted>
              {s.notes.map((n, i) => (
                <p key={i} className="bodas-gift-message">
                  «{n.text}», de {n.who}
                </p>
              ))}
            </li>
          ))}
        </ul>
      ) : (
        <Muted>Aún no hay ninguna.</Muted>
      )}
    </Screen>
  );
}
