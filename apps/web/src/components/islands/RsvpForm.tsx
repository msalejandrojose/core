import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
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
        dietaryNotes: g.dietaryNotes ?? '',
        needsBus: g.needsBus,
        allergenIds: g.allergenIds,
      };
    }
    setAnswers(a);
    setPlusOnes(
      v.guests
        .filter((g) => g.isPlusOne)
        .map((g, i) => ({
          key: i,
          firstName: g.firstName,
          lastName: g.lastName ?? '',
          ageGroup: g.ageGroup,
          dietaryNotes: g.dietaryNotes ?? '',
          allergenIds: g.allergenIds,
        })),
    );
    setNote(v.group.responseNote ?? '');
  }

  useEffect(() => {
    if (!token) {
      setLoadError('Falta el código de la invitación en el enlace.');
      setPhase('error');
      return;
    }
    fetchRsvp(token)
      .then((v) => {
        load(v);
        setPhase(v.group.respondedAt ? 'done' : 'intro');
      })
      .catch((err: unknown) => {
        setLoadError(
          err instanceof RsvpError && err.status === 404
            ? 'Este enlace de invitación no es válido. Pide a los novios que te lo vuelvan a enviar.'
            : 'No hemos podido cargar la invitación. Revisa tu conexión e inténtalo de nuevo.',
        );
        setPhase('error');
      });
  }, [token]);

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
          <h1 className="m-0 text-[26px] font-extrabold tracking-[-0.025em]">
            Algo no ha ido bien
          </h1>
          <p className="m-0 max-w-sm text-base leading-relaxed text-[#3D3734]">
            {loadError}
          </p>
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

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (invited.some((g) => answers[g.id]?.attending == null)) {
      setError(
        invited.length === 1
          ? 'Dinos si vienes o no.'
          : 'Dinos si viene o no cada persona.',
      );
      return;
    }
    if (plusOnes.some((p) => !p.firstName.trim())) {
      setError('Escribe el nombre de cada acompañante.');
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
              firstName: p.firstName.trim(),
              lastName: p.lastName.trim() || null,
              ageGroup: p.ageGroup,
              dietaryNotes: p.dietaryNotes.trim() || null,
              needsBus: false,
              allergenIds: p.allergenIds,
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

  if (phase === 'intro') {
    return (
      <Screen>
        <div className="flex min-h-svh flex-col">
          <header className="relative flex flex-col gap-3.5 overflow-hidden bg-[#8C3B55] px-7 pt-14 pb-10 text-white">
            <svg
              width="220"
              height="220"
              viewBox="0 0 24 24"
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="0.6"
              aria-hidden="true"
              className="absolute -top-8 -right-12"
            >
              <circle cx="9" cy="13" r="5.5" />
              <circle cx="15" cy="13" r="5.5" />
            </svg>
            <div className="text-[13px] font-semibold tracking-[0.04em] opacity-85">
              Hola, {view.group.name}
            </div>
            <h1 className="m-0 text-[44px] leading-[1.02] font-extrabold tracking-[-0.035em] text-balance">
              {w.coupleNames.replace(' y ', ' & ')}
            </h1>
            <p className="m-0 text-base leading-normal opacity-90">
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
                <div className="text-[22px] font-extrabold">
                  {days === 0 ? '¡Hoy!' : days}
                </div>
                {days > 0 && (
                  <div className="text-[11px] opacity-85">
                    {days === 1 ? 'día' : 'días'}
                  </div>
                )}
              </div>
            )}
          </header>
          <div className="flex flex-1 flex-col gap-4 px-6 pt-6 pb-8">
            <p className="m-0 text-base leading-relaxed text-[#3D3734]">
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
              className="mt-auto min-h-[52px] rounded-[14px] bg-[#8C3B55] text-base font-bold text-white disabled:opacity-50"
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
    return (
      <Screen>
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
          <h1 className="m-0 text-[28px] font-extrabold tracking-[-0.025em]">
            {going.length ? '¡Gracias!' : 'Gracias por avisarnos'}
          </h1>
          <p className="m-0 max-w-[320px] text-base leading-relaxed text-[#3D3734]">
            {going.length
              ? `Tenemos ${going.length === 1 ? 'tu sitio reservado' : `${going.length} sitios reservados`}. Os escribiremos unos días antes con todos los detalles.`
              : 'Os echaremos de menos. Si cambian vuestros planes, podéis volver a este enlace y cambiar la respuesta.'}
          </p>
          {going.length > 0 && (
            <ul className="m-0 w-full max-w-[320px] list-none rounded-2xl border border-[#E7E2DC] bg-white px-4 py-1 text-left">
              {going.map((g) => (
                <li
                  key={g.id}
                  className="border-b border-[#F1EEEA] py-3 text-[15px] font-semibold last:border-b-0"
                >
                  {g.firstName} {g.lastName ?? ''}
                </li>
              ))}
            </ul>
          )}
          {view.isOpen ? (
            <button
              type="button"
              onClick={() => setPhase('form')}
              className="min-h-12 px-4 text-[15px] font-semibold text-[#8C3B55]"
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
    <Screen>
      <form
        onSubmit={submit}
        className="flex flex-col gap-6 px-6 pt-6 pb-10"
        noValidate
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setPhase(view.group.respondedAt ? 'done' : 'intro')}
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
            <h1 className="m-0 text-[22px] font-extrabold tracking-[-0.02em]">
              Vuestra confirmación
            </h1>
          </div>
        </div>

        {invited.map((g) => {
          const a = answers[g.id];
          return (
            <fieldset
              key={g.id}
              className="m-0 flex flex-col gap-3 rounded-2xl border border-[#E7E2DC] bg-white p-4"
            >
              <legend className="sr-only">
                {g.firstName} {g.lastName ?? ''}
              </legend>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[17px] font-bold">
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
              {a.attending && (
                <>
                  <Allergens
                    all={view.allergens}
                    value={a.allergenIds}
                    onChange={(allergenIds) => setAnswer(g.id, { allergenIds })}
                  />
                  <label className="flex flex-col gap-1.5 text-sm font-semibold">
                    Otras intolerancias o menú especial
                    <input
                      type="text"
                      className={field}
                      placeholder="Por ejemplo: vegetariano"
                      value={a.dietaryNotes}
                      maxLength={500}
                      onChange={(e) =>
                        setAnswer(g.id, { dietaryNotes: e.target.value })
                      }
                    />
                  </label>
                  <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-sm font-semibold">
                    Usaré el autobús
                    <input
                      type="checkbox"
                      checked={a.needsBus}
                      onChange={(e) =>
                        setAnswer(g.id, { needsBus: e.target.checked })
                      }
                      className="m-0 size-[22px] accent-[#8C3B55]"
                    />
                  </label>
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
                      allergenIds: [],
                    },
                  ])
                }
                className="min-h-12 rounded-xl border border-dashed border-[#C9BFB7] bg-white text-[15px] font-semibold text-[#3D3734]"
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

        {error && (
          <div role="alert" className="text-sm font-semibold text-[#8C3B55]">
            {error}
          </div>
        )}
        <button
          type="submit"
          disabled={sending}
          className="min-h-[52px] rounded-[14px] bg-[#8C3B55] text-base font-bold text-white disabled:opacity-60"
        >
          {sending ? 'Enviando…' : 'Enviar confirmación'}
        </button>
      </form>
    </Screen>
  );
}

function Screen({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto min-h-svh w-full max-w-[480px] bg-[#F7F5F2] font-[Plus_Jakarta_Sans_Variable,system-ui,sans-serif] text-[#1F1B1A]">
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
      className={`min-h-[52px] rounded-xl border text-[15px] font-bold ${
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
