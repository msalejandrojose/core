import { useState } from 'react';
import {
  IonButton,
  IonInput,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  useIonAlert,
  useIonViewWillEnter,
} from '@ionic/react';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { euros } from './format';
import { useForm, useSave } from './form';
import { FormModal } from './FormModal';
import {
  centsOf,
  METHOD_LABEL,
  noteGift,
  priceText,
  removeContribution,
  updateNoted,
  useGifts,
  type Contribution,
  type GiftList,
} from './gifts';
import type { MoneyTabProps } from './MoneyPage';
import { Stat } from './MoneySummary';
import { Muted, Pill, RowLink } from './ui';

type Giver = GiftList['without'][number];
type Editing = Contribution | Giver | 'new' | null;

const isGift = (e: Exclude<Editing, 'new' | null>): e is Contribution =>
  'giftName' in e;

const how = (c: Contribution) =>
  [
    c.method && METHOD_LABEL[c.method],
    c.giftName,
    c.giftId && 'lista de regalos',
  ]
    .filter(Boolean)
    .join(', ');

/** Qué les ha dado cada invitado, venga de la lista o en un sobre. */
export function MoneyGifts({ wedding, reload: reloadMoney }: MoneyTabProps) {
  const { data, setData, error, reload } = useGifts(wedding.id);
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  useIonViewWillEnter(() => void reload());

  if (!data)
    return error ? (
      <ErrorState onRetry={() => void reload()} />
    ) : (
      <SkeletonList rows={5} />
    );
  const got = data.contributions;
  const things = got.filter((c) => !c.pending && c.giftName && isThing(c));
  const money = got
    .filter((c) => !c.pending)
    .reduce((n, c) => n + (c.amountCents ?? 0), 0);

  return (
    <>
      <div className="bodas-stats">
        <Stat label="En dinero" value={euros(money)} />
        <Stat label="Otros regalos" value={String(things.length)} />
      </div>
      <IonButton expand="block" onClick={() => setEditing('new')}>
        Apuntar un regalo
      </IonButton>
      <div className="bodas-chips" role="group" aria-label="Cuáles ver">
        <button
          type="button"
          aria-pressed={!missing}
          onClick={() => setMissing(false)}
        >
          Apuntados ({got.length})
        </button>
        <button
          type="button"
          aria-pressed={missing}
          onClick={() => setMissing(true)}
        >
          Sin apuntar ({data.without.length})
        </button>
      </div>
      {missing ? (
        data.without.length ? (
          <div className="bodas-card bodas-money-rows">
            {data.without.map((g) => (
              <button key={g.id} type="button" onClick={() => setEditing(g)}>
                <strong>{g.name}</strong>
                <span data-link>Apuntar</span>
              </button>
            ))}
          </div>
        ) : (
          <EmptyState title="No falta nadie por apuntar" />
        )
      ) : got.length ? (
        <div className="bodas-card bodas-money-rows">
          {got.map((c) =>
            c.giftId ? (
              <RowLink key={c.id} to="/tabs/home/regalos">
                <Row c={c} />
              </RowLink>
            ) : (
              <button key={c.id} type="button" onClick={() => setEditing(c)}>
                <Row c={c} />
              </button>
            ),
          )}
        </div>
      ) : (
        <EmptyState
          title="Aún no hay ninguno"
          description="Apuntad los sobres, los Bizum y lo que os regalen. Lo de vuestra lista de regalos sale aquí solo."
        />
      )}
      <Muted>
        Esto solo lo veis vosotros. Ni la finca ni la organización ven quién
        regala qué.
      </Muted>
      <FormModal
        isOpen={editing !== null}
        title={
          editing && editing !== 'new' && isGift(editing)
            ? 'Cambiar el regalo'
            : 'Apuntar un regalo'
        }
        onClose={() => setEditing(null)}
      >
        {editing && (
          <NoteForm
            weddingId={wedding.id}
            groups={data.without}
            editing={editing}
            onSaved={(l) => {
              setData(l);
              void reloadMoney();
            }}
          />
        )}
      </FormModal>
    </>
  );
}

/** De la lista, un objeto no lleva importe; apuntado, puede llevar los dos. */
const isThing = (c: Contribution) => !c.giftId || c.amountCents === null;

function Row({ c }: { c: Contribution }) {
  return (
    <>
      <span>
        <strong>{c.fromName}</strong>
        <Muted>{how(c)}</Muted>
      </span>
      <span data-end>
        {c.amountCents !== null && <strong>{euros(c.amountCents)}</strong>}
        {c.pending && <Pill tone="amber">Por comprobar</Pill>}
      </span>
    </>
  );
}

const OTHER = 'otra';

function NoteForm({
  weddingId,
  groups,
  editing,
  onSaved,
}: {
  weddingId: string;
  groups: Giver[];
  editing: Exclude<Editing, null>;
  onSaved: (l: GiftList) => void;
}) {
  const gift = editing !== 'new' && isGift(editing) ? editing : null;
  const giver = editing !== 'new' && !isGift(editing) ? editing : null;
  const options =
    gift?.groupId && !groups.some((g) => g.id === gift.groupId)
      ? [{ id: gift.groupId, name: gift.fromName }, ...groups]
      : groups;
  const [v, setV] = useState({
    group: giver?.id ?? gift?.groupId ?? (gift || !options.length ? OTHER : ''),
    name: gift?.fromName ?? '',
    price: priceText(gift?.amountCents ?? null),
    method: gift?.method ?? 'CASH',
    thing: gift?.giftName ?? '',
    message: gift?.message ?? '',
  });
  const { saving, problem, setProblem, run } = useSave();
  const { close, dirty } = useForm();
  const [alert] = useIonAlert();
  const set = (patch: Partial<typeof v>) => {
    dirty();
    setProblem('');
    setV((x) => ({ ...x, ...patch }));
  };
  const done = (l?: GiftList) => {
    if (l) onSaved(l);
    close();
  };

  function save() {
    const group = options.find((g) => g.id === v.group);
    const fromName = (group?.name ?? v.name).trim();
    const amountCents = centsOf(v.price);
    if (!fromName) return setProblem('Poned de quién es.');
    if (amountCents === undefined)
      return setProblem('Poned el dinero en euros. Por ejemplo: 200.');
    if (!amountCents && !v.thing.trim())
      return setProblem('Poned cuánto dinero o qué regalo es.');
    const body = {
      fromName,
      groupId: group?.id ?? null,
      amountCents,
      method: amountCents ? v.method : null,
      thing: v.thing,
      message: v.message,
    };
    void run(
      () =>
        gift
          ? updateNoted(weddingId, gift.id, body)
          : noteGift(weddingId, body),
      'Apuntado',
      done,
    );
  }

  const askRemove = () =>
    void alert({
      header: `¿Quitar el regalo de ${gift!.fromName}?`,
      buttons: [
        { text: 'Dejarlo', role: 'cancel' },
        {
          text: 'Quitarlo',
          role: 'destructive',
          handler: () =>
            void run(
              () => removeContribution(weddingId, gift!.id),
              'Quitado',
              done,
            ),
        },
      ],
    });

  return (
    <div className="bodas-form bodas-money-form">
      {options.length > 0 && (
        <IonSelect
          className="core-field"
          label="De quién"
          labelPlacement="stacked"
          fill="outline"
          placeholder="Elegid"
          cancelText="Cancelar"
          okText="Elegir"
          value={v.group}
          onIonChange={(e) => set({ group: e.detail.value as string })}
        >
          {options.map((g) => (
            <IonSelectOption key={g.id} value={g.id}>
              {g.name}
            </IonSelectOption>
          ))}
          <IonSelectOption value={OTHER}>Otra persona</IonSelectOption>
        </IonSelect>
      )}
      {v.group === OTHER && (
        <IonInput
          className="core-field"
          label={options.length ? 'Nombre' : 'De quién'}
          labelPlacement="stacked"
          fill="outline"
          autocapitalize="words"
          maxlength={120}
          value={v.name}
          onIonInput={(e) => set({ name: e.detail.value ?? '' })}
        />
      )}
      <IonInput
        className="core-field"
        label="Dinero (€)"
        labelPlacement="stacked"
        fill="outline"
        inputmode="decimal"
        maxlength={14}
        value={v.price}
        onIonInput={(e) => set({ price: e.detail.value ?? '' })}
      />
      <fieldset className="bodas-chips">
        <legend>Cómo os lo dieron</legend>
        {(['CASH', 'BIZUM', 'TRANSFER'] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={v.method === m}
            onClick={() => set({ method: m })}
          >
            {METHOD_LABEL[m]}
          </button>
        ))}
      </fieldset>
      <IonInput
        className="core-field"
        label="Otro regalo"
        labelPlacement="stacked"
        fill="outline"
        autocapitalize="sentences"
        maxlength={160}
        placeholder="Por ejemplo, una vajilla"
        value={v.thing}
        onIonInput={(e) => set({ thing: e.detail.value ?? '' })}
      />
      <IonTextarea
        className="core-field"
        label="Nota"
        labelPlacement="stacked"
        fill="outline"
        autoGrow
        autocapitalize="sentences"
        rows={2}
        maxlength={1000}
        value={v.message}
        onIonInput={(e) => set({ message: e.detail.value ?? '' })}
      />
      <div role="alert" className="bodas-problem">
        {problem}
      </div>
      <IonButton expand="block" disabled={saving} onClick={save}>
        Guardar
      </IonButton>
      {gift && (
        <IonButton
          expand="block"
          fill="clear"
          color="danger"
          disabled={saving}
          onClick={askRemove}
        >
          Quitar este regalo
        </IonButton>
      )}
    </div>
  );
}
