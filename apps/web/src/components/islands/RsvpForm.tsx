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
  forgetView,
  isSolo,
  RsvpError,
  savedView,
  saveView,
  submitRsvp,
  type AgeGroup,
  type Diet,
  type RsvpView,
} from '../../lib/rsvp';
import DataRequestDialog from './DataRequestDialog';
import { keepOffline } from '../../lib/offline';
import { Details, Section } from './GuestPortal';
import RsvpSong from './RsvpSong';

// Confirmación de asistencia de un grupo (familia) con el enlace que reciben
// por WhatsApp o email: `/rsvp?t=<token>`. Pantallas como en el prototipo:
// portada con la boda, formulario persona a persona y, al confirmar, los
// detalles de la boda (`GuestPortal`). Lo último visto se guarda en el móvil:
// el día de la boda puede no haber cobertura.

type Phase = 'loading' | 'error' | 'intro' | 'form' | 'done';

/** Lo que hay que saber de cada persona que viene. */
interface Needs {
  /** ¿Alguna alergia o menú especial? `null`: sin responder. */
  special: boolean | null;
  dietaryNotes: string;
  diet: Diet | null;
  isPregnant: boolean;
  severeAllergy: boolean;
  needsBus: boolean;
  allergenIds: string[];
}

const NO_MENU: Omit<Needs, 'special' | 'needsBus'> = {
  dietaryNotes: '',
  diet: null,
  isPregnant: false,
  severeAllergy: false,
  allergenIds: [],
};
const NO_NEEDS: Needs = { special: null, needsBus: false, ...NO_MENU };

/** ¿Ha indicado algo que la cocina tenga que saber? */
const anySpecial = (n: Omit<Needs, 'special' | 'needsBus'>) =>
  n.allergenIds.length > 0 ||
  !!n.diet ||
  !!n.dietaryNotes.trim() ||
  n.isPregnant ||
  n.severeAllergy;

/** Falta decir si tiene alergias, o cuáles. */
const unclear = (n: Needs) =>
  n.special === null || (n.special && !anySpecial(n));

const DIETS: { value: Diet | null; label: string }[] = [
  { value: null, label: 'Como de todo' },
  { value: 'VEGETARIAN', label: 'Vegetariana' },
  { value: 'VEGAN', label: 'Vegana' },
  { value: 'PESCATARIAN', label: 'Pescetariana' },
];

function needsOf(g: RsvpView['guests'][number]): Needs {
  const menu = {
    dietaryNotes: g.dietaryNotes ?? '',
    diet: g.diet,
    isPregnant: g.isPregnant,
    severeAllergy: g.severeAllergy,
    allergenIds: g.allergenIds,
  };
  return {
    ...menu,
    needsBus: g.needsBus,
    // Quien ya dijo que venía sin indicar nada, no tiene nada especial.
    special: anySpecial(menu) || (g.rsvpStatus === 'ATTENDING' ? false : null),
  };
}

const sendNeeds = (n: Needs) => ({
  dietaryNotes: n.dietaryNotes.trim() || null,
  diet: n.diet,
  isPregnant: n.isPregnant,
  severeAllergy: n.severeAllergy,
  needsBus: n.needsBus,
  allergenIds: n.allergenIds,
});

interface Answer extends Needs {
  attending: boolean | null;
}

/** Lo que se rellena en el formulario. */
type Draft = [Record<string, Answer>, PlusOne[], string];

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
interface SavedDraft {
  version: string;
  draft: Draft;
}
const draftKey = (token: string) => `rsvp:${token}`;

function readDraft(token: string, v: RsvpView): SavedDraft | null {
  try {
    const d = JSON.parse(
      sessionStorage.getItem(draftKey(token)) ?? 'null',
    ) as SavedDraft | null;
    const ids = v.guests.filter((g) => !g.isPlusOne).map((g) => g.id);
    // Si entretanto alguien ha respondido o el grupo ha cambiado, no vale.
    return d &&
      v.isOpen &&
      d.version === v.version &&
      Object.keys(d.draft[0]).length === ids.length &&
      ids.every((id) => d.draft[0][id])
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

/** Ya hay respuesta: la dio el grupo o la apuntaron los novios. */
const answered = (v: RsvpView) =>
  !!v.group.respondedAt ||
  (v.guests.length > 0 && v.guests.every((g) => g.rsvpStatus !== 'PENDING'));

/** Al volver a la página, lo de hace más de esto se pide otra vez. */
const STALE_MS = 60_000;
/** Sin conexión se reintenta solo: el móvil puede creer que la tiene. */
const RETRY_MS = 15_000;

const field =
  'min-h-12 w-full rounded-[14px] border border-[#E7E2DC] bg-white px-3.5 text-base font-medium text-[#1F1B1A] placeholder:text-[#6B635E] focus:outline-none focus:ring-2 focus:ring-[#8C3B55]';

function draftOf(v: RsvpView): Draft {
  const a: Record<string, Answer> = {};
  for (const g of v.guests.filter((g) => !g.isPlusOne)) {
    a[g.id] = {
      attending:
        g.rsvpStatus === 'PENDING' ? null : g.rsvpStatus === 'ATTENDING',
      ...needsOf(g),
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
  return [a, p, v.group.responseNote ?? ''];
}

/**
 * Alguien ha cambiado la respuesta mientras se rellenaba: gana lo que se ha
 * tocado aquí y el resto se queda con lo último guardado.
 */
function merge(before: Draft, mine: Draft, latest: Draft): Draft {
  const pick = <T,>(was: T | undefined, now: T, last: T): T =>
    JSON.stringify(was) === JSON.stringify(now) ? last : now;
  const people = Object.fromEntries(
    Object.entries(latest[0]).map(([id, last]) => {
      const now = mine[0][id];
      const was = before[0][id];
      if (!now) return [id, last];
      const merged: Answer = {
        attending: pick(was?.attending, now.attending, last.attending),
        special: pick(was?.special, now.special, last.special),
        dietaryNotes: pick(
          was?.dietaryNotes,
          now.dietaryNotes,
          last.dietaryNotes,
        ),
        diet: pick(was?.diet, now.diet, last.diet),
        isPregnant: pick(was?.isPregnant, now.isPregnant, last.isPregnant),
        severeAllergy: pick(
          was?.severeAllergy,
          now.severeAllergy,
          last.severeAllergy,
        ),
        needsBus: pick(was?.needsBus, now.needsBus, last.needsBus),
        allergenIds: pick(was?.allergenIds, now.allergenIds, last.allergenIds),
      };
      // Una alergia que haya apuntado la otra persona nunca se esconde.
      return [id, anySpecial(merged) ? { ...merged, special: true } : merged];
    }),
  );
  return [
    people,
    pick(before[1], mine[1], latest[1]),
    pick(before[2], mine[2], latest[2]),
  ];
}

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
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [plusOnes, setPlusOnes] = useState<PlusOne[]>([]);
  const [note, setNote] = useState('');
  /** Permiso para guardar alergias, dieta y embarazo. */
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [offline, setOffline] = useState(false);
  const loadedAt = useRef(0);
  /** Qué hacer con el «atrás» del móvil mientras se rellena el formulario. */
  const onBack = useRef(() => {});
  /** Tras tocar un botón que cambia de pantalla, el foco va a su título. */
  const moveFocus = useRef(false);

  function load(v: RsvpView, fromNetwork = true) {
    // Los adultos primero: el saludo y el formulario empiezan por quien responde.
    v.guests.sort(
      (a, b) => Number(a.ageGroup !== 'ADULT') - Number(b.ageGroup !== 'ADULT'),
    );
    setView(v);
    setOffline(!fromNetwork);
    if (fromNetwork) {
      loadedAt.current = Date.now();
      saveView(token, v);
    }
    const draft = draftOf(v);
    const [a, p, n] = draft;
    setAnswers(a);
    setPlusOnes(p);
    setNote(n);
    setConsent(v.group.healthConsent);
    setInitial(JSON.stringify(draft));
    setTried(false);
    setError('');
  }

  // El formulario es un paso más del historial: el «atrás» del móvil vuelve a la
  // pantalla anterior en vez de sacar a la persona de la invitación.
  function openForm() {
    if (!(history.state as { rsvpForm?: boolean } | null)?.rsvpForm)
      history.pushState({ rsvpForm: true }, '');
    moveFocus.current = true;
    setPhase('form');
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
        const saved = readDraft(token, v);
        if (saved) {
          const [a, p, n] = saved.draft;
          setAnswers(a);
          setPlusOnes(p);
          setNote(n);
          setRecovered(true);
          openForm();
        } else setPhase(answered(v) ? 'done' : 'intro');
        if (v.info) keepOffline('/rsvp');
      })
      .catch((err: unknown) => {
        const wrongLink = err instanceof RsvpError && err.status === 404;
        if (wrongLink) forgetView(token);
        const saved = wrongLink ? null : savedView(token);
        if (saved) {
          load(saved, false);
          setPhase('done');
          return;
        }
        setCanRetry(!wrongLink);
        setLoadError(
          wrongLink
            ? 'Este enlace de invitación no es válido. Pide a los novios que te lo vuelvan a enviar.'
            : 'No hemos podido cargar la invitación. Revisa tu conexión e inténtalo de nuevo.',
        );
        setPhase('error');
      });
    // `load` solo usa el token.
  }, [token]);

  useEffect(start, [start]);

  const dirty = JSON.stringify([answers, plusOnes, note]) !== initial;

  useEffect(() => {
    if (phase !== 'form' || !view) return;
    if (dirty) {
      const saved: SavedDraft = {
        version: view.version,
        draft: [answers, plusOnes, note],
      };
      sessionStorage.setItem(draftKey(token), JSON.stringify(saved));
    } else sessionStorage.removeItem(draftKey(token));
  }, [phase, view, dirty, answers, plusOnes, note, token]);

  // El día de la boda se mueven las horas: al volver a la página, lo último.
  // Nunca con el formulario abierto.
  useEffect(() => {
    if (phase !== 'done' && phase !== 'intro') return;
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      if (!offline && Date.now() - loadedAt.current < STALE_MS) return;
      let current = true;
      stop = () => (current = false);
      fetchRsvp(token)
        .then((v) => {
          if (!current) return;
          load(v);
          setPhase(answered(v) ? 'done' : 'intro');
        })
        .catch(() => undefined);
    };
    let stop = () => {};
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    const retry = offline ? window.setInterval(refresh, RETRY_MS) : undefined;
    return () => {
      stop();
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', refresh);
      window.clearInterval(retry);
    };
  }, [phase, offline, token]);

  useEffect(() => {
    if (phase !== 'form') return;
    const back = () => onBack.current();
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [phase]);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    document
      .querySelector<HTMLElement>('[data-title]')
      ?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [phase]);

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
  const solo = isSolo(view);
  const maxPlus = view.group.allowedPlusOnes;
  const days = w.date ? daysUntil(w.date) : null;
  const anyAttending = invited.some((g) => answers[g.id]?.attending);
  const setAnswer = (id: string, patch: Partial<Answer>) =>
    setAnswers((a) => ({ ...a, [id]: { ...a[id], ...patch } }));

  const unanswered = invited.filter((g) => answers[g.id]?.attending == null);
  const unnamed = anyAttending
    ? plusOnes.filter((p) => !p.firstName.trim())
    : [];
  const vague = [
    ...invited
      .filter((g) => answers[g.id]?.attending && unclear(answers[g.id]))
      .map((g) => ({ at: `[data-guest="${g.id}"]`, name: g.firstName })),
    ...(anyAttending ? plusOnes.filter(unclear) : []).map((p) => ({
      at: `[data-plus="${p.key}"]`,
      name: p.firstName.trim() || `quien ${solo ? 'te' : 'os'} acompaña`,
    })),
  ];
  // Son datos de salud: hace falta su permiso para guardarlos.
  const health =
    invited.some((g) => {
      const a = answers[g.id];
      return a?.attending && anySpecial(a);
    }) ||
    (anyAttending && plusOnes.some(anySpecial));
  const noConsent = health && !consent;
  // Se recalcula al responder: el aviso desaparece solo cuando ya no falta nada.
  const missing = !tried
    ? ''
    : unanswered.length
      ? invited.length === 1
        ? 'Dinos si vienes o no.'
        : `Falta la respuesta de ${list(unanswered.map((g) => g.firstName))}.`
      : unnamed.length
        ? `Falta el nombre de quien ${solo ? 'te' : 'os'} acompaña.`
        : vague.length
          ? `Falta decir si ${list(vague.map((v) => v.name))} ${vague.length === 1 ? 'tiene' : 'tienen'} alguna alergia o menú especial.`
          : noConsent
            ? `${solo ? 'Marca' : 'Marcad'} la casilla para que podamos guardar los datos de salud y dieta.`
            : '';

  function closeForm(v: RsvpView, fromBack = false) {
    load(v);
    sessionStorage.removeItem(draftKey(token));
    setRecovered(false);
    moveFocus.current = true;
    onBack.current = () => {};
    setPhase(answered(v) ? 'done' : 'intro');
    if (!fromBack) history.back();
  }

  function leave() {
    leaving.current?.close();
    closeForm(view!);
  }

  onBack.current = () => {
    if (!dirty) {
      closeForm(view, true);
      return;
    }
    history.pushState({ rsvpForm: true }, '');
    if (!leaving.current?.open) leaving.current?.showModal();
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    const first = unanswered[0]
      ? `[data-guest="${unanswered[0].id}"] button`
      : unnamed[0]
        ? `[data-plus="${unnamed[0].key}"] input`
        : vague[0]
          ? `${vague[0].at} [data-special] button`
          : noConsent
            ? '[data-consent] input'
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
        healthConsent: health && consent,
        version: view!.version,
      });
      setUpdated(answered(view!));
      closeForm(v);
    } catch (err) {
      if (err instanceof RsvpError && err.code === 'WEDDING_RSVP_CHANGED') {
        await catchUp();
        return;
      }
      setError(
        err instanceof RsvpError
          ? err.message
          : 'No hay conexión y no se ha enviado. Lo escrito sigue aquí: prueba otra vez en un momento.',
      );
    } finally {
      setSending(false);
    }
  }

  /** Otra persona ha respondido a la vez: se junta y se vuelve a revisar. */
  async function catchUp() {
    const before = JSON.parse(initial) as Draft;
    try {
      const v = await fetchRsvp(token);
      load(v);
      const [a, p, n] = merge(before, [answers, plusOnes, note], draftOf(v));
      setAnswers(a);
      setPlusOnes(p);
      setNote(n);
      setConsent(consent || v.group.healthConsent);
      setError(
        solo
          ? 'Alguien ha cambiado esta respuesta mientras la rellenabas. La hemos juntado con lo tuyo: revísala y vuelve a enviarla.'
          : 'Alguien ha cambiado esta respuesta mientras la rellenabais. La hemos juntado con lo vuestro: revisadla y volved a enviarla.',
      );
    } catch {
      setError('No se ha podido enviar. Inténtalo de nuevo.');
    }
  }

  const yourData = !view.isPreview && !offline && (
    <DataRequestDialog
      token={token}
      solo={solo}
      people={view.guests.map((g) => ({
        id: g.id,
        name: [g.firstName, g.lastName].filter(Boolean).join(' '),
      }))}
    />
  );

  // La portada: arriba en el móvil; en ordenador, media pantalla fija al lado.
  const cover = (on: 'intro' | 'portal' | 'form') => {
    const Names = on === 'form' ? 'p' : 'h1';
    return (
      <header
        className={`relative flex-col gap-3.5 overflow-hidden bg-[#8C3B55] px-6 text-white lg:sticky lg:top-0 lg:flex lg:h-svh lg:justify-center lg:gap-5 lg:px-16 ${{ intro: 'flex pt-14 pb-10', portal: 'flex pt-8 pb-7', form: 'hidden' }[on]}`}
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
        <Names
          {...(on === 'intro' ? { 'data-title': '', tabIndex: -1 } : {})}
          className="m-0 break-words outline-none text-[2.75rem] leading-[1.02] font-extrabold tracking-[-0.035em] text-balance lg:text-[4rem]"
        >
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
          {cover('intro')}
          <div className="flex flex-1 flex-col gap-4 px-6 pt-6 pb-8 lg:mx-auto lg:min-h-svh lg:w-full lg:max-w-[480px] lg:justify-center lg:gap-6 lg:py-12">
            {view.isOver ? (
              <p className="m-0 text-base leading-relaxed text-[#3D3734] lg:text-xl">
                La boda ya se ha celebrado.
              </p>
            ) : !view.isOpen ? (
              <Closed solo={solo} />
            ) : (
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
            )}
            {view.isOpen && (
              <button
                type="button"
                onClick={openForm}
                className="min-h-[52px] flex-none rounded-[14px] bg-[#8C3B55] text-base font-bold text-white"
              >
                Responder a la invitación
              </button>
            )}
            <Details view={view} token={token} />
            {yourData}
          </div>
        </div>
      </Screen>
    );
  }

  if (phase === 'done') {
    const going = view.guests.filter((g) => g.rsvpStatus === 'ATTENDING');
    const { info } = view;
    const people = <People view={view} />;
    const change = view.isOpen && !offline && (
      <button
        type="button"
        onClick={openForm}
        className="min-h-12 self-start text-base font-semibold text-[#8C3B55]"
      >
        Cambiar la respuesta
      </button>
    );
    if (info && going.length)
      return (
        <Screen wide>
          {cover('portal')}
          <div className="flex flex-col gap-4 px-4 pt-4 pb-10 lg:mx-auto lg:min-h-svh lg:w-full lg:max-w-[600px] lg:justify-center lg:py-12">
            <div role="status" className="empty:hidden">
              {view.isPreview && (
                <Notice>
                  Así lo ve quien ha confirmado. Es un ejemplo: aquí no hay
                  nadie de verdad.
                </Notice>
              )}
              {offline && (
                <Notice>
                  Sin conexión. Es lo último que se guardó en este móvil, sin
                  {solo ? ' tus' : ' vuestras'} alergias.
                </Notice>
              )}
            </div>
            <Section
              focusable
              title={
                updated
                  ? 'Cambio guardado'
                  : going.length === 1
                    ? `¡Gracias! Tenemos ${solo ? 'tu' : 'un'} sitio`
                    : `¡Gracias! Tenemos vuestros ${going.length} sitios`
              }
            >
              {people}
              {change}
              {!view.isOpen && !view.isPreview && !offline && (
                <Closed solo={solo} />
              )}
            </Section>
            {view.music && !view.isPreview && !offline && (
              <RsvpSong
                token={token}
                music={view.music}
                siteUrl={
                  view.site &&
                  `${view.site.url}/canciones#invitacion=${encodeURIComponent(token)}`
                }
                solo={solo}
                onView={(v) => load(v)}
              />
            )}
            {view.site && !view.isPreview && !offline && (
              <Section title={`${solo ? 'Tu' : 'Vuestra'} cuenta en la web`}>
                <p className="m-0 text-base leading-relaxed text-[#3D3734]">
                  En la web de la boda están los detalles, las fotos y lo que
                  los novios han preparado para {solo ? 'ti' : 'vosotros'}.
                </p>
                <a
                  href={view.site.accountUrl}
                  className="flex min-h-[52px] items-center justify-center rounded-[14px] bg-[#8C3B55] px-4 text-base font-bold text-white no-underline"
                >
                  Entrar en la web de la boda
                </a>
              </Section>
            )}
            <Details view={view} token={token} />
            {!view.isPreview && (
              <p className="m-0 px-2 text-center text-base text-[#6B635E]">
                {solo
                  ? 'Guarda este enlace: si algo cambia, lo verás aquí.'
                  : 'Guardad este enlace: si algo cambia, lo veréis aquí.'}
              </p>
            )}
            {yourData}
          </div>
        </Screen>
      );
    return (
      <Screen wide>
        {cover('portal')}
        <div className="flex flex-col gap-4 px-4 pt-4 pb-10 lg:mx-auto lg:min-h-svh lg:w-full lg:max-w-[600px] lg:justify-center lg:py-12">
          <Section
            focusable
            title={
              view.isOver && going.length
                ? '¡Gracias por acompañarnos!'
                : updated
                  ? 'Cambio guardado'
                  : going.length
                    ? '¡Gracias!'
                    : 'Gracias por avisarnos'
            }
          >
            {!going.length && !view.isOver && (
              <p className="m-0 text-base leading-relaxed text-[#3D3734]">
                {solo ? 'Te' : 'Os'} echaremos de menos.
                {view.isOpen &&
                  ` Si algo cambia, ${solo ? 'puedes' : 'podéis'} volver a este enlace y cambiar la respuesta.`}
              </p>
            )}
            {people}
            {change}
            {!view.isOpen && !view.isOver && <Closed solo={solo} />}
          </Section>
          {yourData}
        </div>
      </Screen>
    );
  }

  // phase === 'form'
  return (
    <Screen wide>
      {cover('form')}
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
          <div className="min-w-0 break-words">
            <div className="text-sm text-[#6B635E]">
              Boda de {w.coupleNames}
            </div>
            <h1
              data-title
              tabIndex={-1}
              className="m-0 text-[1.75rem] leading-tight font-extrabold tracking-[-0.02em] outline-none"
            >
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
              className={`m-0 flex min-w-0 flex-col gap-3 rounded-[18px] border bg-white p-4 ${tried && a.attending == null ? 'border-2 border-[#8C3B55]' : 'border-[#E7E2DC]'}`}
            >
              <legend className="sr-only">
                {g.firstName} {g.lastName ?? ''}
              </legend>
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 text-lg font-bold break-words">
                  {g.firstName} {g.lastName ?? ''}
                </span>
                {g.ageGroup !== 'ADULT' && (
                  <span className="flex-none rounded-full bg-[#F4E7EB] px-2.5 py-1 text-sm font-semibold text-[#8C3B55]">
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
                  {g.rsvpStatus === 'DECLINED' && (
                    <p className="m-0 text-base text-[#3D3734]">
                      {solo
                        ? 'Al decir que no venías se borraron tus alergias: si tienes, vuelve a marcarlas.'
                        : 'Al decir que no venía se borraron sus alergias: si tiene, volved a marcarlas.'}
                    </p>
                  )}
                  <NeedsFields
                    allergens={view.allergens}
                    value={a}
                    bus={`${solo ? 'Iré' : `${g.firstName} irá`} en el autobús de la boda`}
                    adult={g.ageGroup === 'ADULT'}
                    tried={tried}
                    onChange={(patch) => setAnswer(g.id, patch)}
                  />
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
              <h2
                id="acompanantes"
                tabIndex={-1}
                className="m-0 text-base font-bold outline-none"
              >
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
                      // Recién añadido: a escribir el nombre.
                      autoFocus={!p.id}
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
                <NeedsFields
                  allergens={view.allergens}
                  value={p}
                  adult={p.ageGroup === 'ADULT'}
                  tried={tried}
                  bus="Irá en el autobús de la boda"
                  onChange={(patch) =>
                    setPlusOnes((all) =>
                      all.map((x, j) => (j === i ? { ...x, ...patch } : x)),
                    )
                  }
                />
                {p.ageGroup !== 'BABY' && (
                  <Check
                    checked={p.ageGroup === 'CHILD'}
                    onChange={(child) =>
                      setPlusOnes((all) =>
                        all.map((x, j) =>
                          j === i
                            ? { ...x, ageGroup: child ? 'CHILD' : 'ADULT' }
                            : x,
                        ),
                      )
                    }
                  >
                    Es un niño o una niña
                  </Check>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPlusOnes((all) => all.filter((_, j) => j !== i));
                    document.getElementById('acompanantes')?.focus();
                  }}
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
                      ...NO_NEEDS,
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
            className="w-full resize-y rounded-[14px] border border-[#E7E2DC] bg-white px-3.5 py-3 text-base font-medium text-[#1F1B1A] placeholder:text-[#6B635E] focus:outline-none focus:ring-2 focus:ring-[#8C3B55]"
            placeholder="Opcional"
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        {health && (
          <label
            data-consent
            className={`flex cursor-pointer items-start gap-3 rounded-2xl border bg-white p-4 text-base leading-relaxed ${tried && noConsent ? 'border-2 border-[#8C3B55]' : 'border-[#E7E2DC]'}`}
          >
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="m-0 mt-0.5 size-[22px] flex-none accent-[#8C3B55]"
            />
            <span>
              Doy permiso a Unaly para guardar los datos de salud y dieta que he
              indicado y enseñárselos a los novios, la organización, la finca y
              el catering, solo para preparar la comida. Si son de un menor de
              14 años, soy su madre, padre o tutor. Si son de otro adulto, me ha
              dado su permiso. Puedo retirarlo cuando quiera.
            </span>
          </label>
        )}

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
        <a
          href="/legal/privacidad"
          target="_blank"
          rel="noreferrer"
          className="-mt-3 min-h-11 content-center text-center text-sm text-[#6B635E] underline"
        >
          Cómo cuidamos {solo ? 'tus' : 'vuestros'} datos
        </a>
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
          {answered(view)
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

/** Alergias, dieta, embarazo y autobús de una persona. */
function NeedsFields({
  allergens,
  value,
  adult,
  bus,
  tried,
  onChange,
}: {
  allergens: RsvpView['allergens'];
  value: Needs;
  adult: boolean;
  /** El texto del autobús: quién va. */
  bus: string;
  tried: boolean;
  onChange: (patch: Partial<Needs>) => void;
}) {
  // Solo se pregunta si hay algo que pueda serlo.
  const maySevere =
    value.severeAllergy ||
    value.allergenIds.length > 0 ||
    !!value.dietaryNotes.trim();
  return (
    <>
      <div
        role="group"
        aria-label="¿Alguna alergia o menú especial?"
        data-special
        className="flex flex-col gap-2"
      >
        <span className="text-base font-semibold">
          ¿Alguna alergia o menú especial?
        </span>
        <div className="grid grid-cols-2 gap-2.5">
          <Choice
            on={value.special === false}
            onClick={() => onChange({ special: false, ...NO_MENU })}
          >
            No
          </Choice>
          <Choice
            on={value.special === true}
            onClick={() => onChange({ special: true })}
          >
            Sí
          </Choice>
        </div>
        {tried && unclear(value) && (
          <p className="m-0 text-base font-semibold text-[#8C3B55]">
            {value.special
              ? 'Indica cuál, o elige «No»'
              : 'Falta esta respuesta'}
          </p>
        )}
      </div>
      {value.special && (
        <>
          <Allergens
            all={allergens}
            value={value.allergenIds}
            onChange={(allergenIds) => onChange({ allergenIds })}
          />
          <label className="flex flex-col gap-1.5 text-base font-semibold">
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
          <label className="flex flex-col gap-1.5 text-base font-semibold">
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
      )}
      <Check
        checked={value.needsBus}
        onChange={(needsBus) => onChange({ needsBus })}
      >
        {bus}
      </Check>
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
  children: string;
}) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-base font-semibold">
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

/** Quién viene, con lo que ha respondido y, si se ha publicado, su mesa. */
function People({ view }: { view: RsvpView }) {
  const { attending } = view.info ?? {};
  const details = (g: RsvpView['guests'][number]) =>
    [
      g.allergenIds.length > 0 &&
        `Alergias: ${list(
          view.allergens
            .filter((a) => g.allergenIds.includes(a.id))
            .map((a) => allergenName(a).toLowerCase()),
        )}`,
      g.severeAllergy && 'La alergia es grave',
      g.diet &&
        `Dieta ${DIETS.find((d) => d.value === g.diet)!.label.toLowerCase()}`,
      g.isPregnant && 'Embarazo',
      g.dietaryNotes && `Indicaciones: ${g.dietaryNotes}`,
      g.needsBus && 'Usará el autobús',
    ].filter(Boolean) as string[];
  return (
    <>
      <ul className="m-0 list-none p-0">
        {view.guests.map((g) => {
          const comes = g.rsvpStatus === 'ATTENDING';
          const table = attending?.guests.find((x) => x.id === g.id)?.table;
          return (
            <li
              key={g.id}
              className="border-b border-[#F1EEEA] py-3 text-base last:border-b-0"
            >
              <div className="flex flex-wrap justify-between gap-x-3">
                <span className="min-w-0 font-semibold break-words">
                  {g.firstName} {g.lastName ?? ''}
                </span>
                {comes && attending?.showTables ? (
                  <span
                    className={`min-w-0 text-right break-words ${table ? 'font-extrabold text-[#8C3B55]' : 'text-[#6B635E]'}`}
                  >
                    {table ?? 'Mesa por asignar'}
                  </span>
                ) : (
                  <span
                    className={`flex-none font-semibold ${comes ? 'text-[#2F6B4F]' : 'text-[#6B635E]'}`}
                  >
                    {comes
                      ? 'Viene'
                      : g.rsvpStatus === 'DECLINED'
                        ? 'No viene'
                        : 'Sin respuesta'}
                  </span>
                )}
              </div>
              {comes &&
                details(g).map((d) => (
                  <div key={d} className="break-words text-[#3D3734]">
                    {d}
                  </div>
                ))}
            </li>
          );
        })}
      </ul>
      {view.group.responseNote && (
        <p className="m-0 text-base leading-relaxed break-words whitespace-pre-line text-[#3D3734]">
          <span className="font-semibold">
            {isSolo(view) ? 'Tu' : 'Vuestro'} mensaje:
          </span>{' '}
          {view.group.responseNote}
        </p>
      )}
    </>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="m-0 rounded-xl bg-[#FBEBCB] px-4 py-3 text-base font-semibold text-[#5C3D05]">
      {children}
    </p>
  );
}

function Closed({ solo }: { solo: boolean }) {
  return (
    <p className="m-0 rounded-xl bg-[#F4E7EB] px-3.5 py-3 text-base font-medium text-[#8C3B55]">
      El plazo para confirmar ya ha terminado.{' '}
      {solo
        ? 'Si necesitas cambiar algo, escribe a los novios.'
        : 'Si necesitáis cambiar algo, escribid a los novios.'}
    </p>
  );
}
