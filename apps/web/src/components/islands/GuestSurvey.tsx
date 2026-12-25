import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { fileUrl } from '../../lib/album';
import {
  fetchSurvey,
  sendSurvey,
  SurveyError,
  type GuestSurvey as Survey,
  type SurveyAnswers,
  type SurveyQuestion,
} from '../../lib/surveys';
import { Icon, Message, primary, readToken } from './AlbumParts';
import { StarPicker } from './Stars';

// La encuesta de un invitado: /encuesta#<código>, el enlace del correo.

const token = readToken();

// Lo que lleva a medias, por si recarga o se le cierra el navegador. Solo en
// esta pestaña, y se borra al enviar.
const DRAFT = `unaly-encuesta-${token.slice(-16)}`;
const readDraft = (): SurveyAnswers | null => {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null');
  } catch {
    return null;
  }
};
const saveDraft = (answers: SurveyAnswers | null) => {
  try {
    if (answers) sessionStorage.setItem(DRAFT, JSON.stringify(answers));
    else sessionStorage.removeItem(DRAFT);
  } catch {
    // Sin almacenamiento (modo privado) se sigue sin borrador.
  }
};

type State =
  | { phase: 'loading' }
  | { phase: 'missing' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; survey: Survey };

export default function GuestSurvey() {
  const [state, setState] = useState<State>({ phase: 'loading' });

  const load = useCallback(async () => {
    try {
      if (!token) throw new SurveyError(404, '');
      setState({ phase: 'ready', survey: await fetchSurvey(token) });
    } catch (e) {
      setState(
        e instanceof SurveyError && e.status === 404
          ? { phase: 'missing' }
          : { phase: 'error', message: (e as Error).message },
      );
    }
  }, []);
  useEffect(() => void load(), [load]);

  if (state.phase === 'loading')
    return (
      <p role="status" className="p-7 text-center text-[#3D3734]">
        Abriendo la encuesta…
      </p>
    );
  if (state.phase === 'missing')
    return (
      <Message title="Este enlace no funciona">
        Ábrelo otra vez desde el correo que te llegó. Puede que la encuesta ya
        no exista.
      </Message>
    );
  if (state.phase === 'error')
    return (
      <Message
        title="No se ha podido abrir"
        onRetry={() => {
          setState({ phase: 'loading' });
          void load();
        }}
      >
        {state.message}
      </Message>
    );
  const { survey } = state;
  if (survey.state !== 'OPEN')
    return (
      <Message
        title={
          survey.state === 'CLOSED'
            ? 'La encuesta está cerrada'
            : 'Todavía es pronto'
        }
      >
        {survey.state === 'CLOSED'
          ? `Ya no se pueden mandar respuestas sobre la boda de ${survey.coupleNames}. Gracias igualmente.`
          : `Podrás contestar cuando pase la boda de ${survey.coupleNames}.`}
      </Message>
    );
  return <Open survey={survey} />;
}

const NUMBERS = ['Una', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete'];

/** "Tres preguntas sobre la boda de Lucía y Marcos." */
function intro(survey: Survey): string {
  const n = survey.questions.filter((q) => !q.isMessage).length;
  const about = `sobre la boda de ${survey.coupleNames}.`;
  if (!n) return `Cuéntanos algo ${about}`;
  return `${NUMBERS[n - 1] ?? n} ${n === 1 ? 'pregunta' : 'preguntas'} ${about}`;
}

const filled = (v: string | number | undefined) =>
  typeof v === 'string' ? v.trim() !== '' : v !== undefined;

function Open({ survey }: { survey: Survey }) {
  const [answers, setAnswers] = useState<SurveyAnswers>(
    () => readDraft() ?? survey.answers ?? {},
  );
  const [changing, setChanging] = useState(!!survey.answers);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const message = survey.questions.find((q) => q.isMessage);
  const missing = survey.questions.filter(
    (q) => q.required && !filled(answers[q.key]),
  );
  const ready =
    survey.questions.every((q) => !q.required || filled(answers[q.key])) &&
    survey.questions.some((q) => filled(answers[q.key]));

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [done]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      await sendSurvey(token, answers);
      saveDraft(null);
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (done)
    return (
      <main className="mx-auto flex min-h-svh max-w-[560px] flex-col justify-center gap-4 px-6 text-[#1F1B1A]">
        <span className="flex size-14 items-center justify-center rounded-full bg-[#E4F0E9] text-[#235340]">
          <Icon name="check" size={28} />
        </span>
        <h1
          role="status"
          className="m-0 text-[30px] leading-tight font-black tracking-[-0.02em]"
        >
          {changing ? 'Cambios guardados' : `Gracias, ${survey.firstName}`}
        </h1>
        <p className="m-0 text-[17px] leading-normal text-[#3D3734]">
          {message && filled(answers[message.key])
            ? `${survey.coupleNames} ya tienen tu mensaje.`
            : 'Tus respuestas ayudan a la finca y a la organización a mejorar.'}
        </p>
        {survey.albumUrl && (
          <a href={survey.albumUrl} className={`${primary} no-underline`}>
            Ver las fotos de la boda
          </a>
        )}
        <button
          type="button"
          onClick={() => {
            setChanging(true);
            setDone(false);
          }}
          className="min-h-11 text-left text-base font-extrabold text-[#8C3B55]"
        >
          Cambiar mis respuestas
        </button>
      </main>
    );

  return (
    <form
      onSubmit={send}
      className="mx-auto flex min-h-svh max-w-[560px] flex-col text-[#1F1B1A]"
    >
      <main className="flex-1">
        {survey.coverUrl && (
          <img
            src={fileUrl(survey.coverUrl)}
            alt=""
            className="block h-[150px] w-full object-cover sm:h-[220px]"
          />
        )}
        <div className="flex flex-col gap-[18px] px-5 pt-5 pb-6">
          <div>
            <h1 className="m-0 text-[27px] leading-[1.15] font-black tracking-[-0.02em] break-words">
              {survey.firstName}, ¿qué tal la boda?
            </h1>
            <p className="mt-1.5 mb-0 text-base leading-normal text-[#3D3734]">
              {changing
                ? 'Ya contestaste. Puedes cambiar lo que quieras.'
                : intro(survey)}
            </p>
          </div>
          {survey.questions.map((q) => (
            <Question
              key={q.key}
              question={q}
              value={answers[q.key]}
              onChange={(v) => {
                const next = { ...answers, [q.key]: v };
                setAnswers(next);
                saveDraft(next);
              }}
            />
          ))}
        </div>
      </main>
      <div className="sticky bottom-0 flex flex-col gap-2.5 border-t border-[#E7E2DC] bg-white px-5 pt-3 pb-6">
        <p className="m-0 text-sm leading-snug text-[#3D3734]">
          La finca y la organización ven las notas sin tu nombre.{' '}
          <a
            href="/legal/privacidad"
            target="_blank"
            rel="noreferrer"
            className="font-bold text-[#8C3B55] underline"
          >
            Privacidad
          </a>
        </p>
        {missing.length > 0 && missing.length < survey.questions.length && (
          <p role="status" className="m-0 text-[15px] font-bold">
            Para enviar falta: {missing.map((q) => q.label).join(', ')}
          </p>
        )}
        {error && (
          <p role="alert" className="m-0 text-[15px] font-bold text-[#A32E2E]">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={!ready || busy}
          className="min-h-[50px] w-full rounded-xl bg-[#8C3B55] text-base font-extrabold text-white disabled:cursor-not-allowed disabled:bg-[#E7E2DC] disabled:text-[#5C544F]"
        >
          {busy ? 'Enviando…' : 'Enviar'}
        </button>
      </div>
    </form>
  );
}

const heading = 'text-[17px] leading-tight font-extrabold';

function Question({
  question: q,
  value,
  onChange,
}: {
  question: SurveyQuestion;
  value: string | number | undefined;
  onChange: (value: string | number) => void;
}) {
  if (q.kind === 'TEXT')
    return (
      <label className={`flex flex-col gap-2 ${heading}`}>
        {q.label}
        <textarea
          rows={3}
          maxLength={2000}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className="block w-full rounded-xl border border-[#D9D2CA] bg-white px-3.5 py-3 text-base leading-normal font-medium"
        />
        <span className="text-sm font-medium text-[#6B635E]">
          {!q.required && 'Opcional. '}
          {q.isMessage
            ? 'Solo lo leen ellos, con tu nombre.'
            : 'Lo lee la organización, sin tu nombre.'}
        </span>
      </label>
    );
  return (
    <div>
      <div className={heading}>
        {q.label}
        {!q.required && (
          <span className="text-sm font-medium text-[#6B635E]">
            {' '}
            (opcional)
          </span>
        )}
      </div>
      {q.kind === 'STARS' ? (
        <StarPicker
          label={q.label}
          value={typeof value === 'number' ? value : null}
          onPick={onChange}
        />
      ) : (
        <div role="group" aria-label={q.label} className="mt-2 flex gap-2">
          {(
            [
              ['yes', 'Sí'],
              ['no', 'No'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={value === v}
              onClick={() => onChange(v)}
              className="min-h-12 min-w-20 rounded-xl border border-[#D9D2CA] bg-white px-4 text-base font-bold aria-pressed:border-[#8C3B55] aria-pressed:bg-[#8C3B55] aria-pressed:text-white"
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
