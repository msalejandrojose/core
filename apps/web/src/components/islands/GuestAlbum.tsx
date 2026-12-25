import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  albumApi,
  AlbumError,
  dayText,
  fileUrl,
  savedKey,
  saveKey,
  word,
  type AlbumApi,
  type AlbumInfo,
  type AlbumPhoto,
  type AlbumTab,
} from '../../lib/album';
import { drain, enqueue, pendingOf, shrink } from '../../lib/album-upload';
import {
  Flower,
  Icon,
  Message,
  primary,
  readToken,
  round,
  secondary,
  Sheet,
  useBackCloses,
} from './AlbumParts';
import { AlbumViewer } from './AlbumViewer';

// El álbum de una boda para un invitado: se abre con el QR del cartel, pide
// solo el nombre y deja subir fotos y ver las de los demás.

/** Con la página abierta, se miran las fotos nuevas cada tanto. */
const POLL_MS = 30_000;
/** Las direcciones de las fotos caducan a la hora. */
const URL_MS = 50 * 60_000;
/** Sin conexión se reintenta solo: el móvil puede creer que la tiene. */
const RETRY_MS = 15_000;

export default function GuestAlbum() {
  const [token, setToken] = useState(readToken);
  useEffect(() => {
    const change = () => setToken(readToken());
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  return token ? (
    <Album key={token} token={token} />
  ) : (
    <Message title="Falta el código del álbum">
      Escanea otra vez el QR del cartel, o pide el enlace a los novios.
    </Message>
  );
}

function Album({ token }: { token: string }) {
  const [key, setKey] = useState(() => savedKey(token));
  const [info, setInfo] = useState<AlbumInfo | null>(null);
  const [error, setError] = useState<AlbumError | null>(null);
  const api = useMemo(() => albumApi(token, key), [token, key]);

  const load = useCallback(async () => {
    try {
      const next = await api.info();
      // Enlace nuevo de un álbum en el que este móvil ya entró.
      const known = !next.me && !key ? savedKey(token, next.id) : '';
      if (known) {
        saveKey(token, next.id, known);
        setKey(known);
        return;
      }
      setInfo(next);
      setError(null);
    } catch (e) {
      setError(e instanceof AlbumError ? e : new AlbumError(0, String(e)));
    }
  }, [api, key, token]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error && (!info || error.status === 404))
    return error.status === 404 ? (
      <Message title="Este enlace no vale">{error.message}</Message>
    ) : (
      <Message title="No se ha podido abrir" onRetry={() => void load()}>
        {error.message}
      </Message>
    );
  if (!info)
    return (
      <p role="status" className="p-10 text-center text-[#6B635E]">
        Abriendo el álbum…
      </p>
    );
  if (!info.me)
    return (
      <Hello
        info={info}
        onEnter={async (name) => {
          const entry = await api.enter(name);
          saveKey(token, info.id, entry.key);
          setInfo({ ...info, me: { name: entry.name, photos: 0 } });
          setKey(entry.key);
        }}
      />
    );
  return <Inside info={info} api={api} reloadInfo={load} />;
}

// ── Entrada ──────────────────────────────────────────────────────────────

function Hello({
  info,
  onEnter,
}: {
  info: AlbumInfo;
  onEnter: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [privacy, setPrivacy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Escribe tu nombre para entrar.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onEnter(name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado.');
      setBusy(false);
    }
  }

  const cover = info.cover.slice(0, info.cover.length < 6 ? 3 : 6);
  return (
    <main className="mx-auto flex min-h-svh max-w-[560px] flex-col text-[#1F1B1A]">
      {cover.length >= 3 ? (
        <div className="grid flex-none grid-cols-3 gap-1">
          {cover.map((src) => (
            <img
              key={src}
              src={fileUrl(src)}
              alt=""
              className="block h-[113px] w-full bg-[#E7E2DC] object-cover"
            />
          ))}
        </div>
      ) : (
        <svg
          viewBox="0 0 390 170"
          aria-hidden="true"
          className="block w-full flex-none bg-[#F6E9ED]"
        >
          <Flower x={64} y={64} r={26} color="#E9A9BB" />
          <Flower x={148} y={118} r={18} color="#C9637F" />
          <Flower x={205} y={48} r={15} color="#F6D9E1" />
          <Flower x={276} y={104} r={26} color="#E9A9BB" />
          <Flower x={346} y={44} r={18} color="#C9637F" />
        </svg>
      )}
      <form
        onSubmit={(e) => void submit(e)}
        noValidate
        className="flex flex-1 flex-col gap-[18px] px-6 pt-6 pb-7"
      >
        <div>
          <h1 className="m-0 text-[2rem] leading-[1.1] font-black tracking-[-0.02em]">
            El álbum de {info.coupleNames}
          </h1>
          <p className="m-0 mt-2.5 text-base leading-normal text-[#3D3734]">
            {!info.canUpload
              ? 'Mira las fotos de la boda.'
              : info.guestsSeeAll
                ? 'Sube tus fotos de la boda y mira las de los demás.'
                : 'Sube tus fotos de la boda: las verán los novios.'}{' '}
            No hace falta registrarse.
          </p>
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          Tu nombre
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            autoComplete="name"
            placeholder="Para que sepan quién hizo la foto"
            aria-invalid={!!error}
            aria-describedby={error ? 'album-error' : undefined}
            className="min-h-[50px] rounded-xl border border-[#8F857E] bg-white px-3.5 text-base font-medium text-[#1F1B1A] placeholder:text-[#6B635E] focus:ring-2 focus:ring-[#8C3B55] focus:outline-none"
          />
        </label>
        {error && (
          <p
            id="album-error"
            role="alert"
            className="m-0 -mt-2 text-sm font-bold text-[#A32A2A]"
          >
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={primary}>
          Entrar al álbum
        </button>
        <p className="m-0 mt-auto text-[13px] leading-normal text-[#6B635E]">
          Solo lo ve quien tiene este enlace. Si sales en una foto y no quieres,
          puedes pedir que se quite.{' '}
          <button
            type="button"
            onClick={() => setPrivacy(true)}
            className="min-h-6 font-bold text-[#8C3B55] underline"
          >
            Privacidad
          </button>
        </p>
      </form>
      {privacy && <Privacy info={info} onClose={() => setPrivacy(false)} />}
    </main>
  );
}

function Privacy({ info, onClose }: { info: AlbumInfo; onClose: () => void }) {
  return (
    <Sheet title="Tus datos en este álbum" onClose={onClose}>
      <ul className="m-0 flex list-disc flex-col gap-2 pl-5 text-[15px] leading-normal text-[#3D3734]">
        <li>
          Guardamos el nombre que escribas y las fotos que subas, para el álbum
          de {info.coupleNames}. Nada más: ni correo ni teléfono.
        </li>
        <li>
          Quitamos de cada foto la ubicación y los datos del móvil antes de
          subirla.
        </li>
        <li>
          {info.guestsSeeAll
            ? 'Las ven los novios y quien tenga el enlace del álbum.'
            : 'Las ven los novios; los demás invitados, no.'}{' '}
          La organización de la boda, solo si los novios quieren.
        </li>
        <li>
          Puedes borrar las tuyas cuando quieras y pedir que se quite cualquiera
          en la que salgas.
        </li>
        <li>
          {info.deletesAt
            ? `El ${dayText(info.deletesAt)} se borra todo: las fotos y los nombres.`
            : 'Seis meses después de la boda se borra todo: las fotos y los nombres.'}
        </li>
      </ul>
      <a
        href="/legal/privacidad"
        target="_blank"
        rel="noreferrer"
        className="min-h-6 text-sm font-bold text-[#8C3B55] underline"
      >
        Política de privacidad
      </a>
      <button type="button" onClick={onClose} className={secondary}>
        Entendido
      </button>
    </Sheet>
  );
}

// ── Dentro ───────────────────────────────────────────────────────────────

interface Shelf {
  list: AlbumPhoto[];
  cursor: string | null;
  /** Cuándo se pidieron las direcciones más antiguas. */
  at: number;
}

/** Las fotos de una pestaña, con lo nuevo arriba. */
function usePhotos(api: AlbumApi, tab: AlbumTab) {
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const current = useRef(shelf);
  current.current = shelf;

  const refresh = useCallback(async () => {
    try {
      const page = await api.photos(tab);
      setError('');
      setShelf((old) => {
        const fresh = page.data;
        if (!old || Date.now() - old.at > URL_MS || !page.meta.nextCursor)
          return { list: fresh, cursor: page.meta.nextCursor, at: Date.now() };
        // Se conservan las direcciones de antes para no bajar otra vez lo mismo.
        const before = new Map(old.list.map((p) => [p.id, p]));
        const head = fresh.map((p) => {
          const was = before.get(p.id);
          return was ? { ...p, url: was.url, thumbUrl: was.thumbUrl } : p;
        });
        const ids = new Set(fresh.map((p) => p.id));
        const last = fresh[fresh.length - 1].at;
        const tail = old.list.filter((p) => !ids.has(p.id) && p.at <= last);
        // Han entrado más de las que caben en una página: se empieza de nuevo.
        const joined = fresh.some((p) => before.has(p.id));
        return joined && tail.length
          ? { ...old, list: [...head, ...tail] }
          : { list: head, cursor: page.meta.nextCursor, at: old.at };
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo ha fallado.');
    }
  }, [api, tab]);

  const more = useCallback(async () => {
    const from = current.current?.cursor;
    if (!from || busy.current) return;
    busy.current = true;
    try {
      const page = await api.photos(tab, from);
      setShelf((old) => {
        if (!old || old.cursor !== from) return old;
        const ids = new Set(old.list.map((p) => p.id));
        return {
          ...old,
          list: [...old.list, ...page.data.filter((p) => !ids.has(p.id))],
          cursor: page.meta.nextCursor,
        };
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo ha fallado.');
    } finally {
      busy.current = false;
    }
  }, [api, tab]);

  const drop = useCallback(
    (id: string) =>
      setShelf((s) => s && { ...s, list: s.list.filter((p) => p.id !== id) }),
    [],
  );

  useEffect(() => {
    setShelf(null);
    void refresh();
    const tick = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const timer = window.setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [refresh]);

  return { shelf, error, refresh, more, drop };
}

interface Upload {
  total: number;
  done: number;
  /** Se ha parado: sin conexión. */
  waiting: boolean;
}

function Inside({
  info,
  api,
  reloadInfo,
}: {
  info: AlbumInfo;
  api: AlbumApi;
  reloadInfo: () => Promise<void>;
}) {
  const [tab, setTab] = useState<AlbumTab>(info.guestsSeeAll ? 'ALL' : 'MINE');
  const [viewing, setViewing] = useState<string | null>(null);
  const [picking, setPicking] = useState<File[] | null>(null);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(
    null,
  );
  const [upload, setUpload] = useState<Upload | null>(null);
  const [privacy, setPrivacy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const working = useRef(false);
  /** Elegidas mientras se estaba reintentando lo anterior. */
  const backlog = useRef<File[]>([]);
  const { shelf, error, refresh, more, drop } = usePhotos(api, tab);
  const list = shelf?.list ?? [];

  const refreshAll = useRef(async () => {});
  refreshAll.current = async () => {
    await Promise.all([refresh(), reloadInfo()]);
  };

  // Con «cada uno ve las suyas» recién puesto, no queda pestaña que elegir.
  useEffect(() => {
    if (!info.guestsSeeAll) setTab('MINE');
  }, [info.guestsSeeAll]);

  /** Prepara lo elegido, lo guarda en el móvil y sube todo lo pendiente. */
  const send = useCallback(
    async (files: File[]) => {
      if (working.current) {
        backlog.current.push(...files);
        return;
      }
      working.current = true;
      let unreadable = 0;
      try {
        const waiting = await pendingOf(info.id);
        const total = waiting.length + files.length;
        if (!total) {
          setUpload(null);
          return;
        }
        setNotice(null);
        const state: Upload = { total, done: 0, waiting: false };
        // Al reintentar solo, el aviso de «sin conexión» sigue hasta que suba una.
        setUpload((old) =>
          !files.length && old?.waiting ? old : { ...state },
        );
        for (const file of files) {
          try {
            await enqueue({
              id: crypto.randomUUID(),
              albumId: info.id,
              at: Date.now(),
              ...(await shrink(file)),
            });
          } catch {
            unreadable++;
            state.total--;
            setUpload({ ...state });
          }
        }
        const r = await drain(info.id, api, () => {
          state.done++;
          setUpload({ ...state });
        });
        if (r.left) {
          setUpload({ total: r.left, done: 0, waiting: true });
          if (r.sent) void refreshAll.current();
          return;
        }
        setUpload(null);
        const lost = unreadable + r.rejected;
        const said = [
          r.sent &&
            `${word(r.sent)} ${r.sent === 1 ? 'subida' : 'subidas'}. ¡Gracias!`,
          r.sent &&
            info.reviewFirst &&
            'Las verán los demás cuando los novios las aprueben.',
          r.rejected && r.reason,
          unreadable &&
            `No hemos podido abrir ${word(unreadable)}: prueba con otra o hazle una captura.`,
        ].filter(Boolean);
        setNotice({ text: said.join(' '), bad: lost > 0 });
        await refreshAll.current();
      } finally {
        working.current = false;
        const late = backlog.current.splice(0);
        if (late.length) void sendLate.current(late);
      }
    },
    [api, info.id, info.reviewFirst],
  );
  const sendLate = useRef(send);
  sendLate.current = send;

  // Lo que quedó a medias la última vez, y lo que se paró por la conexión.
  const resume = useCallback(() => void send([]), [send]);
  useEffect(resume, [resume]);
  useEffect(() => {
    if (!upload?.waiting) return;
    window.addEventListener('online', resume);
    const timer = window.setInterval(resume, RETRY_MS);
    return () => {
      window.removeEventListener('online', resume);
      window.clearInterval(timer);
    };
  }, [upload?.waiting, resume]);

  // Salir a mitad de subida: el navegador pregunta.
  const active = !!upload && !upload.waiting;
  useEffect(() => {
    if (!active) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [active]);

  const at = list.findIndex((p) => p.id === viewing);
  const photo = at >= 0 ? list[at] : null;
  const go = (to: number) =>
    list[to] ? () => setViewing(list[to].id) : undefined;
  useEffect(() => {
    if (at >= 0 && at >= list.length - 5) void more();
  }, [at, list.length, more]);

  return (
    <main className="mx-auto min-h-svh max-w-[860px] text-[#1F1B1A]">
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) setPicking((old) => [...(old ?? []), ...files]);
        }}
      />
      {picking ? (
        <Pick
          files={picking}
          info={info}
          onChange={setPicking}
          onAdd={() => input.current?.click()}
          onClose={() => setPicking(null)}
          onSend={() => {
            const files = picking;
            setPicking(null);
            void send(files);
          }}
        />
      ) : (
        <>
          <header className="flex items-center justify-between gap-2.5 px-4 pt-[18px] pb-2.5">
            <div className="min-w-0">
              <h1 className="m-0 text-[22px] font-black tracking-[-0.02em]">
                {info.coupleNames}
              </h1>
              <div className="mt-0.5 text-sm text-[#6B635E]">
                {info.guestsSeeAll
                  ? info.photos
                    ? `${word(info.photos)} de ${info.guests} ${info.guests === 1 ? 'invitado' : 'invitados'}`
                    : 'Todavía no hay fotos'
                  : 'Aquí ves solo las tuyas'}
              </div>
            </div>
            {info.guestsSeeAll && (
              <div
                role="group"
                aria-label="Qué fotos ver"
                className="flex flex-none rounded-xl border border-[#E7E2DC] bg-white p-[3px]"
              >
                {(['ALL', 'MINE'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={tab === t}
                    onClick={() => setTab(t)}
                    className={`min-h-[38px] rounded-[9px] px-3.5 text-sm ${tab === t ? 'bg-[#1F1B1A] font-extrabold text-white' : 'font-semibold text-[#3D3734]'}`}
                  >
                    {t === 'ALL' ? 'Todas' : 'Mías'}
                  </button>
                ))}
              </div>
            )}
          </header>

          {upload && <Progress upload={upload} onRetry={resume} />}
          {notice && (
            <div
              role="status"
              className={`mx-4 mb-2.5 flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-sm font-bold ${notice.bad ? 'bg-[#FBEFD9] text-[#6B4708]' : 'bg-[#E4F0E9] text-[#235340]'}`}
            >
              {!notice.bad && <Icon name="check" size={18} />}
              <span className="flex-1">{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Quitar el aviso"
                className="-my-2 -mr-2 flex size-10 items-center justify-center"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          )}

          <div className="px-4 pb-32">
            {error && (
              <p
                role="alert"
                className="m-0 mb-2.5 text-sm font-bold text-[#A32A2A]"
              >
                {error}
              </p>
            )}
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
              {list.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setNotice(null);
                    setViewing(p.id);
                  }}
                  aria-label={`Ver la foto de ${p.by}`}
                  className="relative aspect-square cursor-pointer overflow-hidden rounded-md bg-[#E7E2DC] p-0"
                >
                  <img
                    src={fileUrl(p.thumbUrl)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="block h-full w-full object-cover"
                  />
                  {p.state !== 'PUBLISHED' && (
                    <span className="absolute inset-x-1 bottom-1 rounded bg-white/95 px-1 py-0.5 text-xs font-bold">
                      {p.state === 'WAITING' ? 'Por aprobar' : 'Oculta'}
                    </span>
                  )}
                </button>
              ))}
            </div>
            {shelf && !list.length && (
              <p className="mx-5 my-10 text-center text-[15px] leading-normal text-[#6B635E]">
                {tab === 'MINE'
                  ? 'Aún no has subido ninguna. Las tuyas saldrán aquí y podrás borrarlas cuando quieras.'
                  : info.canUpload
                    ? 'Nadie ha subido fotos todavía. ¡Estrena tú el álbum!'
                    : 'No hay fotos en este álbum.'}
              </p>
            )}
            {shelf?.cursor && <LoadMore key={shelf.cursor} onSeen={more} />}
            <p className="m-0 mt-6 text-center text-[13px] text-[#6B635E]">
              {info.deletesAt &&
                `El álbum se borra el ${dayText(info.deletesAt)}. `}
              <button
                type="button"
                onClick={() => setPrivacy(true)}
                className="min-h-6 font-bold text-[#8C3B55] underline"
              >
                Privacidad
              </button>
            </p>
          </div>

          <div className="fixed inset-x-0 bottom-0 border-t border-[#E7E2DC] bg-[#F7F5F2] px-4 pt-3.5 pb-[max(22px,env(safe-area-inset-bottom))]">
            <div className="mx-auto max-w-[528px]">
              {info.canUpload ? (
                <button
                  type="button"
                  disabled={active}
                  onClick={() => input.current?.click()}
                  className={primary}
                >
                  <Icon name="camera" size={22} />
                  {active ? 'Subiendo…' : 'Subir fotos'}
                </button>
              ) : (
                <p className="m-0 text-center text-[15px] text-[#3D3734]">
                  El álbum ya no acepta fotos nuevas.
                </p>
              )}
            </div>
          </div>
        </>
      )}
      {photo && (
        <AlbumViewer
          photo={photo}
          api={api}
          onMove={{ prev: go(at - 1), next: go(at + 1) }}
          onClose={() => setViewing(null)}
          onGone={(id, text) => {
            setViewing(null);
            drop(id);
            setNotice({ text });
            void reloadInfo();
          }}
        />
      )}
      {privacy && <Privacy info={info} onClose={() => setPrivacy(false)} />}
    </main>
  );
}

/** Al asomar el final de la lista, pide más. */
function LoadMore({ onSeen }: { onSeen: () => Promise<void> }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const o = new IntersectionObserver(
      ([e]) => e.isIntersecting && void onSeen(),
      { rootMargin: '600px' },
    );
    o.observe(ref.current!);
    return () => o.disconnect();
  }, [onSeen]);
  return (
    <div ref={ref} className="mt-3 flex justify-center">
      <button type="button" onClick={() => void onSeen()} className={secondary}>
        Ver más fotos
      </button>
    </div>
  );
}

function Progress({
  upload: { total, done, waiting },
  onRetry,
}: {
  upload: Upload;
  onRetry: () => void;
}) {
  const pct = Math.round((done / total) * 100);
  return (
    <div
      role="status"
      className="mx-4 mb-2.5 rounded-2xl border border-[#E7E2DC] bg-white p-4"
    >
      {waiting ? (
        <>
          <div className="text-[15px] font-extrabold">
            Sin conexión: {total === 1 ? 'queda' : 'quedan'} {word(total)} por
            subir
          </div>
          <div className="mt-1.5 text-sm leading-normal text-[#6B635E]">
            Están guardadas en tu móvil. Seguimos solos cuando vuelva, o al
            abrir otra vez el álbum.
          </div>
          <button
            type="button"
            onClick={onRetry}
            className={`${secondary} mt-3`}
          >
            Probar ahora
          </button>
        </>
      ) : (
        <>
          <div className="flex justify-between text-[15px] font-extrabold">
            <span>
              Subiendo {Math.min(done + 1, total)} de {total}
            </span>
            <span>{pct}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Progreso de subida"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#F1EEEA]"
          >
            <div
              className="h-2 rounded-full bg-[#8C3B55] transition-[width]"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-2.5 text-sm leading-normal text-[#6B635E]">
            Si pierdes la cobertura, seguimos donde lo dejaste al volver a abrir
            el álbum.
          </div>
        </>
      )}
    </div>
  );
}

// ── Elegir ───────────────────────────────────────────────────────────────

/** Vista previa de un fichero del móvil. */
function Preview({ file }: { file: File }) {
  const [src, setSrc] = useState('');
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  if (broken)
    return (
      <span className="flex h-full items-center justify-center p-2 text-center text-xs break-all text-[#6B635E]">
        {file.name}
      </span>
    );
  return src ? (
    <img
      src={src}
      alt={file.name}
      decoding="async"
      onError={() => setBroken(true)}
      className="block h-full w-full object-cover"
    />
  ) : null;
}

function Pick({
  files,
  info,
  onChange,
  onAdd,
  onClose,
  onSend,
}: {
  files: File[];
  info: AlbumInfo;
  onChange: (files: File[]) => void;
  onAdd: () => void;
  onClose: () => void;
  onSend: () => void;
}) {
  const n = files.length;
  useBackCloses(onClose);
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-none items-center gap-3 px-4 pt-[18px] pb-2.5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Volver al álbum"
          className={round}
        >
          <Icon name="back" />
        </button>
        <h1 className="m-0 text-[22px] font-black tracking-[-0.02em]">
          {n
            ? `${word(n)} ${n === 1 ? 'elegida' : 'elegidas'}`
            : 'Elige tus fotos'}
        </h1>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-1.5 pb-5">
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
          {files.map((f, i) => (
            <div
              key={`${f.name}-${f.size}-${f.lastModified}-${i}`}
              className="relative aspect-square overflow-hidden rounded-[10px] bg-[#E7E2DC]"
            >
              <Preview file={f} />
              <button
                type="button"
                onClick={() => onChange(files.filter((_, j) => j !== i))}
                aria-label={`Quitar la foto ${i + 1}`}
                className="absolute top-0 right-0 flex size-11 items-center justify-center"
              >
                <span className="flex size-[26px] items-center justify-center rounded-full bg-[#1F1B1A] text-white">
                  <Icon name="close" size={14} />
                </span>
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={onAdd}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-[10px] border-2 border-dashed border-[#CFC7BF] text-[13px] font-extrabold text-[#8C3B55]"
          >
            <Icon name="plus" size={22} />
            Añadir
          </button>
        </div>
        <div className="rounded-2xl border border-[#E7E2DC] bg-white px-4 py-3.5 text-sm leading-normal text-[#3D3734]">
          {info.reviewFirst
            ? 'Primero las revisarán los novios.'
            : info.guestsSeeAll
              ? 'Las verán los novios y los demás invitados.'
              : 'Las verán solo los novios.'}{' '}
          Quitamos la ubicación de cada foto antes de subirla.
          <br />
          Si salen niños que no son tuyos, pregunta antes a sus padres.
        </div>
      </div>
      <div className="flex-none border-t border-[#E7E2DC] px-4 pt-3.5 pb-[max(22px,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={n ? onSend : onAdd}
          className={`${primary} mx-auto max-w-[528px]`}
        >
          {n ? `Subir ${word(n)}` : 'Elegir fotos'}
        </button>
      </div>
    </div>
  );
}
