import { useRef, useState } from 'react';
import {
  IonButton,
  IonInput,
  IonSpinner,
  IonTextarea,
  useIonAlert,
  useIonRouter,
} from '@ionic/react';
import { apiClient } from '@/api/client';
import type { BudgetItem, Quote } from './budget';
import { euros } from './format';
import { useForm, useSave } from './form';
import { FormModal } from './FormModal';
import { centsOf, priceText } from './gifts';
import {
  factsText,
  optionName,
  parseFacts,
  uploadFile,
  VAT_CHOICES,
  vatBpsOf,
  vatChoice,
  withVat,
  type OptionBody,
  type VatChoice,
} from './money';
import { Muted } from './ui';

interface Props {
  item: BudgetItem;
  /** Los otros gastos: puede que esta opción ya traiga alguno. */
  others: BudgetItem[];
  /** `new` para añadir; `null`, cerrado. */
  option: Quote | 'new' | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Añadir una opción a un gasto o cambiarla. */
export default function OptionModal(p: Props) {
  const { option } = p;
  return (
    <FormModal
      isOpen={option !== null}
      title={
        option === 'new'
          ? p.item.isVenue
            ? 'Añadir una finca'
            : 'Añadir una opción'
          : option
            ? optionName(option)
            : ''
      }
      onClose={p.onClose}
    >
      {option && (
        <OptionForm
          {...p}

          option={option === 'new' ? null : option}
        />
      )}
    </FormModal>
  );
}

const wholeOf = (text: string) => {
  const n = Number(text.trim() || 'x');
  return Number.isInteger(n) && n > 0 && n <= 5000 ? n : undefined;
};

function OptionForm({
  item,
  others,
  option: q,
  onSaved,
}: Omit<Props, 'option'> & { option: Quote | null }) {
  const [name, setName] = useState(q?.title ?? '');
  const [price, setPrice] = useState(priceText(q?.amountCents ?? null));
  const [vat, setVat] = useState<VatChoice>(q ? vatChoice(q) : 'IN');
  const [other, setOther] = useState(
    q?.vatBps ? String(q.vatBps / 100).replace('.', ',') : '',
  );
  const [facts, setFacts] = useState(q ? factsText(q) : '');
  const [covers, setCovers] = useState<string[]>(q?.covers ?? []);
  const [file, setFile] = useState<File | 'none' | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const { saving, problem, setProblem, run } = useSave();
  const { close, dirty } = useForm();
  const [alert] = useIonAlert();
  // Lo que manda la finca lo cambia ella: aquí solo, qué trae ya.
  const fromVenue = q?.fromVenue ?? false;
  // Lo que se leyó de un documento se corrige con sus frases delante.
  const read = !!q?.details;
  const locked = fromVenue || read;
  const pricing = q?.pricing;
  const [each, setEach] = useState(priceText(pricing?.perGuestCents || null));
  const [guests, setGuests] = useState(
    pricing?.perGuestCents ? String(pricing.guests) : '',
  );
  const [least, setLeast] = useState(
    pricing?.minGuests ? String(pricing.minGuests) : '',
  );
  const router = useIonRouter();

  const cents = centsOf(price);
  const bps = vatBpsOf(vat, other);
  const set =
    <T,>(to: (v: T) => void) =>
    (v: T) => {
      dirty();
      setProblem('');
      to(v);
    };

  /** Texto si algo no vale; `null` si no lo han puesto. */
  function guestPricing(): OptionBody['guestPricing'] | string {
    if (!each.trim() && !guests.trim() && !least.trim()) return null;
    const perGuestCents = centsOf(each);
    if (!perGuestCents) return 'Poned cuánto sube cada invitado, en euros.';
    const count = wholeOf(guests);
    if (!count) return 'Poned para cuántos invitados es el precio.';
    const minGuests = least.trim() ? wholeOf(least) : null;
    if (minGuests === undefined) return 'Poned el mínimo con un número.';
    return { guests: count, perGuestCents, minGuests };
  }

  function save() {
    const byGuest = item.isVenue && !locked ? guestPricing() : undefined;
    if (typeof byGuest === 'string') return setProblem(byGuest);
    if (!locked) {
      if (!name.trim()) return setProblem('Poned quién o qué es.');
      if (cents === null || cents === undefined)
        return setProblem('Poned el precio en euros. Por ejemplo: 1.250.');
      if (bps === undefined)
        return setProblem('Poned el IVA en porcentaje, hasta el 50 %.');
      const lines = parseFacts(facts);
      if (lines.length > 12)
        return setProblem('En «Qué incluye» caben 12 líneas.');
      if (lines.some((l) => l.value.length > 200))
        return setProblem('En «Qué incluye» hay una línea demasiado larga.');
    }
    void run(
      async () => {
        let fileId: string | null | undefined;
        if (file === 'none') fileId = null;
        else if (file) {
          const up = await uploadFile(file);
          if (!up.data) return { error: up.error ?? {} };
          fileId = up.data.id;
        }
        const body: Partial<OptionBody> = {
          covers,
          ...(fileId !== undefined && { fileId }),
          ...(byGuest !== undefined && { guestPricing: byGuest }),
          ...(!locked && {
            title: name,
            amountCents: cents!,
            includesVat: bps === null,
            vatBps: bps,
            highlights: parseFacts(facts),
          }),
        };
        return q
          ? apiClient.PATCH('/wedding-quotes/{quoteId}', {
              params: { path: { quoteId: q.id } },
              body,
            })
          : apiClient.POST('/wedding-budget-items/{itemId}/quotes', {
              params: { path: { itemId: item.id } },
              body: body as OptionBody,
            });
      },
      q ? 'Guardado' : 'Añadido',
      () => {
        onSaved();
        close();
      },
    );
  }

  const askRemove = () =>
    void alert({
      header: `¿Quitar ${optionName(q!)}?`,
      message: fromVenue
        ? 'Dejaréis de verlo aquí, pero la finca no recibe ninguna respuesta.'
        : 'Donde la hubierais elegido, ese gasto quedará por decidir.',
      buttons: [
        { text: 'Dejarla', role: 'cancel' },
        {
          text: 'Quitarla',
          role: 'destructive',
          handler: () =>
            void run(
              () =>
                apiClient.DELETE('/wedding-quotes/{quoteId}', {
                  params: { path: { quoteId: q!.id } },
                }),
              'Quitada',
              () => {
                onSaved();
                close();
              },
            ),
        },
      ],
    });

  const fileName =
    file instanceof File
      ? file.name
      : file === null
        ? q?.file?.originalName
        : null;

  return (
    <div className="bodas-form bodas-money-form">
      {read && (
        <IonButton
          expand="block"
          fill="outline"
          onClick={() => {
            close();
            router.push(`/tabs/pagos/leido/${q!.id}`);
          }}
        >
          Corregir lo que leímos
        </IonButton>
      )}
      {!locked && (
        <>
          <IonInput
            className="core-field"
            label="Quién o qué"
            labelPlacement="stacked"
            fill="outline"
            autocapitalize="sentences"
            maxlength={160}
            placeholder={
              item.isVenue ? 'Hacienda La Rosa, menú de la casa' : 'DJ Nacho'
            }
            value={name}
            onIonInput={(e) => set(setName)(e.detail.value ?? '')}
          />
          <IonInput
            className="core-field"
            label="Precio (€)"
            labelPlacement="stacked"
            fill="outline"
            inputmode="decimal"
            maxlength={14}
            value={price}
            onIonInput={(e) => set(setPrice)(e.detail.value ?? '')}
          />
          <fieldset className="bodas-chips">
            <legend>IVA</legend>
            {VAT_CHOICES.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={vat === c.id}
                onClick={() => set(setVat)(c.id)}
              >
                {c.label}
              </button>
            ))}
          </fieldset>
          {vat === 'OTHER' && (
            <IonInput
              className="core-field"
              label="Porcentaje"
              labelPlacement="stacked"
              fill="outline"
              inputmode="decimal"
              maxlength={6}
              value={other}
              onIonInput={(e) => set(setOther)(e.detail.value ?? '')}
            />
          )}
          <strong role="status">
            {cents && bps !== undefined
              ? `En vuestras cuentas: ${euros(withVat(cents, bps))}`
              : ''}
          </strong>
          {item.isVenue && (
            <fieldset className="bodas-guest-pricing">
              <legend>Si sois más o menos (opcional)</legend>
              <IonInput
                className="core-field"
                label="El precio es para (invitados)"
                labelPlacement="stacked"
                fill="outline"
                inputmode="numeric"
                maxlength={4}
                value={guests}
                onIonInput={(e) => set(setGuests)(e.detail.value ?? '')}
              />
              <IonInput
                className="core-field"
                label="Cada invitado (€)"
                labelPlacement="stacked"
                fill="outline"
                inputmode="decimal"
                maxlength={10}
                helperText="Como el precio de arriba, con o sin IVA."
                value={each}
                onIonInput={(e) => set(setEach)(e.detail.value ?? '')}
              />
              <IonInput
                className="core-field"
                label="Mínimo que cobran (invitados)"
                labelPlacement="stacked"
                fill="outline"
                inputmode="numeric"
                maxlength={4}
                value={least}
                onIonInput={(e) => set(setLeast)(e.detail.value ?? '')}
              />
            </fieldset>
          )}
          <IonTextarea
            className="core-field"
            label="Qué incluye"
            labelPlacement="stacked"
            fill="outline"
            autoGrow
            autocapitalize="sentences"
            rows={4}
            maxlength={2000}
            helperText="Una cosa por línea. Con dos puntos se compara mejor: «Fiesta: 4 horas»."
            value={facts}
            onIonInput={(e) => set(setFacts)(e.detail.value ?? '')}
          />
        </>
      )}
      {others.length > 0 && (
        <fieldset className="bodas-chips">
          <legend>¿Ya trae algo de esto?</legend>
          {others.map((o) => {
            const on = covers.includes(o.id);
            return (
              <button
                key={o.id}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  set(setCovers)(
                    on ? covers.filter((x) => x !== o.id) : [...covers, o.id],
                  )
                }
              >
                {o.name}
              </button>
            );
          })}
          <Muted>Al elegir esta opción, eso no se paga dos veces.</Muted>
        </fieldset>
      )}
      <div className="bodas-money-file">
        <span>
          <strong>Presupuesto en PDF o foto</strong>
          {fileName && <Muted>{fileName}</Muted>}
        </span>
        <input
          ref={picker}
          type="file"
          accept="application/pdf,image/*"
          hidden
          onChange={(e) => {
            const picked = e.target.files?.[0];
            // Que se pueda volver a elegir el mismo.
            e.target.value = '';
            if (picked) set(setFile)(picked);
          }}
        />
        {fileName && (
          <IonButton
            size="small"
            fill="clear"
            onClick={() => set(setFile)(q?.file ? 'none' : null)}
          >
            Quitar
          </IonButton>
        )}
        <IonButton
          size="small"
          fill="outline"
          onClick={() => picker.current?.click()}
        >
          {fileName ? 'Cambiar' : 'Adjuntar'}
        </IonButton>
      </div>
      <div role="alert" className="bodas-problem">
        {problem}
      </div>
      <IonButton expand="block" disabled={saving} onClick={save}>
        {saving ? <IonSpinner name="crescent" /> : 'Guardar'}
      </IonButton>
      {q && (
        <IonButton
          expand="block"
          fill="clear"
          color="danger"
          disabled={saving}
          onClick={askRemove}
        >
          Quitar esta opción
        </IonButton>
      )}
    </div>
  );
}
