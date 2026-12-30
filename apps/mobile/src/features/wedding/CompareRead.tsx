import { useState, type ReactNode } from 'react';
import { IonButton, IonTextarea } from '@ionic/react';
import { apiClient } from '@/api/client';
import { toast } from '@/lib/toast';
import type { BudgetItem, Quote } from './budget';
import { CompareTable, type CompareRow } from './CompareTable';
import { FormModal } from './FormModal';
import { apiMessage, euros } from './format';
import {
  createVersion,
  factsOf,
  optionName,
  picksOf,
  saveVersion,
  vatText,
  type Money,
} from './money';
import {
  askMessage,
  baseCents,
  cardsOf,
  detailsVat,
  extraChoices,
  extraOf,
  hourChoices,
  hoursText,
  leftWith,
  paperText,
  startWants,
  summary,
  unsaid,
  wantsFor,
  type Card,
  type Details,
  type Wants,
} from './quotes-read';
import { Muted } from './ui';
import { useMyWedding } from './use-my-wedding';
import { useWide } from './use-wide';

const stored = (key: string): Wants | null => {
  try {
    const w = JSON.parse(localStorage.getItem(key) ?? 'null') as Wants | null;
    return w && Array.isArray(w.extras) ? w : null;
  } catch {
    return null;
  }
};

/** Las opciones leídas de un documento, igualadas con lo que quieren. */
export function CompareRead({
  item,
  money,
  reload,
}: {
  item: BudgetItem;
  money: Money;
  reload: () => Promise<void>;
}) {
  const mine = useMyWedding();
  const wedding = mine.status === 'ok' ? mine.wedding : undefined;
  const wide = useWide();
  const list = item.quotes.flatMap((q) => q.details ?? []);
  const hours = hourChoices(list);
  const extras = extraChoices(list);
  const key = `unaly-quiero-${item.id}`;
  const [picked, setPicked] = useState(() => stored(key) ?? startWants(list));
  // Lo guardado puede ser de una opción que ya no está.
  const w: Wants = {
    hours:
      picked.hours !== null && hours.includes(picked.hours)
        ? picked.hours
        : startWants(list).hours,
    extras: picked.extras.filter((x) => extras.includes(x)),
  };
  const want = (over: Partial<Wants>) => {
    const next = { ...w, ...over };
    setPicked(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Sin sitio o en privado: vale mientras no se salga.
    }
  };
  const [asking, setAsking] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);

  const { current, versions, budget } = money;
  const tweaks = { guests: current.guests, leftOut: current.leftOut };
  const picks = picksOf(current.lines);
  const version = versions.find((v) => v.id === current.versionId);
  const cards = cardsOf(item.quotes, w, tweaks);
  const isIn = (c: Card) =>
    !!version &&
    picks[item.id] === c.q.id &&
    current.lines.some(
      (l) => l.quoteId === c.q.id && l.amountCents === c.totalCents,
    );

  async function put({ q }: Card) {
    if (!wedding) return;
    setBusy(true);
    try {
      if (q.details) {
        const { error } = await apiClient.PUT(
          '/wedding-quotes/{quoteId}/details',
          {
            params: { path: { quoteId: q.id } },
            body: { ...q.details, wants: wantsFor(q.details, w) },
          },
        );
        if (error)
          return void toast.warning(apiMessage(error, 'No se pudo guardar'));
      }
      const next = { ...picks, [item.id]: q.id };
      const { error } = version
        ? await saveVersion(version.id, version.name, next)
        : await createVersion(wedding.id, 'Nuestra versión', next, tweaks);
      if (error)
        return void toast.warning(apiMessage(error, 'No se pudo guardar'));
      await reload();
    } catch {
      toast.warning('Sin conexión: no se ha guardado. Probad otra vez.');
    } finally {
      setBusy(false);
    }
  }

  const actions = (c: Card) => (
    <>
      <strong>
        {leftWith(c, w, budget.items, picks, tweaks, budget.targetCents)}
      </strong>
      {isIn(c) ? (
        <strong role="status" className="bodas-good">
          Está en «{version!.name}»
        </strong>
      ) : (
        <IonButton
          size="small"
          fill="outline"
          disabled={busy}
          aria-label={`Poner ${optionName(c.q)} en nuestra versión`}
          onClick={() => void put(c)}
        >
          Poner en nuestra versión
        </IonButton>
      )}
      {c.q.details && unsaid(c.q.details).length > 0 && (
        <IonButton
          size="small"
          fill="clear"
          aria-label={`Preguntar lo que falta a ${optionName(c.q)}`}
          onClick={() => setAsking(c.q)}
        >
          Preguntar lo que falta
        </IonButton>
      )}
    </>
  );

  return (
    <>
      {(hours.length > 1 || extras.length > 0) && (
        <fieldset className="bodas-chips">
          <legend>Lo que queréis</legend>
          {hours.length > 1 &&
            hours.map((h) => (
              <button
                key={h}
                type="button"
                aria-pressed={w.hours === h}
                onClick={() => want({ hours: h })}
              >
                {hoursText(h)}
              </button>
            ))}
          {extras.map((x) => {
            const on = w.extras.includes(x);
            return (
              <button
                key={x}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  want({
                    extras: on
                      ? w.extras.filter((o) => o !== x)
                      : [...w.extras, x],
                  })
                }
              >
                {x}
              </button>
            );
          })}
        </fieldset>
      )}
      <p className="bodas-compare-summary" role="status">
        {summary(item.quotes, w, tweaks)}
      </p>
      {current.guests !== null && list.some((d) => d.perGuestCents) && (
        <Muted>Para {current.guests} invitados.</Muted>
      )}
      {wide ? (
        <CompareTable
          label={`Opciones de ${item.name}, con IVA`}
          columns={cards.map((c) => ({
            id: c.q.id,
            head: (
              <>
                {optionName(c.q)}
                <span className="bodas-big">{euros(c.totalCents)}</span>
                <Muted>{noteOf(c)}</Muted>
              </>
            ),
            foot: <div className="bodas-compare-foot">{actions(c)}</div>,
          }))}
          rows={rowsOf(cards)}
        />
      ) : (
        <div className="bodas-money-cards">
          {cards.map((c) => (
            <ReadCard key={c.q.id} c={c}>
              {actions(c)}
            </ReadCard>
          ))}
        </div>
      )}
      <AskModal
        quote={asking}
        text={
          asking?.details && wedding
            ? askMessage(asking.details, {
                names: [wedding.partnerAName, wedding.partnerBName]
                  .filter(Boolean)
                  .join(' y '),
                date: wedding.date,
                place: item.isVenue ? null : (wedding.venue?.name ?? null),
              })
            : ''
        }
        onClose={() => setAsking(null)}
      />
    </>
  );
}

const noteOf = (c: Card): string =>
  !c.q.details
    ? 'Apuntada a mano'
    : c.missing.length
      ? c.missing.join('. ')
      : c.open
        ? 'Falta algún precio'
        : c.complete
          ? 'Ya incluye todo lo que queréis'
          : '';

const pageOf = (s: Details['priceSource']) => (s ? `Página ${s.page}` : '');

function ReadCard({ c, children }: { c: Card; children: ReactNode }) {
  const d = c.q.details;
  const lacks = d ? unsaid(d) : [];
  return (
    <section className="bodas-card bodas-read-card">
      <div className="bodas-sim-row">
        <strong>{optionName(c.q)}</strong>
        <span className="bodas-big">{euros(c.totalCents)}</span>
      </div>
      <div>
        <Muted>{d ? `En el PDF: ${paperText(c.q)}` : noteOf(c)}</Muted>
        {c.lines.map((l) => (
          <div key={l.label} className="bodas-sim-row">
            <span>{l.label}</span>
            <strong>{l.text}</strong>
          </div>
        ))}
        {c.complete && (
          <strong className="bodas-good">Ya incluye todo lo que queréis</strong>
        )}
        {c.missing.map((m) => (
          <strong key={m} className="bodas-unsaid">
            {m}
          </strong>
        ))}
      </div>
      {!!d?.notes.length && (
        <div>
          <strong className="bodas-unsaid">Letra pequeña</strong>
          {d.notes.map((n) => (
            <div key={n.text}>
              {n.text.replace(/\.$/, '')}. <Muted>{pageOf(n.source)}</Muted>
            </div>
          ))}
        </div>
      )}
      {lacks.length > 0 && (
        <div>
          <strong className="bodas-unsaid">No lo dice</strong>
          {lacks.map((x) => (
            <div key={x.label}>{x.label}</div>
          ))}
        </div>
      )}
      <div className="bodas-compare-foot">{children}</div>
    </section>
  );
}

function Cell({
  value,
  note,
  tone,
}: {
  value: string;
  note?: string;
  tone?: 'good' | 'unsaid';
}) {
  return (
    <>
      <strong className={tone && `bodas-${tone}`}>{value}</strong>
      {note && <Muted>{note}</Muted>}
    </>
  );
}

const UNSAID = <Cell value="No lo dice" tone="unsaid" />;
const note = (...parts: (string | false | null)[]) => {
  const text = parts.filter(Boolean).join(', ');
  return text && text[0].toUpperCase() + text.slice(1);
};
const page = (s: Details['priceSource']) => s && `página ${s.page}`;

function rowsOf(cards: Card[]): CompareRow[] {
  const read = cards.flatMap((c) => c.q.details ?? []);
  const row = (
    label: string,
    cell: (d: Details, q: Quote) => ReactNode,
  ): CompareRow => ({
    label,
    cells: cards.map(({ q }) =>
      q.details ? cell(q.details, q) : (factsOf(q).get(label) ?? '—'),
    ),
  });
  const labels = (of: (d: Details) => string[]) => [
    ...new Map(read.flatMap(of).map((x) => [x.toLowerCase(), x])).values(),
  ];
  const extras = labels((d) => d.extras.map((x) => x.name));
  const terms = labels((d) => d.terms.map((x) => x.label));
  return [
    {
      label: 'En el PDF',
      cells: cards.map(({ q }) => {
        const d = q.details;
        const base = d && baseCents(d);
        if (!d || base === null)
          return <Cell value={euros(q.totalCents)} note={vatText(q)} />;
        return (
          <Cell
            value={euros(detailsVat(d, base))}
            note={note(
              d.includesVat === null
                ? 'no dice si lleva IVA'
                : vatText({
                    amountCents: base,
                    includesVat: d.includesVat,
                    vatBps: d.vatBps,
                  }),
              page(d.priceSource),
            )}
          />
        );
      }),
    },
    ...(read.some((d) => d.guests)
      ? [
          row('Invitados', (d) =>
            d.guests ? (
              <Cell
                value={String(d.guests)}
                note={note(
                  d.perGuestCents !== null &&
                    `${euros(detailsVat(d, d.perGuestCents))} cada uno`,
                  d.minGuests !== null && `mínimo ${d.minGuests}`,
                  page(d.perGuestSource),
                )}
              />
            ) : (
              UNSAID
            ),
          ),
        ]
      : []),
    ...(read.some((d) => d.hours !== null)
      ? [
          row('Horas', (d) =>
            d.hours === null ? (
              UNSAID
            ) : (
              <Cell
                value={hoursText(d.hours)}
                note={note(
                  d.extraHourCents !== null &&
                    `${euros(detailsVat(d, d.extraHourCents))} cada hora más`,
                  page(d.extraHourSource ?? d.hoursSource),
                )}
              />
            ),
          ),
        ]
      : []),
    ...extras.map((name) =>
      row(name, (d) => {
        const x = extraOf(d, name);
        if (!x) return UNSAID;
        const where = note(page(x.source));
        if (x.state === 'INCLUDED')
          return <Cell value="Incluido" note={where} tone="good" />;
        if (x.state === 'NOT_OFFERED')
          return <Cell value="No lo hace" note={where} tone="unsaid" />;
        if (x.cents === null)
          return <Cell value="Aparte, sin precio" note={where} tone="unsaid" />;
        return (
          <Cell
            value={`${euros(detailsVat(d, x.cents))} ${x.required ? 'obligatorio' : 'aparte'}`}
            note={where}
          />
        );
      }),
    ),
    ...terms.map((label) =>
      row(label, (d) => {
        const t = d.terms.find(
          (x) => x.label.toLowerCase() === label.toLowerCase(),
        );
        return t?.text ? (
          <Cell value={t.text} note={note(page(t.source))} />
        ) : (
          UNSAID
        );
      }),
    ),
    ...(read.some((d) => d.notes.length)
      ? [
          row('Letra pequeña', (d) =>
            d.notes.length ? (
              <span>
                {d.notes.map((n) => (
                  <Cell
                    key={n.text}
                    value={n.text}
                    note={note(page(n.source))}
                    tone="unsaid"
                  />
                ))}
              </span>
            ) : (
              'Nada más'
            ),
          ),
        ]
      : []),
  ];
}

/** El mensaje para preguntar lo que falta: lo mandan ellos. */
function AskModal({
  quote,
  text,
  onClose,
}: {
  quote: Quote | null;
  text: string;
  onClose: () => void;
}) {
  return (
    <FormModal
      isOpen={quote !== null}
      title={quote ? `Preguntar a ${optionName(quote)}` : ''}
      onClose={onClose}
    >
      <Ask start={text} />
    </FormModal>
  );
}

function Ask({ start }: { start: string }) {
  const [text, setText] = useState(start);
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      toast.warning('No se pudo copiar. Seleccionad el texto y copiadlo.');
    }
  }
  return (
    <div className="bodas-form bodas-money-form">
      <IonTextarea
        className="core-field"
        label="Mensaje"
        labelPlacement="stacked"
        fill="outline"
        autoGrow
        rows={12}
        maxlength={3000}
        value={text}
        onIonInput={(e) => {
          setText(e.detail.value ?? '');
          setCopied(false);
        }}
      />
      <Muted>Lo mandáis vosotros, por WhatsApp o por correo.</Muted>
      <IonButton expand="block" onClick={() => void copy()}>
        {copied ? 'Copiado' : 'Copiar mensaje'}
      </IonButton>
    </div>
  );
}
