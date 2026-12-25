import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import type { Invitation, SiteApi } from '../../lib/wedding-site';

// Entrar en la web de la boda: con email y contraseña. La cuenta solo se crea
// desde el enlace de la invitación, así no entra nadie de fuera.

export type AccessStep =
  | { step: 'login' }
  | { step: 'forgot' }
  | { step: 'register'; token: string }
  | { step: 'reset'; token: string };

const MIN_PASSWORD = 8;
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : 'Algo ha fallado. Prueba en un momento.';

export default function WeddingSiteAccount({
  api,
  access,
  couple,
  go,
  onEntered,
  onBack,
}: {
  api: SiteApi;
  access: AccessStep;
  couple: string;
  go: (a: AccessStep) => void;
  onEntered: () => void;
  /** `null` si la web está cerrada: no hay nada a lo que volver. */
  onBack: (() => void) | null;
}) {
  const props = { api, couple, go, onEntered };
  return (
    <main className="wb-access">
      {onBack && (
        <button type="button" className="wb-link" onClick={onBack}>
          Volver a la web
        </button>
      )}
      {access.step === 'login' && <Login {...props} />}
      {access.step === 'forgot' && <Forgot {...props} />}
      {access.step === 'register' && (
        <Register {...props} token={access.token} />
      )}
      {access.step === 'reset' && <Reset {...props} token={access.token} />}
    </main>
  );
}

interface StepProps {
  api: SiteApi;
  couple: string;
  go: (a: AccessStep) => void;
  onEntered: () => void;
}

function Login({ api, couple, go, onEntered }: StepProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  return (
    <>
      <Title>Entra en la web</Title>
      <Form
        cta="Entrar"
        busy="Entrando…"
        check={() =>
          !email.trim()
            ? 'Escribe tu email.'
            : !password
              ? 'Escribe tu contraseña.'
              : null
        }
        send={() => api.login({ email: email.trim(), password })}
        onDone={onEntered}
      >
        <Email value={email} onChange={setEmail} />
        <Password
          label="Contraseña"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />
      </Form>
      <button
        type="button"
        className="wb-link"
        onClick={() => go({ step: 'forgot' })}
      >
        He olvidado mi contraseña
      </button>
      <div className="wb-access__other">
        <h2>¿Es la primera vez?</h2>
        <p>
          Abre el enlace que te mandaron {couple} por WhatsApp o por email. Con
          él confirmas que vienes y creas tu cuenta.
        </p>
        <button
          type="button"
          className="wb-button wb-button--line"
          onClick={() => go({ step: 'forgot' })}
        >
          No encuentro el enlace
        </button>
      </div>
    </>
  );
}

function Forgot({ api, go }: StepProps) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  if (sent)
    return (
      <>
        <Title key="sent">Mira tu correo</Title>
        <p>
          Si <strong>{email.trim()}</strong> está en la lista de invitados, en
          un minuto te llega un enlace para entrar. Mira también en el correo no
          deseado.
        </p>
        <button
          type="button"
          className="wb-link"
          onClick={() => {
            setSent(false);
            setEmail('');
          }}
        >
          Probar con otro email
        </button>
        <Paper />
      </>
    );
  return (
    <>
      <Title>Te mandamos un enlace</Title>
      <p>
        Vale para poner otra contraseña y también para crear tu cuenta, si aún
        no la tienes.
      </p>
      <Form
        cta="Enviarme el enlace"
        busy="Enviando…"
        check={() => (email.trim() ? null : 'Escribe tu email.')}
        send={() => api.forgot(email.trim())}
        onDone={() => setSent(true)}
      >
        <Email value={email} onChange={setEmail} />
      </Form>
      <button
        type="button"
        className="wb-link"
        onClick={() => go({ step: 'login' })}
      >
        Ya sé mi contraseña
      </button>
      <Paper />
    </>
  );
}

const Paper = () => (
  <p className="wb-soft">
    ¿Solo tienes la invitación en papel? Escribe a los novios y te pasan tu
    enlace.
  </p>
);

function Register({
  api,
  go,
  onEntered,
  token,
}: StepProps & { token: string }) {
  const [state, setState] = useState<
    Invitation | 'loading' | { error: string }
  >('loading');
  const [who, setWho] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    let live = true;
    api
      .invitation(token)
      .then((i) => {
        if (!live) return;
        const free = i.people.filter((p) => !p.hasAccount);
        setState(i);
        // Una persona sola no tiene nada que elegir.
        setWho(free.length === 1 && i.people.length === 1 ? free[0].id : '');
      })
      .catch((e) => live && setState({ error: errorText(e) }));
    return () => {
      live = false;
    };
  }, [api, token]);

  if (state === 'loading') return <p role="status">Abriendo tu invitación…</p>;
  if ('error' in state)
    return (
      <>
        <Title>No hemos podido abrir tu invitación</Title>
        <p role="alert">{state.error}</p>
        <button
          type="button"
          className="wb-button"
          onClick={() => go({ step: 'forgot' })}
        >
          Pedir otro enlace
        </button>
      </>
    );

  const rsvp = `/rsvp?t=${encodeURIComponent(token)}`;
  const { people } = state;
  const free = people.filter((p) => !p.hasAccount);
  if (!free.length)
    return (
      <>
        <Title>
          {people.length === 1 ? 'Ya tienes cuenta' : 'Ya tenéis cuenta'}
        </Title>
        <p>Entra con el email y la contraseña que pusiste.</p>
        <button
          type="button"
          className="wb-button"
          onClick={() => go({ step: 'login' })}
        >
          Entrar
        </button>
        <a className="wb-link" href={rsvp}>
          Ver mi respuesta
        </a>
      </>
    );

  return (
    <>
      <Title>
        {people.length === 1
          ? `Hola, ${people[0].firstName}`
          : 'Crea tu cuenta'}
      </Title>
      <p>Así tendrás siempre a mano lo que los novios han preparado para ti.</p>
      <Form
        cta="Crear mi cuenta"
        busy="Creando…"
        check={() =>
          !who
            ? 'Elige quién eres.'
            : !email.trim()
              ? 'Escribe tu email.'
              : password.length < MIN_PASSWORD
                ? SHORT
                : null
        }
        send={() =>
          api.register({ token, guestId: who, email: email.trim(), password })
        }
        onDone={onEntered}
      >
        {people.length > 1 && (
          <fieldset className="wb-who">
            <legend>¿Quién eres?</legend>
            {people.map((p) => (
              <label key={p.id} data-off={p.hasAccount || undefined}>
                <input
                  type="radio"
                  name="quien"
                  checked={who === p.id}
                  disabled={p.hasAccount}
                  onChange={() => setWho(p.id)}
                />
                <span>
                  {p.firstName}
                  {p.hasAccount && <small>Ya tiene cuenta</small>}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        <Email value={email} onChange={setEmail} />
        <Password
          label="Elige una contraseña"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          hint
        />
      </Form>
      <p className="wb-soft">
        Usamos tu email solo para que puedas entrar.{' '}
        <a href="/legal/privacidad" target="_blank" rel="noreferrer">
          Privacidad
        </a>
      </p>
      <div className="wb-access__other">
        <a className="wb-link" href={rsvp}>
          Solo quiero confirmar si voy
        </a>
        {free.length < people.length && (
          <button
            type="button"
            className="wb-link"
            onClick={() => go({ step: 'login' })}
          >
            Ya tengo cuenta
          </button>
        )}
      </div>
    </>
  );
}

function Reset({ api, go, onEntered, token }: StepProps & { token: string }) {
  const [password, setPassword] = useState('');
  return (
    <>
      <Title>Pon otra contraseña</Title>
      <Form
        cta="Guardar y entrar"
        busy="Guardando…"
        check={() => (password.length < MIN_PASSWORD ? SHORT : null)}
        send={() => api.reset({ token, password })}
        onDone={onEntered}
      >
        <Password
          label="Contraseña nueva"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          hint
        />
      </Form>
      <button
        type="button"
        className="wb-link"
        onClick={() => go({ step: 'forgot' })}
      >
        Pedir otro enlace
      </button>
    </>
  );
}

// ── Piezas ───────────────────────────────────────────────────────────────

const SHORT = `La contraseña necesita al menos ${MIN_PASSWORD} caracteres.`;

/** Recibe el foco al llegar, para que se lea en qué pantalla se está. */
export function Title({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <h1 ref={ref} tabIndex={-1} className="wb-title">
      {children}
    </h1>
  );
}

function Form({
  cta,
  busy,
  check,
  send,
  onDone,
  children,
}: {
  cta: string;
  busy: string;
  /** Lo que falta por rellenar. */
  check: () => string | null;
  send: () => Promise<void>;
  onDone: () => void;
  children: ReactNode;
}) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    const missing = check();
    setError(missing ?? '');
    if (missing) return;
    setSending(true);
    try {
      await send();
    } catch (err) {
      setError(errorText(err));
      setSending(false);
      return;
    }
    setSending(false);
    onDone();
  }

  return (
    <form className="wb-form" onSubmit={(e) => void submit(e)} noValidate>
      {children}
      <p role="alert" className="wb-error">
        {error}
      </p>
      <button type="submit" className="wb-button" disabled={sending}>
        {sending ? busy : cta}
      </button>
    </form>
  );
}

function Email({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="wb-field">
      Tu email
      <input
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={255}
        placeholder="nombre@correo.es"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function Password({
  label,
  value,
  onChange,
  autoComplete,
  hint = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: 'current-password' | 'new-password';
  hint?: boolean;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="wb-field">
      <label htmlFor="wb-password">{label}</label>
      <span className="wb-password">
        <input
          id="wb-password"
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={128}
          aria-describedby={hint ? 'wb-password-hint' : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          aria-pressed={shown}
          aria-label="Ver la contraseña"
          onClick={() => setShown(!shown)}
        >
          {shown ? 'Ocultar' : 'Ver'}
        </button>
      </span>
      {hint && (
        <span id="wb-password-hint" className="wb-soft">
          Al menos {MIN_PASSWORD} caracteres
        </span>
      )}
    </div>
  );
}
