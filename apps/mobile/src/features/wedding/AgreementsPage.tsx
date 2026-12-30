import { useState } from 'react';
import { IonButton, IonInput, IonSpinner, useIonRouter } from '@ionic/react';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import {
  createAgreement,
  STATE,
  useAgreements,
  type Agreement,
} from './agreements';
import { euros } from './format';
import { useForm, useSave } from './form';
import { FormModal } from './FormModal';
import { optionName, useMoney, type Money } from './money';
import { Muted, Pill, RowLink, Screen } from './ui';
import { useWeddingId } from './use-my-wedding';

/** Lo acordado con la finca y con cada proveedor. */
export default function AgreementsPage() {
  const weddingId = useWeddingId();
  const { data, error, reload } = useAgreements(weddingId);
  const { data: money } = useMoney(weddingId);
  const [adding, setAdding] = useState(false);
  const router = useIonRouter();
  return (
    <Screen title="Acuerdos" back="/tabs/pagos" onRefresh={reload}>
      <Muted>
        Lo que habláis con la finca y los proveedores, por escrito y con su sí.
        Cada uno ve solo lo suyo.
      </Muted>
      {error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : !data ? (
        <SkeletonList rows={4} />
      ) : data.length === 0 ? (
        <EmptyState
          title="Aún no hay ninguno"
          description="Apuntad qué incluye, qué se paga aparte y las fechas. Luego se lo mandáis y lo confirma desde el móvil, sin cuenta."
        />
      ) : (
        <div className="bodas-card bodas-money-rows">
          {data.map((a) => (
            <RowLink key={a.id} to={`/tabs/pagos/acuerdos/${a.id}`}>
              <span>
                <strong>{a.name}</strong>
                <Muted>
                  {a.totalCents !== null && `${euros(a.totalCents)} · `}
                  {a.items.length === 0
                    ? 'Nada apuntado'
                    : a.items.length === 1
                      ? '1 cosa apuntada'
                      : `${a.items.length} cosas apuntadas`}
                </Muted>
              </span>
              <Pill tone={STATE[a.state].tone}>{STATE[a.state].label}</Pill>
            </RowLink>
          ))}
        </div>
      )}
      {data && weddingId && (
        <>
          <IonButton expand="block" onClick={() => setAdding(true)}>
            Añadir un acuerdo
          </IonButton>
          <FormModal
            isOpen={adding}
            title="Nuevo acuerdo"
            onClose={() => setAdding(false)}
          >
            <NewForm
              weddingId={weddingId}
              money={money}
              used={data.flatMap((a) => (a.quoteId ? [a.quoteId] : []))}
              onAdded={(a) => router.push(`/tabs/pagos/acuerdos/${a.id}`)}
            />
          </FormModal>
        </>
      )}
    </Screen>
  );
}

function NewForm({
  weddingId,
  money,
  used,
  onAdded,
}: {
  weddingId: string;
  money: Money | undefined;
  used: string[];
  onAdded: (a: Agreement) => void;
}) {
  const [quoteId, setQuoteId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const { saving, problem, setProblem, run } = useSave();
  const { close, dirty } = useForm();
  const options = (money?.budget.items ?? []).flatMap((i) =>
    i.quotes
      .filter((q) => !used.includes(q.id))
      .map((q) => ({ id: q.id, name: optionName(q), item: i.name })),
  );

  function save() {
    if (!quoteId && !name.trim())
      return setProblem('Elegid con quién es, o escribid su nombre.');
    void run(
      () => createAgreement(weddingId, quoteId ? { quoteId } : { name }),
      'Añadido',
      (a) => {
        close();
        if (a) onAdded(a);
      },
    );
  }

  return (
    <div className="bodas-form bodas-money-form">
      {options.length > 0 && (
        <fieldset className="bodas-chips">
          <legend>De lo que tenéis en Dinero</legend>
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={quoteId === o.id}
              onClick={() => {
                dirty();
                setProblem('');
                setQuoteId(quoteId === o.id ? null : o.id);
              }}
            >
              {o.name} · {o.item}
            </button>
          ))}
          <Muted>Se copia el precio y lo que ya teníais apuntado.</Muted>
        </fieldset>
      )}
      {!quoteId && (
        <IonInput
          className="core-field"
          label={options.length ? 'O con otra persona' : 'Con quién es'}
          labelPlacement="stacked"
          fill="outline"
          autocapitalize="words"
          maxlength={160}
          placeholder="Floristería Azahar"
          value={name}
          onIonInput={(e) => {
            dirty();
            setProblem('');
            setName(e.detail.value ?? '');
          }}
        />
      )}
      <div role="alert" className="bodas-problem">
        {problem}
      </div>
      <IonButton expand="block" disabled={saving} onClick={save}>
        {saving ? <IonSpinner name="crescent" /> : 'Empezar'}
      </IonButton>
    </div>
  );
}
