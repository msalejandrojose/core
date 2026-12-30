import { useState } from 'react';
import {
  IonButton,
  IonInput,
  IonSpinner,
  IonTextarea,
  useIonAlert,
} from '@ionic/react';
import {
  removeAgreementItem,
  saveAgreementItem,
  SECTIONS,
  type Agreement,
  type AgreementItem,
  type Section,
} from './agreements';
import { useForm, useSave } from './form';
import { FormModal } from './FormModal';
import { centsOf, priceText } from './gifts';
import { Switch } from './ui';

interface Props {
  agreement: Agreement;
  /** Una cosa para cambiarla, o el apartado en el que añadir otra. */
  item: AgreementItem | Section | null;
  onClose: () => void;
  onSaved: (a: Agreement) => void;
}

export default function AgreementItemModal(p: Props) {
  return (
    <FormModal
      isOpen={p.item !== null}
      title={typeof p.item === 'string' ? 'Añadir al acuerdo' : 'Cambiarlo'}
      onClose={p.onClose}
    >
      {p.item && <ItemForm {...p} item={p.item} />}
    </FormModal>
  );
}

function ItemForm({
  agreement,
  item,
  onSaved,
}: Props & { item: AgreementItem | Section }) {
  const i = typeof item === 'string' ? null : item;
  const [section, setSection] = useState<Section>(
    i?.section ?? (item as Section),
  );
  const [text, setText] = useState(i?.text ?? '');
  const [price, setPrice] = useState(priceText(i?.amountCents ?? null));
  const [due, setDue] = useState(i?.dueDate ?? '');
  const [source, setSource] = useState(i?.source ?? '');
  const [unclear, setUnclear] = useState(i?.unclear ?? false);
  const { saving, problem, setProblem, run } = useSave();
  const { close, dirty } = useForm();
  const [alert] = useIonAlert();
  const set =
    <T,>(to: (v: T) => void) =>
    (v: T) => {
      dirty();
      setProblem('');
      to(v);
    };
  const saved = (a: Agreement | undefined) => {
    if (a) onSaved(a);
    close();
  };

  function save() {
    if (!text.trim()) return setProblem('Escribid qué habéis acordado.');
    const cents = price.trim() ? centsOf(price) : null;
    if (cents === undefined || (price.trim() && cents === null))
      return setProblem('Poned el precio en euros. Por ejemplo: 150.');
    void run(
      () =>
        saveAgreementItem(agreement.id, i?.id ?? null, {
          section,
          text,
          amountCents: cents,
          dueDate: due || null,
          source,
          unclear,
        }),
      i ? 'Guardado' : 'Añadido',
      saved,
    );
  }

  const askRemove = () =>
    void alert({
      header: '¿Quitarlo del acuerdo?',
      message: i!.text,
      buttons: [
        { text: 'Dejarlo', role: 'cancel' },
        {
          text: 'Quitarlo',
          role: 'destructive',
          handler: () =>
            void run(
              () => removeAgreementItem(agreement.id, i!.id),
              'Quitado',
              saved,
            ),
        },
      ],
    });

  return (
    <div className="bodas-form bodas-money-form">
      {i?.answer === 'CHANGE' && (
        <p className="bodas-ask">
          {agreement.name} pide: «{i.answerNote}»
        </p>
      )}
      <fieldset className="bodas-chips">
        <legend>Dónde va</legend>
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={section === s.id}
            onClick={() => set(setSection)(s.id)}
          >
            {s.title}
          </button>
        ))}
      </fieldset>
      <IonTextarea
        className="core-field"
        label="Qué habéis acordado"
        labelPlacement="stacked"
        fill="outline"
        autoGrow
        autocapitalize="sentences"
        rows={2}
        maxlength={1000}
        placeholder={SECTIONS.find((s) => s.id === section)!.example}
        value={text}
        onIonInput={(e) => set(setText)(e.detail.value ?? '')}
      />
      {(section !== 'INCLUDED' || price) && (
        <IonInput
          className="core-field"
          label="Precio con IVA (€), si tiene"
          labelPlacement="stacked"
          fill="outline"
          inputmode="decimal"
          maxlength={14}
          value={price}
          onIonInput={(e) => set(setPrice)(e.detail.value ?? '')}
        />
      )}
      {(section === 'DEADLINE' || due) && (
        <IonInput
          className="core-field"
          label="Fecha, si tiene"
          labelPlacement="stacked"
          fill="outline"
          type="date"
          value={due}
          onIonInput={(e) => set(setDue)(e.detail.value ?? '')}
        />
      )}
      <IonInput
        className="core-field"
        label="De dónde sale (opcional)"
        labelPlacement="stacked"
        fill="outline"
        autocapitalize="sentences"
        maxlength={300}
        placeholder="Presupuesto, página 2"
        helperText="También lo ve el proveedor."
        value={source}
        onIonInput={(e) => set(setSource)(e.detail.value ?? '')}
      />
      <Switch
        title="Hablado, sin confirmar"
        note="Para lo que no os quedó claro: se lo señalamos al mandarlo."
        checked={unclear}
        disabled={saving}
        onChange={set(setUnclear)}
      />
      <div role="alert" className="bodas-problem">
        {problem}
      </div>
      <IonButton expand="block" disabled={saving} onClick={save}>
        {saving ? <IonSpinner name="crescent" /> : 'Guardar'}
      </IonButton>
      {i && (
        <IonButton
          expand="block"
          fill="clear"
          color="danger"
          disabled={saving}
          onClick={askRemove}
        >
          Quitarlo
        </IonButton>
      )}
    </div>
  );
}
