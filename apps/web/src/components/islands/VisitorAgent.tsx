import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { getApiUrl } from '../../lib/api';
import './visitor-agent.css';

// El agente de la landing, para parejas que aún no son clientes. Se enciende y
// se apaga desde el panel de administración: apagado, aquí no sale nada.
// Busca fincas y propone una visita, pero no pide nada hasta que lo confirman.

interface Agent {
  code: string;
  name: string;
}
interface Turn {
  mine: boolean;
  text: string;
}
interface Draft {
  id: string;
  kind: string;
  status: 'PENDING' | 'DONE' | 'DISCARDED';
  body: string | null;
  appointment: {
    placeName: string;
    options: string[];
    status: 'REQUESTED' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED' | null;
    startsAt: string | null;
  } | null;
}

const KEY = 'unaly-agente';
const EXAMPLES = [
  'Buscamos finca para 120 invitados',
  '¿Cómo funciona Unaly?',
  'Queremos visitar una finca',
];

const ERRORS: Record<string, string> = {
  AI_BUSY:
    'Ahora mismo no podemos contestar más preguntas. Déjanos tu email más abajo y te escribimos.',
  AI_CONVERSATION_FULL:
    'Hasta aquí podemos ayudarte por chat. Déjanos tu email y seguimos por ahí.',
};

/** "Sábado, 9 de enero, 11:00", siempre en hora de España. */
function slotText(iso: string): string {
  const s = new Date(iso).toLocaleString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${getApiUrl()}/public/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(String(json?.message ?? json?.code ?? res.status));
  return json as T;
}

/** La conversación dura lo que la pestaña. */
function saved(): { token?: string; turns: Turn[] } {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '') as { token?: string; turns: Turn[] };
  } catch {
    return { turns: [] };
  }
}

/** La finca de «Pedir una visita», en /resenas/<finca>. */
const wantedVenue = () =>
  new URLSearchParams(window.location.search).get('visita')?.slice(0, 120) ?? '';

export default function VisitorAgent() {
  const [agent, setAgent] = useState<Agent | null>(null);
  const [open, setOpen] = useState<boolean | null>(null); // null: aún no se ha abierto

  useEffect(() => {
    call<Agent[]>('ai/agents?audience=PUBLIC&placement=home')
      .then((list) => {
        setAgent(list[0] ?? null);
        // Desde las reseñas de una finca llega ya abierto.
        if (wantedVenue()) setOpen(true);
      })
      .catch(() => undefined); // Sin API, la página sigue igual.
  }, []);

  if (!agent) return null;
  if (!open)
    return (
      <button
        type="button"
        className="btn va-open"
        // Al cerrar, el foco vuelve al botón.
        ref={(el) => {
          if (open === false) el?.focus();
        }}
        onClick={() => setOpen(true)}
      >
        ¿Tenéis dudas? Preguntadnos
      </button>
    );
  return <Panel agent={agent} onClose={() => setOpen(false)} />;
}

function Panel({ agent, onClose }: { agent: Agent; onClose: () => void }) {
  const [token, setToken] = useState<string | undefined>(() => saved().token);
  const [turns, setTurns] = useState<Turn[]>(() => saved().turns);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [text, setText] = useState(() => {
    const venue = wantedVenue();
    return venue ? `Queremos visitar ${venue}` : '';
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

  const loadDrafts = (t: string) =>
    call<Draft[]>('wedding-assistant/drafts/list', { token: t })
      .then(setDrafts)
      .catch(() => undefined);

  useEffect(() => {
    field.current?.focus();
    if (token) void loadDrafts(token);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sessionStorage.setItem(KEY, JSON.stringify({ token, turns }));
  }, [token, turns]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [turns.length, drafts.length, busy]);

  async function send(message: string) {
    const said = message.trim();
    if (!said || busy) return;
    setText('');
    setError('');
    setBusy(true);
    setTurns((t) => [...t, { mine: true, text: said }]);
    try {
      const out = await call<{ token: string; message: { content: string } }>(
        `ai/agents/${agent.code}/chat`,
        { message: said, token },
      );
      setToken(out.token);
      setTurns((t) => [...t, { mine: false, text: out.message.content }]);
      await loadDrafts(out.token);
    } catch (e) {
      setTurns((t) => t.slice(0, -1));
      setText(said);
      setError(
        ERRORS[(e as Error).message] ?? 'No hemos podido contestar. Prueba otra vez en un momento.',
      );
    } finally {
      setBusy(false);
    }
  }

  const shown = drafts.filter((d) => d.status !== 'DISCARDED');

  return (
    <section className="va" role="dialog" aria-label={`Preguntad a Unaly: ${agent.name}`}>
      <header className="va__top">
        <div>
          <h2>Preguntad a Unaly</h2>
          <p>Os contesta una inteligencia artificial, no una persona</p>
        </div>
        <button type="button" className="va__icon" aria-label="Cerrar" onClick={onClose}>
          <Icon d="M6 6l12 12M18 6L6 18" />
        </button>
      </header>

      <div className="va__log" ref={log} aria-live="polite">
        {turns.length === 0 && (
          <>
            <p>
              ¡Hola! Contadnos qué boda tenéis en mente. Os ayudamos a buscar finca y a preparar la
              visita.
            </p>
            <div className="va__chips">
              {EXAMPLES.map((q) => (
                <button key={q} type="button" className="va__choice" onClick={() => void send(q)}>
                  {q}
                </button>
              ))}
            </div>
            <p className="va__muted">
              No hace falta que deis datos personales para preguntar. Más en la{' '}
              <a href="/legal/privacidad">política de privacidad</a>.
            </p>
          </>
        )}
        {turns.map((t, i) =>
          t.mine ? (
            <div key={i} className="va__mine">
              {t.text}
            </div>
          ) : (
            <Said key={i} text={t.text} />
          ),
        )}
        {token &&
          shown.map((d) => (
            <DraftCard
              key={d.id}
              d={d}
              token={token}
              onChange={(n) => setDrafts((all) => all.map((x) => (x.id === n.id ? n : x)))}
            />
          ))}
        {busy && <p className="va__muted">Un momento…</p>}
        {error && (
          <p className="va__error" role="alert">
            {error}
          </p>
        )}
      </div>

      <form
        className="va__ask"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
      >
        <input
          ref={field}
          type="text"
          aria-label="Escribe tu pregunta"
          placeholder="Escribe tu pregunta"
          maxLength={1000}
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button
          type="submit"
          className="va__icon va__send"
          aria-label="Enviar"
          disabled={busy || !text.trim()}
        >
          <Icon d="M5 12h14M13 6l6 6-6 6" />
        </button>
      </form>
    </section>
  );
}

/** Lo que propone: una visita, o que les escribamos. Sale al confirmarlo. */
function DraftCard({
  d,
  token,
  onChange,
}: {
  d: Draft;
  token: string;
  onChange: (d: Draft) => void;
}) {
  const a = d.appointment;
  const [picked, setPicked] = useState(a?.startsAt ?? a?.options[0]);
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm(e: FormEvent) {
    e.preventDefault();
    if (!/.+@.+\..+/.test(email.trim())) return setError('Escribe un email válido.');
    if (!consent) return setError('Marca la casilla para que podamos escribiros.');
    setError('');
    setBusy(true);
    try {
      onChange(
        await call<Draft>(`wedding-assistant/drafts/${d.id}/confirm`, {
          token,
          email: email.trim(),
          consent,
          ...(a ? { startsAt: picked } : {}),
        }),
      );
      setChanging(false);
    } catch {
      setError(
        a
          ? 'No hemos podido pedirla. Puede que esa hora ya no esté libre: prueba con otra.'
          : 'No hemos podido guardarlo. Prueba otra vez en un momento.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (d.status === 'DONE' && !changing) {
    if (!a)
      return (
        <div className="va__card va__card--done" role="status">
          <h3>Os escribimos pronto</h3>
          <p>Ya tenemos vuestro email.</p>
        </div>
      );
    const [title, note] = {
      REQUESTED: ['Visita pedida', 'La finca la confirma y os escribe por email.'],
      CONFIRMED: ['Visita confirmada', 'Os esperan. Tenéis los datos en el email.'],
      DECLINED: ['Esa hora no puede ser', 'Pedidnos otras horas por aquí.'],
      CANCELLED: ['Visita cancelada', 'Pedidnos otras horas por aquí.'],
    }[a.status ?? 'REQUESTED'];
    return (
      <div className="va__card va__card--done" role="status">
        <h3>{title}</h3>
        <p>
          {a.placeName}
          {a.startsAt && (
            <>
              <br />
              {slotText(a.startsAt)}
            </>
          )}
        </p>
        <p>{note}</p>
        {a.status === 'REQUESTED' && a.options.length > 1 && (
          <button type="button" className="va__link" onClick={() => setChanging(true)}>
            Cambiar la hora
          </button>
        )}
      </div>
    );
  }

  return (
    <form className="va__card" onSubmit={(e) => void confirm(e)} noValidate>
      <h3>{a ? `Visita a ${a.placeName}` : '¿Os escribimos?'}</h3>
      {a ? (
        <div className="va__chips" role="group" aria-label="Hora de la visita">
          {a.options.map((o) => (
            <button
              key={o}
              type="button"
              className="va__choice"
              aria-pressed={o === picked}
              onClick={() => setPicked(o)}
            >
              {slotText(o)}
            </button>
          ))}
        </div>
      ) : (
        <p>Dejadnos vuestro email y seguimos hablando de vuestra boda.</p>
      )}
      <label className="va__field">
        Vuestro email
        <input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <label className="va__consent">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          {a
            ? 'Podéis usar mi email para organizar la visita'
            : 'Podéis usar mi email para escribirnos'}
        </span>
      </label>
      {error && (
        <p className="va__error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn" disabled={busy}>
        {!a ? 'Que nos escriban' : changing ? 'Cambiar a esta hora' : 'Pedir la visita'}
      </button>
    </form>
  );
}

/** Párrafos, listas y **negritas**, que es lo que escribe el agente. */
function Said({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length)
      blocks.push(
        <ul key={blocks.length}>
          {list.map((l, i) => (
            <li key={i}>{bold(l)}</li>
          ))}
        </ul>,
      );
    list = [];
  };
  for (const line of text.split('\n')) {
    const item = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (item) list.push(item[1]);
    else {
      flush();
      if (line.trim())
        blocks.push(<p key={blocks.length}>{bold(line.replace(/^#{1,6}\s+/, ''))}</p>);
    }
  }
  flush();
  return <div className="va__said">{blocks}</div>;
}

const bold = (s: string) =>
  s
    .split(/(\*\*[^*]+\*\*)/g)
    .map((p, i) =>
      p.startsWith('**') && p.endsWith('**') ? (
        <strong key={i}>{p.slice(2, -2)}</strong>
      ) : (
        <Fragment key={i}>{p}</Fragment>
      ),
    );

function Icon({ d }: { d: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}
