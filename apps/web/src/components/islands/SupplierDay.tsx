import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchSupplierDay,
  readLink,
  sendArrival,
  sendPlayed,
  SupplierDayError,
  withPlayed,
  type Arrival,
  type Played,
  type SupplierDay as Day,
} from '../../lib/supplier-day';
import { keepOffline } from '../../lib/offline';
import SupplierMusic from './SupplierMusic';

// El día de la boda para un proveedor, con el enlace que recibe por WhatsApp:
// sus horas al día, el programa y un botón para avisar de que ha llegado. Quien
// pone la música tiene además las peticiones. Guarda la última respuesta y lo
// que marca en el móvil: en muchas fincas no hay cobertura.

const POLL_MS = 20_000;

interface Saved {
  day: Day | null;
  arrival: Arrival | null;
  /** Canciones marcadas y aún sin enviar. */
  played: Played[];
}

const keyOf = (token: string) => `unaly:proveedor:${token}`;

function readSaved(token: string): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(keyOf(token)) ?? '') as Saved;
    return {
      day: s.day ?? null,
      arrival: s.arrival ?? null,
      played: s.played ?? [],
    };
  } catch {
    return { day: null, arrival: null, played: [] };
  }
}

function writeSaved(token: string, s: Saved | null) {
  try {
    if (s) localStorage.setItem(keyOf(token), JSON.stringify(s));
    else localStorage.removeItem(keyOf(token));
  } catch {
    // Sin espacio o en modo privado: sigue en memoria.
  }
}

const readHash = () => window.location.hash;

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });

const longDate = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

export default function SupplierDay() {
  const [hash, setHash] = useState(readHash);
  const { token, peek, music } = readLink(hash);
  useEffect(() => {
    const change = () => setHash(readHash());
    window.addEventListener('hashchange', change);
    keepOffline('/proveedor');
    return () => window.removeEventListener('hashchange', change);
  }, []);
  return (
    <div className="min-h-svh text-[#1F1B1A]">
      {token ? (
        <Live key={hash} token={token} peek={peek} onMusic={music} />
      ) : (
        <Message title="Falta el código en el enlace">
          Abre el enlace tal y como te lo enviaron, o pide uno nuevo a la
          organización.
        </Message>
      )}
    </div>
  );
}

function Message({
  title,
  children,
  onRetry,
}: {
  title: string;
  children: React.ReactNode;
  onRetry?: () => void;
}) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-3 px-7 text-center">
      <h1 className="m-0 text-[1.75rem] font-extrabold tracking-[-0.025em]">
        {title}
      </h1>
      <p className="m-0 max-w-sm text-base leading-relaxed text-[#3D3734]">
        {children}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 min-h-[52px] rounded-[14px] bg-[#8C3B55] px-6 text-base font-bold text-white"
        >
          Reintentar
        </button>
      )}
    </main>
  );
}

type Tab = 'day' | 'music';

/** De día y en la cabina, a oscuras. */
const COLORS = {
  light:
    '[--bg:#F7F5F2] [--card:#FFFFFF] [--line:#E7E2DC] [--ink:#1F1B1A] [--soft:#6B635E] [--accent:#8C3B55] [--on:#FFFFFF] [--head:#8C3B55]',
  dark: '[--bg:#151113] [--card:#211B1E] [--line:#3B3236] [--ink:#F6F0EE] [--soft:#BDB1AE] [--accent:#F0AFC2] [--on:#2A1019] [--head:#2C1720]',
};
const DARK_KEY = 'unaly:proveedor:oscuro';

function readDark(): boolean {
  try {
    return localStorage.getItem(DARK_KEY) === '1';
  } catch {
    return false;
  }
}

function Live({
  token,
  peek,
  onMusic,
}: {
  token: string;
  /** Lo mira la organización: no se marca nada. */
  peek: boolean;
  /** El enlace es para la música. */
  onMusic: boolean;
}) {
  const [tab, setTab] = useState<Tab>(onMusic ? 'music' : 'day');
  const [dark, setDark] = useState(readDark);
  const [saved, setSaved] = useState<Saved>(() =>
    peek ? { day: null, arrival: null, played: [] } : readSaved(token),
  );
  const [offline, setOffline] = useState(false);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const current = useRef(saved);
  const busy = useRef(false);

  const keep = useCallback(
    (s: Saved) => {
      current.current = s;
      setSaved(s);
      if (!peek) writeSaved(token, s);
    },
    [token, peek],
  );

  const sync = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    let sent = false;
    try {
      const { arrival } = current.current;
      if (arrival) {
        try {
          const day = await sendArrival(token, arrival);
          keep({ ...current.current, day, arrival: null });
        } catch (e) {
          // La API no la acepta (p. ej. aún no es el día): no insistir.
          if (e instanceof SupplierDayError && [400, 422].includes(e.status)) {
            keep({ ...current.current, arrival: null });
            setNotice(e.message);
          } else throw e;
        }
      }
      while (current.current.played.length) {
        const [first] = current.current.played;
        const rest = () => current.current.played.filter((p) => p !== first);
        try {
          const day = await sendPlayed(token, first);
          keep({ ...current.current, day, played: rest() });
        } catch (e) {
          if (e instanceof SupplierDayError && [400, 422].includes(e.status)) {
            keep({ ...current.current, played: rest() });
            setNotice(e.message);
          } else throw e;
        }
      }
      const day = await fetchSupplierDay(token, peek);
      keep({ ...current.current, day });
      setOffline(false);
      sent = true;
    } catch (e) {
      if (e instanceof SupplierDayError && e.status === 404) {
        if (!peek) writeSaved(token, null);
        setInvalid(e.message);
      } else setOffline(true);
    } finally {
      busy.current = false;
    }
    // Algo marcado mientras llegaba lo último.
    if (sent && current.current.played.length) void sync();
  }, [token, peek, keep]);

  useEffect(() => {
    const go = () => void sync();
    const visible = () => document.visibilityState === 'visible' && go();
    const down = () => setOffline(true);
    go();
    const poll = setInterval(visible, POLL_MS);
    window.addEventListener('online', go);
    window.addEventListener('offline', down);
    document.addEventListener('visibilitychange', visible);
    return () => {
      clearInterval(poll);
      window.removeEventListener('online', go);
      window.removeEventListener('offline', down);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [sync]);

  const { day, arrival } = saved;
  if (invalid) return <Message title="Enlace no válido">{invalid}</Message>;
  if (!day)
    return offline ? (
      <Message title="Sin conexión" onRetry={() => void sync()}>
        Necesitas cobertura la primera vez que abres el enlace. Después podrás
        consultarlo sin ella.
      </Message>
    ) : (
      <main
        role="status"
        className="flex min-h-svh items-center justify-center text-[#6B635E]"
      >
        Cargando…
      </main>
    );

  const mine = day.items.filter((i) => i.mine);
  const next = mine.find((i) => i.state !== 'DONE');
  const arrivedAt = day.arrivedAt ?? arrival?.at ?? null;
  const { wedding: w } = day;
  const music = day.music && withPlayed(day.music, saved.played);
  const shown = music ? tab : 'day';
  const isDark = shown === 'music' && dark;
  const wrap = `mx-auto box-border w-full ${shown === 'music' ? 'max-w-[1120px]' : 'max-w-[560px]'}`;

  return (
    <div
      className={`min-h-svh bg-(--bg) text-(--ink) ${COLORS[isDark ? 'dark' : 'light']}`}
      style={{ colorScheme: isDark ? 'dark' : 'light' }}
    >
      <header className="bg-(--head) text-white">
        <div className={`${wrap} px-6 pt-8 ${music ? '' : 'pb-6'}`}>
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1.5">
              <p className="m-0 text-sm font-semibold">{day.supplierName}</p>
              <h1 className="m-0 text-[1.75rem] leading-tight font-extrabold tracking-[-0.03em] text-balance">
                {w.title}
              </h1>
              <p className="m-0 text-base">
                {[
                  w.date &&
                    longDate.format(
                      new Date(`${w.date.slice(0, 10)}T00:00:00Z`),
                    ),
                  w.venueName,
                  w.venueCity,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            {shown === 'music' && (
              <button
                type="button"
                className="min-h-11 flex-none rounded-full border border-white/60 bg-transparent px-3.5 text-[15px] font-extrabold text-white"
                onClick={() => {
                  setDark(!dark);
                  try {
                    localStorage.setItem(DARK_KEY, dark ? '0' : '1');
                  } catch {
                    // Vale hasta que se cierre la página.
                  }
                }}
              >
                {dark ? 'Modo claro' : 'Modo oscuro'}
              </button>
            )}
          </div>
          {music && (
            <div
              role="group"
              aria-label="Secciones"
              className="mt-3.5 -ml-2 flex gap-1"
            >
              {(
                [
                  ['day', 'Horario'],
                  ['music', 'Música'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={shown === id}
                  onClick={() => setTab(id)}
                  className={`min-h-12 rounded-t-xl border-0 px-5 text-base ${
                    shown === id
                      ? `bg-(--bg) font-extrabold ${isDark ? 'text-(--ink)' : 'text-(--accent)'}`
                      : 'bg-transparent font-bold text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>
      <main className={`${wrap} flex flex-col gap-6 px-5 pt-5 pb-12`}>
        {peek && (
          <p className="m-0 rounded-xl border border-(--line) bg-(--card) px-4 py-3 text-base font-semibold">
            Así lo ve {day.supplierName}. Desde aquí no se marca nada.
          </p>
        )}
        <div role="status" className="empty:hidden">
          {offline && (
            <p className="m-0 rounded-xl bg-[#FBEBCB] px-4 py-3 text-base font-semibold text-[#5C3D05]">
              Sin conexión. Ves las horas de las {time(day.now)}; se actualizan
              solas al volver.
            </p>
          )}
        </div>

        {music && shown === 'music' ? (
          <>
            {notice && (
              <p
                role="alert"
                className="m-0 text-base font-bold text-(--accent)"
              >
                {notice}
              </p>
            )}
            <SupplierMusic
              music={music}
              isDay={day.open}
              now={day.now}
              readOnly={peek}
              onPlayed={(songId, played) => {
                setNotice('');
                keep({
                  ...current.current,
                  played: [
                    ...current.current.played.filter(
                      (p) => p.songId !== songId,
                    ),
                    { songId, played },
                  ],
                });
                void sync();
              }}
            />
          </>
        ) : (
          <>
            <section className="flex flex-col gap-3">
              <h2 className="m-0 text-lg font-extrabold">Lo tuyo</h2>
              {mine.length === 0 && (
                <p className="m-0 text-base text-[#3D3734]">
                  Ahora mismo no tienes ningún momento asignado. Consulta con la
                  organización.
                </p>
              )}
              {mine.map((i) => (
                <Mine key={i.id} i={i} next={i === next} />
              ))}
            </section>

            <div aria-live="polite" className="flex flex-col gap-2">
              {arrivedAt ? (
                <p className="m-0 rounded-[14px] bg-[#E4F0E9] px-4 py-3.5 text-base font-bold text-[#1F5237]">
                  Llegada: {time(arrivedAt)}
                  {arrival && !day.arrivedAt && (
                    <span className="block text-sm font-medium">
                      Guardada en este móvil. Se enviará al volver la conexión.
                    </span>
                  )}
                </p>
              ) : (
                day.open &&
                !peek &&
                mine.length > 0 && (
                  <button
                    type="button"
                    className="min-h-14 rounded-[14px] bg-[#8C3B55] text-lg font-bold text-white"
                    onClick={() => {
                      setNotice('');
                      keep({
                        ...current.current,
                        arrival: {
                          id: crypto.randomUUID(),
                          at: new Date().toISOString(),
                        },
                      });
                      void sync();
                    }}
                  >
                    Ya he llegado
                  </button>
                )
              )}
              {notice && (
                <p className="m-0 text-base font-semibold text-[#9B2C2C]">
                  {notice}
                </p>
              )}
            </div>

            <section className="flex flex-col gap-2">
              <h2 className="m-0 text-lg font-extrabold">Todo el programa</h2>
              <ol className="m-0 list-none rounded-2xl border border-[#E7E2DC] bg-white px-4 py-1">
                {day.items.map((i) => (
                  <li
                    key={i.id}
                    className="flex gap-3 border-b border-[#F1EEEA] py-3 text-base last:border-b-0"
                  >
                    <Hour i={i} />
                    <span className="min-w-0 flex-1 break-words">
                      <span
                        className={i.mine ? 'font-extrabold' : 'font-semibold'}
                      >
                        {i.title}
                      </span>
                      <span className="block text-sm text-[#6B635E]">
                        {[
                          i.mine && 'Lo tuyo',
                          i.state === 'LIVE' && 'Ahora',
                          i.state === 'DONE' && 'Terminado',
                          i.place,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

type Item = Day['items'][number];

const moved = (i: Item) =>
  i.state !== 'DONE' && time(i.plannedStartsAt) !== time(i.expectedStartsAt);

function Hour({ i, big = false }: { i: Item; big?: boolean }) {
  return (
    <span className={`flex-none tabular-nums ${big ? 'w-24' : 'w-14'}`}>
      <span
        className={`block font-extrabold ${big ? 'text-[1.75rem] leading-none' : ''}`}
      >
        {time(i.expectedStartsAt)}
      </span>
      {moved(i) && (
        <span
          className={
            big ? 'text-base text-[#6B635E]' : 'text-sm text-[#6B635E]'
          }
        >
          <span className="sr-only">antes a las </span>
          <s>{time(i.plannedStartsAt)}</s>
        </span>
      )}
    </span>
  );
}

function Mine({ i, next }: { i: Item; next: boolean }) {
  return (
    <article
      className={`flex gap-4 rounded-2xl bg-white p-4 ${next ? 'border-2 border-[#8C3B55]' : 'border border-[#E7E2DC]'}`}
    >
      <Hour i={i} big />
      <div className="min-w-0 flex-1 break-words">
        <h3 className="m-0 text-lg leading-snug font-bold">{i.title}</h3>
        <p className="m-0 text-base text-[#3D3734]">
          {[
            i.state === 'LIVE' && 'Ahora',
            i.state === 'DONE' && 'Terminado',
            i.state !== 'DONE' &&
              i.expectedEndsAt &&
              `Hasta las ${time(i.expectedEndsAt)}`,
            i.place,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {i.description && (
          <p className="m-0 mt-1 text-base whitespace-pre-line text-[#3D3734]">
            {i.description}
          </p>
        )}
      </div>
    </article>
  );
}
