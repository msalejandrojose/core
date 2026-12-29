import { useState } from 'react';
import { IonButton, IonInput, useIonAlert } from '@ionic/react';
import { apiClient } from '@/api/client';
import type { BudgetItem } from './budget';
import { useForm, useSave } from './form';
import { FormModal } from './FormModal';
import { centsOf, priceText } from './gifts';
import { Muted } from './ui';

interface Props {
  weddingId: string;
  /** `new` para añadir; `null`, cerrado. */
  item: BudgetItem | 'new' | null;
  onClose: () => void;
  onSaved: () => void;
  onRemoved?: () => void;
}

/** Añadir un gasto (música, flores…) o cambiarlo. */
export default function ExpenseModal(p: Props) {
  return (
    <FormModal
      isOpen={p.item !== null}
      title={p.item === 'new' ? 'Añadir un gasto' : 'Cambiar el gasto'}
      onClose={p.onClose}
    >
      {p.item && <Form {...p} item={p.item === 'new' ? null : p.item} />}
    </FormModal>
  );
}

function Form({
  weddingId,
  item,
  onSaved,
  onRemoved,
}: Omit<Props, 'item'> & { item: BudgetItem | null }) {
  const [name, setName] = useState(item?.name ?? '');
  const [price, setPrice] = useState(priceText(item?.estimatedCents || null));
  const { saving, problem, setProblem, run } = useSave();
  const { close, dirty } = useForm();
  const [alert] = useIonAlert();

  function save() {
    const cents = centsOf(price);
    if (!name.trim()) return setProblem('Poned qué gasto es.');
    if (cents === undefined)
      return setProblem('Poned el precio en euros. Por ejemplo: 1.250.');
    const body = { name, estimatedCents: cents ?? 0 };
    void run(
      () =>
        item
          ? apiClient.PATCH('/wedding-budget-items/{itemId}', {
              params: { path: { itemId: item.id } },
              body,
            })
          : apiClient.POST('/weddings/{id}/budget-items', {
              params: { path: { id: weddingId } },
              body,
            }),
      item ? 'Guardado' : 'Añadido',
      () => {
        onSaved();
        close();
      },
    );
  }

  const askRemove = () =>
    void alert({
      header: `¿Quitar ${item!.name}?`,
      message: 'Se quita con todas sus opciones y de todas las versiones.',
      buttons: [
        { text: 'Dejarlo', role: 'cancel' },
        {
          text: 'Quitarlo',
          role: 'destructive',
          handler: () =>
            void run(
              () =>
                apiClient.DELETE('/wedding-budget-items/{itemId}', {
                  params: { path: { itemId: item!.id } },
                }),
              'Quitado',
              () => {
                close();
                onRemoved?.();
              },
            ),
        },
      ],
    });

  return (
    <div className="bodas-form bodas-money-form">
      <IonInput
        className="core-field"
        label="Qué gasto es"
        labelPlacement="stacked"
        fill="outline"
        autocapitalize="sentences"
        maxlength={120}
        placeholder="Música, flores, vestido…"
        value={name}
        onIonInput={(e) => {
          dirty();
          setName(e.detail.value ?? '');
        }}
      />
      <IonInput
        className="core-field"
        label="Precio aproximado (€)"
        labelPlacement="stacked"
        fill="outline"
        inputmode="decimal"
        maxlength={14}
        value={price}
        onIonInput={(e) => {
          dirty();
          setPrice(e.detail.value ?? '');
        }}
      />
      <Muted>
        Podéis dejarlo vacío. Cuenta mientras no elijáis una opción.
      </Muted>
      <div role="alert" className="bodas-problem">
        {problem}
      </div>
      <IonButton expand="block" disabled={saving} onClick={save}>
        Guardar
      </IonButton>
      {item && !item.quotes.some((q) => !q.byCouple) && (
        <IonButton
          expand="block"
          fill="clear"
          color="danger"
          disabled={saving}
          onClick={askRemove}
        >
          Quitar este gasto
        </IonButton>
      )}
    </div>
  );
}
