import { useState, type ReactNode } from 'react';
import { IonButton, IonInput } from '@ionic/react';
import { euros } from './format';
import { centsOf, priceText } from './gifts';
import { VAT_CHOICES } from './money';
import {
  detailsTotal,
  detailsVat,
  hoursText,
  type Details,
  type Extra,
} from './quotes-read';
import { Muted } from './ui';

type Source = Details['priceSource'];

const whole = (text: string, max: number) => {
  const n = Number(text.trim().replace(',', '.') || 'x');
  return n > 0 && n <= max ? n : undefined;
};

/**
 * Lo leído, dato a dato: el valor, la frase del documento y su página. La
 * pareja corrige lo que esté mal y apunta lo que falte.
 */
export function QuoteReview({
  details: d,
  isVenue,
  onChange,
  onOpenFile,
}: {
  details: Details;
  isVenue: boolean;
  onChange: (d: Details) => void;
  onOpenFile: () => void;
}) {
  // De uno en uno: el que se está corrigiendo.
  const [open, setOpen] = useState('');
  const total = detailsTotal(d);
  const row = (key: string) => ({
    open: open === key,
    onOpen: () => setOpen(key),
    onClose: () => setOpen(''),
  });
  const change = (over: Partial<Details>) => {
    onChange({ ...d, ...over });
    setOpen('');
  };
  const apart = (cents: number) =>
    d.includesVat === false && d.vatBps !== 0
      ? `${euros(cents)} + IVA`
      : euros(cents);
  const setExtra = (at: number, x: Extra) =>
    change({ extras: d.extras.map((o, i) => (i === at ? x : o)) });
  const byGuest = isVenue || !!(d.guests || d.perGuestCents || d.minGuests);

  const money = (
    key: string,
    label: string,
    cents: number | null,
    source: Source,
    save: (cents: number | null) => void,
  ) => (
    <Field
      key={key}
      label={label}
      value={cents === null ? '' : apart(cents)}
      source={source}
      {...row(key)}
    >
      <TextEdit
        label={`${label} (€)`}
        inputmode="decimal"
        start={priceText(cents)}
        onSave={(text) => {
          const n = centsOf(text);
          if (n === undefined) return 'Ponedlo en euros. Por ejemplo: 1.250.';
          save(n);
        }}
      />
    </Field>
  );
  const count = (
    key: string,
    label: string,
    n: number | null,
    source: Source,
    max: number,
    show: (n: number) => string,
    save: (n: number | null) => void,
  ) => (
    <Field
      key={key}
      label={label}
      value={n === null ? '' : show(n)}
      source={source}
      {...row(key)}
    >
      <TextEdit
        label={label}
        inputmode="decimal"
        start={n === null ? '' : String(n).replace('.', ',')}
        onSave={(text) => {
          if (!text.trim()) return save(null);
          const value = whole(text, max);
          if (!value || (max > 48 && !Number.isInteger(value)))
            return 'Ponedlo con un número.';
          save(value);
        }}
      />
    </Field>
  );

  return (
    <>
      <section className="bodas-card bodas-reading">
        <span>
          <Muted>En vuestras cuentas, con IVA</Muted>
          <span className="bodas-big" role="status">
            {total === null ? 'Falta el precio' : euros(total)}
          </span>
        </span>
        <IonButton fill="outline" size="small" onClick={onOpenFile}>
          Ver el documento
        </IonButton>
      </section>
      <section className="bodas-card bodas-quote-fields">
        <Field label="Quién" value={d.name} source={null} {...row('name')}>
          <TextEdit
            label="Quién"
            start={d.name}
            max={160}
            onSave={(text) => {
              if (!text.trim()) return 'Poned quién os lo ha mandado.';
              change({ name: text.trim() });
            }}
          />
        </Field>
        {money('price', 'Precio', d.priceCents, d.priceSource, (cents) =>
          change({ priceCents: cents, priceSource: null }),
        )}
        <Field
          label="IVA"
          value={
            d.includesVat === null
              ? ''
              : d.includesVat
                ? 'Incluido'
                : d.vatBps === 0
                  ? 'Sin IVA'
                  : `${String((d.vatBps ?? 2100) / 100).replace('.', ',')} % aparte`
          }
          source={d.vatSource}
          {...row('vat')}
        >
          <div className="bodas-chips" role="group" aria-label="IVA">
            {VAT_CHOICES.filter((c) => c.id !== 'OTHER').map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() =>
                  change({
                    includesVat: c.id === 'IN',
                    vatBps: c.id === 'IN' ? null : Number(c.id),
                    vatSource: null,
                  })
                }
              >
                {c.label}
              </button>
            ))}
          </div>
        </Field>
        {byGuest && (
          <>
            {count(
              'guests',
              'Invitados',
              d.guests,
              d.perGuestSource,
              5000,
              String,
              (guests) => change({ guests, perGuestSource: null }),
            )}
            {money(
              'each',
              'Precio por invitado',
              d.perGuestCents,
              d.perGuestSource,
              (perGuestCents) =>
                change({ perGuestCents, perGuestSource: null }),
            )}
            {count(
              'least',
              'Mínimo de invitados',
              d.minGuests,
              d.minGuests === null ? null : d.perGuestSource,
              5000,
              String,
              (minGuests) => change({ minGuests, perGuestSource: null }),
            )}
          </>
        )}
        {!isVenue && (
          <>
            {count(
              'hours',
              'Horas',
              d.hours,
              d.hoursSource,
              48,
              hoursText,
              (hours) => change({ hours, hoursSource: null }),
            )}
            {d.hours !== null &&
              money(
                'extraHour',
                'Cada hora más',
                d.extraHourCents,
                d.extraHourSource,
                (extraHourCents) =>
                  change({ extraHourCents, extraHourSource: null }),
              )}
          </>
        )}
        {d.extras.map((x, i) => (
          <Field
            key={`x${i}`}
            label={x.name}
            value={extraText(x, apart)}
            source={x.source}
            {...row(`x${i}`)}
          >
            <ExtraEdit x={x} onSave={(next) => setExtra(i, next)} />
          </Field>
        ))}
        {d.terms.map((t, i) => (
          <Field
            key={`t${i}`}
            label={t.label}
            value={t.text ?? ''}
            source={t.source}
            {...row(`t${i}`)}
          >
            <TextEdit
              label={t.label}
              start={t.text ?? ''}
              max={200}
              onSave={(text) =>
                change({
                  terms: d.terms.map((o, at) =>
                    at === i
                      ? { ...o, text: text.trim() || null, source: null }
                      : o,
                  ),
                })
              }
            />
          </Field>
        ))}
        {d.extras.length < 12 && (
          <div>
            {open === 'new' ? (
              <ExtraEdit
                x={null}
                onSave={(x) => {
                  if (
                    d.extras.some(
                      (o) => o.name.toLowerCase() === x.name.toLowerCase(),
                    )
                  )
                    return 'Eso ya está en la lista.';
                  change({ extras: [...d.extras, x] });
                }}
              />
            ) : (
              <IonButton
                size="small"
                fill="clear"
                onClick={() => setOpen('new')}
              >
                Apuntar algo más
              </IonButton>
            )}
          </div>
        )}
      </section>
      {d.notes.length > 0 && (
        <section className="bodas-card bodas-small-print">
          <strong>Letra pequeña</strong>
          {d.notes.map((n) => (
            <div key={n.text}>
              {n.text.replace(/\.$/, '')}. <Muted>{pageText(n.source)}</Muted>
            </div>
          ))}
        </section>
      )}
      {total !== null && d.includesVat === null && (
        <Muted>
          No dice si lleva IVA. Lo contamos como incluido; con el 21 % aparte
          serían{' '}
          {euros(detailsVat({ ...d, includesVat: false, vatBps: 2100 }, total))}
          .
        </Muted>
      )}
    </>
  );
}

const pageText = (s: Source) => (s ? `Página ${s.page}` : '');

const extraText = (x: Extra, money: (cents: number) => string) =>
  ({
    INCLUDED: 'Incluido',
    PRICED: `${money(x.cents ?? 0)}${x.required ? ', obligatorio' : ' aparte'}`,
    UNPRICED: 'Aparte, sin precio',
    NOT_OFFERED: 'No lo hace',
  })[x.state];

function Field({
  label,
  value,
  source,
  open,
  onOpen,
  onClose,
  children,
}: {
  label: string;
  /** Vacío: no lo dice. */
  value: string;
  source: Source;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  if (open)
    return (
      <div className="bodas-form bodas-field-edit">
        <strong>{label}</strong>
        {children}
        <IonButton size="small" fill="clear" onClick={onClose}>
          Dejarlo como estaba
        </IonButton>
      </div>
    );
  return (
    <div className="bodas-reading">
      <span>
        <Muted>{label}</Muted>
        <strong className={value ? undefined : 'bodas-unsaid'}>
          {value || 'No lo dice'}
        </strong>
        {value && source && (
          <Muted>
            «{source.quote}», página {source.page}
          </Muted>
        )}
      </span>
      <IonButton
        size="small"
        fill="clear"
        aria-label={`${value ? 'Corregir' : 'Apuntar'}: ${label}`}
        onClick={onOpen}
      >
        {value ? 'Corregir' : 'Apuntar'}
      </IonButton>
    </div>
  );
}

function TextEdit({
  label,
  start,
  inputmode,
  max = 14,
  onSave,
}: {
  label: string;
  start: string;
  inputmode?: 'decimal';
  max?: number;
  /** Devuelve qué falla, si falla. */
  onSave: (text: string) => string | void;
}) {
  const [text, setText] = useState(start);
  const [problem, setProblem] = useState('');
  return (
    <>
      <IonInput
        className="core-field"
        aria-label={label}
        fill="outline"
        inputmode={inputmode}
        maxlength={max}
        value={text}
        onIonInput={(e) => setText(e.detail.value ?? '')}
      />
      <div role="alert" className="bodas-problem">
        {problem}
      </div>
      <IonButton
        size="small"
        fill="outline"
        onClick={() => setProblem(onSave(text) ?? '')}
      >
        Listo
      </IonButton>
    </>
  );
}

const STATES = [
  ['INCLUDED', 'Incluido'],
  ['PRICED', 'Aparte'],
  ['NOT_OFFERED', 'No lo hace'],
] as const;

/** Un extra: si va dentro, cuánto cuesta aparte o si no lo hacen. */
function ExtraEdit({
  x,
  onSave,
}: {
  x: Extra | null;
  onSave: (x: Extra) => string | void;
}) {
  const [name, setName] = useState(x?.name ?? '');
  const [state, setState] = useState<Extra['state']>(
    x?.state === 'UNPRICED' ? 'PRICED' : (x?.state ?? 'INCLUDED'),
  );
  const [price, setPrice] = useState(priceText(x?.cents ?? null));
  const [problem, setProblem] = useState('');

  function save() {
    if (!name.trim()) return setProblem('Poned qué es. Por ejemplo: Álbum.');
    const cents = state === 'PRICED' ? centsOf(price) : null;
    if (cents === undefined)
      return setProblem('Poned el precio en euros. Por ejemplo: 250.');
    setProblem(
      onSave({
        name: name.trim(),
        state: state === 'PRICED' && cents === null ? 'UNPRICED' : state,
        cents,
        required: x?.required ?? false,
        source: null,
      }) ?? '',
    );
  }

  return (
    <>
      {!x && (
        <IonInput
          className="core-field"
          label="Qué"
          labelPlacement="stacked"
          fill="outline"
          autocapitalize="sentences"
          maxlength={60}
          placeholder="Álbum"
          value={name}
          onIonInput={(e) => setName(e.detail.value ?? '')}
        />
      )}
      <div className="bodas-chips" role="group" aria-label="Cómo va">
        {STATES.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={state === id}
            onClick={() => setState(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {state === 'PRICED' && (
        <IonInput
          className="core-field"
          label="Precio (€)"
          labelPlacement="stacked"
          fill="outline"
          inputmode="decimal"
          maxlength={14}
          helperText="Vacío si no lo dice."
          value={price}
          onIonInput={(e) => setPrice(e.detail.value ?? '')}
        />
      )}
      <div role="alert" className="bodas-problem">
        {problem}
      </div>
      <IonButton size="small" fill="outline" onClick={save}>
        Listo
      </IonButton>
    </>
  );
}
