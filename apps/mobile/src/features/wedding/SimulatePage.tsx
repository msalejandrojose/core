import { useState } from 'react';
import { IonButton, IonIcon, IonInput } from '@ionic/react';
import { addOutline, removeOutline } from 'ionicons/icons';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import type { BudgetItem } from './budget';
import { apiMessage, euros } from './format';
import {
  createVersion,
  difference,
  draftLines,
  leftOutKey,
  lineText,
  optionName,
  picksOf,
  quoteTotal,
  totalOf,
  useMoney,
  type Line,
  type Money,
} from './money';
import {
  draftName,
  guestNote,
  sameDraft,
  startGuests,
  type Draft,
} from './simulate';
import { Muted, Screen } from './ui';
import { useMyWedding, type MyWedding } from './use-my-wedding';
import { useWide } from './use-wide';

const TITLE = '¿Qué pasa si…?';

/** Mover invitados y opciones para ver cuánto cambia, sin tocar nada. */
export function SimulatePage() {
  const mine = useMyWedding();
  const wedding = mine.status === 'ok' ? mine.wedding : undefined;
  const { data, setData, error, reload } = useMoney(wedding?.id);
  if (data?.budget.items.length && wedding)
    return (
      <Simulator
        key={data.current.versionId ?? ''}
        wedding={wedding}
        money={data}
        setMoney={setData}
      />
    );
  return (
    <Screen title={TITLE} back="/tabs/pagos">
      {data ? (
        <EmptyState
          title="Primero, los gastos"
          description="Añadid la finca, la música, las flores… y volved a probar."
        />
      ) : error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : (
        <SkeletonList rows={6} />
      )}
    </Screen>
  );
}

const OPEN = '?';
const NONE = '-';

function Simulator({
  wedding,
  money,
  setMoney,
}: {
  wedding: MyWedding;
  money: Money;
  setMoney: (m: Money) => void;
}) {
  const { items, targetCents } = money.budget;
  const wide = useWide();
  const now: Draft = {
    picks: picksOf(money.current.lines),
    guests: money.current.guests,
    leftOut: money.current.leftOut,
  };
  const [draft, setDraft] = useState<Draft | null>(null);
  const d = draft ?? now;
  const change = (over: Partial<Draft>) => {
    setSaved('');
    setName(null);
    setDraft({ ...d, ...over });
  };
  // Con el campo del nombre abierto no es `null`.
  const [name, setName] = useState<string | null>(null);
  const [saved, setSaved] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  const from = startGuests(items, now, wedding.estimatedGuests);
  const guests = d.guests ?? from;
  const setGuests = (n: number) => {
    const next = Math.min(1000, Math.max(1, n));
    // Al volver al de antes no queda nada cambiado.
    change({ guests: next === from ? now.guests : next });
  };

  const before = money.current.lines;
  const middle = draftLines(items, now.picks, { ...now, guests: d.guests });
  const lines = draftLines(items, d.picks, d);
  const total = totalOf(lines);
  const delta = total - totalOf(before);
  const changed = !sameDraft(now, d);
  const target = difference(total, targetCents);
  const note = guestNote(items, d, guests, targetCents);
  const versionName = money.versions.find(
    (v) => v.id === money.current.versionId,
  )?.name;

  const movable = items.filter((i) => i.quotes.length > 0);
  const fixed = items.filter((i) => !i.quotes.length && i.estimatedCents > 0);

  async function save() {
    if (!name?.trim()) return setProblem('Ponedle un nombre.');
    setSaving(true);
    setProblem('');
    try {
      const { data, error } = await createVersion(wedding.id, name, d.picks, {
        guests: d.guests,
        leftOut: d.leftOut,
      });
      if (!data) return setProblem(apiMessage(error, 'No se pudo guardar'));
      setSaved(name.trim());
      setName(null);
      setMoney(data.view);
    } catch {
      setProblem('Sin conexión: no se ha guardado. Probad otra vez.');
    } finally {
      setSaving(false);
    }
  }

  const result = (
    <div className="bodas-money-foot">
      <div className="bodas-sim-total" role="status">
        <span className="bodas-big">{euros(total)}</span>
        <span>
          <strong data-sign={sign(delta)}>
            {delta
              ? `${euros(Math.abs(delta))} ${delta > 0 ? 'más' : 'menos'} que ahora`
              : 'Igual que ahora'}
          </strong>
          {target && (
            <Muted>
              {target.over || total !== targetCents
                ? `${target.text} del tope`
                : target.text}
            </Muted>
          )}
        </span>
      </div>
      <div role="alert" className="bodas-problem">
        {problem}
      </div>
      {saved ? (
        <>
          <strong role="status">«{saved}» está en Versiones</strong>
          <Muted>La finca no ve nada de esto.</Muted>
          <IonButton
            expand="block"
            fill="outline"
            routerLink="/tabs/pagos?ver=versiones"
          >
            Ver las versiones
          </IonButton>
        </>
      ) : name !== null ? (
        <div className="bodas-form bodas-sim-name">
          <IonInput
            className="core-field"
            label="Nombre de la versión"
            labelPlacement="stacked"
            fill="outline"
            autocapitalize="sentences"
            maxlength={80}
            value={name}
            onIonInput={(e) => setName(e.detail.value ?? '')}
          />
          <div className="bodas-sim-buttons">
            <IonButton fill="outline" onClick={() => setName(null)}>
              Cancelar
            </IonButton>
            <IonButton disabled={saving} onClick={() => void save()}>
              Guardar
            </IonButton>
          </div>
        </div>
      ) : (
        <div className="bodas-sim-buttons">
          {changed && (
            <IonButton
              fill="outline"
              onClick={() => {
                setDraft(null);
                setProblem('');
              }}
            >
              Deshacer
            </IonButton>
          )}
          <IonButton
            disabled={!changed}
            onClick={() => setName(draftName(items, now, d))}
          >
            Guardar como versión
          </IonButton>
        </div>
      )}
    </div>
  );

  const controls = (
    <div className="bodas-sim-controls">
      <section className="bodas-card bodas-sim-guests">
        <Head
          label="Invitados"
          htmlFor="sim-invitados"
          delta={totalOf(middle) - totalOf(before)}
        />
        <div className="bodas-sim-stepper">
          <IonButton
            fill="outline"
            shape="round"
            aria-label="Un invitado menos"
            onClick={() => setGuests(guests - 1)}
          >
            <IonIcon slot="icon-only" icon={removeOutline} />
          </IonButton>
          <output htmlFor="sim-invitados">{guests}</output>
          <IonButton
            fill="outline"
            shape="round"
            aria-label="Un invitado más"
            onClick={() => setGuests(guests + 1)}
          >
            <IonIcon slot="icon-only" icon={addOutline} />
          </IonButton>
        </div>
        <input
          id="sim-invitados"
          type="range"
          min={Math.min(20, from)}
          max={Math.max(200, Math.ceil((from * 1.5) / 10) * 10)}
          value={guests}
          onChange={(e) => setGuests(Number(e.target.value))}
        />
        <div className="bodas-sim-row">
          <strong>
            {note.eachCents <= 0
              ? 'Sin precio por invitado'
              : note.minimum
                ? 'Por debajo del mínimo'
                : `Cada invitado son ${euros(note.eachCents)}`}
          </strong>
          {note.fit !== null && (
            <Muted>
              {note.fit
                ? `En vuestro tope caben ${note.fit}`
                : `Os pasáis del tope con cualquier número`}
            </Muted>
          )}
        </div>
        {(note.minimum || note.eachCents <= 0) && (
          <p className="bodas-sim-note" role="status">
            {note.minimum
              ? `${note.minimum.name} cobra ${note.minimum.guests} invitados como mínimo. Aunque vengáis ${guests}, pagáis ${note.minimum.guests}.`
              : note.flat
                ? `${note.flat.name} solo os dio ${note.flat.guests ? `el precio para ${note.flat.guests} invitados` : 'un precio total'}. Preguntadles cuánto cambia si sois más o menos.`
                : 'Elegid una finca con precio por invitado para ver cuánto cambia.'}
          </p>
        )}
      </section>
      {movable.map((i) => (
        <Expense
          key={i.id}
          item={i}
          items={items}
          draft={d}
          line={lineOf(lines, i.id)}
          delta={
            lineOf(lines, i.id).amountCents - lineOf(middle, i.id).amountCents
          }
          onChange={change}
        />
      ))}
      {fixed.length > 0 && (
        <Muted>
          Se queda igual: {fixed.map((i) => i.name).join(', ')},{' '}
          {euros(fixed.reduce((n, i) => n + i.estimatedCents, 0))}.
        </Muted>
      )}
    </div>
  );

  return (
    <Screen
      title={TITLE}
      back="/tabs/pagos"
      wide
      footer={wide ? undefined : result}
    >
      {versionName && <Muted>Desde «{versionName}»</Muted>}
      {wide ? (
        <div className="bodas-sim">
          {controls}
          <section className="bodas-card bodas-sim-result">
            {result}
            <Table
              items={items}
              before={before}
              lines={lines}
              total={total}
              guests={
                guests === from
                  ? ['', '']
                  : [`, ${from} invitados`, `, ${guests} invitados`]
              }
            />
          </section>
        </div>
      ) : (
        controls
      )}
    </Screen>
  );
}

const lineOf = (lines: Line[], id: string) =>
  lines.find((l) => l.budgetItemId === id)!;

const sign = (n: number) => (n > 0 ? 'up' : n < 0 ? 'down' : undefined);

function Delta({ cents }: { cents: number }) {
  return (
    <strong className="bodas-sim-delta" data-sign={sign(cents)}>
      {cents ? `${cents > 0 ? '+' : '−'}${euros(Math.abs(cents))}` : 'Igual'}
    </strong>
  );
}

function Head({
  label,
  htmlFor,
  delta,
}: {
  label: string;
  htmlFor?: string;
  delta: number;
}) {
  return (
    <div className="bodas-sim-row">
      {htmlFor ? (
        <label htmlFor={htmlFor}>{label}</label>
      ) : (
        <strong>{label}</strong>
      )}
      <Delta cents={delta} />
    </div>
  );
}

function Expense({
  item,
  items,
  draft: d,
  line,
  delta,
  onChange,
}: {
  item: BudgetItem;
  items: BudgetItem[];
  draft: Draft;
  line: Line;
  delta: number;
  onChange: (over: Partial<Draft>) => void;
}) {
  const id = `sim-${item.id}`;
  const covered = line.state === 'COVERED';
  const picked = d.picks[item.id];
  const quote = covered ? undefined : item.quotes.find((q) => q.id === picked);
  const extras = quote?.pricing?.extras ?? [];
  return (
    <section className="bodas-card bodas-sim-expense">
      <Head
        label={item.name}
        htmlFor={covered ? undefined : id}
        delta={delta}
      />
      {covered ? (
        <span className="bodas-sim-covered">{lineText(line, items)}</span>
      ) : (
        <select
          id={id}
          className="bodas-select"
          value={quote?.id ?? (picked === null ? NONE : OPEN)}
          onChange={(e) => {
            const picks = { ...d.picks };
            if (e.target.value === OPEN) delete picks[item.id];
            else
              picks[item.id] = e.target.value === NONE ? null : e.target.value;
            onChange({ picks });
          }}
        >
          {item.quotes.map((q) => (
            <option key={q.id} value={q.id}>
              {optionName(q)}, {euros(quoteTotal(q, d))}
            </option>
          ))}
          <option value={OPEN}>
            {item.estimatedCents
              ? `Calculado, ${euros(item.estimatedCents)}`
              : 'Por decidir'}
          </option>
          <option value={NONE}>Sin esto</option>
        </select>
      )}
      {extras.map((x) => {
        const key = leftOutKey(quote!.id, x.id);
        return (
          <label key={x.id} className="bodas-sim-extra">
            <input
              type="checkbox"
              checked={!d.leftOut.includes(key)}
              onChange={(e) =>
                onChange({
                  leftOut: e.target.checked
                    ? d.leftOut.filter((k) => k !== key)
                    : [...d.leftOut, key],
                })
              }
            />
            <span>{x.name}</span>
            <strong>
              {euros(x.cents)}
              {x.perGuest && ' por invitado'}
            </strong>
          </label>
        );
      })}
    </section>
  );
}

function Table({
  items,
  before,
  lines,
  total,
  guests,
}: {
  items: BudgetItem[];
  before: Line[];
  lines: Line[];
  total: number;
  guests: [string, string];
}) {
  const was = totalOf(before);
  const cell = (l: Line, item: BudgetItem, who: string) => {
    const q = item.quotes.find((x) => x.id === l.quoteId);
    const varies = l.state === 'PICKED' && !!q?.pricing?.perGuestCents;
    return (
      <td>
        {l.amountCents > 0 && <strong>{euros(l.amountCents)}</strong>}
        <Muted>
          {lineText(l, items)}
          {varies && who}
        </Muted>
      </td>
    );
  };
  return (
    <table className="bodas-sim-table">
      <thead>
        <tr>
          <th scope="col">Gasto</th>
          <th scope="col">Ahora</th>
          <th scope="col">Con los cambios</th>
          <th scope="col">Diferencia</th>
        </tr>
      </thead>
      <tbody>
        {items.map((i) => {
          const a = lineOf(before, i.id);
          const b = lineOf(lines, i.id);
          return (
            <tr key={i.id}>
              <th scope="row">{i.name}</th>
              {cell(a, i, guests[0])}
              {cell(b, i, guests[1])}
              <td>
                <Delta cents={b.amountCents - a.amountCents} />
              </td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          <td>{euros(was)}</td>
          <td>{euros(total)}</td>
          <td>
            <Delta cents={total - was} />
          </td>
        </tr>
      </tfoot>
    </table>
  );
}
