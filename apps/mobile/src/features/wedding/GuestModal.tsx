import { useCallback, useEffect, useRef, useState } from 'react';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonInput,
  IonLabel,
  IonModal,
  IonSegment,
  IonSegmentButton,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonTextarea,
  IonTitle,
  IonToggle,
  IonToolbar,
  useIonAlert,
} from '@ionic/react';
import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { toast } from '@/lib/toast';
import { apiMessage } from './format';
import { Muted } from './ui';
import { useBackCloses } from './use-back-closes';
import { useLoad } from './use-load';
import type { Guest } from './use-guests';

type Allergen = components['schemas']['AllergenDto'];
type Menus = components['schemas']['WeddingMenusDto'];
type Patch = components['schemas']['UpdateGuestDto'];

/** Ficha de una persona: si viene, sus alergias, su dieta y su menú. */
export function GuestModal({
  guest,
  groupName,
  weddingId,
  onClose,
  onSaved,
}: {
  guest: Guest | null;
  groupName?: string;
  weddingId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const dirty = useRef(false);
  const setDirty = useCallback((v: boolean) => {
    dirty.current = v;
  }, []);
  const [alert] = useIonAlert();
  const modal = useRef<HTMLIonModalElement>(null);
  const dismiss = useCallback(() => void modal.current?.dismiss(), []);
  useBackCloses(!!guest, dismiss);

  /** Cerrar sin guardar, por donde sea, pregunta antes si hay algo cambiado. */
  const canDismiss = () =>
    new Promise<boolean>((resolve) => {
      if (!dirty.current) {
        resolve(true);
        return;
      }
      void alert({
        header: '¿Salir sin guardar?',
        message: 'Se perderá lo que habéis cambiado.',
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
      isOpen={!!guest}
      htmlAttributes={{
        'aria-label': guest ? `Ficha de ${fullName(guest)}` : 'Ficha',
      }}
      canDismiss={canDismiss}
      onDidDismiss={onClose}
    >
      {guest && (
        <GuestForm
          key={guest.id}
          guest={guest}
          groupName={groupName}
          weddingId={weddingId}
          onDirty={setDirty}
          onSaved={onSaved}
        />
      )}
    </IonModal>
  );
}

const fullName = (g: Pick<Guest, 'firstName' | 'lastName'>) =>
  [g.firstName, g.lastName].filter(Boolean).join(' ');

const sameIds = (a: string[], b: string[]) =>
  a.length === b.length && a.every((x) => b.includes(x));

function GuestForm({
  guest,
  groupName,
  weddingId,
  onDirty,
  onSaved,
}: {
  guest: Guest;
  groupName?: string;
  weddingId: string;
  /** Si hay algo cambiado sin guardar. */
  onDirty: (dirty: boolean) => void;
  onSaved: () => void;
}) {
  const modal = useRef<HTMLDivElement>(null);
  const close = (force = false) => {
    if (force) onDirty(false);
    void modal.current?.closest('ion-modal')?.dismiss();
  };
  const [firstName, setFirstName] = useState(guest.firstName);
  const [lastName, setLastName] = useState(guest.lastName ?? '');
  const [rsvp, setRsvp] = useState(guest.rsvpStatus);
  const [allergenIds, setAllergenIds] = useState(
    guest.allergens.map((a) => a.id),
  );
  const [notes, setNotes] = useState(guest.dietaryNotes ?? '');
  const [diet, setDiet] = useState<string>(guest.diet ?? '');
  const [pregnant, setPregnant] = useState(guest.isPregnant);
  const [severe, setSevere] = useState(guest.severeAllergy);
  const [menuId, setMenuId] = useState(guest.menuId ?? '');
  const [saving, setSaving] = useState(false);
  const [alert] = useIonAlert();
  const allergens = useLoad<Allergen[]>('allergens', () =>
    apiClient.GET('/wedding-allergens'),
  );
  const menus = useLoad<Menus>(weddingId, () =>
    apiClient.GET('/weddings/{id}/menus', {
      params: { path: { id: weddingId } },
    }),
  );

  /**
   * Solo lo que se ha tocado: si el invitado responde mientras tanto desde su
   * enlace, no se le pisa el resto.
   */
  function changes(): Patch {
    const out: Patch = {};
    if (firstName.trim() !== guest.firstName) out.firstName = firstName.trim();
    if (lastName.trim() !== (guest.lastName ?? ''))
      out.lastName = lastName.trim() || null;
    if (rsvp !== guest.rsvpStatus) out.rsvpStatus = rsvp;
    if (notes.trim() !== (guest.dietaryNotes ?? ''))
      out.dietaryNotes = notes.trim() || null;
    if (
      !sameIds(
        allergenIds,
        guest.allergens.map((a) => a.id),
      )
    )
      out.allergenIds = allergenIds;
    if (diet !== (guest.diet ?? '')) out.diet = (diet || null) as Patch['diet'];
    if (pregnant !== guest.isPregnant) out.isPregnant = pregnant;
    if (severe !== guest.severeAllergy) out.severeAllergy = severe;
    if (menuId !== (guest.menuId ?? '')) out.menuId = menuId || null;
    return out;
  }

  useEffect(() => {
    onDirty(Object.keys(changes()).length > 0);
  });
  useEffect(() => () => onDirty(false), [onDirty]);

  async function save() {
    if (!firstName.trim()) {
      toast.warning('Escribid el nombre');
      return;
    }
    const body = changes();
    if (!Object.keys(body).length) {
      close();
      return;
    }
    setSaving(true);
    try {
      const { error } = await apiClient.PATCH('/guests/{guestId}', {
        params: { path: { guestId: guest.id } },
        body,
      });
      if (error) {
        toast.error(apiMessage(error, 'No se pudo guardar'));
        return;
      }
      toast.success('Guardado');
      onSaved();
      close(true);
    } catch {
      toast.error('Sin conexión: no se ha guardado');
    } finally {
      setSaving(false);
    }
  }

  function confirmRemove() {
    void alert({
      header: `¿Quitar a ${fullName(guest)}?`,
      message:
        'Se borran su respuesta, sus alergias y su sitio. No se puede deshacer. Si solo es que no viene, marcad «No viene».',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Quitar', role: 'destructive', handler: () => void remove() },
      ],
    });
  }

  async function remove() {
    setSaving(true);
    try {
      const { error } = await apiClient.DELETE('/guests/{guestId}', {
        params: { path: { guestId: guest.id } },
      });
      if (error) {
        toast.error(apiMessage(error, 'No se pudo quitar'));
        return;
      }
      toast.success(`${guest.firstName}: fuera de la lista`);
      onSaved();
      close(true);
    } catch {
      toast.error('Sin conexión: no se ha quitado');
    } finally {
      setSaving(false);
    }
  }

  const toggle = (id: string) =>
    setAllergenIds((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
    );

  return (
    <>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={() => close()}>Cancelar</IonButton>
          </IonButtons>
          <IonTitle>{fullName(guest)}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={saving} onClick={() => void save()}>
              {saving ? <IonSpinner name="crescent" /> : 'Guardar'}
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div
          ref={modal}
          className="bodas-form"
          style={{ display: 'grid', gap: 18 }}
        >
          {groupName && <Muted>{groupName}</Muted>}
          <IonSegment
            value={rsvp}
            aria-label="¿Viene?"
            onIonChange={(e) => setRsvp(e.detail.value as Guest['rsvpStatus'])}
          >
            <IonSegmentButton value="ATTENDING">
              <IonLabel>Viene</IonLabel>
            </IonSegmentButton>
            <IonSegmentButton value="PENDING">
              <IonLabel>No se sabe</IonLabel>
            </IonSegmentButton>
            <IonSegmentButton value="DECLINED">
              <IonLabel>No viene</IonLabel>
            </IonSegmentButton>
          </IonSegment>

          <fieldset className="bodas-chips">
            <legend>Alergias e intolerancias</legend>
            {allergens.error ? (
              <Muted>No se ha podido cargar la lista de alergias.</Muted>
            ) : (
              (allergens.data ?? guest.allergens).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={allergenIds.includes(a.id)}
                  onClick={() => toggle(a.id)}
                >
                  {a.name}
                </button>
              ))
            )}
          </fieldset>
          <Muted>
            Apuntad alergias solo si la persona os ha dado permiso. Podrá
            confirmarlas desde su invitación.
          </Muted>

          <IonToggle
            checked={severe}
            onIonChange={(e) => setSevere(e.detail.checked)}
          >
            Su alergia es grave
          </IonToggle>

          <IonSelect
            className="core-field"
            label="Dieta"
            labelPlacement="stacked"
            fill="outline"
            interface="action-sheet"
            cancelText="Cancelar"
            value={diet}
            onIonChange={(e) => setDiet((e.detail.value as string) ?? '')}
          >
            <IonSelectOption value="">Come de todo</IonSelectOption>
            <IonSelectOption value="VEGETARIAN">Vegetariana</IonSelectOption>
            <IonSelectOption value="VEGAN">Vegana</IonSelectOption>
            <IonSelectOption value="PESCATARIAN">Pescetariana</IonSelectOption>
          </IonSelect>

          <IonToggle
            checked={pregnant}
            onIonChange={(e) => setPregnant(e.detail.checked)}
          >
            Embarazo
          </IonToggle>

          <IonTextarea
            className="core-field"
            label="Otras indicaciones"
            labelPlacement="stacked"
            fill="outline"
            autoGrow
            rows={2}
            maxlength={500}
            placeholder="Servir aparte, nada crudo…"
            value={notes}
            onIonInput={(e) => setNotes(e.detail.value ?? '')}
          />

          {!!menus.data?.menus.length && (
            <IonSelect
              className="core-field"
              label="Menú"
              labelPlacement="stacked"
              fill="outline"
              interface="action-sheet"
              cancelText="Cancelar"
              value={menuId}
              onIonChange={(e) => setMenuId((e.detail.value as string) ?? '')}
            >
              <IonSelectOption value="">Sin elegir</IonSelectOption>
              {menus.data.menus.map((m) => (
                <IonSelectOption key={m.id} value={m.id}>
                  {m.name}
                </IonSelectOption>
              ))}
            </IonSelect>
          )}

          <IonInput
            className="core-field"
            label="Nombre"
            labelPlacement="stacked"
            fill="outline"
            value={firstName}
            onIonInput={(e) => setFirstName(e.detail.value ?? '')}
          />
          <IonInput
            className="core-field"
            label="Apellidos"
            labelPlacement="stacked"
            fill="outline"
            value={lastName}
            onIonInput={(e) => setLastName(e.detail.value ?? '')}
          />

          <IonButton
            fill="clear"
            color="danger"
            disabled={saving}
            onClick={confirmRemove}
          >
            Quitar de la lista
          </IonButton>
        </div>
      </IonContent>
    </>
  );
}
