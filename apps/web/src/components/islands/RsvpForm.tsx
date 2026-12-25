import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  fetchRsvp,
  RsvpError,
  submitRsvp,
  type AgeGroup,
  type Diet,
  type RsvpView,
} from '../../lib/rsvp';

// Confirmación de asistencia de un grupo (familia) con el enlace que reciben
// por WhatsApp o email: `/rsvp?t=<token>`. Pantallas como en el prototipo:
// portada con la boda, formulario persona a persona y agradecimiento.

type Phase = 'loading' | 'error' | 'intro' | 'form' | 'done';

/** Lo que cocina necesita saber de cada persona. */
interface Needs {
  dietaryNotes: string;
  diet: Diet | null;
  isPregnant: boolean;
  severeAllergy: boolean;
  allergenIds: string[];
}

const DIETS: { value: Diet | null; label: string }[] = [
  { value: null, label: 'Como de todo' },
  { value: 'VEGETARIAN', label: 'Vegetariana' },
  { value: 'VEGAN', label: 'Vegana' },
  { value: 'PESCATARIAN', label: 'Pescetariana' },
];

const needsOf = (g: RsvpView['guests'][number]): Needs => ({
  dietaryNotes: g.dietaryNotes ?? '',
  diet: g.diet,
  isPregnant: g.isPregnant,
  severeAllergy: g.severeAllergy,
  allergenIds: g.allergenIds,
});

const sendNeeds = (n: Needs) => ({
  dietaryNotes: n.dietaryNotes.trim() || null,
  diet: n.diet,
  isPregnant: n.isPregnant,
  severeAllergy: n.severeAllergy,
  allergenIds: n.allergenIds,
});

interface Answer extends Needs {
  attending: boolean | null;
  needsBus: boolean;
}

interface PlusOne extends Needs {
  key: number;
  id?: string;
  firstName: string;
  lastName: string;
  ageGroup: AgeGroup;
}

const longDate = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const shortDate = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

function parseDay(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00Z`);
}

function daysUntil(value: string): number {
  const today = new Date();
  const utcToday = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  return Math.round((parseDay(value).getTime() - utcToday) / 86_400_000);
}

const list = (names: string[]) =>
  new Intl.ListFormat('es', { type: 'conjunction' }).format(names);

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function readToken(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('t') ?? '';
}

const field =
  'min-h-12 w-full rounded-xl border border-[#E7E2DC] bg-white px-3.5 text-base font-medium text-[#1F1B1A] placeholder:text-[#9A918B] focus:outline-none focus:ring-2 focus:ring-[#8C3B55]/40';

export default function RsvpForm() {
  const [token] = useState(readToken);
  const [phase, setPhase] = useState<Phase>('loading');
  const [view, setView] = useState<RsvpView | null>(null);
  const [loadError, setLoadError] = useState('');
  const [canRetry, setCanRetry] = useState(false);
  /** Ha intentado enviar: a partir de aquí se señala lo que falta. */
  const [tried, setTried] = useState(false);
  /** Lo cargado, para saber si hay cambios sin enviar. */
  const [initial, setInitial] = useState('');
  const leaving = useRef<HTMLDialogElement>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [plusOnes, setPlusOnes] = useState<PlusOne[]>([]);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  function load(v: RsvpView) {
    setView(v);
    const a: Record<string, Answer> = {};
    for (const g of v.guests.filter((g) => !g.isPlusOne)) {
      a[g.id] = {
        attending:
          g.rsvpStatus === 'PENDING' ? null : g.rsvpStatus === 'ATTENDING',
        ...needsOf(g),
        needsBus: g.needsBus,
      };
    }
    const p = v.guests
      .filter((g) => g.isPlusOne)
      .map((g, i) => ({
        key: i,
        id: g.id,
        firstName: g.firstName,
        lastName: g.lastName ?? '',
        ageGroup: g.ageGroup,
        ...needsOf(g),
      }));
    const n = v.group.responseNote ?? '';
    setAnswers(a);
    setPlusOnes(p);
    setNote(n);
    setInitial(JSON.stringify([a, p, n]));
    setTried(false);
    setError('');
  }

  const start = useCallback(() => {
    if (!token) {
      setLoadError('Falta el código de la invitación en el enlace.');
      setPhase('error');
      return;
    }
    setPhase('loading');
    fetchRsvp(token)
      .then((v) => {
        load(v);
        setPhase(v.group.respondedAt ? 'done' : 'intro');
      })
      .catch((err: unknown) => {
        const wrongLink = err instanceof RsvpError && err.status === 404;
        setCanRetry(!wrongLink);
        setLoadError(
          wrongLink
            ? 'Este enlace de invitación no es válido. Pide a los novios que te lo vuelvan a enviar.'
            : 'No hemos podido cargar la invitación. Revisa tu conexión e inténtalo de nuevo.',
        );
        setPhase('error');
      });
  }, [token]);

  useEffect(start, [start]);

  if (phase === 'loading') {
    return (
      <Screen>
        <div className="flex min-h-svh items-center justify-center text-[#6B635E]">
          Cargando…
        </div>
      </Screen>
    );
  }
  if (phase === 'error' || !view) {
    return (
      <Screen>
        <div className="flex min-h-svh flex-col items-center justify-center gap-3 px-7 text-center">
          <h1 className="m-0 text-[1.75rem] font-extrabold tracking-[-0.025em]">
            Algo no ha ido bien
          </h1>
          <p className="m-0 max-w-sm text-base leading-relaxed text-[#3D3734]">
            {loadError}
          </p>
          {canRetry && (
            <button
              type="button"
              onClick={start}
              className="mt-2 min-h-[52px] rounded-[14px] bg-[#8C3B55] px-6 text-base font-bold text-white"
            >
              Reintentar
            </button>
          )}
        </div>
      </Screen>
    );
  }

  const w = view.wedding;
  const invited = view.guests.filter((g) => !g.isPlusOne);
  const days = w.date ? daysUntil(w.date) : null;
  const anyAttending = invited.some((g) => answers[g.id]?.attending);
  const setAnswer = (id: string, patch: Partial<Answer>) =>
    setAnswers((a) => ({ ...a, [id]: { ...a[id], ...patch } }));

  const unanswered = invited.filter((g) => answers[g.id]?.attending == null);
  const unnamed = anyAttending
    ? plusOnes.filter((p) => !p.firstName.trim())
    : [];
  // Se recalcula al responder: el aviso desaparece solo cuando ya no falta nada.
  const missing = !tried
    ? ''
    : unanswered.length
      ? invited.length === 1
        ? 'Dinos si vienes o no.'
        : `Falta la respuesta de ${list(unanswered.map((g) => g.firstName))}.`
      : unnamed.length
        ? 'Escribe el nombre de cada acompañante.'
        : '';
  const dirty = JSON.stringify([answers, plusOnes, note]) !== initial;

  function leave() {
    leaving.current?.close();
    load(view!);
    setPhase(view!.group.respondedAt ? 'done' : 'intro');
    window.scrollTo({ top: 0 });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    const first = unanswered[0]
      ? `[data-guest="${unanswered[0].id}"] button`
      : unnamed[0]
        ? `[data-plus="${unnamed[0].key}"] input`
        : null;
    if (first) {
      const el = document.querySelector<HTMLElement>(first);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: 'center' });
      return;
    }
    setError('');
    setSending(true);
    try {
      const v = await submitRsvp(token, {
        guests: invited.map((g) => {
          const a = answers[g.id];
          return {
            id: g.id,
            attending: a.attending === true,
            ...sendNeeds(a),
            needsBus: a.needsBus,
          };
        }),
        plusOnes: anyAttending
          ? plusOnes.map((p) => ({
              id: p.id,
              firstName: p.firstName.trim(),
              lastName: p.lastName.trim() || null,
              ageGroup: p.ageGroup,
              ...sendNeeds(p),
            }))
          : [],
        note: note.trim() || null,
      });
      load(v);
      setPhase('done');
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(
        err instanceof RsvpError
          ? err.message
          : 'No se ha podido enviar. Inténtalo de nuevo.',
      );
    } finally {
      setSending(false);
    }
  }

  // La portada: arriba en el móvil; en ordenador, media pantalla fija al lado.
  const cover = (intro: boolean) => {
    const Names = intro ? 'h1' : 'p';
    return (
    <header
      className={`relative flex-col gap-3.5 overflow-hidden bg-[#8C3B55] px-7 pt-14 pb-10 text-white lg:sticky lg:top-0 lg:flex lg:h-svh lg:justify-center lg:gap-5 lg:px-16 ${intro ? 'flex' : 'hidden'}`}
    >
      <svg
        width="220"
        height="220"
        viewBox="0 0 24 24"
        fill="none"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="0.6"
        aria-hidden="true"
        className="absolute -top-8 -right-12 lg:-top-10 lg:-right-16 lg:size-[420px]"
      >
        <circle cx="9" cy="13" r="5.5" />
        <circle cx="15" cy="13" r="5.5" />
      </svg>
      <div className="text-sm font-semibold tracking-[0.04em] opacity-85 lg:text-lg">
        Hola, {view.group.name}
      </div>
      <Names className="m-0 text-[2.75rem] leading-[1.02] font-extrabold tracking-[-0.035em] text-balance lg:text-[4rem]">
        {w.coupleNames.replace(' y ', ' & ')}
      </Names>
      <p className="m-0 text-base leading-normal opacity-90 lg:text-xl">
        {w.date
          ? capitalize(longDate.format(parseDay(w.date)))
          : 'Fecha por confirmar'}
        {w.venueName && (
          <>
            <br />
            {w.venueName}
            {w.venueCity ? `, ${w.venueCity}` : ''}
          </>
        )}
      </p>
      {days !== null && days >= 0 && (
        <div className="mt-2 w-fit rounded-xl bg-white/15 px-3.5 py-2.5 text-center">
          <div className="text-[1.75rem] font-extrabold">
            {days === 0 ? '¡Hoy!' : days}
          </div>
          {days > 0 && (
            <div className="text-xs opacity-85">
              {days === 1 ? 'día' : 'días'}
            </div>
          )}
        </div>
      )}
    </header>
    );
  };

  if (phase === 'intro') {
    return (
      <Screen wide>
        <div className="flex min-h-svh flex-col lg:contents">
          {cover(true)}
          <div className="flex flex-1 flex-col gap-4 px-6 pt-6 pb-8 lg:mx-auto lg:min-h-svh lg:w-full lg:max-w-[480px] lg:justify-center lg:gap-6 lg:py-12">
            <p className="m-0 text-base leading-relaxed text-[#3D3734] lg:text-xl">
              Nos haría muchísima ilusión que nos acompañarais.
              {w.rsvpDeadline && (
                <>
                  {' '}
                  Confirmadnos antes del{' '}
                  <strong className="font-bold text-[#1F1B1A]">
                    {shortDate.format(parseDay(w.rsvpDeadline))}
                  </strong>{' '}
                  para que podamos prepararlo todo.
                </>
              )}
            </p>
            {!view.isOpen && <Closed />}
            <button
              type="button"
              disabled={!view.isOpen}
              onClick={() => setPhase('form')}
              className="mt-auto min-h-[52px] lg:mt-0 rounded-[14px] bg-[#8C3B55] text-base font-bold text-white disabled:opacity-50"
            >
              Confirmar asistencia
            </button>
          </div>
        </div>
      </Screen>
    );
  }

  if (phase === 'done') {
    const going = view.guests.filter((g) => g.rsvpStatus === 'ATTENDING');
    const details = (g: RsvpView['guests'][number]) =>
      [
        g.allergenIds.length > 0 &&
          `Alergias: ${list(
            view.allergens
              .filter((a) => g.allergenIds.includes(a.id))
              .map((a) => a.name.toLowerCase()),
          )}`,
        g.severeAllergy && 'La alergia es grave',
        g.diet && `Dieta ${DIETS.find((d) => d.value === g.diet)!.label.toLowerCase()}`,
        g.isPregnant && 'Embarazo',
        g.dietaryNotes && `Indicaciones: ${g.dietaryNotes}`,
        g.needsBus && 'Usará el autobús',
      ].filter(Boolean) as string[];
    return (
      <Screen wide>
        {cover(false)}
        <div className="flex min-h-svh flex-col items-center justify-center gap-4 px-7 py-10 text-center">
          <div className="flex size-20 items-center justify-center rounded-full bg-[#E4F0E9]">
            <svg
              width="36"
              height="36"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#2F6B4F"
              strokeWidth="2.2"
              aria-hidden="true"
            >
              <path d="M5 12l5 5L20 7" />
            </svg>
          </div>
          <h1 className="m-0 text-[1.75rem] font-extrabold tracking-[-0.025em]">
            {going.length ? '¡Gracias!' : 'Gracias por avisarnos'}
          </h1>
          <p className="m-0 max-w-[320px] text-base leading-relaxed text-[#3D3734]">
            {going.length
              ? `Tenemos ${going.length === 1 ? 'tu sitio reservado' : `${going.length} sitios reservados`}. Os escribiremos unos días antes con todos los detalles.`
              : 'Os echaremos de menos. Si cambian vuestros planes, podéis volver a este enlace y cambiar la respuesta.'}
          </p>
          {going.length > 0 && (w.date || w.venueName) && (
            <p className="m-0 max-w-[320px] text-base font-semibold">
              {[
                w.date && capitalize(longDate.format(parseDay(w.date))),
                [w.venueName, w.venueCity].filter(Boolean).join(', '),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
          <section className="w-full max-w-[360px] text-left">
            <h2 className="m-0 mb-2 text-base font-bold">
              Lo que habéis respondido
            </h2>
            <ul className="m-0 list-none rounded-2xl border border-[#E7E2DC] bg-white px-4 py-1">
              {view.guests.map((g) => (
                <li
                  key={g.id}
                  className="border-b border-[#F1EEEA] py-3 text-base last:border-b-0"
                >
                  <div className="flex justify-between gap-3">
                    <span className="min-w-0 font-semibold break-words">
                      {g.firstName} {g.lastName ?? ''}
                    </span>
                    <span
                      className={`flex-none font-semibold ${g.rsvpStatus === 'ATTENDING' ? 'text-[#2F6B4F]' : 'text-[#6B635E]'}`}
                    >
                      {g.rsvpStatus === 'ATTENDING'
                        ? 'Viene'
                        : g.rsvpStatus === 'DECLINED'
                          ? 'No viene'
                          : 'Sin respuesta'}
                    </span>
                  </div>
                  {g.rsvpStatus === 'ATTENDING' &&
                    details(g).map((d) => (
                      <div
                        key={d}
                        className="text-base break-words text-[#3D3734]"
                      >
                        {d}
                      </div>
                    ))}
                </li>
              ))}
            </ul>
            {view.group.responseNote && (
              <p className="m-0 mt-3 text-base leading-relaxed break-words whitespace-pre-line text-[#3D3734]">
                <span className="font-semibold">Vuestro mensaje:</span>{' '}
                {view.group.responseNote}
              </p>
            )}
          </section>
          {view.isOpen ? (
            <button
              type="button"
              onClick={() => setPhase('form')}
              className="min-h-12 px-4 text-base font-semibold text-[#8C3B55]"
            >
              Cambiar la respuesta
            </button>
          ) : (
            <Closed />
          )}
        </div>
      </Screen>
    );
  }

  // phase === 'form'
  return (
    <Screen wide>
      {cover(false)}
      <form
        onSubmit={submit}
        onKeyDown={(e) => {
          // «Intro» en un campo no envía la confirmación entera a medias.
          if (e.key === 'Enter' && e.target instanceof HTMLInputElement)
            e.preventDefault();
        }}
        className="flex flex-col gap-6 px-6 pt-6 pb-10 lg:mx-auto lg:min-h-svh lg:w-full lg:max-w-[560px] lg:justify-center lg:py-12"
        noValidate
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => (dirty ? leaving.current?.showModal() : leave())}
            aria-label="Volver"
            className="flex size-11 items-center justify-center rounded-full border border-[#E7E2DC] bg-white"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#1F1B1A"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
          <div>
            <div className="text-xs text-[#6B635E]">
              Boda de {w.coupleNames}
            </div>
            <h1 className="m-0 text-[1.75rem] font-extrabold tracking-[-0.02em]">
              Vuestra confirmación
            </h1>
          </div>
        </div>

        {invited.map((g) => {
          const a = answers[g.id];
          return (
            <fieldset
              key={g.id}
              data-guest={g.id}
              className={`m-0 flex flex-col gap-3 rounded-2xl border bg-white p-4 ${tried && a.attending == null ? 'border-2 border-[#8C3B55]' : 'border-[#E7E2DC]'}`}
            >
              <legend className="sr-only">
                {g.firstName} {g.lastName ?? ''}
              </legend>
              <div className="flex items-center justify-between gap-2">
                <span className="text-lg font-bold">
                  {g.firstName} {g.lastName ?? ''}
                </span>
                {g.ageGroup !== 'ADULT' && (
                  <span className="rounded-full bg-[#F4E7EB] px-2.5 py-1 text-xs font-semibold text-[#8C3B55]">
                    {g.ageGroup === 'CHILD' ? 'Niño/a' : 'Bebé'}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Choice
                  on={a.attending === true}
                  onClick={() => setAnswer(g.id, { attending: true })}
                >
                  ¡Allí estaré!
                </Choice>
                <Choice
                  on={a.attending === false}
                  onClick={() => setAnswer(g.id, { attending: false })}
                >
                  No podré ir
                </Choice>
              </div>
              {tried && a.attending == null && (
                <p className="m-0 text-sm font-semibold text-[#8C3B55]">
                  Falta esta respuesta
                </p>
              )}
              {a.attending && (
                <>
                  <NeedsFields
                    allergens={view.allergens}
                    value={a}
                    adult={g.ageGroup === 'ADULT'}
                    onChange={(patch) => setAnswer(g.id, patch)}
                  />
                  <Check
                    checked={a.needsBus}
                    onChange={(needsBus) => setAnswer(g.id, { needsBus })}
                  >
                    Usaré el autobús
                  </Check>
                </>
              )}
            </fieldset>
          );
        })}

        {view.group.allowedPlusOnes > 0 && anyAttending && (
          <section className="flex flex-col gap-3">
            <h2 className="m-0 text-base font-bold">Acompañantes</h2>
            {plusOnes.map((p, i) => (
              <div
                key={p.key}
                data-plus={p.key}
                className="flex flex-col gap-3 rounded-2xl border border-[#E7E2DC] bg-white p-4"
              >
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="flex flex-col gap-1.5 text-sm font-semibold">
                    Nombre
                    <input
                      type="text"
                      className={field}
                      value={p.firstName}
                      maxLength={100}
                      onChange={(e) =>
                        setPlusOnes((all) =>
                          all.map((x, j) =>
                            j === i ? { ...x, firstName: e.target.value } : x,
                          ),
                        )
                      }
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-sm font-semibold">
                    Apellidos
                    <input
                      type="text"
                      className={field}
                      value={p.lastName}
                      maxLength={120}
                      onChange={(e) =>
                        setPlusOnes((all) =>
                          all.map((x, j) =>
                            j === i ? { ...x, lastName: e.target.value } : x,
                          ),
                        )
                      }
                    />
                  </label>
                </div>
                <NeedsFields
                  allergens={view.allergens}
                  value={p}
                  adult={p.ageGroup === 'ADULT'}
                  onChange={(patch) =>
                    setPlusOnes((all) =>
                      all.map((x, j) => (j === i ? { ...x, ...patch } : x)),
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() =>
                    setPlusOnes((all) => all.filter((_, j) => j !== i))
                  }
                  className="min-h-11 self-start text-sm font-semibold text-[#8C3B55]"
                >
                  Quitar acompañante
                </button>
              </div>
            ))}
            {plusOnes.length < view.group.allowedPlusOnes && (
              <button
                type="button"
                onClick={() =>
                  setPlusOnes((all) => [
                    ...all,
                    {
                      key: Date.now(),
                      firstName: '',
                      lastName: '',
                      ageGroup: 'ADULT',
                      dietaryNotes: '',
                      diet: null,
                      isPregnant: false,
                      severeAllergy: false,
                      allergenIds: [],
                    },
                  ])
                }
                className="min-h-12 rounded-xl border border-dashed border-[#C9BFB7] bg-white text-base font-semibold text-[#3D3734]"
              >
                Añadir acompañante
              </button>
            )}
          </section>
        )}

        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Un mensaje para los novios
          <textarea
            rows={3}
            className="w-full resize-y rounded-xl border border-[#E7E2DC] bg-white px-3.5 py-3 text-base font-medium text-[#1F1B1A] placeholder:text-[#9A918B] focus:outline-none focus:ring-2 focus:ring-[#8C3B55]/40"
            placeholder="Opcional"
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        <div role="alert" className="text-base font-semibold text-[#8C3B55] empty:hidden">
          {missing || error}
        </div>
        <button
          type="submit"
          disabled={sending}
          className="min-h-[52px] rounded-[14px] bg-[#8C3B55] text-base font-bold text-white disabled:opacity-60"
        >
          {sending ? 'Enviando…' : 'Enviar confirmación'}
        </button>
      </form>
      <dialog
        ref={leaving}
        aria-labelledby="salir-titulo"
        className="m-auto w-[min(100%-2.5rem,360px)] rounded-2xl border-0 bg-white p-5 text-[#1F1B1A] backdrop:bg-black/50"
      >
        <h2 id="salir-titulo" className="m-0 text-xl font-extrabold">
          Aún no lo habéis enviado
        </h2>
        <p className="m-0 mt-2 text-base leading-relaxed text-[#3D3734]">
          {view.group.respondedAt
            ? 'Si salís ahora, vale lo que respondisteis la última vez.'
            : 'Si salís ahora, los novios no recibirán vuestra respuesta.'}
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            autoFocus
            onClick={() => leaving.current?.close()}
            className="min-h-[52px] rounded-[14px] bg-[#8C3B55] text-base font-bold text-white"
          >
            Seguir respondiendo
          </button>
          <button
            type="button"
            onClick={leave}
            className="min-h-12 rounded-[14px] text-base font-semibold text-[#8C3B55]"
          >
            Salir sin enviar
          </button>
        </div>
      </dialog>
    </Screen>
  );
}

/** `wide`: en ordenador, dos mitades (portada y respuestas). */
function Screen({
  wide = false,
  children,
}: {
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <main
      className={`mx-auto min-h-svh w-full max-w-[480px] bg-[#F7F5F2] text-[#1F1B1A] ${wide ? 'lg:grid lg:max-w-none lg:grid-cols-2' : ''}`}
    >
      {children}
    </main>
  );
}

function Choice({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-[52px] rounded-xl border text-base font-bold ${
        on
          ? 'border-[#8C3B55] bg-[#8C3B55] text-white'
          : 'border-[#E7E2DC] bg-white text-[#1F1B1A]'
      }`}
    >
      {children}
    </button>
  );
}

function NeedsFields({
  allergens,
  value,
  adult,
  onChange,
}: {
  allergens: RsvpView['allergens'];
  value: Needs;
  adult: boolean;
  onChange: (patch: Partial<Needs>) => void;
}) {
  // Solo se pregunta si hay algo que pueda serlo.
  const maySevere =
    value.severeAllergy ||
    value.allergenIds.length > 0 ||
    !!value.dietaryNotes.trim();
  return (
    <>
      <Allergens
        all={allergens}
        value={value.allergenIds}
        onChange={(allergenIds) => onChange({ allergenIds })}
      />
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Dieta
        <select
          className={field}
          value={value.diet ?? ''}
          onChange={(e) =>
            onChange({ diet: (e.target.value || null) as Diet | null })
          }
        >
          {DIETS.map((d) => (
            <option key={d.label} value={d.value ?? ''}>
              {d.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Otras intolerancias o indicaciones
        <input
          type="text"
          className={field}
          placeholder="Por ejemplo: alergia al kiwi"
          value={value.dietaryNotes}
          maxLength={500}
          onChange={(e) => onChange({ dietaryNotes: e.target.value })}
        />
      </label>
      {maySevere && (
        <Check
          checked={value.severeAllergy}
          onChange={(severeAllergy) => onChange({ severeAllergy })}
        >
          La alergia es grave
        </Check>
      )}
      {(adult || value.isPregnant) && (
        <Check
          checked={value.isPregnant}
          onChange={(isPregnant) => onChange({ isPregnant })}
        >
          Embarazo (para adaptar el menú)
        </Check>
      )}
    </>
  );
}

function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-sm font-semibold">
      {children}
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="m-0 size-[22px] flex-none accent-[#8C3B55]"
      />
    </label>
  );
}

function Allergens({
  all,
  value,
  onChange,
}: {
  all: RsvpView['allergens'];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  if (!all.length) return null;
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="mb-2 text-sm font-semibold">Alergias</legend>
      <div className="flex flex-wrap gap-2">
        {all.map((al) => {
          const on = value.includes(al.id);
          return (
            <button
              key={al.id}
              type="button"
              aria-pressed={on}
              onClick={() =>
                onChange(
                  on ? value.filter((v) => v !== al.id) : [...value, al.id],
                )
              }
              className={`min-h-10 rounded-full border px-3.5 text-sm font-semibold ${
                on
                  ? 'border-[#1F1B1A] bg-[#1F1B1A] text-white'
                  : 'border-[#E7E2DC] bg-white text-[#3D3734]'
              }`}
            >
              {al.name}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function Closed() {
  return (
    <p className="m-0 rounded-xl bg-[#F4E7EB] px-3.5 py-3 text-sm font-medium text-[#8C3B55]">
      El plazo para confirmar ya ha terminado. Si necesitáis cambiar algo,
      escribid a los novios.
    </p>
  );
}
