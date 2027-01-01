import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  agreementClient,
  AgreementError,
  type Agreement,
  type AgreementItem,
  type Section,
} from '../../lib/agreement';
import { dayAndYear, euros, longDay } from '../../lib/venue-offer';
import { Icon, Message, readToken } from './AlbumParts';

// Lo que la pareja ha apuntado que acordó con un proveedor: /acuerdo#<código>.
// Lo abre desde WhatsApp, sin cuenta, y dice que sí o qué cambiaría.

const token = readToken();
const api = agreementClient(token);

type State =
  | { phase: 'loading' }
  | { phase: 'missing' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; agreement: Agreement };

/** Lo que va contestando: sí, o qué cambiaría. */
type Draft = Record<string, { answer: 'OK' | 'CHANGE'; note: string }>;

const TITLES: Record<Section, string> = {
  INCLUDED: 'Qué incluye',
  EXTRA: 'Se paga aparte',
  DEADLINE: 'Pagos y fechas',
  OTHER: 'Otras condiciones',
};
const SECTIONS = Object.keys(TITLES) as Section[];

const input =
  'w-full rounded-[12px] border border-[#8A8079] bg-white px-3.5 text-base font-medium text-[#1F1B1A]';
const choice =
  'min-h-11 flex-1 rounded-[12px] border px-3 text-[15px] font-bold';

/** "30 de diciembre de 2026 a las 13:20", en su hora. */
const moment = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const failure = (e: unknown) =>
  e instanceof Error ? e.message : 'Algo ha fallado. Inténtalo otra vez.';

const draftOf = (a: Agreement): Draft =>
  Object.fromEntries(
    a.items
      .filter((i) => i.answer)
      .map((i) => [i.id, { answer: i.answer!, note: i.answerNote ?? '' }]),
  );

export default function SupplierAgreement() {
  const [state, setState] = useState<State>({ phase: 'loading' });
  const load = useCallback(async () => {
    try {
      if (!token) throw new AgreementError(404, '');
      setState({ phase: 'ready', agreement: await api.view() });
    } catch (e) {
      setState(
        e instanceof AgreementError && e.status === 404
          ? { phase: 'missing' }
          : { phase: 'error', message: failure(e) },
      );
    }
  }, []);
  useEffect(() => void load(), [load]);

  if (state.phase === 'loading')
    return (
      <p role="status" className="p-7 text-center text-[#3D3734]">
        Abriendo el acuerdo…
      </p>
    );
  if (state.phase === 'missing')
    return (
      <Message title="Este enlace no funciona">
        Puede que la pareja haya borrado el acuerdo. Pídele el enlace otra vez.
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
  return (
    <Sheet
      key={`${state.agreement.revision} ${state.agreement.state}`}
      agreement={state.agreement}
      onAgreement={(agreement) => setState({ phase: 'ready', agreement })}
    />
  );
}

function Sheet({
  agreement: a,
  onAgreement,
}: {
  agreement: Agreement;
  onAgreement: (a: Agreement) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(a));
  const [note, setNote] = useState(a.supplierNote ?? '');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  // Después de pedir cambios se queda como está hasta que quiera retocarlo.
  const [editing, setEditing] = useState(a.state === 'SENT');
  const problemRef = useRef<HTMLParagraphElement>(null);

  const waiting = a.items.filter((i) => !draft[i.id]);
  const asks =
    !!note.trim() || a.items.some((i) => draft[i.id]?.answer === 'CHANGE');

  const fail = (text: string) => {
    setProblem(text);
    requestAnimationFrame(() =>
      problemRef.current?.scrollIntoView({ block: 'center' }),
    );
  };

  async function send(e: FormEvent) {
    e.preventDefault();
    if (waiting.length)
      return fail(
        waiting.length === 1
          ? `Falta contestar a «${waiting[0].text}».`
          : `Faltan ${waiting.length} cosas por contestar.`,
      );
    const empty = a.items.find(
      (i) => draft[i.id].answer === 'CHANGE' && !draft[i.id].note.trim(),
    );
    if (empty) return fail(`Escribe qué cambiarías de «${empty.text}».`);
    if (!name.trim()) return fail('Escribe tu nombre.');
    setBusy(true);
    setProblem('');
    try {
      onAgreement(
        await api.answer({
          revision: a.revision,
          name: name.trim(),
          answers: a.items.map((i) => ({
            itemId: i.id,
            answer: draft[i.id].answer,
            ...(draft[i.id].answer === 'CHANGE' && {
              note: draft[i.id].note.trim(),
            }),
          })),
          ...(note.trim() && { note: note.trim() }),
        }),
      );
      window.scrollTo({ top: 0 });
    } catch (err) {
      // Lo han cambiado mientras contestaba: que vea lo nuevo.
      if (err instanceof AgreementError && err.status === 409) {
        const now = await api.view().catch(() => null);
        if (now) onAgreement(now);
      }
      fail(failure(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void send(e)}
      noValidate
      className="mx-auto flex min-h-svh max-w-[620px] flex-col text-[#1F1B1A]"
    >
      <header className="bg-[#8C3B55] px-5 py-5 text-white">
        <p className="m-0 text-[15px]">
          Boda de {a.coupleNames}
          {a.date && ` · ${longDay(a.date)}`}
        </p>
        <h1 className="m-0 mt-1 text-[26px] leading-[1.15] font-extrabold tracking-[-0.02em]">
          Lo acordado con {a.name}
        </h1>
      </header>
      <main className="flex flex-1 flex-col gap-5 p-5">
        <Status agreement={a} />
        {a.totalCents !== null && (
          <p className="m-0 flex items-baseline justify-between gap-4 rounded-[16px] border border-[#E7E2DC] bg-white px-4 py-3.5">
            <span className="font-bold">Total, con IVA</span>
            <strong className="text-2xl font-extrabold">
              {euros(a.totalCents)}
            </strong>
          </p>
        )}
        {SECTIONS.map((s) => {
          const items = a.items.filter((i) => i.section === s);
          return (
            items.length > 0 && (
              <section key={s}>
                <h2 className="m-0 mb-2 text-lg font-extrabold">{TITLES[s]}</h2>
                <ul className="m-0 list-none rounded-[16px] border border-[#E7E2DC] bg-white p-0">
                  {items.map((i) => (
                    <Item
                      key={i.id}
                      item={i}
                      state={a.state}
                      editing={editing}
                      draft={draft[i.id]}
                      onDraft={(d) => {
                        setProblem('');
                        setDraft((all) => ({ ...all, [i.id]: d }));
                      }}
                    />
                  ))}
                </ul>
              </section>
            )
          );
        })}
        {editing ? (
          <>
            {waiting.length > 1 && (
              <button
                type="button"
                className="min-h-12 rounded-[12px] border border-[#8C3B55] bg-white px-4 text-base font-bold text-[#8C3B55]"
                onClick={() => {
                  setProblem('');
                  setDraft((all) => ({
                    ...Object.fromEntries(
                      a.items.map((i) => [
                        i.id,
                        { answer: 'OK' as const, note: '' },
                      ]),
                    ),
                    ...all,
                  }));
                }}
              >
                {waiting.length === a.items.length
                  ? 'Todo es correcto'
                  : 'Lo demás es correcto'}
              </button>
            )}
            <label className="flex flex-col gap-1.5 text-[15px] font-bold">
              ¿Falta algo? (opcional)
              <textarea
                className={`${input} min-h-20 py-3`}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-[15px] font-bold">
              Tu nombre
              <input
                className={`${input} min-h-12`}
                autoComplete="name"
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <p
              ref={problemRef}
              role="alert"
              className={
                problem
                  ? 'm-0 rounded-[12px] bg-[#FBEFD9] px-4 py-3 text-[15px] font-bold text-[#7A470C]'
                  : 'm-0'
              }
            >
              {problem}
            </p>
            <button
              type="submit"
              disabled={busy}
              className="min-h-12 rounded-[12px] border-0 bg-[#8C3B55] px-5 text-base font-extrabold text-white disabled:opacity-60"
            >
              {busy
                ? 'Enviando…'
                : asks
                  ? 'Mandar los cambios a la pareja'
                  : 'Confirmar el acuerdo'}
            </button>
          </>
        ) : (
          a.state === 'ASKED' && (
            <button
              type="button"
              className="min-h-12 rounded-[12px] border border-[#D9D2CA] bg-white px-4 text-base font-bold"
              onClick={() => setEditing(true)}
            >
              Cambiar mi respuesta
            </button>
          )
        )}
        <p className="m-0 text-sm text-[#5C544F]">
          Queda guardado tu nombre, la fecha y lo que pone aquí. Sirve para
          tenerlo por escrito; no es una firma ni sustituye al contrato. Lo ve
          la pareja. Más en la{' '}
          <a
            href="/legal/privacidad"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            política de privacidad
          </a>
          .
        </p>
      </main>
    </form>
  );
}

function Status({ agreement: a }: { agreement: Agreement }) {
  const box = 'm-0 rounded-[12px] px-4 py-3 text-[15px]';
  if (a.state === 'AGREED')
    return (
      <p
        role="status"
        className={`${box} flex gap-2.5 bg-[#E3F1E7] font-bold text-[#1F5133]`}
      >
        <Icon name="check" />
        <span>
          Confirmado por {a.confirmedBy}
          {a.confirmedAt && ` el ${moment(a.confirmedAt)}`}. Puedes volver a
          este enlace cuando quieras.
        </span>
      </p>
    );
  if (a.state === 'CHANGED')
    return (
      <p
        role="status"
        className={`${box} bg-[#FBEFD9] font-bold text-[#7A470C]`}
      >
        La pareja está cambiando algo. Cuando termine te lo mandará otra vez;
        esto es lo último que te mandó.
      </p>
    );
  if (a.state === 'ASKED')
    return (
      <div role="status" className={`${box} bg-[#FBEFD9] text-[#7A470C]`}>
        <strong>La pareja ya tiene los cambios que has pedido.</strong>
        <br />
        Cuando los revise te mandará este enlace otra vez.
        {a.supplierNote && <p className="m-0 mt-2">«{a.supplierNote}»</p>}
      </div>
    );
  return (
    <p className="m-0 text-base">
      {a.sentBy} te lo manda para comprobar que os habéis entendido. Di si cada
      cosa es correcta o qué cambiarías.
    </p>
  );
}

function Item({
  item: i,
  state,
  editing,
  draft,
  onDraft,
}: {
  item: AgreementItem;
  state: Agreement['state'];
  editing: boolean;
  draft: Draft[string] | undefined;
  onDraft: (d: Draft[string]) => void;
}) {
  const details = [
    i.amountCents !== null && euros(i.amountCents),
    i.dueDate && dayAndYear(i.dueDate),
  ].filter(Boolean);
  const set = (answer: 'OK' | 'CHANGE') =>
    onDraft({ answer, note: draft?.note ?? '' });
  return (
    <li className="border-t border-[#E7E2DC] px-4 py-3.5 first:border-t-0">
      <p className="m-0 text-base font-bold break-words whitespace-pre-line">
        {i.text}
      </p>
      {details.length > 0 && (
        <p className="m-0 mt-0.5 font-extrabold text-[#8C3B55]">
          {details.join(' · ')}
        </p>
      )}
      {i.source && (
        <p className="m-0 mt-0.5 text-sm break-words text-[#5C544F]">
          {i.source}
        </p>
      )}
      {i.unclear && (
        <p className="m-0 mt-1.5 inline-block rounded-full bg-[#FBEFD9] px-2.5 py-0.5 text-sm font-bold text-[#7A470C]">
          Hablado, sin confirmar
        </p>
      )}
      {editing ? (
        <>
          <div
            role="group"
            aria-label={i.text}
            className="mt-2.5 flex flex-wrap gap-2"
          >
            <button
              type="button"
              aria-pressed={draft?.answer === 'OK'}
              className={`${choice} ${draft?.answer === 'OK' ? 'border-[#2C6B45] bg-[#2C6B45] text-white' : 'border-[#8A8079] bg-white text-[#1F1B1A]'}`}
              onClick={() => set('OK')}
            >
              Correcto
            </button>
            <button
              type="button"
              aria-pressed={draft?.answer === 'CHANGE'}
              className={`${choice} ${draft?.answer === 'CHANGE' ? 'border-[#7A470C] bg-[#7A470C] text-white' : 'border-[#8A8079] bg-white text-[#1F1B1A]'}`}
              onClick={() => set('CHANGE')}
            >
              Cambiar esto
            </button>
          </div>
          {draft?.answer === 'CHANGE' && (
            <textarea
              aria-label={`Qué cambiarías de «${i.text}»`}
              placeholder="Qué cambiarías"
              className={`${input} mt-2.5 min-h-20 py-3`}
              maxLength={1000}
              autoFocus={!draft.note}
              value={draft.note}
              onChange={(e) =>
                onDraft({ answer: 'CHANGE', note: e.target.value })
              }
            />
          )}
        </>
      ) : (
        state === 'ASKED' && (
          <p
            className={`m-0 mt-1.5 text-[15px] font-bold ${i.answer === 'CHANGE' ? 'text-[#7A470C]' : 'text-[#1F5133]'}`}
          >
            {i.answer === 'CHANGE'
              ? `Has pedido: «${i.answerNote}»`
              : 'Correcto'}
          </p>
        )
      )}
    </li>
  );
}
