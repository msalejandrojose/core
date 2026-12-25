import { useState, type ReactNode } from 'react';
import {
  calendarUrl,
  isSolo,
  type Course,
  type PortalInfo,
  type PortalMenu,
  type PortalMoment,
  type RsvpView,
} from '../../lib/rsvp';

// Los detalles de la boda en el enlace del invitado: horas, cómo llegar, su
// mesa y su menú. Antes de confirmar se ve lo práctico; lo demás, al decir que
// vienen y solo si los novios lo han publicado.

export const COURSE: Record<Course, string> = {
  APPETIZER: 'Aperitivo',
  STARTER: 'Entrante',
  MAIN: 'Principal',
  DESSERT: 'Postre',
  CHILDREN: 'Infantil',
  OTHER: 'Y además',
};

// La hora de la boda, se abra desde donde se abra.
const zone = { timeZone: 'Europe/Madrid' } as const;
const hour = new Intl.DateTimeFormat('es-ES', {
  hour: '2-digit',
  minute: '2-digit',
  ...zone,
});
const dayName = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  ...zone,
});
export const time = (iso: string) => hour.format(new Date(iso));
export const list = (names: string[]) =>
  new Intl.ListFormat('es', { type: 'conjunction' }).format(names);
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function Details({ view, token }: { view: RsvpView; token: string }) {
  const { info } = view;
  if (!info) return null;
  const { attending } = info;
  const calendar = calendarUrl(token, info);
  const venue = [view.wedding.venueName, info.address]
    .filter(Boolean)
    .join(', ');
  return (
    <>
      {info.moments.length > 0 && <Program moments={info.moments} />}

      {(venue || calendar || info.transport) && (
        <Section title="Cómo llegar">
          {venue && (
            <p className="m-0 text-base">
              <span className="font-bold">{view.wedding.venueName}</span>
              {info.address && (
                <span className="block text-[#3D3734]">{info.address}</span>
              )}
            </p>
          )}
          <div className="flex flex-wrap gap-2 empty:hidden">
            {venue && info.mapUrl && (
              <Action href={info.mapUrl}>Abrir el mapa</Action>
            )}
            {calendar && <Action href={calendar}>Añadir al calendario</Action>}
          </div>
          {info.transport && (
            <Titled title="Autobús y transporte">{info.transport}</Titled>
          )}
        </Section>
      )}

      {attending?.showMenu && <Menus view={view} attending={attending} />}
      {info.dressCode && (
        <Section title="Cómo vestir">
          <Prose>{info.dressCode}</Prose>
        </Section>
      )}
      {info.lodging && (
        <Section title="Dónde dormir">
          <Prose>{info.lodging}</Prose>
        </Section>
      )}
      {info.other && (
        <Section title="Otras cosas">
          <Prose>{info.other}</Prose>
        </Section>
      )}
      {attending?.gifts && (
        <Section title="Regalo">
          <Prose>{attending.gifts}</Prose>
          <CopyAccount text={attending.gifts} />
        </Section>
      )}
      {info.contact && (
        <Section title="¿Dudas?">
          <p className="m-0 text-base text-[#3D3734]">
            {info.contact.name
              ? `${isSolo(view) ? 'Te' : 'Os'} ayuda ${info.contact.name}.`
              : isSolo(view)
                ? 'Escribe o llama.'
                : 'Escribid o llamad.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {info.contact.whatsappUrl && (
              <Action href={info.contact.whatsappUrl}>WhatsApp</Action>
            )}
            <Action href={`tel:${info.contact.phone.replace(/[^+\d]/g, '')}`}>
              Llamar al {info.contact.phone}
            </Action>
          </div>
        </Section>
      )}
    </>
  );
}

/**
 * Con preboda o tornaboda, cada día por separado. La madrugada sigue siendo la
 * noche anterior.
 */
export function byDay(moments: PortalMoment[]): [string, PortalMoment[]][] {
  const days = new Map<string, PortalMoment[]>();
  for (const m of moments) {
    const at = new Date(new Date(m.startsAt).getTime() - 6 * 3_600_000);
    const d = dayName.format(at);
    days.set(d, [...(days.get(d) ?? []), m]);
  }
  return [...days];
}

function Program({ moments }: { moments: PortalMoment[] }) {
  const days = byDay(moments);
  return (
    <Section title="El programa">
      {days.map(([d, items]) => (
        <div key={d} className="flex flex-col gap-1">
          {days.length > 1 && (
            <h3 className="m-0 text-base font-bold">{capitalize(d)}</h3>
          )}
          <ol className="m-0 list-none p-0">
            {items.map((m) => {
              const moved =
                m.state !== 'DONE' &&
                time(m.plannedStartsAt) !== time(m.startsAt);
              return (
                <li
                  key={m.id}
                  className="flex flex-wrap gap-x-4 border-b border-[#F1EEEA] py-3 text-base last:border-b-0"
                >
                  <span className="min-w-14 flex-none tabular-nums">
                    <span className="block font-extrabold">
                      {time(m.startsAt)}
                    </span>
                    {moved && (
                      <span className="text-sm text-[#6B635E]">
                        <span className="sr-only">antes a las </span>
                        <s>{time(m.plannedStartsAt)}</s>
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-[1_1_10rem] break-words">
                    <span className="flex flex-wrap items-center gap-x-2">
                      <span className="font-bold">{m.title}</span>
                      {m.state === 'LIVE' && (
                        <span className="rounded-full bg-[#F4E7EB] px-2.5 py-0.5 text-sm font-bold text-[#8C3B55]">
                          Ahora
                        </span>
                      )}
                      {m.state === 'DONE' && (
                        <span className="text-sm text-[#6B635E]">
                          Terminado
                        </span>
                      )}
                    </span>
                    {m.place && (
                      <span className="block text-[#3D3734]">{m.place}</span>
                    )}
                    {m.mapUrl && (
                      <a
                        href={m.mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Ver ${m.place} en el mapa`}
                        className="inline-flex min-h-11 items-center font-semibold text-[#8C3B55]"
                      >
                        Ver en el mapa
                      </a>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </Section>
  );
}

type Attending = NonNullable<PortalInfo['attending']>;

function Menus({ view, attending }: { view: RsvpView; attending: Attending }) {
  const { menus } = attending;
  const names = new Map(
    view.allergens.map((a) => [a.id, a.name.toLowerCase()]),
  );
  // Los bebés pueden no llevar menú.
  const without = view.guests.filter(
    (g) =>
      g.ageGroup !== 'BABY' &&
      attending.guests.some((x) => x.id === g.id && !x.menuId),
  );
  if (!menus.length && !without.length) return null;
  return (
    <Section title={menus.length === 1 ? 'El menú' : 'Los menús'}>
      {menus.map((m) => {
        const people = view.guests.filter((g) =>
          attending.guests.some((x) => x.id === g.id && x.menuId === m.id),
        );
        const head = (
          <span className="min-w-0 break-words">
            <span className="block text-base font-bold">{m.name}</span>
            {view.guests.length > 1 && (
              <span className="block text-base text-[#3D3734]">
                {list(people.map((p) => p.firstName))}
              </span>
            )}
            {m.courses.length === 0 && (
              <span className="block text-base text-[#6B635E]">
                Platos por confirmar
              </span>
            )}
          </span>
        );
        if (!m.courses.length)
          return (
            <div
              key={m.id}
              className="border-b border-[#F1EEEA] py-2 last:border-b-0"
            >
              {head}
            </div>
          );
        return (
          <details
            key={m.id}
            // Con una alergia de por medio, a la vista.
            open={menus.length === 1 || menuClashes(m, people)}
            className="group border-b border-[#F1EEEA] last:border-b-0"
          >
            <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 py-2">
              {head}
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
                className="flex-none text-[#6B635E] group-open:rotate-180"
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </summary>
            <MenuDishes
              menu={m}
              people={people}
              names={names}
              solo={isSolo(view)}
            />
          </details>
        );
      })}
      {without.length > 0 && (
        <p className="m-0 text-base text-[#6B635E]">
          {list(without.map((g) => g.firstName))}: menú por confirmar
        </p>
      )}
    </Section>
  );
}

type People = Pick<RsvpView['guests'][number], 'firstName' | 'allergenIds'>[];

/** Quién tiene alergia a algo que lleva el plato, y a qué. */
export const clashes = (people: People, allergenIds: string[]) =>
  people.flatMap((p) => {
    const hit = p.allergenIds.filter((a) => allergenIds.includes(a));
    return hit.length ? [{ name: p.firstName, hit }] : [];
  });

const menuClashes = (menu: PortalMenu, people: People) =>
  menu.courses.some((c) =>
    c.dishes.some((d) => clashes(people, d.allergenIds).length),
  );

function MenuDishes({
  menu,
  people,
  names,
  solo,
}: {
  menu: PortalMenu;
  people: RsvpView['guests'];
  names: Map<string, string>;
  solo: boolean;
}) {
  const courses = menu.courses.map((c) => (
    <div key={c.course} className="flex flex-col gap-1.5">
      <h3 className="m-0 text-sm font-bold text-[#6B635E]">
        {COURSE[c.course]}
      </h3>
      {c.dishes.map((d, i) => {
        const bad = clashes(people, d.allergenIds);
        return (
          <div key={i} className="text-base break-words">
            <span className="font-semibold">{d.name}</span>
            {d.description && (
              <span className="block text-[#3D3734]">{d.description}</span>
            )}
            {d.allergenIds.length > 0 && (
              <span className="block text-sm text-[#6B635E]">
                Lleva {list(d.allergenIds.flatMap((a) => names.get(a) ?? []))}
              </span>
            )}
            {bad.map((x) => (
              <span key={x.name} className="block font-bold text-[#9B2C2C]">
                Alergia de {x.name}: lleva{' '}
                {list(x.hit.flatMap((a) => names.get(a) ?? []))}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  ));
  return (
    <div className="flex flex-col gap-4 pb-4">
      {courses}
      {menuClashes(menu, people) && (
        <p className="m-0 rounded-xl bg-[#FBE9E7] px-3.5 py-3 text-base font-semibold text-[#7A1F1F]">
          {solo
            ? 'Antes de la boda, pregunta a los novios qué plato te pondrán en su lugar.'
            : 'Antes de la boda, preguntad a los novios qué plato os pondrán en su lugar.'}
        </p>
      )}
    </div>
  );
}

export const IBAN =
  /\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){3,7}(?:[ -]?[A-Z0-9]{1,3})?\b/;

/** Si hay un número de cuenta, se copia de un toque. */
function CopyAccount({ text }: { text: string }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const account = IBAN.exec(text)?.[0];
  if (!account || !navigator.clipboard) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() =>
          void navigator.clipboard
            .writeText(account.replace(/[ -]/g, ''))
            .then(() => setCopied(true))
            .catch(() => setCopied(false))
        }
        className={actionClass}
      >
        Copiar la cuenta
      </button>
      <span role="status" className="text-base font-semibold text-[#2F6B4F]">
        {copied === true && 'Copiada'}
        {copied === false && 'No se ha podido copiar'}
      </span>
    </div>
  );
}

export function Section({
  title,
  focusable = false,
  children,
}: {
  title: string;
  /** Recibe el foco al llegar a la pantalla. */
  focusable?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-[#E7E2DC] bg-white p-5 text-left">
      <h2
        {...(focusable ? { 'data-title': '', tabIndex: -1 } : {})}
        className="m-0 text-lg font-extrabold tracking-[-0.01em] outline-none"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

function Titled({ title, children }: { title: string; children: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="m-0 text-base font-bold">{title}</h3>
      <Prose>{children}</Prose>
    </div>
  );
}

/** Las direcciones web de un texto, en enlace. */
export const Linked = ({
  text,
  className,
}: {
  text: string;
  className?: string;
}) =>
  text
    .split(/((?:https?:\/\/|www\.)[^\s<>"']+[^\s<>"'.,;:)])/g)
    .map((part, i) =>
      i % 2 ? (
        <a
          key={i}
          href={part.startsWith('www.') ? `https://${part}` : part}
          target="_blank"
          rel="noreferrer nofollow"
          className={className}
        >
          {part.replace(/^(https?:\/\/)?(www\.)?/, '').replace(/\/$/, '')}
        </a>
      ) : (
        part
      ),
    );

/** Texto de los novios, con sus saltos de línea y las direcciones web en enlace. */
function Prose({ children }: { children: string }) {
  return (
    <p className="m-0 text-base leading-relaxed break-words whitespace-pre-line text-[#3D3734]">
      <Linked
        text={children}
        className="font-semibold text-[#8C3B55] underline"
      />
    </p>
  );
}

const actionClass =
  'inline-flex min-h-12 items-center rounded-[14px] border border-[#8C3B55] bg-white px-4 text-base font-bold text-[#8C3B55] no-underline';

function Action({ href, children }: { href: string; children: ReactNode }) {
  const web = href.startsWith('https://') && !href.endsWith('.ics');
  return (
    <a
      href={href}
      {...(web ? { target: '_blank', rel: 'noreferrer' } : {})}
      className={actionClass}
    >
      {children}
    </a>
  );
}
