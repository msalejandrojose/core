import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  leftText,
  matching,
  untilDay,
  type AskSong,
  type GuestMusic,
  type OthersSong,
} from '../../lib/wedding-music';
import { SiteError, type SiteApi } from '../../lib/wedding-site';

// Las canciones para la fiesta: /boda/<slug>/canciones. Cada grupo pide hasta tres
// y se suma a las de los demás, sin ver de quién son.

const errorText = (e: unknown) =>
  e instanceof Error ? e.message : 'Algo ha fallado. Prueba en un momento.';

interface Message {
  text: string;
  bad?: boolean;
}

export default function WeddingSiteMusic({
  api,
  initials,
  onBack,
  onSignedOut,
}: {
  api: SiteApi;
  initials: ReactNode;
  onBack: () => void;
  onSignedOut: () => void;
}) {
  const [data, setData] = useState<GuestMusic>();
  const [failed, setFailed] = useState('');
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<Message>();
  /** La que se está guardando. */
  const [saving, setSaving] = useState('');
  const out = useRef(onSignedOut);
  out.current = onSignedOut;

  const load = useCallback(async () => {
    setFailed('');
    try {
      setData(await api.music());
    } catch (e) {
      if (e instanceof SiteError && e.status === 401) out.current();
      else setFailed(errorText(e));
    }
  }, [api]);
  useEffect(() => void load(), [load]);

  // En la fiesta se deja abierta: al volver a ella, lo último.
  useEffect(() => {
    const refresh = () => void (document.hidden || load());
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [load]);

  // «Atrás» en el móvil vuelve a la lista.
  useEffect(() => {
    if ((history.state as { ask?: boolean } | null)?.ask)
      history.replaceState(null, '', window.location.href);
    const back = (e: PopStateEvent) =>
      setAsking(!!(e.state as { ask?: boolean } | null)?.ask);
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);

  // Cada paso es otra pantalla: arriba, y con el título leído.
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(asking);
  useEffect(() => {
    if (shown.current === asking) return;
    shown.current = asking;
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [asking]);

  const frame = (children: ReactNode) => (
    <>
      <header className="wb-bar">
        <div>
          <span className="wb-bar__mark">{initials}</span>
          <button type="button" className="wb-bar__back" onClick={onBack}>
            Volver a la web
          </button>
        </div>
      </header>
      {children}
    </>
  );

  if (!data)
    return frame(
      <main className="wb-center">
        {failed ? (
          <>
            <h1 className="wb-title">No se ha podido abrir</h1>
            <p role="alert">{failed}</p>
            <button
              type="button"
              className="wb-button"
              onClick={() => void load()}
            >
              Reintentar
            </button>
          </>
        ) : (
          <p role="status">Abriendo las canciones…</p>
        )}
      </main>,
    );

  /** Guarda y dice qué ha pasado; `false` si no se ha podido. */
  async function run(
    id: string,
    send: () => Promise<GuestMusic>,
    done: string,
  ): Promise<boolean> {
    if (saving) return false;
    setSaving(id);
    try {
      setData(await send());
      setMessage({ text: done });
      return true;
    } catch (e) {
      if (e instanceof SiteError && e.status === 401) out.current();
      else setMessage({ text: errorText(e), bad: true });
      return false;
    } finally {
      setSaving('');
    }
  }

  const vote = (s: OthersSong, on: boolean) =>
    run(
      s.id,
      () => api.voteSong(s.id, on),
      on
        ? `${data.solo ? 'Te has' : 'Os habéis'} sumado a «${s.title}».`
        : `Ya no ${data.solo ? 'estás' : 'estáis'} en «${s.title}».`,
    );

  if (asking)
    return frame(
      <Ask
        title={title}
        data={data}
        busy={!!saving}
        message={message}
        onMessage={setMessage}
        onAsk={async (song) => {
          const ok = await run(
            'ask',
            () => api.askSong(song),
            data.state === 'PARTY'
              ? `Pedida. «${song.title}» ya le sale al DJ.`
              : `Pedida. Los novios ya tienen «${song.title}» en su lista.`,
          );
          if (ok) history.back();
        }}
        onJoin={async (s) => {
          if (await vote(s, true)) history.back();
        }}
      />,
    );

  return frame(
    <List
      title={title}
      data={data}
      saving={saving}
      message={message}
      onAsk={() => {
        setMessage(undefined);
        history.pushState({ ask: true }, '', window.location.href);
        setAsking(true);
      }}
      onVote={(s) => void vote(s, !s.joined)}
      onDrop={(id, name) =>
        void run(
          id,
          () => api.removeSong(id),
          `${data.solo ? 'Has' : 'Habéis'} quitado «${name}».`,
        )
      }
    />,
  );
}

type TitleRef = React.RefObject<HTMLHeadingElement | null>;

const Note = ({ message }: { message?: Message }) => (
  <p
    role={message?.bad ? 'alert' : 'status'}
    className={`wb-songs__message${message?.bad ? ' wb-error' : ''}`}
  >
    {message?.text}
  </p>
);

// ── La lista ─────────────────────────────────────────────────────────────

function List({
  title,
  data,
  saving,
  message,
  onAsk,
  onVote,
  onDrop,
}: {
  title: TitleRef;
  data: GuestMusic;
  saving: string;
  message?: Message;
  onAsk: () => void;
  onVote: (s: OthersSong) => void;
  onDrop: (id: string, name: string) => void;
}) {
  const { solo, own, songs, left, state } = data;
  const open = state === 'OPEN' || state === 'PARTY';
  const canAsk = open && data.isComing;
  return (
    <>
      <div className="wb-ball">
        <Ball />
      </div>
      <main className="wb-wrap wb-songs">
        <div className="wb-songs__ask">
          <div>
            <h1 className="wb-title" ref={title} tabIndex={-1}>
              ¿Qué tiene que sonar?
            </h1>
            <p className="wb-text">
              {solo ? 'Pide tus' : 'Pedid vuestras'} canciones para la fiesta
              {songs && ` y ${solo ? 'súmate' : 'sumaos'} a las de los demás`}.
              Les llegan a los novios.
            </p>
          </div>
          <Note message={message} />
          {canAsk &&
            (left > 0 ? (
              <div className="wb-songs__go">
                <button type="button" className="wb-button" onClick={onAsk}>
                  Pedir una canción
                </button>
                <span className="wb-soft">{leftText(left, solo)}</span>
              </div>
            ) : (
              <p className="wb-soft">
                {solo
                  ? 'Ya has pedido tres. Si quieres otra, quita una.'
                  : 'Ya habéis pedido tres. Si queréis otra, quitad una.'}
              </p>
            ))}
          {open && !data.isComing && (
            <p>
              Para pedir canciones, antes{' '}
              {solo ? 'confirma que vienes' : 'confirmad que venís'}.
            </p>
          )}
          {own.length > 0 && (
            <section>
              <h2>{solo ? 'Las tuyas' : 'Las vuestras'}</h2>
              <ul>
                {own.map((s) => (
                  <li key={s.id}>
                    <span>
                      <strong>{s.title}</strong>
                      {s.artist && <span className="wb-soft">{s.artist}</span>}
                      {s.note && <span>«{s.note}»</span>}
                    </span>
                    {canAsk && (
                      <button
                        type="button"
                        className="wb-link"
                        aria-label={`Quitar ${s.title}`}
                        disabled={saving === s.id}
                        onClick={() => onDrop(s.id, s.title)}
                      >
                        Quitar
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="wb-soft">
            {state === 'PARTY'
              ? `Lo que ${solo ? 'pidas' : 'pidáis'} ahora le llega al DJ al momento.`
              : !open
                ? 'Ya no se pueden pedir más: la lista está cerrada.'
                : data.until
                  ? `${solo ? 'Puedes' : 'Podéis'} pedir hasta el ${untilDay(data.until)}.`
                  : ''}
          </p>
        </div>
        {songs && (
          <section className="wb-songs__others">
            <h2>Lo que ya han pedido</h2>
            {songs.length ? (
              <ul>
                {songs.map((s) => (
                  <li key={s.id}>
                    <span>
                      <strong>{s.title}</strong>
                      {s.artist && <span className="wb-soft">{s.artist}</span>}
                    </span>
                    {canAsk ? (
                      <button
                        type="button"
                        className="wb-vote"
                        aria-pressed={s.joined}
                        aria-label={`${solo ? 'Sumarme' : 'Sumarnos'} a ${s.title}, la quieren ${s.votes}`}
                        disabled={data.isPreview || saving === s.id}
                        onClick={() => onVote(s)}
                      >
                        <Up />
                        {s.votes}
                      </button>
                    ) : (
                      <span
                        className="wb-vote"
                        aria-label={`La quieren ${s.votes}`}
                      >
                        {s.votes}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="wb-soft">
                {own.length
                  ? 'De momento, nadie más ha pedido nada.'
                  : canAsk
                    ? `Aún no hay ninguna. ${solo ? 'Empieza tú' : 'Empezad vosotros'}.`
                    : 'No hay ninguna.'}
              </p>
            )}
          </section>
        )}
      </main>
    </>
  );
}

// ── Pedir una ────────────────────────────────────────────────────────────

function Ask({
  title,
  data,
  busy,
  message,
  onMessage,
  onAsk,
  onJoin,
}: {
  title: TitleRef;
  data: GuestMusic;
  busy: boolean;
  message?: Message;
  onMessage: (m?: Message) => void;
  onAsk: (song: AskSong) => Promise<void>;
  onJoin: (s: OthersSong) => Promise<void>;
}) {
  const { solo } = data;
  const [name, setName] = useState('');
  const [artist, setArtist] = useState('');
  const [note, setNote] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const matches = matching(data.songs ?? [], name);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onMessage({
        text: `${solo ? 'Escribe' : 'Escribid'} al menos el nombre de la canción.`,
        bad: true,
      });
      field.current?.focus();
      return;
    }
    void onAsk({
      title: name.trim(),
      artist: artist.trim() || null,
      note: note.trim() || null,
    });
  };
  return (
    <main className="wb-gift">
      <button type="button" className="wb-link" onClick={() => history.back()}>
        Ver todas las canciones
      </button>
      <form className="wb-gift__step" onSubmit={submit} noValidate>
        <h1 className="wb-title" ref={title} tabIndex={-1}>
          {solo ? 'Pide' : 'Pedid'} una canción
        </h1>
        <label className="wb-field">
          Canción
          <input
            ref={field}
            type="text"
            autoComplete="off"
            maxLength={120}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              onMessage(undefined);
            }}
          />
        </label>
        <div role="status" className="wb-songs__matches">
          {matches.map((s) => (
            <div key={s.id}>
              <span>
                <strong>{s.title}</strong>
                <span className="wb-soft">
                  {s.artist && `${s.artist}. `}
                  {s.joined
                    ? `Ya ${solo ? 'te has' : 'os habéis'} sumado`
                    : `Ya la ${s.votes === 1 ? 'quiere otro grupo' : `quieren ${s.votes}`}`}
                </span>
              </span>
              {!s.joined && (
                <button
                  type="button"
                  disabled={busy || data.isPreview}
                  aria-label={`${solo ? 'Sumarme' : 'Sumarnos'} a ${s.title}`}
                  onClick={() => void onJoin(s)}
                >
                  {solo ? 'Sumarme' : 'Sumarnos'}
                </button>
              )}
            </div>
          ))}
        </div>
        <label className="wb-field">
          De quién es, si lo {solo ? 'sabes' : 'sabéis'}
          <input
            type="text"
            autoComplete="off"
            maxLength={120}
            value={artist}
            onChange={(e) => setArtist(e.target.value)}
          />
        </label>
        <label className="wb-field">
          Dedicatoria, si {solo ? 'quieres' : 'queréis'}
          <textarea
            rows={2}
            maxLength={300}
            value={note}
            aria-describedby="who-reads"
            onChange={(e) => setNote(e.target.value)}
          />
          <span className="wb-soft" id="who-reads">
            La leen los novios, quien organiza la boda y el DJ, con{' '}
            {solo ? 'tu' : 'vuestro'} nombre. Los demás invitados no.
          </span>
        </label>
        <Note message={message} />
        <button
          type="submit"
          className="wb-button"
          disabled={busy || data.isPreview}
        >
          {busy ? 'Pidiéndola…' : 'Pedirla'}
        </button>
        {data.isPreview && (
          <p className="wb-soft">Es una prueba: aquí no se pide nada.</p>
        )}
      </form>
    </main>
  );
}

// ── Los dibujos ──────────────────────────────────────────────────────────

const Up = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 19V5M6 11l6-6 6 6" />
  </svg>
);

const BULBS = [
  [60, 49],
  [130, 60],
  [200, 60],
  [268, 51],
  [384, 35],
  [450, 32],
  [516, 32],
  [582, 34],
];
/** Los espejos de la bola, por filas; cada color sale del estilo de la web. */
const TILES = Array.from({ length: 36 }, (_, i) => {
  const row = Math.floor(i / 6);
  const col = i % 6;
  const y = 70 + row * 15;
  const half = Math.sqrt(Math.max(0, 2300 - (y + 6 - 112) ** 2));
  const x = (c: number) => 320 - half * Math.cos((Math.PI * c) / 6);
  const k = (row * 5 + col * 3) % 7;
  return {
    d: `M${(x(col) + 1).toFixed(1)} ${y}H${(x(col + 1) - 1).toFixed(1)}V${y + 12}H${(x(col) + 1).toFixed(1)}Z`,
    fill: k < 2 ? 'var(--light)' : k < 4 ? 'var(--mid)' : 'var(--house)',
  };
});

/** La bola de espejos y las bombillas de la verbena. */
const Ball = () => (
  <svg viewBox="0 0 640 240" width="640" height="240" aria-hidden="true">
    {/* Capa a capa, para que no se vea la junta entre un trozo y otro. */}
    <Repeat>
      <path
        d="M-1 168H0C90 168 110 140 180 140S300 164 380 164S540 138 640 138H641V240H-1Z"
        fill="var(--far)"
      />
    </Repeat>
    <Repeat>
      <path
        d="M-1 200H0C110 200 120 178 200 178S340 196 420 196S560 180 640 180H641V240H-1Z"
        fill="var(--ground)"
      />
    </Repeat>
    <Repeat>
      <path
        d="M0 26Q160 78 320 34T640 30"
        fill="none"
        stroke="var(--trunk)"
        strokeWidth="2"
      />
      {BULBS.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="6" fill="var(--light)" />
      ))}
    </Repeat>
    <path d="M320 34V62" stroke="var(--trunk)" strokeWidth="2" />
    <circle cx="320" cy="112" r="50" fill="var(--accent)" />
    {TILES.map((t) => (
      <path key={t.d} d={t.d} fill={t.fill} />
    ))}
  </svg>
);

/** El mismo trozo, y su espejo a cada lado para que las líneas casen. */
const SIDES = [
  'translate(-1280)',
  'scale(-1 1)',
  'translate(0)',
  'matrix(-1 0 0 1 1280 0)',
  'translate(1280)',
];

const Repeat = ({ children }: { children: ReactNode }) =>
  SIDES.map((t) => (
    <g key={t} transform={t}>
      {children}
    </g>
  ));
