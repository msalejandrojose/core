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
  type RsvpView,
} from '../../lib/rsvp';

// Confirmación de asistencia de un grupo (familia) con el enlace que reciben
// por WhatsApp o email: `/rsvp?t=<token>`. Pantallas como en el prototipo:
// portada con la boda, formulario persona a persona y agradecimiento.

type Phase = 'loading' | 'error' | 'intro' | 'form' | 'done';

interface Answer {
  attending: boolean | null;
  dietaryNotes: string;
  needsBus: boolean;
  allergenIds: string[];
}

interface PlusOne {
  key: number;
  id?: string;
  firstName: string;
  lastName: string;
  ageGroup: AgeGroup;
  dietaryNotes: string;
  allergenIds: string[];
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

/** Saludo con nombres de pila: el nombre del grupo es interno de los novios. */
function greeting(names: string[]): string {
  if (names.length <= 4) return list(names);
  return list([...names.slice(0, 3), `${names.length - 3} más`]);
}

/** Los alérgenos llevan su nombre legal; aquí, como los llama la gente. */
const ALLERGEN_LABEL: Record<string, string> = {
  gluten: 'Gluten (celíacos)',
  'frutos-cascara': 'Frutos secos (nueces, almendras…)',
};
const allergenName = (a: RsvpView['allergens'][number]) =>
  ALLERGEN_LABEL[a.code] ?? a.name;

/** Lo respondido y sin enviar, por si se recarga la página o se sale. */
interface Draft {
  respondedAt: string | null;
  answers: Record<string, Answer>;
  plusOnes: PlusOne[];
  note: string;
}
const draftKey = (token: string) => `rsvp:${token}`;

function readDraft(token: string, v: RsvpView): Draft | null {
  try {
    const d = JSON.parse(
      sessionStorage.getItem(draftKey(token)) ?? 'null',
    ) as Draft | null;
    const ids = v.guests.filter((g) => !g.isPlusOne).map((g) => g.id);
    // Si entretanto alguien ha respondido o el grupo ha cambiado, no vale.
    return d &&
      v.isOpen &&
      d.respondedAt === v.group.respondedAt &&
      Object.keys(d.answers).length === ids.length &&
      ids.every((id) => d.answers[id])
      ? d
      : null;
  } catch {
    return null;
  }
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function readToken(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('t') ?? '';
}

const field =
  'min-h-12 w-full rounded-[14px] border border-[#E7E2DC] bg-white px-3.5 text-base font-medium text-[#1F1B1A] placeholder:text-[#6B635E] focus:outline-none focus:ring-2 focus:ring-[#8C3B55]/40';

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
  /** Se han recuperado respuestas sin enviar. */
  const [recovered, setRecovered] = useState(false);
  /** Ya había respondido antes de este envío. */
  const [updated, setUpdated] = useState(false);
  /** Salida del formulario ya decidida: el «atrás» no vuelve a preguntar. */
  const exit = useRef<'leave' | 'sent' | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [plusOnes, setPlusOnes] = useState<PlusOne[]>([]);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  function load(v: RsvpView) {
    // Los adultos primero: el saludo y el formulario empiezan por quien responde.
    v.guests.sort(
      (a, b) => Number(a.ageGroup !== 'ADULT') - Number(b.ageGroup !== 'ADULT'),
    );
    setView(v);
    const a: Record<string, Answer> = {};
    for (const g of v.guests.filter((g) => !g.isPlusOne)) {
      a[g.id] = {
        attending:
          g.rsvpStatus === 'PENDING' ? null : g.rsvpStatus === 'ATTENDING',
        dietaryNotes: g.dietaryNotes ?? '',
        needsBus: g.needsBus,
        allergenIds: g.allergenIds,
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
        dietaryNotes: g.dietaryNotes ?? '',
        allergenIds: g.allergenIds,
      }));
    const n = v.group.responseNote ?? '';
    setAnswers(a);
    setPlusOnes(p);
    setNote(n);
    setInitial(JSON.stringify([a, p, n]));
    setTried(false);
    setError('');
  }

  // El formulario es un paso más del historial: el «atrás» del móvil vuelve a la
  // pantalla anterior en vez de sacar a la persona de la invitación.
  function openForm() {
    if (!(history.state as { rsvpForm?: boolean } | null)?.rsvpForm)
      history.pushState({ rsvpForm: true }, '');
    exit.current = null;
    setPhase('form');
    window.scrollTo({ top: 0 });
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
        const draft = readDraft(token, v);
        if (draft) {
          setAnswers(draft.answers);
          setPlusOnes(draft.plusOnes);
          setNote(draft.note);
          setRecovered(true);
          openForm();
        } else setPhase(v.group.respondedAt ? 'done' : 'intro');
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

  const dirty = JSON.stringify([answers, plusOnes, note]) !== initial;

  useEffect(() => {
    if (phase !== 'form' || !view) return;
    if (dirty) {
      const draft: Draft = {
        respondedAt: view.group.respondedAt,
        answers,
        plusOnes,
        note,
      };
      sessionStorage.setItem(draftKey(token), JSON.stringify(draft));
    } else sessionStorage.removeItem(draftKey(token));
  }, [phase, view, dirty, answers, plusOnes, note, token]);

  useEffect(() => {
    if (phase !== 'form' || !view) return;
    const onBack = () => {
      if (exit.current === 'sent') return;
      if (dirty && exit.current !== 'leave') {
        history.pushState({ rsvpForm: true }, '');
        if (!leaving.current?.open) leaving.current?.showModal();
        return;
      }
      sessionStorage.removeItem(draftKey(token));
      setRecovered(false);
      load(view);
      setPhase(view.group.respondedAt ? 'done' : 'intro');
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, [phase, view, dirty, token]);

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
  /** Una persona sola: de tú. Un grupo: de vosotros. */
  const solo = invited.length === 1;
  const maxPlus = view.group.allowedPlusOnes;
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
        ? `Falta el nombre de quien ${solo ? 'te' : 'os'} acompaña.`
        : '';

  function leave() {
    leaving.current?.close();
    exit.current = 'leave';
    history.back();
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
            dietaryNotes: a.dietaryNotes.trim() || null,
            needsBus: a.needsBus,
            allergenIds: a.allergenIds,
          };
        }),
        plusOnes: anyAttending
          ? plusOnes.map((p) => ({
              id: p.id,
              firstName: p.firstName.trim(),
              lastName: p.lastName.trim() || null,
              ageGroup: p.ageGroup,
              dietaryNotes: p.dietaryNotes.trim() || null,
              allergenIds: p.allergenIds,
            }))
          : [],
        note: note.trim() || null,
      });
      setUpdated(view!.group.respondedAt !== null);
      sessionStorage.removeItem(draftKey(token));
      setRecovered(false);
      load(v);
      exit.current = 'sent';
      history.back();
      setPhase('done');
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(
        err instanceof RsvpError
          ? err.message
          : 'No hay conexión y no se ha enviado. Lo escrito sigue aquí: prueba otra vez en un momento.',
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
        className={`relative flex-col gap-3.5 overflow-hidden bg-[#8C3B55] px-6 pt-14 pb-10 text-white lg:sticky lg:top-0 lg:flex lg:h-svh lg:justify-center lg:gap-5 lg:px-16 ${intro ? 'flex' : 'hidden'}`}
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
        <div className="text-base font-semibold tracking-[0.04em] opacity-85 lg:text-lg">
          Hola, {greeting(invited.map((g) => g.firstName))}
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
          <div className="mt-2 w-fit rounded-[14px] bg-white/15 px-3.5 py-2.5 text-center">
            <div className="text-[1.75rem] font-extrabold">
              {days === 0 ? '¡Hoy!' : days}
            </div>
            {days > 0 && (
              <div className="text-sm">{days === 1 ? 'día' : 'días'}</div>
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
              Nos haría muchísima ilusión que nos{' '}
              {solo ? 'acompañaras' : 'acompañarais'}.
              {w.rsvpDeadline && (
                <>
                  {' '}
                  {solo ? 'Dinos' : 'Decidnos'} si {solo ? 'vienes' : 'venís'}{' '}
                  hasta el{' '}
                  <strong className="font-bold text-[#1F1B1A]">
                    {shortDate.format(parseDay(w.rsvpDeadline))}
                  </strong>{' '}
                  para que podamos prepararlo todo.
                </>
              )}
            </p>
            {!view.isOpen && <Closed solo={solo} />}
            <button
              type="button"
              disabled={!view.isOpen}
              onClick={openForm}
              className="mt-auto min-h-[52px] lg:mt-0 rounded-[14px] bg-[#8C3B55] text-base font-bold text-white disabled:opacity-50"
            >
              Responder a la invitación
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
              .map((a) => allergenName(a).toLowerCase()),
          )}`,
        g.dietaryNotes && `Menú: ${g.dietaryNotes}`,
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
            {updated
              ? 'Cambio guardado'
              : going.length
                ? '¡Gracias!'
                : 'Gracias por avisarnos'}
          </h1>
          <p className="m-0 max-w-[320px] text-base leading-relaxed text-[#3D3734]">
            {going.length
              ? `Tenemos ${going.length === 1 ? (solo ? 'tu sitio reservado' : 'un sitio reservado') : `${going.length} sitios reservados`}.`
              : `${solo ? 'Te' : 'Os'} echaremos de menos.`}
            {view.isOpen &&
              ` Si algo cambia, ${solo ? 'puedes' : 'podéis'} volver a este enlace${w.rsvpDeadline ? ` hasta el ${shortDate.format(parseDay(w.rsvpDeadline))}` : ''} y cambiar la respuesta.`}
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
              Lo que {solo ? 'has' : 'habéis'} respondido
            </h2>
            <ul className="m-0 list-none rounded-[18px] border border-[#E7E2DC] bg-white px-4 py-1">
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
                <span className="font-semibold">
                  {solo ? 'Tu' : 'Vuestro'} mensaje:
                </span>{' '}
                {view.group.responseNote}
              </p>
            )}
          </section>
          {view.isOpen ? (
            <button
              type="button"
              onClick={openForm}
              className="min-h-12 px-4 text-base font-semibold text-[#8C3B55]"
            >
              Cambiar la respuesta
            </button>
          ) : (
            <Closed solo={solo} />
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
            className="flex size-11 flex-none items-center justify-center rounded-full border border-[#E7E2DC] bg-white"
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
            <div className="text-sm text-[#6B635E]">
              Boda de {w.coupleNames}
            </div>
            <h1 className="m-0 text-2xl font-extrabold tracking-[-0.02em] sm:text-[1.75rem]">
              {solo ? 'Tu respuesta' : 'Vuestra respuesta'}
            </h1>
          </div>
        </div>

        {recovered && (
          <p
            role="status"
            className="m-0 rounded-[14px] bg-[#E5EDF7] px-3.5 py-3 text-base font-medium text-[#2F5A8C]"
          >
            Hemos recuperado lo que {solo ? 'llevabas' : 'llevabais'} escrito.
            Falta enviarlo.
          </p>
        )}

        {invited.map((g) => {
          const a = answers[g.id];
          return (
            <fieldset
              key={g.id}
              data-guest={g.id}
              className={`m-0 flex flex-col gap-3 rounded-[18px] border bg-white p-4 ${tried && a.attending == null ? 'border-2 border-[#8C3B55]' : 'border-[#E7E2DC]'}`}
            >
              <legend className="sr-only">
                {g.firstName} {g.lastName ?? ''}
              </legend>
              <div className="flex items-center justify-between gap-2">
                <span className="text-lg font-bold">
                  {g.firstName} {g.lastName ?? ''}
                </span>
                {g.ageGroup !== 'ADULT' && (
                  <span className="rounded-full bg-[#F4E7EB] px-2.5 py-1 text-sm font-semibold text-[#8C3B55]">
                    {g.ageGroup === 'CHILD' ? 'Niño/a' : 'Bebé'}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2.5">
                <Choice
                  on={a.attending === true}
                  onClick={() => setAnswer(g.id, { attending: true })}
                >
                  {solo ? '¡Allí estaré!' : 'Viene'}
                </Choice>
                <Choice
                  on={a.attending === false}
                  onClick={() => setAnswer(g.id, { attending: false })}
                >
                  {solo ? 'No podré ir' : 'No viene'}
                </Choice>
              </div>
              {tried && a.attending == null && (
                <p className="m-0 text-base font-semibold text-[#8C3B55]">
                  Falta esta respuesta
                </p>
              )}
              {a.attending && (
                <>
                  <Allergens
                    all={view.allergens}
                    value={a.allergenIds}
                    onChange={(allergenIds) => setAnswer(g.id, { allergenIds })}
                  />
                  <label className="flex flex-col gap-1.5 text-base font-semibold">
                    Otras intolerancias o menú especial
                    <input
                      type="text"
                      className={field}
                      placeholder="Por ejemplo: vegetariano, sin cerdo"
                      value={a.dietaryNotes}
                      maxLength={500}
                      onChange={(e) =>
                        setAnswer(g.id, { dietaryNotes: e.target.value })
                      }
                    />
                  </label>
                  <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-base font-semibold">
                    {solo ? 'Iré' : `${g.firstName} irá`} en el autobús de la
                    boda
                    <input
                      type="checkbox"
                      checked={a.needsBus}
                      onChange={(e) =>
                        setAnswer(g.id, { needsBus: e.target.checked })
                      }
                      className="m-0 size-[22px] flex-none accent-[#8C3B55]"
                    />
                  </label>
                </>
              )}
            </fieldset>
          );
        })}

        {maxPlus > 0 && !anyAttending && (
          <p className="m-0 text-base text-[#3D3734]">
            Si {solo ? 'vienes, podrás' : 'venís, podréis'} añadir aquí{' '}
            {maxPlus === 1
              ? 'a una persona más'
              : `hasta a ${maxPlus} personas más`}
            .
          </p>
        )}
        {maxPlus > 0 && anyAttending && (
          <section className="flex flex-col gap-3">
            <div>
              <h2 className="m-0 text-base font-bold">
                {maxPlus === 1 ? 'Acompañante' : 'Acompañantes'}
              </h2>
              <p className="m-0 text-base text-[#6B635E]">
                {solo ? 'Puedes' : 'Podéis'} traer{' '}
                {maxPlus === 1
                  ? 'a una persona más'
                  : `hasta a ${maxPlus} personas más`}
                .
              </p>
            </div>
            {plusOnes.map((p, i) => (
              <div
                key={p.key}
                data-plus={p.key}
                className={`flex flex-col gap-3 rounded-[18px] border bg-white p-4 ${tried && !p.firstName.trim() ? 'border-2 border-[#8C3B55]' : 'border-[#E7E2DC]'}`}
              >
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2.5">
                  <label className="flex flex-col gap-1.5 text-base font-semibold">
                    Nombre
                    <input
                      type="text"
                      className={field}
                      value={p.firstName}
                      aria-invalid={tried && !p.firstName.trim()}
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
                  <label className="flex flex-col gap-1.5 text-base font-semibold">
                    Apellidos (opcional)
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
                {tried && !p.firstName.trim() && (
                  <p className="m-0 text-base font-semibold text-[#8C3B55]">
                    Falta su nombre
                  </p>
                )}
                <Allergens
                  all={view.allergens}
                  value={p.allergenIds}
                  onChange={(allergenIds) =>
                    setPlusOnes((all) =>
                      all.map((x, j) => (j === i ? { ...x, allergenIds } : x)),
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() =>
                    setPlusOnes((all) => all.filter((_, j) => j !== i))
                  }
                  className="min-h-11 self-start text-base font-semibold text-[#8C3B55]"
                >
                  Quitar acompañante
                </button>
              </div>
            ))}
            {plusOnes.length < maxPlus && (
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
                      allergenIds: [],
                    },
                  ])
                }
                className="min-h-12 rounded-[14px] border border-dashed border-[#C9BFB7] bg-white text-base font-semibold text-[#3D3734]"
              >
                Añadir acompañante
              </button>
            )}
          </section>
        )}

        <label className="flex flex-col gap-1.5 text-base font-semibold">
          Un mensaje para los novios
          <textarea
            rows={3}
            className="w-full resize-y rounded-[14px] border border-[#E7E2DC] bg-white px-3.5 py-3 text-base font-medium text-[#1F1B1A] placeholder:text-[#6B635E] focus:outline-none focus:ring-2 focus:ring-[#8C3B55]/40"
            placeholder="Opcional"
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        <div
          role="alert"
          className="text-base font-semibold text-[#8C3B55] empty:hidden"
        >
          {missing || error}
        </div>
        <button
          type="submit"
          disabled={sending}
          className="min-h-[52px] rounded-[14px] bg-[#8C3B55] text-base font-bold text-white disabled:opacity-60"
        >
          {sending ? 'Enviando…' : 'Enviar respuesta'}
        </button>
      </form>
      <dialog
        ref={leaving}
        aria-labelledby="salir-titulo"
        className="m-auto w-[min(100%-2.5rem,360px)] rounded-[18px] border-0 bg-white p-5 text-[#1F1B1A] backdrop:bg-black/50"
      >
        <h2 id="salir-titulo" className="m-0 text-xl font-extrabold">
          Aún no lo {solo ? 'has' : 'habéis'} enviado
        </h2>
        <p className="m-0 mt-2 text-base leading-relaxed text-[#3D3734]">
          {view.group.respondedAt
            ? solo
              ? 'Si sales ahora, vale lo que respondiste la última vez.'
              : 'Si salís ahora, vale lo que respondisteis la última vez.'
            : solo
              ? 'Si sales ahora, los novios no recibirán tu respuesta.'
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
      className={`min-h-[52px] rounded-[14px] border text-base font-bold ${
        on
          ? 'border-[#8C3B55] bg-[#8C3B55] text-white'
          : 'border-[#E7E2DC] bg-white text-[#1F1B1A]'
      }`}
    >
      {children}
    </button>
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
      <legend className="mb-2 text-base font-semibold">Alergias</legend>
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
              className={`min-h-11 rounded-full border px-3.5 text-base font-semibold ${
                on
                  ? 'border-[#1F1B1A] bg-[#1F1B1A] text-white'
                  : 'border-[#E7E2DC] bg-white text-[#3D3734]'
              }`}
            >
              {allergenName(al)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function Closed({ solo }: { solo: boolean }) {
  return (
    <p className="m-0 rounded-[14px] bg-[#F4E7EB] px-3.5 py-3 text-sm font-medium text-[#8C3B55]">
      El plazo para confirmar ya ha terminado.{' '}
      {solo
        ? 'Si necesitas cambiar algo, escribe a los novios.'
        : 'Si necesitáis cambiar algo, escribid a los novios.'}
    </p>
  );
}
