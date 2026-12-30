import { useState } from 'react';
import type { PortalMenu } from '../../lib/rsvp';
import type {
  MySite,
  MySiteGuest,
  SiteApi,
  SitePage,
} from '../../lib/wedding-site';
import { clashes, COURSE, list } from './GuestPortal';

// Lo que solo ve cada grupo al entrar con su cuenta: su menú, su mesa y su
// respuesta.

const dayName = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

export const fullName = (g: Pick<MySiteGuest, 'firstName' | 'lastName'>) =>
  [g.firstName, g.lastName].filter(Boolean).join(' ');

export default function WeddingSiteMine({
  mine,
  isOver,
  api,
  onChange,
  onOpen,
}: {
  mine: MySite;
  isOver: boolean;
  api: SiteApi;
  onChange: (m: MySite) => void;
  onOpen: (page: SitePage) => void;
}) {
  const [saving, setSaving] = useState<{ guest: string; menu: string }>();
  const [status, setStatus] = useState<{ ok: boolean; text: string }>();
  const solo = mine.guests.length === 1;
  const going = mine.guests.filter((g) => g.rsvpStatus === 'ATTENDING');
  const pending = mine.guests.filter((g) => g.rsvpStatus === 'PENDING');
  const { picking } = mine;
  const canPick = picking.open && !mine.isPreview;
  const until = picking.until && dayName.format(new Date(picking.until));

  async function pick(guest: string, menu: string) {
    if (!canPick || saving) return;
    setSaving({ guest, menu });
    setStatus(undefined);
    try {
      onChange(await api.chooseMenu(guest, menu));
      setStatus({
        ok: true,
        text: `Guardado.${until ? ` ${solo ? 'Puedes' : 'Podéis'} cambiarlo hasta el ${until}.` : ''}`,
      });
    } catch (e) {
      setStatus({
        ok: false,
        text: e instanceof Error ? e.message : 'No se ha podido guardar.',
      });
    }
    setSaving(undefined);
  }

  const names = list(
    (going.length ? going : mine.guests).map((g) => g.firstName),
  );
  const title = isOver
    ? `${names}, gracias por ${solo ? 'venir' : 'estar'}`
    : going.length
      ? `${names}: ${going.length === 1 ? 'te esperamos' : 'os esperamos'}`
      : pending.length
        ? `${names}: ¿${solo ? 'vienes' : 'venís'}?`
        : `${names}: ${solo ? 'te' : 'os'} echaremos de menos`;

  const tables = mine.showTables
    ? [...new Set(going.flatMap((g) => g.table ?? []))]
    : [];
  const bus = going.filter((g) => g.needsBus);
  // Los bebés pueden no llevar menú.
  const eaters = mine.showMenu
    ? going.filter((g) => g.ageGroup !== 'BABY' || g.menuId)
    : [];
  const choosing = eaters.some((g) => g.optionIds.length > 1);

  return (
    <section id="tuya" className="wb-mine">
      <div className="wb-mine__in">
        <div className="wb-mine__head">
          <div>
            <h2 className="wb-title" tabIndex={-1}>
              {title}
            </h2>
            <p>
              {mine.isPreview
                ? 'Un ejemplo de lo que ve cada invitado al entrar con su cuenta.'
                : `Esto solo lo ${solo ? 'ves tú' : 'veis vosotros'}.`}
            </p>
          </div>
          {mine.rsvpUrl && mine.rsvpOpen && (
            <a
              className={pending.length ? 'wb-button' : 'wb-mine__link'}
              href={mine.rsvpUrl}
            >
              {pending.length ? 'Confirmar asistencia' : 'Cambiar la respuesta'}
            </a>
          )}
        </div>

        {(tables.length > 0 || bus.length > 0) && !isOver && (
          <ul className="wb-mine__facts">
            {tables.map((t) => {
              const at = going.filter((g) => g.table === t);
              return (
                <li key={t}>
                  <strong>{t}</strong>
                  {at.length < going.length && (
                    <>, {list(at.map((g) => g.firstName))}</>
                  )}
                </li>
              );
            })}
            {bus.length > 0 && (
              <li>
                <strong>Autobús</strong>, {bus.length}{' '}
                {bus.length === 1 ? 'plaza' : 'plazas'}
              </li>
            )}
          </ul>
        )}

        {eaters.length > 0 && !isOver && (
          <>
            {choosing && canPick && (
              <p>
                {going.length === 1 ? 'Elige tu menú' : 'Elegid menú'}
                {until && ` antes de que acabe el ${until}`}.
              </p>
            )}
            <div className="wb-mine__people">
              {eaters.map((g) => (
                <GuestMenu
                  key={g.id}
                  guest={g}
                  mine={mine}
                  canPick={canPick}
                  saving={saving?.guest === g.id ? saving.menu : undefined}
                  pick={(menu) => void pick(g.id, menu)}
                  solo={solo}
                />
              ))}
            </div>
            <p
              role="status"
              className={status?.ok === false ? 'wb-mine__bad' : undefined}
            >
              {status?.text ??
                (picking.enabled && !picking.open
                  ? `La cocina ya tiene los menús. Si ${solo ? 'necesitas' : 'necesitáis'} cambiar algo, ${solo ? 'habla' : 'hablad'} con los novios.`
                  : '')}
            </p>
          </>
        )}

        {(mine.hasGiftList || mine.hasMusic) && (
          <div className="wb-mine__pages">
            {mine.hasMusic && (
              <button
                type="button"
                className="wb-button wb-mine__gifts"
                onClick={() => onOpen('canciones')}
              >
                Canciones para la fiesta
              </button>
            )}
            {mine.hasGiftList && (
              <button
                type="button"
                className="wb-button wb-mine__gifts"
                onClick={() => onOpen('regalos')}
              >
                Ver los regalos
              </button>
            )}
          </div>
        )}

        {mine.albumUrl && !mine.isPreview && (
          <a className="wb-mine__link" href={mine.albumUrl}>
            {isOver
              ? `Ver el álbum y subir ${solo ? 'tus' : 'vuestras'} fotos`
              : 'Álbum de fotos de los invitados'}
          </a>
        )}
      </div>
    </section>
  );
}

function GuestMenu({
  guest: g,
  mine,
  canPick,
  saving,
  pick,
  solo,
}: {
  guest: MySiteGuest;
  mine: MySite;
  canPick: boolean;
  /** El menú que se está guardando. */
  saving: string | undefined;
  pick: (menuId: string) => void;
  solo: boolean;
}) {
  const options = mine.menus.filter((m) => g.optionIds.includes(m.id));
  const current = saving ?? g.menuId;
  const menu = mine.menus.find((m) => m.id === current);
  const allergies = mine.allergens.filter((a) => g.allergenIds.includes(a.id));
  return (
    <article className="wb-guest">
      <div>
        <h3>{fullName(g)}</h3>
        {allergies.length > 0 && (
          <p className="wb-guest__allergy">
            Alergia: {list(allergies.map((a) => a.name.toLowerCase()))}
          </p>
        )}
      </div>
      {canPick && options.length > 1 ? (
        <fieldset className="wb-guest__menus">
          <legend className="sr-only">Menú de {g.firstName}</legend>
          {options.map((m) => (
            <label key={m.id}>
              <input
                type="radio"
                name={`menu-${g.id}`}
                checked={current === m.id}
                onChange={() => pick(m.id)}
              />
              <span>{m.name}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="wb-guest__menu">{menu?.name ?? 'Menú por confirmar'}</p>
      )}
      {menu && <Dishes menu={menu} guest={g} mine={mine} solo={solo} />}
    </article>
  );
}

function Dishes({
  menu,
  guest,
  mine,
  solo,
}: {
  menu: PortalMenu;
  guest: MySiteGuest;
  mine: MySite;
  solo: boolean;
}) {
  const names = new Map(
    mine.allergens.map((a) => [a.id, a.name.toLowerCase()]),
  );
  const dishes = menu.courses.flatMap((c) =>
    c.dishes.map((d) => ({ ...d, course: c.course })),
  );
  if (!dishes.length) return <p className="wb-soft">Platos por confirmar</p>;
  let bad = false;
  const rows = dishes.map((d, i) => {
    const hit = clashes([guest], d.allergenIds).flatMap((x) => x.hit);
    bad ||= hit.length > 0;
    return (
      <li key={i}>
        <span className="sr-only">{COURSE[d.course]}: </span>
        {d.name}
        {hit.length > 0 && (
          <strong>
            {' '}
            · lleva {list(hit.flatMap((a) => names.get(a) ?? []))}
          </strong>
        )}
      </li>
    );
  });
  return (
    <>
      <ul className="wb-guest__dishes">{rows}</ul>
      {bad && (
        <p className="wb-guest__warn">
          {solo
            ? 'Pregunta a los novios qué plato te pondrán en su lugar.'
            : `Preguntad a los novios qué plato le pondrán a ${guest.firstName} en su lugar.`}
        </p>
      )}
    </>
  );
}
