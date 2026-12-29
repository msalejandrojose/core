import { useState } from 'react';
import {
  IonButton,
  IonInput,
  IonList,
  IonSelect,
  IonSelectOption,
  useIonAlert,
} from '@ionic/react';
import { apiClient } from '@/api/client';
import type { BudgetItem, Payment } from './budget';
import { useForm, useSave } from './form';
import { FormModal } from './FormModal';
import { centsOf, priceText } from './gifts';
import { Switch } from './ui';

interface Props {
  weddingId: string;
  items: BudgetItem[];
  /** `new` para añadir; `null`, cerrado. */
  payment: Payment | 'new' | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Apuntar un pago, hecho o por hacer. */
export default function PaymentModal(p: Props) {
  return (
    <FormModal
      isOpen={p.payment !== null}
      title={p.payment === 'new' ? 'Añadir un pago' : 'Cambiar el pago'}
      onClose={p.onClose}
    >
      {p.payment && (
        <Form
          {...p}

          payment={p.payment === 'new' ? null : p.payment}
        />
      )}
    </FormModal>
  );
}

function Form({
  weddingId,
  items,
  payment: p,
  onSaved,
}: Omit<Props, 'payment'> & { payment: Payment | null }) {
  const [v, setV] = useState({
    concept: p?.concept ?? '',
    price: priceText(p?.amountCents ?? null),
    itemId: p?.budgetItemId ?? '',
    dueDate: p?.dueDate ?? '',
    payer: p?.payer ?? '',
    paid: p?.status === 'PAID',
  });
  const { saving, problem, setProblem, run } = useSave();
  const { close, dirty } = useForm();
  const [alert] = useIonAlert();
  const set = (patch: Partial<typeof v>) => {
    dirty();
    setProblem('');
    setV((x) => ({ ...x, ...patch }));
  };
  const done = () => {
    onSaved();
    close();
  };

  function save() {
    const cents = centsOf(v.price);
    if (!v.concept.trim()) return setProblem('Poned qué pago es.');
    if (!cents)
      return setProblem('Poned cuánto es en euros. Por ejemplo: 1.250.');
    const body = {
      concept: v.concept,
      amountCents: cents,
      budgetItemId: v.itemId || null,
      dueDate: v.dueDate || null,
      payer: v.payer.trim() || null,
      status: v.paid ? ('PAID' as const) : ('PENDING' as const),
    };
    void run(
      () =>
        p
          ? apiClient.PATCH('/wedding-payments/{paymentId}', {
              params: { path: { paymentId: p.id } },
              body,
            })
          : apiClient.POST('/weddings/{id}/payments', {
              params: { path: { id: weddingId } },
              body,
            }),
      'Guardado',
      done,
    );
  }

  const askRemove = () =>
    void alert({
      header: `¿Quitar «${p!.concept}»?`,
      buttons: [
        { text: 'Dejarlo', role: 'cancel' },
        {
          text: 'Quitarlo',
          role: 'destructive',
          handler: () =>
            void run(
              () =>
                apiClient.DELETE('/wedding-payments/{paymentId}', {
                  params: { path: { paymentId: p!.id } },
                }),
              'Quitado',
              done,
            ),
        },
      ],
    });

  return (
    <div className="bodas-form bodas-money-form">
      <IonInput
        className="core-field"
        label="Qué pago es"
        labelPlacement="stacked"
        fill="outline"
        autocapitalize="sentences"
        maxlength={160}
        placeholder="Señal del DJ"
        value={v.concept}
        onIonInput={(e) => set({ concept: e.detail.value ?? '' })}
      />
      <IonInput
        className="core-field"
        label="Cuánto (€)"
        labelPlacement="stacked"
        fill="outline"
        inputmode="decimal"
        maxlength={14}
        value={v.price}
        onIonInput={(e) => set({ price: e.detail.value ?? '' })}
      />
      <IonSelect
        className="core-field"
        label="De qué gasto"
        labelPlacement="stacked"
        fill="outline"
        interface="action-sheet"
        cancelText="Cancelar"
        value={v.itemId}
        onIonChange={(e) => set({ itemId: e.detail.value as string })}
      >
        <IonSelectOption value="">Ninguno en concreto</IonSelectOption>
        {items.map((i) => (
          <IonSelectOption key={i.id} value={i.id}>
            {i.name}
          </IonSelectOption>
        ))}
      </IonSelect>
      <IonList inset style={{ margin: 0 }}>
        <Switch
          title="Ya está pagado"
          note={v.paid ? 'Cuenta como pagado' : 'Queda por pagar'}
          checked={v.paid}
          disabled={false}
          onChange={(paid) => set({ paid })}
        />
      </IonList>
      {!v.paid && (
        <IonInput
          className="core-field"
          label="Cuándo vence"
          labelPlacement="stacked"
          fill="outline"
          type="date"
          value={v.dueDate}
          onIonInput={(e) => set({ dueDate: e.detail.value ?? '' })}
        />
      )}
      <IonInput
        className="core-field"
        label="Quién lo paga"
        labelPlacement="stacked"
        fill="outline"
        autocapitalize="words"
        maxlength={120}
        placeholder="Nosotros, los padres de Berta…"
        value={v.payer}
        onIonInput={(e) => set({ payer: e.detail.value ?? '' })}
      />
      <div role="alert" className="bodas-problem">
        {problem}
      </div>
      <IonButton expand="block" disabled={saving} onClick={save}>
        Guardar
      </IonButton>
      {p && (
        <IonButton
          expand="block"
          fill="clear"
          color="danger"
          disabled={saving}
          onClick={askRemove}
        >
          Quitar este pago
        </IonButton>
      )}
    </div>
  );
}
