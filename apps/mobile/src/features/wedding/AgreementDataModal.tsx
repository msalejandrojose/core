import { useState } from 'react';
import { IonButton, IonInput, IonSpinner, useIonAlert } from '@ionic/react';
import { removeAgreement, saveAgreement, type Agreement } from './agreements';
import { useForm, useSave } from './form';
import { FormModal } from './FormModal';
import { centsOf, priceText } from './gifts';

interface Props {
  agreement: Agreement | null;
  onClose: () => void;
  onSaved: (a: Agreement) => void;
  onRemoved: () => void;
}

/** Con quién es, su móvil y el total. */
export default function AgreementDataModal(p: Props) {
  return (
    <FormModal
      isOpen={p.agreement !== null}
      title="Datos del acuerdo"
      onClose={p.onClose}
    >
      {p.agreement && <DataForm {...p} agreement={p.agreement} />}
    </FormModal>
  );
}

function DataForm({
  agreement: a,
  onSaved,
  onRemoved,
}: Props & { agreement: Agreement }) {
  const [name, setName] = useState(a.name);
  const [phone, setPhone] = useState(a.phone ?? '');
  const [total, setTotal] = useState(priceText(a.totalCents));
  const { saving, problem, setProblem, run } = useSave();
  const { close, dirty } = useForm();
  const [alert] = useIonAlert();
  const set = (to: (v: string) => void) => (v: string | null | undefined) => {
    dirty();
    setProblem('');
    to(v ?? '');
  };

  function save() {
    if (!name.trim()) return setProblem('Poned con quién es el acuerdo.');
    const cents = total.trim() ? centsOf(total) : null;
    if (cents === undefined || (total.trim() && cents === null))
      return setProblem('Poned el total en euros. Por ejemplo: 1.250.');
    void run(
      () => saveAgreement(a.id, { name, phone, totalCents: cents }),
      'Guardado',
      (saved) => {
        if (saved) onSaved(saved);
        close();
      },
    );
  }

  const askRemove = () =>
    void alert({
      header: `¿Borrar el acuerdo con ${a.name}?`,
      message:
        a.state === 'DRAFT'
          ? 'Se borra lo que habéis apuntado.'
          : 'Se borra también lo que os confirmó, y su enlace dejará de funcionar.',
      buttons: [
        { text: 'Dejarlo', role: 'cancel' },
        {
          text: 'Borrarlo',
          role: 'destructive',
          handler: () =>
            void run(
              () => removeAgreement(a.id),
              'Borrado',
              () => {
                close();
                onRemoved();
              },
            ),
        },
      ],
    });

  return (
    <div className="bodas-form bodas-money-form">
      <IonInput
        className="core-field"
        label="Con quién es"
        labelPlacement="stacked"
        fill="outline"
        autocapitalize="words"
        maxlength={160}
        value={name}
        onIonInput={(e) => set(setName)(e.detail.value)}
      />
      <IonInput
        className="core-field"
        label="Su móvil (opcional)"
        labelPlacement="stacked"
        fill="outline"
        type="tel"
        maxlength={30}
        helperText="Para abrir su WhatsApp con el mensaje escrito."
        value={phone}
        onIonInput={(e) => set(setPhone)(e.detail.value)}
      />
      <IonInput
        className="core-field"
        label="Total con IVA (€)"
        labelPlacement="stacked"
        fill="outline"
        inputmode="decimal"
        maxlength={14}
        value={total}
        onIonInput={(e) => set(setTotal)(e.detail.value)}
      />
      <div role="alert" className="bodas-problem">
        {problem}
      </div>
      <IonButton expand="block" disabled={saving} onClick={save}>
        {saving ? <IonSpinner name="crescent" /> : 'Guardar'}
      </IonButton>
      <IonButton
        expand="block"
        fill="clear"
        color="danger"
        disabled={saving}
        onClick={askRemove}
      >
        Borrar el acuerdo
      </IonButton>
    </div>
  );
}
