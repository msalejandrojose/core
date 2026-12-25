import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  amountsFor,
  conceptFor,
  euros,
  type GiftMethod,
  type GuestContribution,
  type GuestGift,
  type GuestGiftList,
  type GuestGifts,
} from '../../lib/wedding-gifts';
import { photoUrl, SiteError, type SiteApi } from '../../lib/wedding-site';
import GiftDrawing from './GiftDrawing';
import { list as joined } from './GuestPortal';

// La lista de regalos: /boda/<slug>/regalos. Se elige uno, se manda el dinero
// desde el banco de cada uno y se avisa a los novios.

type Step = 'give' | 'pay' | 'thing' | 'done';
interface At {
  step: Step;
  giftId: string;
}

const errorText = (e: unknown) =>
  e instanceof Error ? e.message : 'Algo ha fallado. Prueba en un momento.';

export default function WeddingSiteGifts({
  api,
  initials,
  onBack,
  onSignedOut,
}: {
  api: SiteApi;
  initials: ReactNode;
  onBack: () => void;
  onSignedOut: () => void;
}) {
  const [data, setData] = useState<GuestGiftList>();
  const [failed, setFailed] = useState('');
  const [at, setAt] = useState<At | null>(null);
  /** Lo que se acaba de apuntar. */
  const [last, setLast] = useState<GuestContribution>();
  const [form, setForm] = useState({ cents: 0, from: '', message: '' });
  const out = useRef(onSignedOut);
  out.current = onSignedOut;

  const load = useCallback(async () => {
    setFailed('');
    try {
      const got = await api.gifts();
      setData(got);
      setForm((f) => ({ ...f, from: f.from || (got.list?.fromName ?? '') }));
    } catch (e) {
      if (e instanceof SiteError && e.status === 401) out.current();
      else setFailed(errorText(e));
    }
  }, [api]);
  useEffect(() => void load(), [load]);

  // «Atrás» en el móvil vuelve al paso anterior.
  useEffect(() => {
    // Si se recarga a medias, se empieza por la lista.
    if ((history.state as { gift?: At } | null)?.gift)
      history.replaceState(null, '', window.location.href);
    const back = (e: PopStateEvent) =>
      setAt((e.state as { gift?: At } | null)?.gift ?? null);
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);

  // Cada paso es otra pantalla: arriba, y con el título leído.
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(at);
  useEffect(() => {
    if (shown.current === at) return;
    shown.current = at;
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [at]);

  const go = (next: At) => {
    history.pushState({ gift: next }, '', window.location.href);
    setAt(next);
  };
  /** A la lista, sin dejar los pasos en «Atrás». */
  const toList = () => {
    history.replaceState(null, '', window.location.href);
    setAt(null);
  };

  if (!data)
    return (
      <Frame initials={initials} onBack={onBack}>
        <main className="wb-center">
          {failed ? (
            <>
              <h1 className="wb-title">No se ha podido abrir</h1>
              <p role="alert">{failed}</p>
              <button
                type="button"
                className="wb-button"
                onClick={() => void load()}
              >
                Reintentar
              </button>
            </>
          ) : (
            <p role="status">Abriendo los regalos…</p>
          )}
        </main>
      </Frame>
    );

  const couple = joined(data.partners);
  const { list } = data;
  if (!list)
    return (
      <Frame initials={initials} onBack={onBack}>
        <main className="wb-center">
          <h1 className="wb-title">Regalos</h1>
          <p>{couple} aún no han puesto su lista. Vuelve en unos días.</p>
        </main>
      </Frame>
    );

  const gift = at && list.gifts.find((g) => g.id === at.giftId);
  const open = (g: GuestGift) => {
    const amounts = amountsFor(g.remainingCents);
    setForm((f) => ({ ...f, cents: amounts[amounts.length - 1] ?? 0 }));
    go({ step: g.kind === 'THING' ? 'thing' : 'give', giftId: g.id });
  };

  async function cancel(id: string): Promise<void> {
    setData(await api.cancelGift(id));
    setLast(undefined);
    toList();
  }
  async function give(g: GuestGift, method?: GiftMethod): Promise<void> {
    const before = new Set(list!.mine.map((c) => c.id));
    const next = await api.giveGift(g.id, {
      fromName: form.from,
      message: form.message,
      ...(method && { method, amountCents: form.cents }),
    });
    setData(next);
    setLast(next.list?.mine.find((c) => !before.has(c.id)));
    setForm((f) => ({ ...f, message: '' }));
    // «Atrás» no debe volver a los datos del banco: se enviaría dos veces.
    history.replaceState(
      { gift: { step: 'done', giftId: g.id } },
      '',
      window.location.href,
    );
    setAt({ step: 'done', giftId: g.id });
  }

  if (!at || !gift || (at.step === 'done' && !last))
    return (
      <Frame initials={initials} onBack={onBack}>
        <List
          title={title}
          list={list}
          couple={couple}
          onOpen={open}
          onCancel={cancel}
        />
      </Frame>
    );

  const props = { title, gift, couple, isPreview: data.isPreview };
  return (
    <Frame initials={initials} onBack={onBack}>
      <main className="wb-gift">
        {at.step !== 'done' && (
          <button
            type="button"
            className="wb-link"
            onClick={() => history.back()}
          >
            {at.step === 'pay'
              ? 'Cambiar la cantidad'
              : 'Ver todos los regalos'}
          </button>
        )}
        {at.step === 'give' && (
          <Give
            {...props}
            form={form}
            onForm={setForm}
            check={() =>
              data.isPreview
                ? Promise.resolve(null)
                : api.giftProblem(gift.id, form.cents)
            }
            onNext={() => go({ step: 'pay', giftId: gift.id })}
          />
        )}
        {at.step === 'pay' && list.account && (
          <Pay
            {...props}
            account={list.account}
            cents={form.cents}
            from={form.from}
            onSent={(method) => give(gift, method)}
            onLater={toList}
          />
        )}
        {at.step === 'thing' && (
          <Thing
            {...props}
            form={form}
            onForm={setForm}
            onTake={() => give(gift)}
          />
        )}
        {at.step === 'done' && last && (
          <Done {...props} given={last} onList={toList} onCancel={cancel} />
        )}
      </main>
    </Frame>
  );
}

function Frame({
  initials,
  onBack,
  children,
}: {
  initials: ReactNode;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <header className="wb-bar">
        <div>
          <span className="wb-bar__mark">{initials}</span>
          <button type="button" className="wb-bar__back" onClick={onBack}>
            Volver a la web
          </button>
        </div>
      </header>
      {children}
    </>
  );
}

type TitleRef = React.RefObject<HTMLHeadingElement | null>;

// ── La lista ─────────────────────────────────────────────────────────────

function List({
  title,
  list,
  couple,
  onOpen,
  onCancel,
}: {
  title: TitleRef;
  list: GuestGifts;
  couple: string;
  onOpen: (g: GuestGift) => void;
  onCancel: (id: string) => Promise<void>;
}) {
  // El primero, en grande, si se puede aportar; un objeto va con los demás.
  const [first, ...others] = list.gifts;
  const main = first.kind === 'MONEY' ? first : null;
  const rest = main ? others : list.gifts;
  return (
    <main className="wb-wrap wb-gifts">
      <div>
        <h1 className="wb-title" ref={title} tabIndex={-1}>
          Regalos
        </h1>
        {list.intro && <p className="wb-text">{list.intro}</p>}
      </div>
      {list.mine.length > 0 && (
        <ul className="wb-given" aria-label="Lo que regaláis">
          {list.mine.map((c) => (
            <Mine key={c.id} given={c} onCancel={onCancel} />
          ))}
        </ul>
      )}
      {main && (
        <article className="wb-gifts__main">
          <Picture gift={main} />
          <div>
            <div>
              <h2 className="wb-title">{main.name}</h2>
              {main.note && <p className="wb-text">{main.note}</p>}
            </div>
            <Left gift={main} />
            <Action gift={main} onOpen={onOpen} strong />
          </div>
        </article>
      )}
      {rest.length > 0 && (
        <div className="wb-gifts__grid">
          {rest.map((g) => (
            <article key={g.id} data-taken={g.taken || undefined}>
              <Picture gift={g} />
              <div className="wb-gifts__about">
                <h2>{g.name}</h2>
                {(g.note || g.kind === 'THING') && (
                  <p className="wb-soft">
                    {[
                      g.note,
                      g.kind === 'THING' &&
                        `Lo compra una persona${g.priceCents ? `, unos ${euros(g.priceCents)}` : ''}.`,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  </p>
                )}
              </div>
              <Left gift={g} />
              <Action gift={g} onOpen={onOpen} />
            </article>
          ))}
        </div>
      )}
      <p className="wb-soft wb-gifts__note">
        {list.account && `El dinero va directo a la cuenta de ${couple}. `}
        Los demás invitados no ven quién regala ni cuánto.
      </p>
    </main>
  );
}

const Picture = ({ gift }: { gift: GuestGift }) => (
  <div className="wb-gifts__picture">
    {gift.photoUrl ? (
      <img src={photoUrl(gift.photoUrl)} alt="" loading="lazy" />
    ) : (
      <GiftDrawing gift={gift} />
    )}
  </div>
);

/** Cuánto falta, si tiene un total y los novios lo enseñan. */
function Left({ gift: g }: { gift: GuestGift }) {
  if (g.kind === 'THING' || !g.priceCents || g.remainingCents === null)
    return null;
  if (g.taken) return null;
  const raised = 1 - g.remainingCents / g.priceCents;
  return (
    <div className="wb-gifts__left">
      <div aria-hidden="true">
        <span style={{ width: `${raised * 100}%` }} />
      </div>
      <strong>
        {g.remainingCents === g.priceCents
          ? `Hacen falta ${euros(g.priceCents)}`
          : `Faltan ${euros(g.remainingCents)} de ${euros(g.priceCents)}`}
      </strong>
    </div>
  );
}

function Action({
  gift: g,
  onOpen,
  strong,
}: {
  gift: GuestGift;
  onOpen: (g: GuestGift) => void;
  strong?: boolean;
}) {
  if (g.taken)
    return (
      <p className="wb-gifts__taken">
        {g.kind === 'MONEY'
          ? 'Ya conseguido'
          : g.mine
            ? 'Lo regaláis vosotros'
            : 'Ya lo regala alguien'}
      </p>
    );
  const label = g.kind === 'THING' ? 'Regalarlo' : 'Aportar';
  return (
    <button
      type="button"
      className={`wb-button${strong ? '' : ' wb-button--line'}`}
      aria-label={`${label}: ${g.name}`}
      onClick={() => onOpen(g)}
    >
      {label}
    </button>
  );
}

function Mine({
  given: c,
  onCancel,
}: {
  given: GuestContribution;
  onCancel: (id: string) => Promise<void>;
}) {
  return (
    <li>
      <span>
        <strong>Vuestro regalo:</strong>{' '}
        {c.amountCents === null
          ? c.giftName
          : `${euros(c.amountCents)} para «${c.giftName}».`}{' '}
        {c.amountCents !== null &&
          (c.received
            ? 'Ya les ha llegado.'
            : c.asked
              ? 'Aún no les aparece en su cuenta: mirad en vuestro banco si salió bien.'
              : 'Falta que lo confirmen.')}
      </span>
      {!c.received && <Cancel given={c} onCancel={onCancel} />}
    </li>
  );
}

/** Anular pide un segundo toque: con el dinero ya enviado, hay que avisarles. */
function Cancel({
  given: c,
  onCancel,
}: {
  given: GuestContribution;
  onCancel: (id: string) => Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  const { busy, problem, run } = useSend();
  if (!asking)
    return (
      <button
        type="button"
        className="wb-link"
        aria-label={`Anularlo: ${c.giftName}`}
        onClick={() => setAsking(true)}
      >
        Anularlo
      </button>
    );
  return (
    <div className="wb-given__ask" role="group" aria-label="¿Anularlo?">
      <p>
        {c.amountCents === null
          ? 'Volverá a estar libre para los demás.'
          : 'Solo quita el aviso. Si ya enviasteis el dinero, pedídselo a los novios.'}
      </p>
      <button
        type="button"
        className="wb-link"
        autoFocus
        disabled={busy}
        onClick={() => void run(() => onCancel(c.id))}
      >
        {busy ? 'Anulando…' : 'Sí, anularlo'}
      </button>
      <button
        type="button"
        className="wb-link"
        disabled={busy}
        onClick={() => setAsking(false)}
      >
        Dejarlo
      </button>
      <p role="alert" className="wb-error">
        {problem}
      </p>
    </div>
  );
}

// ── Los pasos ────────────────────────────────────────────────────────────

/** Un envío: ocupado mientras dura y, si falla, por qué. */
function useSend() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  async function run(send: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setProblem('');
    try {
      await send();
    } catch (e) {
      if (alive.current) setProblem(errorText(e));
    }
    if (alive.current) setBusy(false);
  }
  return { busy, problem, setProblem, run };
}

interface StepProps {
  title: TitleRef;
  gift: GuestGift;
  couple: string;
  isPreview: boolean;
}
interface FormState {
  cents: number;
  from: string;
  message: string;
}
interface FormProps {
  form: FormState;
  onForm: (f: FormState) => void;
}

function Words({ form, onForm }: FormProps) {
  return (
    <>
      <label className="wb-field">
        De parte de
        <input
          type="text"
          autoComplete="off"
          maxLength={120}
          value={form.from}
          onChange={(e) => onForm({ ...form, from: e.target.value })}
        />
      </label>
      <label className="wb-field">
        Unas palabras para ellos, si queréis
        <textarea
          rows={3}
          maxLength={1000}
          value={form.message}
          onChange={(e) => onForm({ ...form, message: e.target.value })}
        />
      </label>
    </>
  );
}

function Give({
  title,
  gift,
  form,
  onForm,
  check,
  onNext,
}: StepProps &
  FormProps & {
    check: () => Promise<string | null>;
    onNext: () => void;
  }) {
  const amounts = amountsFor(gift.remainingCents);
  const [other, setOther] = useState(
    amounts.includes(form.cents) || !form.cents ? '' : String(form.cents / 100),
  );
  const { busy, problem, setProblem, run } = useSend();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.cents) return setProblem('Elige una cantidad.');
    if (!form.from.trim()) return setProblem('Pon de parte de quién.');
    void run(async () => {
      const no = await check();
      if (no) setProblem(no);
      else onNext();
    });
  };
  return (
    <form className="wb-gift__step" onSubmit={submit} noValidate>
      <h1 className="wb-title" ref={title} tabIndex={-1}>
        {gift.name}
      </h1>
      <Left gift={gift} />
      <fieldset className="wb-amounts">
        <legend>¿Cuánto queréis poner?</legend>
        <div>
          {amounts.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={form.cents === n && !other}
              onClick={() => {
                setOther('');
                setProblem('');
                onForm({ ...form, cents: n });
              }}
            >
              {euros(n)}
            </button>
          ))}
        </div>
        <label className="wb-field">
          Otra cantidad, en euros
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={other}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '').slice(0, 5);
              setOther(v);
              setProblem('');
              onForm({ ...form, cents: Number(v) * 100 });
            }}
          />
        </label>
      </fieldset>
      <Words form={form} onForm={onForm} />
      <p role="alert" className="wb-error">
        {problem}
      </p>
      <button type="submit" className="wb-button" disabled={busy}>
        {form.cents ? `Continuar con ${euros(form.cents)}` : 'Continuar'}
      </button>
    </form>
  );
}

const WAY: Record<GiftMethod, string> = {
  TRANSFER: 'Transferencia',
  BIZUM: 'Bizum',
};

function Pay({
  title,
  account,
  cents,
  from,
  isPreview,
  onSent,
  onLater,
}: StepProps & {
  account: NonNullable<GuestGifts['account']>;
  cents: number;
  from: string;
  onSent: (method: GiftMethod) => Promise<void>;
  onLater: () => void;
}) {
  const ways: GiftMethod[] = [
    ...(account.iban ? ['TRANSFER' as const] : []),
    ...(account.bizumPhone ? ['BIZUM' as const] : []),
  ];
  const [way, setWay] = useState<GiftMethod>(ways[0]);
  const { busy, problem, run } = useSend();
  const bizum = way === 'BIZUM';
  return (
    <div className="wb-gift__step">
      <div>
        <h1 className="wb-title" ref={title} tabIndex={-1}>
          Envía {euros(cents)}
        </h1>
        <p>
          Hazlo desde tu banco{bizum ? ' con Bizum' : ''} con estos datos. Al
          terminar, vuelve y avísales.
        </p>
      </div>
      {ways.length > 1 && (
        <div className="wb-ways" role="group" aria-label="Cómo enviarlo">
          {ways.map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={way === w}
              onClick={() => setWay(w)}
            >
              {WAY[w]}
            </button>
          ))}
        </div>
      )}
      <dl className="wb-pay">
        <div>
          <dt>A nombre de</dt>
          <dd>{account.holder}</dd>
        </div>
        {bizum ? (
          <Copyable
            key="phone"
            label="Teléfono"
            value={account.bizumPhone!}
            copy={account.bizumPhone!.replace(/\s/g, '')}
          />
        ) : (
          <Copyable
            key="iban"
            label="Cuenta"
            value={account.iban!}
            copy={account.iban!.replace(/\s/g, '')}
          />
        )}
        <Copyable label="Concepto" value={conceptFor(from)} />
      </dl>
      {bizum && (
        <p className="wb-soft">
          Bizum deja enviar hasta 1.000&nbsp;€ de una vez, y algunos bancos
          menos.
          {account.iban && ' Si no te deja, usa la transferencia.'}
        </p>
      )}
      <p role="alert" className="wb-error">
        {problem}
      </p>
      <button
        type="button"
        className="wb-button"
        disabled={busy || isPreview}
        onClick={() => void run(() => onSent(way))}
      >
        {busy ? 'Avisando…' : 'Ya lo he enviado'}
      </button>
      {isPreview && <PreviewNote />}
      <button type="button" className="wb-link" onClick={onLater}>
        Lo haré más tarde
      </button>
    </div>
  );
}

const PreviewNote = () => (
  <p className="wb-soft">
    Es una prueba: la cuenta es de mentira y no se apunta nada.
  </p>
);

function Copyable({
  label,
  value,
  copy = value,
}: {
  label: string;
  value: string;
  copy?: string;
}) {
  const [state, setState] = useState<'done' | 'failed'>();
  return (
    <div>
      <div>
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
      {'clipboard' in navigator && (
        <dd>
          <button
            type="button"
            aria-label={`Copiar ${label.toLowerCase()}`}
            onClick={() =>
              void navigator.clipboard.writeText(copy).then(
                () => setState('done'),
                () => setState('failed'),
              )
            }
          >
            {state === 'done' ? 'Copiado' : 'Copiar'}
          </button>
          <span role="status" className={state === 'done' ? 'sr-only' : ''}>
            {state === 'done'
              ? `${label}: copiado`
              : state === 'failed'
                ? 'No se ha podido'
                : ''}
          </span>
        </dd>
      )}
    </div>
  );
}

function Thing({
  title,
  gift,
  couple,
  isPreview,
  form,
  onForm,
  onTake,
}: StepProps & FormProps & { onTake: () => Promise<void> }) {
  const { busy, problem, setProblem, run } = useSend();
  return (
    <form
      className="wb-gift__step"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!form.from.trim()) return setProblem('Pon de parte de quién.');
        void run(onTake);
      }}
    >
      <Picture gift={gift} />
      <h1 className="wb-title" ref={title} tabIndex={-1}>
        {gift.name}
      </h1>
      {gift.note && <p className="wb-text">{gift.note}</p>}
      <p>
        {gift.priceCents ? `Cuesta unos ${euros(gift.priceCents)}. ` : ''}
        Compradlo donde queráis. Podéis enviarlo a casa de {couple} o llevarlo
        el día de la boda.
      </p>
      {gift.shopUrl && (
        <a
          className="wb-button wb-button--line"
          href={gift.shopUrl}
          target="_blank"
          rel="noreferrer"
        >
          Verlo en la tienda
        </a>
      )}
      <Words form={form} onForm={onForm} />
      <p role="alert" className="wb-error">
        {problem}
      </p>
      <button type="submit" className="wb-button" disabled={busy || isPreview}>
        {busy ? 'Avisando…' : 'Lo regalamos nosotros'}
      </button>
      {isPreview && <PreviewNote />}
      <p className="wb-soft">
        Al pulsarlo, deja de estar libre para los demás y así no llega repetido.
        Podéis anularlo.
      </p>
    </form>
  );
}

function Done({
  title,
  gift,
  couple,
  given,
  onList,
  onCancel,
}: StepProps & {
  given: GuestContribution;
  onList: () => void;
  onCancel: (id: string) => Promise<void>;
}) {
  return (
    <div className="wb-gift__step">
      <Picture gift={gift} />
      <div>
        <h1 className="wb-title" ref={title} tabIndex={-1}>
          Gracias, de corazón
        </h1>
        <p>
          {given.amountCents === null
            ? `${couple} ya saben que «${gift.name}» es cosa vuestra. Nadie más podrá elegirlo.`
            : `Hemos avisado a ${couple}. Cuando vean los ${euros(given.amountCents)} en su cuenta, os lo confirmarán aquí.`}
        </p>
      </div>
      <button type="button" className="wb-button" onClick={onList}>
        Volver a los regalos
      </button>
      <Cancel given={given} onCancel={onCancel} />
    </div>
  );
}
