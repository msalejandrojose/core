import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import type { PortalMenu } from '../../lib/rsvp';
import {
  calendarFile,
  hashCode,
  pageOf,
  photoUrl,
  saveSession,
  savedSession,
  SiteApi,
  SiteError,
  slugOf,
  type MySite,
  type PublicSite,
  type SitePage,
  type SitePhoto,
} from '../../lib/wedding-site';
import {
  byDay,
  capitalize,
  COURSE,
  IBAN,
  Linked,
  list,
  time,
} from './GuestPortal';
import WeddingSiteAccount, { type AccessStep } from './WeddingSiteAccount';
import WeddingSiteGifts from './WeddingSiteGifts';
import WeddingSiteMusic from './WeddingSiteMusic';
import WeddingSiteMine from './WeddingSiteMine';
import WeddingSiteScene from './WeddingSiteScene';

// La web de la boda: /boda/<slug>. Lo público lo ve cualquiera con la
// dirección; el menú, la mesa, los regalos y las canciones, solo quien entra con su cuenta.

const longDate = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const madridDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid',
});
const THEME_COLOR = { PLUM: '#F4CDBD', OLIVE: '#D5E4E6', NIGHT: '#1E2748' };

type State =
  | { phase: 'loading' }
  | { phase: 'missing' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; site: PublicSite; mine: MySite | null };

const slug = slugOf(window.location.pathname);

export default function WeddingSite() {
  // Los códigos del enlace. El de prueba se queda en la dirección para poder
  // recargar; los otros se quitan al entrar.
  const [code] = useState(() => hashCode(window.location.hash));
  const api = useMemo(
    () => new SiteApi(slug, code?.kind === 'ver' ? code.token : null),
    [code],
  );
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [access, setAccess] = useState<AccessStep | null>(() =>
    code?.kind === 'clave'
      ? { step: 'reset', token: code.token }
      : code?.kind === 'invitacion' && !savedSession(slug)
        ? { step: 'register', token: code.token }
        : null,
  );
  /** Los novios, mirando lo que ve un invitado. */
  const [asGuest, setAsGuest] = useState(false);

  /** En los regalos o en las canciones. */
  const [page, setPage] = useState(() => pageOf(window.location.pathname));

  const load = useCallback(async () => {
    try {
      let site = await api.site();
      let mine: MySite | null = null;
      if (site.signedIn || (site.isPreview && asGuest)) {
        try {
          mine = await api.mine();
        } catch (e) {
          if (!(e instanceof SiteError && e.status === 401)) throw e;
          saveSession(slug, null);
          site = await api.site();
        }
      } else if (savedSession(slug)) {
        // Caducada, o los novios quitaron la cuenta.
        saveSession(slug, null);
      }
      setState({ phase: 'ready', site, mine });
    } catch (e) {
      const missing = e instanceof SiteError && e.status === 404;
      setState((s) =>
        // Ya se está viendo: sin conexión sigue lo que había.
        s.phase === 'ready' && !missing
          ? s
          : missing
            ? { phase: 'missing' }
            : {
                phase: 'error',
                message:
                  e instanceof Error ? e.message : 'No se ha podido abrir.',
              },
      );
    }
  }, [api, asGuest]);

  useEffect(() => void load(), [load]);

  // Al volver a la página, lo último: horas en directo, menú, fotos.
  const seen = useRef(Date.now());
  useEffect(() => {
    const refresh = () => {
      if (document.hidden || Date.now() - seen.current < 60_000) return;
      seen.current = Date.now();
      void load();
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [load]);

  // «Atrás» en el móvil sale del acceso, no de la web.
  useEffect(() => {
    const back = (e: PopStateEvent) => {
      setAccess((e.state as { access?: AccessStep } | null)?.access ?? null);
      setPage(pageOf(window.location.pathname));
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  const go = useCallback((next: AccessStep) => {
    history.pushState({ access: next }, '', window.location.pathname);
    setAccess(next);
    window.scrollTo(0, 0);
  }, []);
  const leave = useCallback(() => {
    history.pushState(null, '', window.location.pathname);
    setAccess(null);
    window.scrollTo(0, 0);
  }, []);

  const openPage = useCallback((next: SitePage | null) => {
    const { hash } = window.location;
    history.pushState(
      null,
      '',
      `/boda/${slug}${next ? `/${next}` : ''}${hash.startsWith('#ver=') ? hash : ''}`,
    );
    setPage(next);
    window.scrollTo(0, 0);
  }, []);

  const site = state.phase === 'ready' ? state.site : null;
  const couple = site ? list(site.partners) : '';
  useEffect(() => {
    if (!site) return;
    document.title = `La boda de ${couple}`;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', THEME_COLOR[site.style]);
  }, [site, couple]);

  if (state.phase === 'loading')
    return (
      <div className="wb wb-center" role="status">
        Abriendo la web…
      </div>
    );
  if (state.phase === 'missing')
    return (
      <main className="wb wb-center">
        <h1 className="wb-title">No encontramos esta web</h1>
        <p>
          Puede que la dirección no esté bien escrita o que los novios aún no la
          hayan publicado.
        </p>
      </main>
    );
  if (state.phase === 'error')
    return (
      <main className="wb wb-center">
        <h1 className="wb-title">No se ha podido abrir</h1>
        <p role="alert">{state.message}</p>
        <button
          type="button"
          className="wb-button"
          onClick={() => {
            setState({ phase: 'loading' });
            void load();
          }}
        >
          Reintentar
        </button>
      </main>
    );

  const { mine } = state;
  const entered = () => {
    leave();
    void load();
  };
  const locked = state.site.locked;
  // Son de quien ha entrado: antes, la contraseña.
  const signIn: AccessStep | null =
    page && !mine && !state.site.isPreview ? { step: 'login' } : null;
  const step = access ?? signIn;
  if (step || locked)
    return (
      <div className="wb" data-style={state.site.style}>
        {locked && !step ? (
          <Locked couple={couple} onEnter={() => go({ step: 'login' })} />
        ) : (
          <WeddingSiteAccount
            key={step!.step}
            api={api}
            access={step!}
            couple={couple}
            go={go}
            onEntered={entered}
            onBack={access ? leave : () => openPage(null)}
          />
        )}
      </div>
    );

  const [a, b] = state.site.partners;
  if (page) {
    const props = {
      api,
      initials: (
        <>
          {a?.[0]} &amp; {b?.[0]}
        </>
      ),
      onBack: () => openPage(null),
      onSignedOut: () => {
        saveSession(slug, null);
        void load();
      },
    };
    return (
      <div className="wb" data-style={state.site.style}>
        {state.site.isPreview && (
          <div className="wb-preview">
            <span>
              {page === 'regalos'
                ? 'Prueba: aquí no salen vuestra cuenta ni lo recaudado.'
                : 'Prueba: así lo ve un invitado. Aquí no se pide nada.'}
            </span>
          </div>
        )}
        {page === 'regalos' ? (
          <WeddingSiteGifts {...props} />
        ) : (
          <WeddingSiteMusic {...props} />
        )}
      </div>
    );
  }

  return (
    <div className="wb" data-style={state.site.style}>
      {state.site.isPreview && (
        <div className="wb-preview">
          <span>Prueba: esta vista solo la tenéis vosotros.</span>
          <button type="button" onClick={() => setAsGuest(!asGuest)}>
            {asGuest ? 'Ver sin entrar' : 'Ver como un invitado'}
          </button>
        </div>
      )}
      <Site
        site={state.site}
        mine={mine}
        api={api}
        onMine={(m) => setState({ phase: 'ready', site: state.site, mine: m })}
        onOpen={openPage}
        onEnter={() =>
          state.site.isPreview ? setAsGuest(true) : go({ step: 'login' })
        }
        onLogout={() => {
          if (state.site.isPreview && !state.site.signedIn) setAsGuest(false);
          else void api.logout().then(load);
          window.scrollTo(0, 0);
        }}
      />
    </div>
  );
}

function Locked({ couple, onEnter }: { couple: string; onEnter: () => void }) {
  return (
    <main className="wb-locked">
      <h1 className="wb-names">{couple}</h1>
      <p>Esta web es solo para sus invitados.</p>
      <button type="button" className="wb-button" onClick={onEnter}>
        Entrar
      </button>
      <div className="wb-scene">
        <WeddingSiteScene />
      </div>
    </main>
  );
}

function Site({
  site,
  mine,
  api,
  onMine,
  onOpen,
  onEnter,
  onLogout,
}: {
  site: PublicSite;
  mine: MySite | null;
  api: SiteApi;
  onMine: (m: MySite) => void;
  onOpen: (page: SitePage) => void;
  onEnter: () => void;
  onLogout: () => void;
}) {
  const { venue } = site;
  const info: [string, string][] = (
    [
      ['Cómo vestir', site.dressCode],
      ['Autobús y transporte', site.transport],
      ['Dormir cerca', site.lodging],
      ['Regalos', mine?.gifts],
      ['Otras cosas', site.other],
    ] as [string, string | null | undefined][]
  ).filter((x): x is [string, string] => !!x[1]);
  const hasVenue = !!venue && !!(venue.address || venue.text);
  const nav = [
    site.moments.length > 0 && ['#dia', 'El día'],
    hasVenue && ['#finca', 'La finca'],
    site.menus.length > 0 && ['#menu', 'Menú'],
    site.photos.length > 0 && ['#fotos', 'Fotos'],
    info.length > 0 && ['#info', 'Antes de venir'],
  ].filter((x): x is string[] => !!x);
  const longest = Math.max(
    ...site.partners.flatMap((p) => p.split(/\s+/)).map((w) => w.length),
  );
  const [a, b] = site.partners;

  return (
    <>
      <header className="wb-bar">
        <div>
          <a
            href="#inicio"
            className="wb-bar__mark"
            aria-label={`${list(site.partners)}, inicio`}
          >
            {a?.[0]} &amp; {b?.[0]}
          </a>
          <nav aria-label="Secciones">
            {nav.map(([href, label]) => (
              <a key={href} href={href}>
                {label}
              </a>
            ))}
          </nav>
          <button type="button" onClick={mine ? onLogout : onEnter}>
            {mine ? 'Salir' : 'Entrar'}
          </button>
        </div>
      </header>

      <main>
        <section
          id="inicio"
          className={`wb-hero${mine ? ' wb-hero--mine' : ''}${site.coverUrl ? ' wb-hero--photo' : ''}`}
        >
          <div className="wb-hero__in">
            <h1
              className="wb-names"
              style={{ '--letters': longest } as CSSProperties}
            >
              {a} &amp;&nbsp;{b}
            </h1>
            <div className="wb-hero__data">
              <p>
                {site.date
                  ? capitalize(longDate.format(new Date(site.date)))
                  : 'Fecha por confirmar'}
                {venue && (
                  <>
                    <br />
                    {[venue.name, venue.city].filter(Boolean).join(', ')}
                  </>
                )}
              </p>
              {!mine && !site.isOver && (
                <div className="wb-hero__cta">
                  <button type="button" className="wb-button" onClick={onEnter}>
                    Entrar con mi cuenta
                  </button>
                  <Countdown date={site.date} />
                </div>
              )}
              {site.isOver && <strong>¡Gracias por acompañarnos!</strong>}
            </div>
          </div>
          <div className="wb-scene">
            {site.coverUrl ? (
              <img src={photoUrl(site.coverUrl)} alt={list(site.partners)} />
            ) : (
              <WeddingSiteScene />
            )}
          </div>
        </section>

        {mine && (
          <WeddingSiteMine
            mine={mine}
            isOver={site.isOver}
            api={api}
            onChange={onMine}
            onOpen={onOpen}
          />
        )}

        {site.moments.length > 0 && <Schedule site={site} />}

        {hasVenue && (
          <section id="finca" className="wb-band">
            <div className="wb-wrap wb-split">
              <div className="wb-venue__scene">
                <WeddingSiteScene viewBox="480 60 520 360" />
              </div>
              <div className="wb-stack">
                <h2 className="wb-title">{venue.name}</h2>
                {venue.text && (
                  <p className="wb-text">
                    <Linked text={venue.text} />
                  </p>
                )}
                {venue.address && (
                  <p>
                    <strong>{venue.address}</strong>
                  </p>
                )}
                {venue.mapUrl && (
                  <a
                    className="wb-button"
                    href={venue.mapUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Cómo llegar
                  </a>
                )}
              </div>
            </div>
          </section>
        )}

        {site.menus.length > 0 && (
          <Menus
            menus={site.menus}
            mine={mine}
            isOver={site.isOver}
            onEnter={onEnter}
          />
        )}

        {site.photos.length > 0 && (
          <Gallery photos={site.photos} couple={list(site.partners)} />
        )}

        {info.length > 0 && (
          <section id="info" className="wb-wrap wb-stack wb-stack--wide">
            <h2 className="wb-title">Antes de venir</h2>
            <div className="wb-info">
              {info.map(([title, text]) => (
                <div key={title}>
                  <h3>{title}</h3>
                  <p className="wb-text">
                    <Linked text={text} />
                  </p>
                  {title === 'Regalos' && <CopyAccount text={text} />}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className="wb-foot">
        <div>
          {mine?.contact ? (
            <p>
              <strong>¿Dudas?</strong>{' '}
              {mine.contact.name ? `${mine.contact.name}: ` : ''}
              <a
                href={
                  mine.contact.whatsappUrl ??
                  `tel:${mine.contact.phone.replace(/[^+\d]/g, '')}`
                }
              >
                {mine.contact.phone}
              </a>
            </p>
          ) : (
            <span />
          )}
          <p>
            Web hecha con Unaly · <a href="/legal/privacidad">Privacidad</a>
          </p>
        </div>
      </footer>
    </>
  );
}

function Countdown({ date }: { date: string | null }) {
  if (!date) return null;
  const today = madridDay.format(new Date());
  const days = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
  if (days < 0) return null;
  return (
    <strong>
      {days === 0
        ? '¡Es hoy!'
        : days === 1
          ? '¡Es mañana!'
          : `Faltan ${days} días`}
    </strong>
  );
}

function Schedule({ site }: { site: PublicSite }) {
  const days = byDay(site.moments);
  const url = site.googleCalendarUrl;
  return (
    <section id="dia" className="wb-wrap">
      <div className="wb-head">
        <h2 className="wb-title">El día, hora a hora</h2>
        {url && !site.isOver && (
          <button
            type="button"
            className="wb-button wb-button--line"
            onClick={() => saveInCalendar(url)}
          >
            Guardar en mi calendario
          </button>
        )}
      </div>
      {days.map(([day, moments]) => (
        <div key={day} className="wb-day">
          {days.length > 1 && <h3>{capitalize(day)}</h3>}
          <ol>
            {moments.map((m) => (
              <li key={m.id}>
                <span className="wb-hour">{time(m.startsAt)}</span>
                <span>
                  <strong>
                    {m.title}
                    {m.state === 'LIVE' && <em>Ahora</em>}
                  </strong>
                  {m.place &&
                    (m.mapUrl ? (
                      <a
                        href={m.mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Ver ${m.place} en el mapa`}
                      >
                        {m.place}
                      </a>
                    ) : (
                      <span className="wb-soft">{m.place}</span>
                    ))}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  );
}

/** Android abre Google Calendar; los demás, el fichero en el suyo. */
function saveInCalendar(googleUrl: string): void {
  if (/Android/i.test(navigator.userAgent)) {
    window.open(googleUrl, '_blank', 'noreferrer');
    return;
  }
  const url = URL.createObjectURL(
    new Blob([calendarFile(googleUrl)], { type: 'text/calendar' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'boda.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function Menus({
  menus: [main, ...rest],
  mine,
  isOver,
  onEnter,
}: {
  menus: PortalMenu[];
  mine: MySite | null;
  isOver: boolean;
  onEnter: () => void;
}) {
  return (
    <section id="menu" className="wb-wrap wb-split wb-split--top">
      <div className="wb-stack">
        <h2 className="wb-title">
          {isOver ? 'Lo que comimos' : 'Lo que vamos a comer'}
        </h2>
        {!isOver && (
          <p className="wb-text">
            Si tienes alguna alergia, dínoslo al confirmar y la cocina lo tendrá
            en cuenta.
          </p>
        )}
        {!mine && !isOver && (
          <button
            type="button"
            className="wb-button wb-button--line"
            onClick={onEnter}
          >
            Ver mi menú
          </button>
        )}
        {mine?.showMenu && !isOver && (
          <a className="wb-button wb-button--line" href="#tuya">
            {mine.guests.length === 1 ? 'Ver mi menú' : 'Ver nuestros menús'}
          </a>
        )}
      </div>
      <div>
        {rest.length > 0 && <h3 className="wb-menu__name">{main.name}</h3>}
        <Courses menu={main} />
        {rest.map((m) => (
          <details key={m.id} className="wb-menu">
            <summary>{m.name}</summary>
            <Courses menu={m} />
          </details>
        ))}
      </div>
    </section>
  );
}

const Courses = ({ menu }: { menu: PortalMenu }) => (
  <dl className="wb-courses">
    {menu.courses.map((c) => (
      <div key={c.course}>
        <dt>{COURSE[c.course]}</dt>
        {c.dishes.map((d, i) => (
          <dd key={i}>
            {d.name}
            {d.description && <span>{d.description}</span>}
          </dd>
        ))}
      </div>
    ))}
  </dl>
);

function Gallery({ photos, couple }: { photos: SitePhoto[]; couple: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0);
  const alt = (p: SitePhoto) => p.caption || `Foto de ${couple}`;
  const move = (by: number) =>
    setAt((i) => (i + by + photos.length) % photos.length);
  const shown = photos[at] ?? photos[0];
  return (
    <section id="fotos" className="wb-band">
      <div className="wb-wrap wb-stack wb-stack--wide">
        <h2 className="wb-title">Nosotros</h2>
        <div className="wb-gallery" data-count={Math.min(photos.length, 5)}>
          {photos.map((p, i) => (
            <button
              key={p.id}
              type="button"
              aria-label={`Ampliar: ${alt(p)}`}
              onClick={() => {
                setAt(i);
                dialog.current?.showModal();
              }}
            >
              <img
                src={photoUrl(i === 0 ? p.url : p.thumbUrl)}
                srcSet={`${photoUrl(p.thumbUrl)} 480w, ${photoUrl(p.url)} 2000w`}
                sizes={
                  i === 0
                    ? '(min-width: 820px) 560px, 100vw'
                    : '(min-width: 820px) 280px, 50vw'
                }
                alt=""
                loading="lazy"
              />
            </button>
          ))}
        </div>
      </div>
      <dialog
        ref={dialog}
        className="wb-photo"
        aria-label="Foto"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') move(1);
          if (e.key === 'ArrowLeft') move(-1);
        }}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      >
        <img src={photoUrl(shown.url)} alt={alt(shown)} />
        {shown.caption && <p>{shown.caption}</p>}
        <div>
          {photos.length > 1 && (
            <>
              <PhotoButton onClick={() => move(-1)}>Anterior</PhotoButton>
              <PhotoButton onClick={() => move(1)}>Siguiente</PhotoButton>
            </>
          )}
          <PhotoButton onClick={() => dialog.current?.close()}>
            Cerrar
          </PhotoButton>
        </div>
      </dialog>
    </section>
  );
}

const PhotoButton = ({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) => (
  <button type="button" onClick={onClick}>
    {children}
  </button>
);

/** Si hay un número de cuenta, se copia de un toque. */
function CopyAccount({ text }: { text: string }) {
  const [copied, setCopied] = useState<boolean>();
  const account = IBAN.exec(text)?.[0];
  if (!account || !navigator.clipboard) return null;
  return (
    <button
      type="button"
      className="wb-link"
      onClick={() =>
        void navigator.clipboard
          .writeText(account.replace(/[ -]/g, ''))
          .then(() => setCopied(true))
          .catch(() => setCopied(false))
      }
    >
      {copied === undefined
        ? 'Copiar la cuenta'
        : copied
          ? 'Copiada'
          : 'No se ha podido copiar'}
    </button>
  );
}
