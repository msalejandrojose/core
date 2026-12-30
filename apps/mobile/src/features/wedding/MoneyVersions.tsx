import { useState } from 'react';
import {
  IonButton,
  IonInput,
  IonRadio,
  IonRadioGroup,
  useIonAlert,
  useIonRouter,
} from '@ionic/react';
import { useParams } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { CompareTable } from './CompareTable';
import { apiMessage, euros } from './format';
import { centsOf, priceText } from './gifts';
import {
  chooseVersion,
  createVersion,
  difference,
  leftOutText,
  draftLines,
  lineText,
  optionName,
  optionNote,
  picksOf,
  quoteTotal,
  removeVersion,
  saveVersion,
  setTarget,
  totalOf,
  useMoney,
  type Money,
  type Picks,
  type Version,
} from './money';
import type { MoneyTabProps } from './MoneyPage';
import { Difference } from './MoneySummary';
import { Muted, Pill, Screen } from './ui';
import { useWeddingId } from './use-my-wedding';

/** Presupuestos completos: cada uno combina una opción de cada gasto. */
export function MoneyVersions({ wedding, money, setMoney }: MoneyTabProps) {
  const { versions, budget } = money;
  const [busy, setBusy] = useState(false);
  const [alert] = useIonAlert();

  async function run(send: () => Promise<{ data?: Money; error?: unknown }>) {
    setBusy(true);
    try {
      const { data, error } = await send();
      if (data) setMoney(data);
      else toast.warning(apiMessage(error, 'No se pudo guardar'));
    } catch {
      toast.warning('Sin conexión: no se ha guardado');
    } finally {
      setBusy(false);
    }
  }

  const askTarget = () =>
    void alert({
      header: 'Vuestro tope',
      message: 'Lo que no queréis pasar, en euros. Vacío, sin tope.',
      inputs: [
        {
          name: 'target',
          type: 'text',
          placeholder: '28.000',
          value: priceText(budget.targetCents),
          attributes: { inputmode: 'decimal', 'aria-label': 'Tope en euros' },
        },
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Guardar',
          handler: (v: { target: string }) => {
            const cents = centsOf(v.target);
            if (cents === undefined) {
              toast.warning('Ponedlo en euros. Por ejemplo: 28.000');
              return false;
            }
            void run(() => setTarget(wedding.id, cents));
          },
        },
      ],
    });

  return (
    <>
      <div className="bodas-money-bar">
        <span>
          {budget.targetCents === null ? (
            'Sin tope'
          ) : (
            <>
              Vuestro tope: <strong>{euros(budget.targetCents)}</strong>
            </>
          )}
          <IonButton size="small" fill="clear" onClick={askTarget}>
            {budget.targetCents === null ? 'Poner uno' : 'Cambiarlo'}
          </IonButton>
        </span>
        {versions.length > 1 && (
          <IonButton
            size="small"
            fill="outline"
            routerLink="/tabs/pagos/comparar"
          >
            Comparar
          </IonButton>
        )}
      </div>
      {!versions.length && (
        <EmptyState
          title="Haced vuestra primera versión"
          description="Una versión es un presupuesto entero: una opción de cada gasto. Tened varias, como «La barata con el DJ bueno», y elegid la que más os guste."
        />
      )}
      <div className="bodas-money-cards">
        {versions.map((v) => (
          <section
            key={v.id}
            className="bodas-card"
            data-chosen={v.chosen || undefined}
          >
            <div className="bodas-gift-head">
              <strong>{v.name}</strong>
              {v.chosen && <Pill tone="plum">La vuestra</Pill>}
            </div>
            <Total version={v} money={money} />
            <Muted>
              {v.lines
                .filter((l) => l.state !== 'OPEN' || l.amountCents)
                .map((l) =>
                  l.state === 'NONE'
                    ? `Sin ${budget.items.find((i) => i.id === l.budgetItemId)?.name.toLowerCase()}`
                    : l.state === 'PICKED'
                      ? lineText(l, budget.items)
                      : '',
                )
                .concat(
                  v.guests ? `${v.guests} invitados` : '',
                  leftOutText(money.budget.items, v.lines, v.leftOut),
                )
                .filter(Boolean)
                .join(' · ')}
            </Muted>
            <div className="bodas-gift-buttons">
              <IonButton
                fill="outline"
                routerLink={`/tabs/pagos/version/${v.id}`}
                aria-label={`Cambiar ${v.name}`}
              >
                Cambiar
              </IonButton>
              {!v.chosen && (
                <IonButton
                  disabled={busy}
                  aria-label={`Elegir ${v.name}`}
                  onClick={() => void run(() => chooseVersion(v.id))}
                >
                  Elegir esta
                </IonButton>
              )}
            </div>
          </section>
        ))}
      </div>
      <IonButton expand="block" routerLink="/tabs/pagos/version/nueva">
        Nueva versión
      </IonButton>
      <Muted>Elegir una versión no avisa a nadie: es solo para vosotros.</Muted>
    </>
  );
}

function Total({ version, money }: { version: Version; money: Money }) {
  const d = difference(version.totalCents, money.budget.targetCents);
  return (
    <div className="bodas-money-price">
      <span className="bodas-big">{euros(version.totalCents)}</span>
      {d && <Difference text={d.text} over={d.over} />}
    </div>
  );
}

// ── Lado a lado ──────────────────────────────────────────────────────────

export function CompareVersionsPage() {
  const { data, error, reload } = useMoney(useWeddingId());
  return (
    <Screen
      title="Comparar versiones"
      back="/tabs/pagos"
      onRefresh={reload}
      wide
    >
      {data ? (
        <>
          <CompareTable
            label="Versiones"
            columns={data.versions.map((v) => ({
              id: v.id,
              head: (
                <>
                  {v.name}
                  <Total version={v} money={data} />
                  {v.chosen && <Pill tone="plum">La vuestra</Pill>}
                </>
              ),
              foot: (
                <IonButton
                  size="small"
                  fill="outline"
                  routerLink={`/tabs/pagos/version/${v.id}`}
                  aria-label={`Cambiar ${v.name}`}
                >
                  Cambiar
                </IonButton>
              ),
            }))}
            rows={data.budget.items.map((i) => ({
              label: i.name,
              cells: data.versions.map((v) => {
                const l = v.lines.find((x) => x.budgetItemId === i.id)!;
                return (
                  <>
                    {l.amountCents > 0 && (
                      <strong>{euros(l.amountCents)}</strong>
                    )}
                    <Muted>{lineText(l, data.budget.items)}</Muted>
                  </>
                );
              }),
            }))}
          />
          <Muted>Todo con el IVA incluido.</Muted>
        </>
      ) : error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : (
        <SkeletonList rows={6} />
      )}
    </Screen>
  );
}

// ── Cambiar una ──────────────────────────────────────────────────────────

export function VersionPage() {
  const { id } = useParams<{ id: string }>();
  const weddingId = useWeddingId();
  const { data, setData, error, reload } = useMoney(weddingId);
  const version = data?.versions.find((v) => v.id === id);
  if (data && weddingId && (version || id === 'nueva'))
    return (
      <VersionForm
        key={id}
        weddingId={weddingId}
        money={data}
        setMoney={setData}
        version={version}
      />
    );
  return (
    <Screen title="Versión" back="/tabs/pagos">
      {data ? (
        <EmptyState title="Esta versión ya no existe" />
      ) : error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : (
        <SkeletonList rows={6} />
      )}
    </Screen>
  );
}

const NONE = '-';
const OPEN = '?';

function VersionForm({
  weddingId,
  money,
  setMoney,
  version,
}: {
  weddingId: string;
  money: Money;
  setMoney: (m: Money) => void;
  version?: Version;
}) {
  const { items } = money.budget;
  const [name, setName] = useState(
    version?.name ??
      (money.versions.length
        ? `Versión ${money.versions.length + 1}`
        : 'Nuestra versión'),
  );
  // Una nueva empieza como la suya.
  const [picks, setPicks] = useState<Picks>(() =>
    picksOf(version?.lines ?? money.current.lines),
  );
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const router = useIonRouter();
  const [alert] = useIonAlert();
  // Una nueva empieza como la suya, también en los invitados.
  const { guests, leftOut } = version ?? money.current;
  const lines = draftLines(items, picks, { guests, leftOut });
  const total = totalOf(lines);
  const diff = difference(total, money.budget.targetCents);

  async function run(
    send: () => Promise<{ data?: Money; error?: unknown }>,
    text: string,
    done = setMoney,
  ) {
    setSaving(true);
    setProblem('');
    try {
      const res = await send();
      if (!res.data)
        return setProblem(apiMessage(res.error, 'No se pudo guardar'));
      done(res.data);
      toast.success(text);
      router.push('/tabs/pagos?ver=versiones', 'back', 'pop');
    } catch {
      setProblem('Sin conexión: no se ha guardado. Probad otra vez.');
    } finally {
      setSaving(false);
    }
  }

  function save() {
    if (!name.trim()) return setProblem('Ponedle un nombre.');
    // Lo que se haya borrado mientras tanto queda por decidir.
    const valid = picksOf(lines);
    void run(
      () =>
        version
          ? saveVersion(version.id, name, valid)
          : createVersion(weddingId, name, valid, {
              guests,
              leftOut,
            }).then((r) => ({
              data: r.data?.view,
              error: r.error,
            })),
      'Guardada',
    );
  }

  const askRemove = () =>
    void alert({
      header: `¿Borrar «${version!.name}»?`,
      message: 'Vuestros gastos y sus opciones siguen igual.',
      buttons: [
        { text: 'Dejarla', role: 'cancel' },
        {
          text: 'Borrarla',
          role: 'destructive',
          // La lista se recarga al volver; aquí aún se está viendo.
          handler: () =>
            void run(
              () => removeVersion(version!.id),
              'Borrada',
              () => {},
            ),
        },
      ],
    });

  return (
    <Screen
      title={version ? 'Cambiar versión' : 'Nueva versión'}
      back="/tabs/pagos"
      footer={
        <div className="bodas-money-foot">
          <div role="alert" className="bodas-problem">
            {problem}
          </div>
          <div className="bodas-money-price" role="status">
            <span className="bodas-big">{euros(total)}</span>
            {diff && <Difference text={diff.text} over={diff.over} />}
          </div>
          <IonButton expand="block" disabled={saving} onClick={save}>
            Guardar
          </IonButton>
        </div>
      }
    >
      <div className="bodas-form">
        <IonInput
          className="core-field"
          label="Nombre"
          labelPlacement="stacked"
          fill="outline"
          autocapitalize="sentences"
          maxlength={80}
          value={name}
          onIonInput={(e) => setName(e.detail.value ?? '')}
        />
      </div>
      {guests !== null && <Muted>Para {guests} invitados.</Muted>}
      {!items.length && (
        <EmptyState
          title="Primero, los gastos"
          description="Añadid la finca, la música, las flores… y volved a combinarlos."
        />
      )}
      {items.map((i) => {
        const line = lines.find((l) => l.budgetItemId === i.id)!;
        const value = line.quoteId ?? (picks[i.id] === null ? NONE : OPEN);
        return (
          <section key={i.id} className="bodas-card bodas-money-pick">
            <strong id={`gasto-${i.id}`}>{i.name}</strong>
            {line.state === 'COVERED' ? (
              <p>{lineText(line, items)}: no se paga aparte.</p>
            ) : (
              <IonRadioGroup
                value={value}
                aria-labelledby={`gasto-${i.id}`}
                onIonChange={(e) => {
                  const v = e.detail.value as string;
                  setPicks((p) => {
                    const next = { ...p };
                    if (v === OPEN) delete next[i.id];
                    else next[i.id] = v === NONE ? null : v;
                    return next;
                  });
                }}
              >
                {i.quotes.map((q) => (
                  <IonRadio
                    key={q.id}
                    value={q.id}
                    labelPlacement="end"
                    justify="start"
                    className="bodas-radio"
                  >
                    <span>
                      <span>
                        {optionName(q)}
                        {optionNote(q) && <Muted>{optionNote(q)}</Muted>}
                      </span>
                      <strong>
                        {euros(quoteTotal(q, { guests, leftOut }))}
                      </strong>
                    </span>
                  </IonRadio>
                ))}
                <IonRadio
                  value={OPEN}
                  labelPlacement="end"
                  justify="start"
                  className="bodas-radio"
                >
                  <span>
                    <span>
                      {i.estimatedCents ? 'Calculado' : 'Por decidir'}
                    </span>
                    {i.estimatedCents > 0 && (
                      <strong>{euros(i.estimatedCents)}</strong>
                    )}
                  </span>
                </IonRadio>
                <IonRadio
                  value={NONE}
                  labelPlacement="end"
                  justify="start"
                  className="bodas-radio"
                >
                  <span>
                    <span>Sin esto</span>
                  </span>
                </IonRadio>
              </IonRadioGroup>
            )}
          </section>
        );
      })}
      {version?.chosen && money.versions.length > 1 ? (
        <Muted>Esta es la vuestra. Para borrarla, elegid antes otra.</Muted>
      ) : version ? (
        <IonButton
          expand="block"
          fill="clear"
          color="danger"
          disabled={saving}
          onClick={askRemove}
        >
          Borrar esta versión
        </IonButton>
      ) : null}
    </Screen>
  );
}
