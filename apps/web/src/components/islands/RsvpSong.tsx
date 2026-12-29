import { useEffect, useRef, useState, type FormEvent } from 'react';
import { askSong, RsvpError, type RsvpView } from '../../lib/rsvp';
import {
  MAX_SONGS,
  numberText,
  untilDay,
  type OwnSong,
  type RsvpMusic,
} from '../../lib/wedding-music';
import { Section } from './GuestPortal';

// Tras confirmar: una canción para la fiesta, sin necesidad de cuenta. Para ver las
// de los demás se pasa a la web de la boda, si está publicada.

const input =
  'min-h-[50px] w-full rounded-[14px] border border-[#A89D94] bg-white px-3.5 text-base font-semibold text-[#1F1B1A] focus:outline-none focus:ring-2 focus:ring-[#8C3B55]';
const main =
  'flex min-h-[52px] items-center justify-center rounded-[14px] bg-[#8C3B55] px-4 text-base font-bold text-white no-underline disabled:opacity-65';
const link =
  'min-h-11 border-0 bg-transparent p-0 text-base font-semibold text-[#8C3B55]';

const EMPTY = { title: '', artist: '', note: '' };

export default function RsvpSong({
  token,
  music,
  siteUrl,
  solo,
  onView,
}: {
  token: string;
  music: RsvpMusic;
  /** La página de las canciones en la web de la boda, si está publicada. */
  siteUrl: string | null;
  solo: boolean;
  onView: (v: RsvpView) => void;
}) {
  const { own, left, until } = music;
  /** La que se cambia por otra, o `new`; `null` si ya han pedido. */
  const [editing, setEditing] = useState<OwnSong | 'new' | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLInputElement>(null);
  const moved = useRef(false);
  const asking = editing !== null || own.length === 0;

  // Al cambiar de lo pedido al formulario, o al revés, el foco va detrás.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    (asking ? first.current : box.current)?.focus();
  }, [asking]);

  const open = (s: OwnSong | 'new') => {
    moved.current = true;
    setProblem('');
    setForm(
      s === 'new'
        ? EMPTY
        : { title: s.title, artist: s.artist ?? '', note: s.note ?? '' },
    );
    setEditing(s);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!form.title.trim()) {
      setProblem(`${solo ? 'Escribe' : 'Escribid'} el nombre de la canción.`);
      first.current?.focus();
      return;
    }
    setBusy(true);
    setProblem('');
    try {
      const v = await askSong(token, {
        title: form.title.trim(),
        artist: form.artist.trim() || null,
        note: form.note.trim() || null,
        replaces: editing && editing !== 'new' ? editing.id : null,
      });
      moved.current = true;
      setEditing(null);
      onView(v);
    } catch (err) {
      setProblem(
        err instanceof RsvpError
          ? err.message
          : 'No hay conexión y no se ha enviado. Prueba otra vez en un momento.',
      );
    } finally {
      setBusy(false);
    }
  }

  const field = (key: keyof typeof EMPTY, label: string, max: number) => (
    <label className="flex flex-col gap-1.5 text-base font-bold">
      {label}
      <input
        ref={key === 'title' ? first : undefined}
        type="text"
        autoComplete="off"
        maxLength={max}
        value={form[key]}
        onChange={(e) => {
          setForm({ ...form, [key]: e.target.value });
          setProblem('');
        }}
        className={input}
      />
    </label>
  );

  if (asking)
    return (
      <Section
        title={
          own.length
            ? editing === 'new'
              ? 'Otra canción'
              : 'Cambiar la canción'
            : `¿Qué canción ${solo ? 'te' : 'os'} saca a bailar?`
        }
      >
        <form onSubmit={submit} noValidate className="flex flex-col gap-3.5">
          {field('title', 'Canción', 120)}
          {field(
            'artist',
            `De quién es, si lo ${solo ? 'sabes' : 'sabéis'}`,
            120,
          )}
          <div className="flex flex-col gap-1.5">
            {field(
              'note',
              `Dedicatoria, si ${solo ? 'quieres' : 'queréis'}`,
              300,
            )}
            <span className="text-[15px] text-[#6B635E]">
              La leen los novios, quien organiza la boda y el DJ.
            </span>
          </div>
          <p
            role="alert"
            className="m-0 text-base font-bold text-[#9B2C2C] empty:hidden"
          >
            {problem}
          </p>
          <button type="submit" className={main} disabled={busy}>
            {busy ? 'Pidiéndola…' : 'Pedir la canción'}
          </button>
          {own.length > 0 && (
            <button
              type="button"
              className={link}
              onClick={() => {
                moved.current = true;
                setEditing(null);
              }}
            >
              Dejarlo
            </button>
          )}
        </form>
      </Section>
    );

  const can = solo ? 'Puedes' : 'Podéis';
  return (
    <div ref={box} tabIndex={-1} role="group" className="outline-none">
      <Section
        title={
          own.length === 1
            ? `Pedida: «${own[0].title}»`
            : `${solo ? 'Tus' : 'Vuestras'} canciones para la fiesta`
        }
      >
        {own.length > 1 && (
          <ul className="m-0 list-none p-0">
            {own.map((s) => (
              <li
                key={s.id}
                className="flex items-center justify-between gap-3 border-b border-[#F1EEEA] py-1 last:border-b-0"
              >
                <span className="min-w-0 font-semibold break-words">
                  {s.title}
                </span>
                <button
                  type="button"
                  className={`${link} flex-none`}
                  aria-label={`Cambiar ${s.title}`}
                  onClick={() => open(s)}
                >
                  Cambiar
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 text-base leading-relaxed text-[#3D3734]">
          {left > 0
            ? `${can} pedir ${numberText(left)} más${until ? `, hasta el ${untilDay(until)}` : ''}.`
            : `Son las ${numberText(MAX_SONGS)} que ${solo ? 'puedes' : 'podéis'} pedir.`}
          {siteUrl && ' Las de los demás están en la web de la boda.'}
        </p>
        {siteUrl && (
          <a href={siteUrl} className={main}>
            Ver las canciones
          </a>
        )}
        <div className="flex flex-wrap justify-center gap-x-8">
          {left > 0 && (
            <button type="button" className={link} onClick={() => open('new')}>
              Pedir otra
            </button>
          )}
          {own.length === 1 && (
            <button type="button" className={link} onClick={() => open(own[0])}>
              Cambiarla
            </button>
          )}
        </div>
      </Section>
    </div>
  );
}
