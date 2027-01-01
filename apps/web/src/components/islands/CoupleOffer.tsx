import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import {
  dayAndYear,
  euros,
  longDay,
  OfferError,
  offerClient,
  shortDay,
  type CoupleOffer as Offer,
  type OfferLine,
} from '../../lib/venue-offer';
import { Icon, Message, readToken } from './AlbumParts';

// El presupuesto que ve la pareja: /presupuesto#<código>. Lo abren desde
// WhatsApp o el correo, sin cuenta. Con «?vista=finca» lo mira la finca.

const token = readToken();
const api = offerClient(
  token,
  new URLSearchParams(window.location.search).get('vista') === 'finca',
);

type State =
  | { phase: 'loading' }
  | { phase: 'missing' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; offer: Offer };
type Step = 'offer' | 'who' | 'code' | 'done' | 'interested' | 'ask' | 'save';

const main =
  'flex min-h-12 w-full items-center justify-center rounded-[12px] bg-[#2F5A8C] px-5 text-base font-extrabold text-white disabled:bg-[#E7E2DC] disabled:text-[#5C544F]';
const second =
  'flex min-h-12 w-full items-center justify-center rounded-[12px] border border-[#D9D2CA] bg-white px-4 text-[15px] font-bold text-[#1F1B1A] disabled:opacity-60';
const link =
  'min-h-11 border-0 bg-transparent p-0 text-left text-[15px] font-bold text-[#2F5A8C]';
const input =
  'min-h-[46px] w-full rounded-[12px] border border-[#8A8079] bg-white px-3.5 text-base font-medium text-[#1F1B1A]';
const h1 =
  'm-0 text-[27px] leading-[1.15] font-extrabold tracking-[-0.02em] outline-none';

const failure = (e: unknown) =>
  e instanceof Error ? e.message : 'Algo ha fallado. Inténtalo otra vez.';

export default function CoupleOffer() {
  const [state, setState] = useState<State>({ phase: 'loading' });
  const load = useCallback(async () => {
    try {
      if (!token) throw new OfferError(404, '');
      setState({ phase: 'ready', offer: await api.view() });
    } catch (e) {
      setState(
        e instanceof OfferError && e.status === 404
          ? { phase: 'missing' }
          : { phase: 'error', message: failure(e) },
      );
    }
  }, []);
  useEffect(() => void load(), [load]);

  if (state.phase === 'loading')
    return (
      <p role="status" className="p-7 text-center text-[#3D3734]">
        Abriendo el presupuesto…
      </p>
    );
  if (state.phase === 'missing')
    return (
      <Message title="Este enlace no funciona">
        Puede que la finca haya borrado el presupuesto. Pedidle el enlace otra
        vez.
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
    <Open
      offer={state.offer}
      onOffer={(offer) => setState({ phase: 'ready', offer })}
    />
  );
}

function Open({
  offer: o,
  onOffer,
}: {
  offer: Offer;
  onOffer: (o: Offer) => void;
}) {
  const [step, setStep] = useState<Step>(
    o.state === 'SIGNED' ? 'done' : 'offer',
  );
  const [notice, setNotice] = useState('');
  const [signer, setSigner] = useState({
    name: '',
    idNumber: '',
    email: '',
    accepted: false,
  });
  const go = (next: Step) => {
    setNotice('');
    setStep(next);
  };

  // Cada paso empieza por arriba y con el foco en su título.
  const page = useRef<HTMLElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    window.scrollTo({ top: 0 });
    page.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, [step]);

  /** Lo que ya no vale (lo han cambiado, caducó…) vuelve al presupuesto. */
  async function changed(e: unknown): Promise<boolean> {
    if (!(e instanceof OfferError) || e.status !== 409) return false;
    try {
      const now = await api.view();
      onOffer(now);
      setStep(now.state === 'SIGNED' ? 'done' : 'offer');
      setSigner((s) => ({ ...s, accepted: false }));
    } catch {
      setStep('offer');
    }
    setNotice(e.message);
    return true;
  }

  return (
    <div className="mx-auto flex min-h-svh max-w-[560px] flex-col text-[#1F1B1A]">
      <header className="flex items-center gap-3 bg-[#2F5A8C] px-5 py-3.5 text-white">
        <span
          aria-hidden="true"
          className="flex size-[38px] flex-none items-center justify-center rounded-[11px] bg-white text-sm font-extrabold text-[#2F5A8C]"
        >
          {initials(o.venueName)}
        </span>
        <span className="text-lg font-extrabold">{o.venueName}</span>
      </header>
      {o.preview && (
        <p className="m-0 bg-[#E5EDF7] px-5 py-2.5 text-sm font-bold text-[#234569]">
          Así lo ve la pareja. Desde aquí no se puede contestar.
        </p>
      )}
      <main ref={page} className="flex flex-1 flex-col">
        {notice && (
          <p
            role="alert"
            className="mx-5 mt-4 mb-0 rounded-[12px] bg-[#FBEFD9] px-4 py-3 text-[15px] font-bold text-[#7A470C]"
          >
            {notice}
          </p>
        )}
        {step === 'offer' && (
          <Sheet
            offer={o}
            go={go}
            onChanged={changed}
            onInterested={() => {
              onOffer({ ...o, state: 'INTERESTED' });
              go('interested');
            }}
          />
        )}
        {step === 'who' && (
          <Who
            offer={o}
            signer={signer}
            onSigner={setSigner}
            go={go}
            onChanged={changed}
          />
        )}
        {step === 'code' && (
          <Code
            offer={o}
            signer={signer}
            go={go}
            onChanged={changed}
            onSigned={(signed) => {
              onOffer(signed);
              go('done');
            }}
          />
        )}
        {step === 'done' && <Done offer={o} email={signer.email} go={go} />}
        {(step === 'interested' || step === 'ask') && (
          <Talk offer={o} interested={step === 'interested'} go={go} />
        )}
        {step === 'save' && <Save offer={o} go={go} />}
      </main>
    </div>
  );
}

/** "Finca El Olivar" → "EO" */
function initials(name: string): string {
  const words = name
    .replace(/^(finca|hacienda|masía|pazo)\s+/i, '')
    .split(/\s+/);
  return words
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
}

const math = (l: OfferLine) =>
  l.perGuest
    ? `${l.quantity} × ${euros(l.unitCents)}`
    : l.kind === 'SPACE'
      ? 'Espacio'
      : l.kind === 'EXTRA'
        ? 'Precio fijo'
        : '';

function Bottom({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 mt-auto flex flex-col gap-2.5 border-t border-[#E7E2DC] bg-white px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
  );
}

function Alert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="m-0 text-[15px] font-bold text-[#A3352B]">
      {children}
    </p>
  );
}

function Line({
  name,
  hint,
  children,
}: {
  name: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex justify-between gap-3.5 border-t border-[#E7E2DC] py-3 text-base">
      <span className="min-w-0 break-words">
        <span className="block font-bold">{name}</span>
        {hint && (
          <span className="block text-[15px] text-[#6B635E]">{hint}</span>
        )}
      </span>
      <span className="font-extrabold whitespace-nowrap">{children}</span>
    </div>
  );
}

function More({
  title,
  open,
  children,
}: {
  title: string;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={open} className="group border-t border-[#E7E2DC]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-base font-bold text-[#2F5A8C] [&::-webkit-details-marker]:hidden">
        {title}
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          className="flex-none group-open:rotate-180"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="flex flex-col gap-3 pb-3.5 text-[15px] leading-[1.55] break-words whitespace-pre-line">
        {children}
      </div>
    </details>
  );
}

function usePdf(offer: Offer) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function download() {
    setBusy(true);
    setError('');
    try {
      const url = URL.createObjectURL(await api.pdf());
      const a = document.createElement('a');
      a.href = url;
      a.download = `Presupuesto ${offer.venueName}${offer.signature ? ' (firmado)' : ''}.pdf`;
      a.click();
      // iOS lo abre en otra pestaña y necesita que la dirección siga viva.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError(failure(e));
    }
    setBusy(false);
  }
  return { busy, error, download };
}

// ── El presupuesto ───────────────────────────────────────────────────────

function Sheet({
  offer: o,
  go,
  onChanged,
  onInterested,
}: {
  offer: Offer;
  go: (s: Step) => void;
  onInterested: () => void;
  onChanged: (e: unknown) => Promise<boolean>;
}) {
  const pdf = usePdf(o);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const closed = o.state === 'EXPIRED' || o.state === 'CANCELLED';
  // Solo se contesta así desde la cuenta: ya lo tienen guardado.
  const answered = o.state === 'ACCEPTED' || o.state === 'DECLINED';
  const conditions = [o.cancellationText, o.paymentText].filter(Boolean);

  async function interested() {
    setBusy(true);
    setError('');
    try {
      await api.interested();
      onInterested();
    } catch (e) {
      if (!(await onChanged(e))) setError(failure(e));
      setBusy(false);
    }
  }

  return (
    <>
      <div className="px-5 pt-[22px] pb-5">
        <h1 tabIndex={-1} className={h1}>
          {o.coupleNames}, este es vuestro presupuesto
        </h1>
        <p className="mt-2 mb-0 text-base text-[#3D3734]">
          {o.date ? longDay(o.date) : 'Fecha por decidir'} · {o.guests}{' '}
          invitados
        </p>
        <div className="mt-[18px] mb-4">
          <div className="text-[42px] leading-[1.1] font-extrabold tracking-[-0.03em]">
            {euros(o.totalCents)}
          </div>
          <div className="mt-0.5 text-[15px] text-[#6B635E]">
            IVA incluido · {euros(Math.round(o.totalCents / o.guests))} por
            invitado
          </div>
        </div>
        {o.lines.map((l, i) => (
          <Line key={i} name={l.name} hint={math(l)}>
            {l.totalCents ? euros(l.totalCents) : 'Incluido'}
          </Line>
        ))}
        {o.discountCents > 0 && (
          <Line name="Descuento">{euros(-o.discountCents)}</Line>
        )}
        {o.lines
          .filter((l) => l.detail)
          .map((l) => (
            <More
              key={l.name}
              title={
                l.kind === 'FREE' ? 'Qué incluye' : `Qué lleva el ${l.name}`
              }
              open={l.kind === 'FREE'}
            >
              {l.detail}
            </More>
          ))}
        {conditions.length > 0 && (
          <More title="Condiciones">
            {conditions.map((c) => (
              <p key={c} className="m-0">
                {c}
              </p>
            ))}
          </More>
        )}
        <p className="mt-0 mb-0 border-t border-[#E7E2DC] pt-3.5 text-[15px] text-[#3D3734]">
          Válido hasta el {dayAndYear(o.validUntil)}.
        </p>
        {o.state !== 'CANCELLED' && (
          <button
            type="button"
            disabled={pdf.busy}
            onClick={() => void pdf.download()}
            className={link}
          >
            {pdf.busy ? 'Preparando el PDF…' : 'Descargar en PDF'}
          </button>
        )}
        {pdf.error && <Alert>{pdf.error}</Alert>}
      </div>
      <Bottom>
        {error && <Alert>{error}</Alert>}
        {closed ? (
          <div className="text-[15px] leading-[1.4] font-bold text-[#7A470C]">
            {o.state === 'EXPIRED'
              ? 'Este presupuesto ha caducado. Si os sigue interesando, decídselo a la finca.'
              : 'La finca ha anulado este presupuesto.'}
          </div>
        ) : o.asksSignature ? (
          <>
            <div className="text-[15px] leading-[1.4] text-[#3D3734]">
              Al firmar reserváis la fecha y os comprometéis a pagar{' '}
              {o.depositCents ? (
                <>
                  una señal de <strong>{euros(o.depositCents)}</strong>
                </>
              ) : (
                'el presupuesto'
              )}
              .
            </div>
            <button
              type="button"
              disabled={o.preview}
              onClick={() => go('who')}
              className={main}
            >
              Firmar y reservar
            </button>
          </>
        ) : answered ? (
          <div className="text-[15px] leading-[1.4] font-bold text-[#3D3734]">
            {o.state === 'ACCEPTED'
              ? 'Lo habéis aceptado. La finca os dirá cómo reservar la fecha.'
              : 'Le habéis dicho a la finca que no seguís. Podéis cambiarlo en vuestra cuenta.'}
          </div>
        ) : o.state === 'INTERESTED' ? (
          <div className="flex items-center gap-2 text-[15px] font-bold text-[#235340]">
            <Icon name="check" />
            La finca ya sabe que os interesa
          </div>
        ) : (
          <button
            type="button"
            disabled={o.preview || busy}
            onClick={() => void interested()}
            className={main}
          >
            {busy ? 'Enviando…' : 'Nos interesa'}
          </button>
        )}
        <button
          type="button"
          disabled={o.preview}
          onClick={() => go('ask')}
          className={second}
        >
          Preguntar a la finca
        </button>
        {!closed && !answered && (
          <button
            type="button"
            disabled={o.preview}
            onClick={() => go('save')}
            className={second}
          >
            Guardarlo en nuestra cuenta
          </button>
        )}
        {!closed && !answered && !o.asksSignature && (
          <div className="text-center text-[15px] text-[#3D3734]">
            Responder no os compromete a nada.
          </div>
        )}
      </Bottom>
    </>
  );
}

// ── Firma ────────────────────────────────────────────────────────────────

interface SignerForm {
  name: string;
  idNumber: string;
  email: string;
  accepted: boolean;
}

function TextField({
  label,
  hint,
  ...props
}: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1.5 text-[15px] font-bold">
      {label}
      <input {...props} className={input} />
      {hint && <span className="font-medium text-[#6B635E]">{hint}</span>}
    </label>
  );
}

function Who({
  offer: o,
  signer: s,
  onSigner,
  go,
  onChanged,
}: {
  offer: Offer;
  signer: SignerForm;
  onSigner: (s: SignerForm) => void;
  go: (s: Step) => void;
  onChanged: (e: unknown) => Promise<boolean>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready =
    s.name.trim() && s.idNumber.trim() && s.email.trim() && s.accepted;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { name, idNumber, email } = s;
      await api.code({
        revision: o.revision,
        name,
        idNumber,
        email: email.trim(),
      });
      go('code');
    } catch (err) {
      if (!(await onChanged(err))) setError(failure(err));
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      onChange={() => setError('')}
      className="flex flex-1 flex-col"
    >
      <div className="flex flex-col gap-[18px] px-5 pt-3.5 pb-5">
        <button type="button" onClick={() => go('offer')} className={link}>
          Volver al presupuesto
        </button>
        <h1 tabIndex={-1} className={`${h1} -mt-2.5`}>
          ¿Quién firma?
        </h1>
        <TextField
          label="Nombre y apellidos"
          autoComplete="name"
          required
          maxLength={160}
          value={s.name}
          onChange={(e) => onSigner({ ...s, name: e.target.value })}
        />
        <TextField
          label="DNI o NIE"
          hint="Si no tenéis, vale el pasaporte."
          autoCapitalize="characters"
          autoComplete="off"
          required
          maxLength={30}
          value={s.idNumber}
          onChange={(e) => onSigner({ ...s, idNumber: e.target.value })}
        />
        <TextField
          label="Correo"
          hint="Ahí os llega un código y la copia firmada."
          type="email"
          autoComplete="email"
          required
          maxLength={255}
          value={s.email}
          onChange={(e) => onSigner({ ...s, email: e.target.value })}
        />
        <label className="flex cursor-pointer items-start gap-3 py-1.5 text-base leading-[1.45]">
          <input
            type="checkbox"
            checked={s.accepted}
            onChange={(e) => onSigner({ ...s, accepted: e.target.checked })}
            className="m-0 size-6 flex-none accent-[#2F5A8C]"
          />
          <span>
            He leído y acepto el presupuesto de{' '}
            {euros(o.totalCents).replace(' ', '\u00a0')} y las condiciones de la
            finca.
          </span>
        </label>
        <div>
          <More title="Leer las condiciones">
            <p className="m-0">{o.cancellationText}</p>
            <p className="m-0">{o.paymentText}</p>
          </More>
        </div>
        <p className="m-0 text-sm text-[#5C544F]">
          Usamos estos datos para preparar la firma y guardar la prueba. Los reciben la finca y Unaly. Más en la{' '}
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
      </div>
      <Bottom>
        {error && <Alert>{error}</Alert>}
        <button type="submit" disabled={!ready || busy} className={main}>
          {busy ? 'Enviando…' : 'Enviarme el código'}
        </button>
      </Bottom>
    </form>
  );
}

function Code({
  offer: o,
  signer: s,
  go,
  onChanged,
  onSigned,
}: {
  offer: Offer;
  signer: SignerForm;
  go: (s: Step) => void;
  onChanged: (e: unknown) => Promise<boolean>;
  onSigned: (o: Offer) => void;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [again, setAgain] = useState('');

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setAgain('');
    try {
      await action();
      setBusy(false);
    } catch (e) {
      if (await onChanged(e)) return;
      setError(failure(e));
      setBusy(false);
    }
  }
  const resend = () =>
    run(async () => {
      await api.code({
        revision: o.revision,
        name: s.name,
        idNumber: s.idNumber,
        email: s.email.trim(),
      });
      setCode('');
      setAgain('Os hemos mandado otro. El anterior ya no vale.');
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => onSigned(await api.sign(o.revision, code)));
      }}
      className="flex flex-1 flex-col"
    >
      <div className="flex flex-col px-5 pt-3.5 pb-5">
        <button type="button" onClick={() => go('who')} className={link}>
          Volver
        </button>
        <h1 tabIndex={-1} className={`${h1} mt-2`}>
          Escribe el código
        </h1>
        <p className="mt-2 mb-4 text-base break-words text-[#3D3734]">
          Lo hemos enviado a {s.email.trim()}. Si no lo veis, mirad en el correo
          no deseado.
        </p>
        <input
          aria-label="Código de 6 cifras"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={(e) =>
            setCode(e.target.value.replace(/\D/g, '').slice(0, 6))
          }
          className={`${input} min-h-[60px] text-center text-[30px] font-extrabold tracking-[0.2em]`}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => void resend()}
          className={`${link} mt-2`}
        >
          Enviar otro código
        </button>
        <p role="status" className="m-0 text-[15px] text-[#235340]">
          {again}
        </p>
        <div className="mt-3">
          <Line name="Total">{euros(o.totalCents)}</Line>
          {o.depositCents && (
            <Line name="Señal para reservar">{euros(o.depositCents)}</Line>
          )}
        </div>
      </div>
      <Bottom>
        {error && <Alert>{error}</Alert>}
        <button
          type="submit"
          disabled={code.length < 6 || busy}
          className={main}
        >
          {busy ? 'Un momento…' : 'Firmar con obligación de pago'}
        </button>
      </Bottom>
    </form>
  );
}

function Tick() {
  return (
    <span className="flex size-14 items-center justify-center rounded-full bg-[#E4F0E9] text-[#235340]">
      <Icon name="check" size={26} />
    </span>
  );
}

function Done({
  offer: o,
  email,
  go,
}: {
  offer: Offer;
  /** Acaba de firmar aquí: se enseña entero. */
  email: string;
  go: (s: Step) => void;
}) {
  const pdf = usePdf(o);
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');
  const day = o.date ? shortDay(o.date) : '';

  async function copy() {
    setError('');
    try {
      await api.copy();
      setSent('Enviada. Mirad también en el correo no deseado.');
    } catch (e) {
      setError(failure(e));
    }
  }

  return (
    <div className="flex flex-1 flex-col justify-center gap-4 px-6 py-8">
      <Tick />
      <h1 tabIndex={-1} className={h1}>
        El {day} es vuestro
      </h1>
      <p className="m-0 text-[17px] leading-normal break-words text-[#3D3734]">
        Tenéis la copia firmada en {email.trim() || o.signature?.email}.
        {o.depositCents
          ? ` El siguiente paso es la señal de ${euros(o.depositCents)}.`
          : ''}
      </p>
      {o.paymentText && (
        <div className="rounded-[12px] border border-[#E7E2DC] bg-white px-4 py-3.5 text-[15px] leading-normal break-words whitespace-pre-line">
          {o.paymentText}
          {o.depositCents ? `\nConcepto: ${o.coupleNames}, ${day}` : ''}
        </div>
      )}
      {(pdf.error || error) && <Alert>{pdf.error || error}</Alert>}
      {o.signature?.canDownload && !pdf.error ? (
        <button
          type="button"
          disabled={pdf.busy}
          onClick={() => void pdf.download()}
          className={main}
        >
          {pdf.busy ? 'Preparando…' : 'Descargar la copia firmada'}
        </button>
      ) : sent ? (
        <p role="status" className="m-0 font-bold text-[#235340]">
          {sent}
        </p>
      ) : (
        <button
          type="button"
          disabled={o.preview}
          onClick={() => void copy()}
          className={main}
        >
          Mandar otra vez la copia al correo
        </button>
      )}
      <button
        type="button"
        disabled={o.preview}
        onClick={() => go('ask')}
        className={second}
      >
        Preguntar a la finca
      </button>
    </div>
  );
}

// ── Escribir a la finca ──────────────────────────────────────────────────

function Talk({
  offer: o,
  interested,
  go,
}: {
  offer: Offer;
  interested: boolean;
  go: (s: Step) => void;
}) {
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<'write' | 'busy' | 'sent'>('write');
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPhase('busy');
    setError('');
    try {
      await api.message(text.trim());
      setPhase('sent');
    } catch (err) {
      setError(failure(err));
      setPhase('write');
    }
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="flex flex-1 flex-col justify-center gap-4 px-6 py-8"
    >
      {interested && <Tick />}
      <h1 tabIndex={-1} className={h1}>
        {interested
          ? 'La finca ya sabe que os interesa'
          : 'Preguntar a la finca'}
      </h1>
      {phase === 'sent' ? (
        <p role="status" className="m-0 text-[17px] text-[#3D3734]">
          Mensaje enviado. Os contestará la finca.
        </p>
      ) : (
        <>
          <label className="flex flex-col gap-1.5 text-[15px] font-bold">
            {interested ? '¿Queréis decirle algo?' : 'Vuestro mensaje'}
            <textarea
              rows={4}
              maxLength={2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className={`${input} py-3`}
            />
          </label>
          {error && <Alert>{error}</Alert>}
          <button
            type="submit"
            disabled={!text.trim() || phase === 'busy'}
            className={main}
          >
            {phase === 'busy' ? 'Enviando…' : 'Enviar mensaje'}
          </button>
        </>
      )}
      {o.venuePhone && (
        <a
          href={`tel:${o.venuePhone.replace(/[^\d+]/g, '')}`}
          className="flex min-h-11 items-center text-[15px] font-bold text-[#2F5A8C]"
        >
          Llamar al {o.venuePhone}
        </a>
      )}
      <button
        type="button"
        onClick={() => go(o.state === 'SIGNED' ? 'done' : 'offer')}
        className={link}
      >
        {o.state === 'SIGNED' ? 'Volver' : 'Volver al presupuesto'}
      </button>
    </form>
  );
}

// ── Guardarlo en su cuenta ───────────────────────────────────────────────

function Save({ offer: o, go }: { offer: Offer; go: (s: Step) => void }) {
  const [email, setEmail] = useState('');
  const [phase, setPhase] = useState<'write' | 'busy' | 'sent'>('write');
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPhase('busy');
    setError('');
    try {
      await api.account(email.trim());
      setPhase('sent');
    } catch (err) {
      setError(failure(err));
      setPhase('write');
    }
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="flex flex-1 flex-col justify-center gap-4 px-6 py-8"
    >
      {phase === 'sent' && <Tick />}
      <h1 tabIndex={-1} className={h1}>
        {phase === 'sent' ? 'Mirad el correo' : 'Guardadlo y comparad fincas'}
      </h1>
      {phase === 'sent' ? (
        <p role="status" className="m-0 text-[17px] break-words text-[#3D3734]">
          Hemos mandado un enlace a {email.trim()}. Abridlo antes de 30 minutos
          y el presupuesto quedará en vuestra cuenta. Si no lo veis, mirad en el
          correo no deseado.
        </p>
      ) : (
        <>
          <p className="m-0 text-[17px] leading-normal text-[#3D3734]">
            Tened en el mismo sitio lo que os manda cada finca, sumadle los
            demás gastos y ved cuánto os cuesta la boda.
          </p>
          <TextField
            label="Vuestro correo"
            hint="Os llega un enlace para entrar, sin contraseña."
            type="email"
            autoComplete="email"
            required
            maxLength={255}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {error && <Alert>{error}</Alert>}
          <button
            type="submit"
            disabled={!email.trim() || phase === 'busy'}
            className={main}
          >
            {phase === 'busy' ? 'Enviando…' : 'Enviarme el enlace'}
          </button>
          <p className="m-0 text-[15px] text-[#3D3734]">
            {o.venueName} no ve vuestra cuenta ni los presupuestos de otras
            fincas.
          </p>
        </>
      )}
      <button type="button" onClick={() => go('offer')} className={link}>
        Volver al presupuesto
      </button>
    </form>
  );
}
