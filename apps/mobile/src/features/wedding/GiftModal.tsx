import { useCallback, useEffect, useRef, useState } from 'react';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonInput,
  IonModal,
  IonSpinner,
  IonTextarea,
  IonTitle,
  IonToolbar,
  useIonAlert,
} from '@ionic/react';
import { toast } from '@/lib/toast';
import { apiMessage } from './format';
import {
  addGift,
  centsOf,
  priceText,
  putGiftFirst,
  removeGift,
  removeGiftPhoto,
  saveGift,
  setGiftPhoto,
  type Gift,
  type GiftBody,
  type GiftList,
} from './gifts';
import { photoUrl } from './site';
import { PhotoInput } from './SitePhotos';
import { Muted } from './ui';
import { useBackCloses } from './use-back-closes';

const KINDS = [
  {
    kind: 'MONEY',
    title: 'Entre varios',
    note: 'Cada uno pone lo que quiere',
  },
  { kind: 'THING', title: 'Un objeto', note: 'Lo compra una persona' },
] as const;

/** Añadir un regalo o cambiar uno. */
export default function GiftModal({
  gift,
  isFirst,
  weddingId,
  onClose,
  onSaved,
}: {
  /** `new` para añadir; `null`, cerrado. */
  gift: Gift | 'new' | null;
  isFirst: boolean;
  weddingId: string;
  onClose: () => void;
  onSaved: (l: GiftList) => void;
}) {
  const dirty = useRef(false);
  const setDirty = useCallback((v: boolean) => {
    dirty.current = v;
  }, []);
  const [alert] = useIonAlert();
  const modal = useRef<HTMLIonModalElement>(null);
  const dismiss = useCallback(() => void modal.current?.dismiss(), []);
  useBackCloses(!!gift, dismiss);

  const canDismiss = () =>
    new Promise<boolean>((resolve) => {
      if (!dirty.current) {
        resolve(true);
        return;
      }
      void alert({
        header: '¿Salir sin guardar?',
        message: 'Se perderá lo que habéis escrito.',
        buttons: [
          { text: 'Seguir editando', role: 'cancel' },
          { text: 'Salir sin guardar', role: 'destructive' },
        ],
        onDidDismiss: (e) => {
          const leave = e.detail.role === 'destructive';
          // Al cerrarse, el modal vuelve a preguntar si puede.
          if (leave) dirty.current = false;
          resolve(leave);
        },
      });
    });

  return (
    <IonModal
      ref={modal}
      isOpen={!!gift}
      htmlAttributes={{
        'aria-label': gift === 'new' ? 'Añadir un regalo' : 'Editar el regalo',
      }}
      canDismiss={canDismiss}
      onDidDismiss={onClose}
    >
      {gift && (
        <GiftForm
          gift={gift === 'new' ? null : gift}
          isFirst={isFirst}
          weddingId={weddingId}
          onDirty={setDirty}
          onClose={dismiss}
          onSaved={onSaved}
        />
      )}
    </IonModal>
  );
}

function GiftForm({
  gift,
  isFirst,
  weddingId,
  onDirty,
  onClose,
  onSaved,
}: {
  gift: Gift | null;
  isFirst: boolean;
  weddingId: string;
  onDirty: (dirty: boolean) => void;
  onClose: () => void;
  onSaved: (l: GiftList) => void;
}) {
  const [kind, setKind] = useState<GiftBody['kind']>(gift?.kind ?? 'MONEY');
  const [name, setName] = useState(gift?.name ?? '');
  const [note, setNote] = useState(gift?.note ?? '');
  const [price, setPrice] = useState(priceText(gift?.priceCents ?? null));
  const [shop, setShop] = useState(gift?.shopUrl ?? '');
  const [photo, setPhoto] = useState<File | 'none' | null>(null);
  const [preview, setPreview] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const [alert] = useIonAlert();
  /** Si el regalo se guardó pero la foto no, al repetir no se duplica. */
  const saved = useRef(gift?.id);

  const [initial] = useState({ kind, name, note, price, shop });
  const changed =
    photo !== null ||
    kind !== initial.kind ||
    name !== initial.name ||
    note !== initial.note ||
    price !== initial.price ||
    shop !== initial.shop;
  useEffect(() => onDirty(changed), [changed, onDirty]);
  useEffect(() => () => onDirty(false), [onDirty]);

  useEffect(() => {
    if (!(photo instanceof File)) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const thing = kind === 'THING';
  const shown =
    preview ??
    (photo === null && gift?.photoUrl ? photoUrl(gift.photoUrl) : undefined);

  const done = (l: GiftList, text: string) => {
    onDirty(false);
    onSaved(l);
    toast.success(text);
    onClose();
  };

  async function save() {
    if (!name.trim()) return setProblem('Poned qué es.');
    const priceCents = centsOf(price);
    if (priceCents === undefined)
      return setProblem('Poned el precio en euros. Por ejemplo: 1.250.');
    setProblem('');
    setSaving(true);
    try {
      const body: GiftBody = {
        kind,
        name,
        note,
        priceCents,
        shopUrl: thing ? shop : null,
      };
      let list: GiftList;
      if (saved.current) {
        const res = await saveGift(weddingId, saved.current, body);
        if (!res.data)
          return setProblem(apiMessage(res.error, 'No se pudo guardar'));
        list = res.data;
      } else {
        const res = await addGift(weddingId, body);
        if (!res.data)
          return setProblem(apiMessage(res.error, 'No se pudo guardar'));
        saved.current = res.data.id;
        list = res.data.list;
      }
      onSaved(list);
      if (photo) {
        const res = await (photo === 'none'
          ? removeGiftPhoto(weddingId, saved.current)
          : setGiftPhoto(weddingId, saved.current, photo));
        if (!res.data)
          return setProblem(
            apiMessage(res.error, 'El regalo está guardado, pero la foto no'),
          );
        list = res.data;
      }
      done(list, gift ? 'Guardado' : 'Añadido a la lista');
    } catch {
      setProblem('No se ha podido guardar. Probad otra vez.');
    } finally {
      setSaving(false);
    }
  }

  async function run(
    send: () => Promise<{ data?: GiftList; error?: unknown }>,
    text: string,
  ) {
    setSaving(true);
    try {
      const { data, error } = await send();
      if (data) done(data, text);
      else setProblem(apiMessage(error, 'No se pudo guardar'));
    } catch {
      setProblem('Sin conexión: probad otra vez.');
    } finally {
      setSaving(false);
    }
  }

  const askRemove = (g: Gift) =>
    void alert({
      header: `¿Quitar «${g.name}»?`,
      message: 'Dejará de salir en la lista.',
      buttons: [
        { text: 'Dejarlo', role: 'cancel' },
        {
          text: 'Quitarlo',
          role: 'destructive',
          handler: () =>
            void run(() => removeGift(weddingId, g.id), 'Quitado de la lista'),
        },
      ],
    });

  return (
    <>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>Cancelar</IonButton>
          </IonButtons>
          <IonTitle>{gift ? 'Regalo' : 'Añadir'}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={saving} onClick={() => void save()}>
              {saving ? <IonSpinner name="crescent" /> : 'Guardar'}
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="bodas-form" style={{ display: 'grid', gap: 16 }}>
          {gift?.given ? (
            <Muted>
              Alguien ya lo ha elegido: podéis cambiar los textos, pero no el
              tipo ni quitarlo.
            </Muted>
          ) : (
            <div
              className="bodas-gift-kinds"
              role="group"
              aria-label="Tipo de regalo"
            >
              {KINDS.map((k) => (
                <button
                  key={k.kind}
                  type="button"
                  aria-pressed={kind === k.kind}
                  onClick={() => setKind(k.kind)}
                >
                  <strong>{k.title}</strong>
                  <span>{k.note}</span>
                </button>
              ))}
            </div>
          )}
          <IonInput
            className="core-field"
            label="Qué es"
            labelPlacement="stacked"
            fill="outline"
            autocapitalize="sentences"
            maxlength={120}
            placeholder={thing ? 'Cafetera italiana' : 'Luna de miel en Japón'}
            value={name}
            onIonInput={(e) => setName(e.detail.value ?? '')}
          />
          <IonTextarea
            className="core-field"
            label="Contadlo en una frase"
            labelPlacement="stacked"
            fill="outline"
            autoGrow
            autocapitalize="sentences"
            rows={2}
            maxlength={300}
            value={note}
            onIonInput={(e) => setNote(e.detail.value ?? '')}
          />
          <div>
            <IonInput
              className="core-field"
              label={
                thing
                  ? 'Precio aproximado, en euros'
                  : 'Cuánto cuesta en total, en euros'
              }
              labelPlacement="stacked"
              fill="outline"
              inputmode="decimal"
              maxlength={12}
              value={price}
              onIonInput={(e) => {
                setPrice(e.detail.value ?? '');
                setProblem('');
              }}
            />
            {!thing && (
              <Muted>
                Si lo dejáis vacío, no tiene límite. Va bien para un «Lo que
                queráis».
              </Muted>
            )}
          </div>
          {thing && (
            <IonInput
              className="core-field"
              label="Enlace a la tienda, si lo tenéis"
              labelPlacement="stacked"
              fill="outline"
              type="url"
              inputmode="url"
              maxlength={900}
              placeholder="https://"
              value={shop}
              onIonInput={(e) => setShop(e.detail.value ?? '')}
            />
          )}
          <div className="bodas-gift-photo">
            {shown && <img src={shown} alt="Foto del regalo" />}
            <div>
              <div style={{ fontWeight: 700 }}>Foto</div>
              <Muted>Si no ponéis ninguna, sale un dibujo.</Muted>
            </div>
            <div className="bodas-actions">
              <PhotoInput
                label={shown ? 'Cambiarla' : 'Elegir'}
                disabled={saving}
                onPick={([f]) => setPhoto(f)}
              />
              {shown && (
                <IonButton
                  fill="clear"
                  disabled={saving}
                  onClick={() => setPhoto(gift?.photoUrl ? 'none' : null)}
                >
                  Quitarla
                </IonButton>
              )}
            </div>
          </div>
          <div role="alert" className="bodas-problem">
            {problem}
          </div>
          <IonButton
            expand="block"
            disabled={saving}
            onClick={() => void save()}
          >
            {gift ? 'Guardar' : 'Guardar en la lista'}
          </IonButton>
          {gift && !changed && (!isFirst || !gift.given) && (
            <div className="bodas-actions">
              {!isFirst && (
                <IonButton
                  fill="outline"
                  disabled={saving}
                  onClick={() =>
                    void run(
                      () => putGiftFirst(weddingId, gift.id),
                      'Ahora es el primero',
                    )
                  }
                >
                  Ponerlo el primero
                </IonButton>
              )}
              {!gift.given && (
                <IonButton
                  fill="clear"
                  color="danger"
                  disabled={saving}
                  onClick={() => askRemove(gift)}
                >
                  Quitarlo de la lista
                </IonButton>
              )}
            </div>
          )}
        </div>
      </IonContent>
    </>
  );
}
