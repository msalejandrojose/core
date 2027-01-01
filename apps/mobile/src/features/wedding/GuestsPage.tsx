import { useEffect, useRef, useState } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonFab,
  IonFabButton,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonItemGroup,
  IonLabel,
  IonList,
  IonModal,
  IonNote,
  IonPage,
  IonRefresher,
  IonRefresherContent,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
  IonTextarea,
  IonTitle,
  IonToolbar,
  useIonActionSheet,
  useIonAlert,
} from '@ionic/react';
import { add, ellipsisHorizontal } from 'ionicons/icons';
import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage } from './format';
import { GuestMessageModal, type MessageKind } from './GuestMessageModal';
import { GuestModal } from './GuestModal';
import { GuestSheetModal } from './GuestSheetModal';
import { Muted } from './ui';
import { useLoad } from './use-load';
import { useMyWedding } from './use-my-wedding';
import {
  parsePeople,
  RSVP_LABEL,
  useGuests,
  type Guest,
  type GuestGroup,
} from './use-guests';

type Filter = 'all' | 'PENDING' | 'ATTENDING' | 'DECLINED' | 'NOMENU';
type Menus = components['schemas']['WeddingMenusDto'];

const name = (g: Pick<Guest, 'firstName' | 'lastName'>) =>
  [g.firstName, g.lastName].filter(Boolean).join(' ');

/** Lo mismo que pide la API para WhatsApp: un móvil de España o con prefijo. */
const isPhone = (v: string) => {
  const digits = v.replace(/\D/g, '');
  const prefixed = /^\s*(\+|00)/.test(v);
  return digits.length >= (prefixed ? 10 : 9) && digits.length <= 15;
};
const BAD_PHONE = 'Revisad el móvil: son 9 cifras, o el prefijo si es de fuera';

/** Aún no han contestado y queda alguien por confirmar. */
const awaitsReply = (g: GuestGroup) =>
  !g.respondedAt && g.guests.some((x) => x.rsvpStatus === 'PENDING');

const dietOf = (g: Guest) => g.dietSummary ?? '';

/**
 * Lista de invitados de los novios: por familias, con su respuesta y sus
 * alergias. Al tocar a una persona se abre su ficha para corregirlas. Pueden
 * añadir grupos y mandar a cada uno su invitación, o pedirle que
 * confirme, con el mensaje que ellos quieran.
 */
export default function GuestsPage() {
  const wedding = useMyWedding();
  const weddingId = wedding.status === 'ok' ? wedding.wedding.id : undefined;
  const { data, error, reload } = useGuests(weddingId);
  const [filter, setFilter] = useState<Filter>('all');
  const [adding, setAdding] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<{
    guest: Guest;
    groupName: string;
  } | null>(null);
  const menus = useLoad<Menus>(weddingId, () =>
    apiClient.GET('/weddings/{id}/menus', {
      params: { path: { id: weddingId! } },
    }),
  );
  const menuName = new Map(menus.data?.menus.map((m) => [m.id, m.name]));
  // Desde Entregas se llega ya con lo que falta: ?ver=PENDING o ?ver=NOMENU.
  const { pathname, search } = useLocation();
  const history = useHistory();
  useEffect(() => {
    const ver = new URLSearchParams(search).get('ver');
    if (
      pathname.endsWith('/invitados') &&
      (ver === 'PENDING' || ver === 'NOMENU')
    )
      setFilter(ver);
    // Desde los primeros pasos, con la familia nueva ya abierta. Se quita de
    // la dirección para que no se abra otra vez al volver a la pestaña.
    if (
      pathname.endsWith('/invitados') &&
      new URLSearchParams(search).has('nueva')
    ) {
      setAdding(true);
      history.replace(pathname);
    }
  }, [pathname, search, history]);
  const [sheet] = useIonActionSheet();
  const [alert] = useIonAlert();
  /** Lo que se abre al cerrarse el menú del grupo. */
  const next = useRef<(() => void) | null>(null);
  const [message, setMessage] = useState<{
    group: GuestGroup;
    kind: MessageKind;
  } | null>(null);

  async function remove(group: GuestGroup) {
    const { error: err } = await apiClient.DELETE('/guest-groups/{groupId}', {
      params: { path: { groupId: group.id } },
    });
    if (err) {
      toast.error(apiMessage(err, 'No se pudo borrar'));
      return;
    }
    toast.success(`${group.name}: borrado`);
    void reload();
  }

  function confirmDelete(group: GuestGroup) {
    const n = group.guests.length;
    void alert({
      header: `¿Borrar ${group.name}?`,
      message: `${n === 1 ? 'Se borrará 1 persona' : `Se borrarán ${n} personas`} con sus respuestas y alergias, y su enlace dejará de funcionar. No se puede deshacer.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Borrar',
          role: 'destructive',
          handler: () => void remove(group),
        },
      ],
    });
  }

  function editPhone(group: GuestGroup) {
    void alert({
      header: `Móvil de ${group.name}`,
      inputs: [
        {
          name: 'phone',
          type: 'tel',
          value: group.contactPhone ?? '',
          placeholder: '600 111 222',
        },
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Guardar',
          handler: (v: { phone: string }) => {
            const phone = v.phone.trim();
            if (phone && !isPhone(phone)) {
              toast.warning(BAD_PHONE);
              return false;
            }
            void savePhone(group, phone || null);
            return true;
          },
        },
      ],
    });
  }

  async function savePhone(group: GuestGroup, contactPhone: string | null) {
    const { error: err } = await apiClient.PATCH('/guest-groups/{groupId}', {
      params: { path: { groupId: group.id } },
      body: { contactPhone },
    });
    if (err) {
      toast.error(apiMessage(err, 'No se pudo guardar el móvil'));
      return;
    }
    toast.success('Móvil guardado');
    void reload();
  }

  /** Abre el mensaje escrito; por defecto, el que toca en ese grupo. */
  const write = (
    group: GuestGroup,
    kind: MessageKind = group.lastInvitation ? 'remind' : 'invite',
  ) => {
    next.current = () => setMessage({ group, kind });
  };

  function openGroup(group: GuestGroup) {
    next.current = null;
    void sheet({
      // Si se abre antes de que se cierre el menú, la pantalla queda oculta
      // para los lectores.
      onDidDismiss: () => next.current?.(),
      header: group.name,
      buttons: [
        ...(awaitsReply(group)
          ? [
              {
                text: group.lastInvitation
                  ? 'Pedir confirmación'
                  : 'Enviar invitación',
                handler: () => write(group),
              },
            ]
          : []),
        ...(group.guests.some((g) => g.rsvpStatus === 'ATTENDING')
          ? [
              {
                text: group.detailsSentAt
                  ? 'Volver a enviar los detalles'
                  : 'Enviar los detalles',
                handler: () => write(group, 'details'),
              },
            ]
          : []),
        ...(group.guests.some((g) => g.dietToConfirm)
          ? [
              {
                text: 'Pedir que confirmen sus alergias',
                handler: () => write(group, 'diets'),
              },
            ]
          : []),
        ...(group.rsvpUrl
          ? [
              {
                text: 'Copiar su enlace',
                handler: () => {
                  void navigator.clipboard
                    .writeText(group.rsvpUrl!)
                    .then(() => toast.success('Enlace copiado'));
                },
              },
            ]
          : []),
        ...(data?.canEdit
          ? [
              {
                text: group.contactPhone
                  ? `Cambiar el móvil (${group.contactPhone})`
                  : 'Añadir un móvil',
                handler: () => {
                  next.current = () => editPhone(group);
                },
              },
            ]
          : []),
        {
          text: 'Borrar grupo',
          role: 'destructive',
          handler: () => {
            next.current = () => confirmDelete(group);
          },
        },
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
  }

  // Los bebés pueden no llevar menú, y quien no viene no lo necesita.
  const needsMenu = (x: Guest) =>
    x.rsvpStatus !== 'DECLINED' &&
    x.ageGroup !== 'BABY' &&
    !menuName.has(x.menuId ?? '');
  const withoutMenu = menuName.size
    ? (data?.groups.flatMap((g) => g.guests).filter(needsMenu).length ?? 0)
    : 0;

  const groups =
    data?.groups
      .map((g) => ({
        g,
        guests: g.guests.filter(
          (x) =>
            filter === 'all' ||
            (filter === 'NOMENU' ? needsMenu(x) : x.rsvpStatus === filter),
        ),
      }))
      .filter(({ guests }) => guests.length > 0) ?? [];

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Invitados</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <IonRefresher
          slot="fixed"
          onIonRefresh={(e) => void reload().then(() => e.detail.complete())}
        >
          <IonRefresherContent />
        </IonRefresher>

        {wedding.status === 'none' ? (
          <EmptyState title="No tienes una boda asociada" />
        ) : error ? (
          <ErrorState onRetry={() => void reload()} />
        ) : !data ? (
          <SkeletonList rows={6} />
        ) : (
          <>
            <div style={{ padding: '16px 20px 8px' }}>
              <div className="bodas-big">
                {data.summary.attending}{' '}
                <Muted>de {data.summary.guests} confirman</Muted>
              </div>
              <Muted>
                {data.summary.pending} sin responder · {data.summary.declined}{' '}
                no vienen · {data.summary.groupsInvited} de{' '}
                {data.summary.groups} invitaciones enviadas
              </Muted>
              <IonButton
                fill="clear"
                size="small"
                routerLink="/tabs/home/web"
                style={{ margin: '4px 0 0 -8px', display: 'table' }}
              >
                Vuestra web para ellos
              </IonButton>
              {data.canEdit && data.groups.length > 0 && (
                <IonButton
                  fill="clear"
                  size="small"
                  onClick={() => setUploading(true)}
                  style={{ margin: '4px 0 0 -8px', display: 'table' }}
                >
                  Subir un Excel de invitados
                </IonButton>
              )}
            </div>
            <div style={{ padding: '8px 16px' }}>
              <IonSegment
                value={filter}
                onIonChange={(e) => setFilter(e.detail.value as Filter)}
              >
                <IonSegmentButton value="all">
                  <IonLabel>Todos</IonLabel>
                </IonSegmentButton>
                <IonSegmentButton value="PENDING">
                  <IonLabel>Sin resp.</IonLabel>
                </IonSegmentButton>
                <IonSegmentButton value="ATTENDING">
                  <IonLabel>Vienen</IonLabel>
                </IonSegmentButton>
                <IonSegmentButton value="DECLINED">
                  <IonLabel>No</IonLabel>
                </IonSegmentButton>
              </IonSegment>
              {(withoutMenu > 0 || filter === 'NOMENU') && (
                <button
                  type="button"
                  className="bodas-filter"
                  aria-pressed={filter === 'NOMENU'}
                  onClick={() =>
                    setFilter(filter === 'NOMENU' ? 'all' : 'NOMENU')
                  }
                >
                  Sin menú · {withoutMenu}
                </button>
              )}
            </div>
            {data.groups.length > 0 && groups.length === 0 && (
              <EmptyState
                title="Nadie en este filtro"
                actionLabel="Ver a todos"
                onAction={() => setFilter('all')}
              />
            )}

            {data.groups.length === 0 ? (
              <EmptyState
                title="Aún no hay invitados"
                description="Si ya tenéis la lista en un Excel, subidla tal cual. O añadidlos por familias: cada una recibe su invitación y confirma con su enlace."
                actionLabel="Subir un Excel"
                onAction={() => setUploading(true)}
              >
                <IonButton fill="clear" onClick={() => setAdding(true)}>
                  Añadir familia o grupo
                </IonButton>
              </EmptyState>
            ) : (
              // Hueco para que el botón de añadir no tape la última fila.
              <IonList inset style={{ marginBottom: 88 }}>
                {groups.map(({ g, guests }) => (
                  <IonItemGroup key={g.id}>
                    <IonItem
                      button
                      detail={false}
                      lines="full"
                      className="bodas-group"
                      onClick={() => openGroup(g)}
                    >
                      <IonLabel className="ion-text-wrap">
                        <strong>{g.name}</strong>
                      </IonLabel>
                      <IonNote slot="end" style={{ fontSize: 'var(--fs-xs)' }}>
                        {g.respondedAt
                          ? 'Respondió'
                          : g.lastInvitation
                            ? 'Enviada'
                            : 'Sin enviar'}
                      </IonNote>
                      <IonIcon
                        slot="end"
                        icon={ellipsisHorizontal}
                        aria-hidden="true"
                      />
                      <span className="sr-only">Opciones</span>
                    </IonItem>
                    {filter === 'PENDING' && awaitsReply(g) && (
                      <IonItem lines="full">
                        <IonButton
                          size="default"
                          fill="clear"
                          style={{ marginInlineStart: -16 }}
                          onClick={() =>
                            setMessage({
                              group: g,
                              kind: g.lastInvitation ? 'remind' : 'invite',
                            })
                          }
                        >
                          {g.lastInvitation
                            ? 'Pedir confirmación'
                            : 'Enviar invitación'}
                          <span className="sr-only"> a {g.name}</span>
                        </IonButton>
                      </IonItem>
                    )}
                    {guests.map((x) => (
                      <IonItem
                        key={x.id}
                        lines="inset"
                        button={data.canEdit}
                        detail={data.canEdit}
                        onClick={
                          data.canEdit
                            ? () => setEditing({ guest: x, groupName: g.name })
                            : undefined
                        }
                      >
                        <IonLabel className="ion-text-wrap">
                          {name(x)}
                          {x.ageGroup !== 'ADULT' && (
                            <IonNote style={{ fontSize: 'var(--fs-sm)' }}>
                              {' '}
                              · {x.ageGroup === 'CHILD' ? 'niño/a' : 'bebé'}
                            </IonNote>
                          )}
                          {dietOf(x) && (
                            <p className="bodas-diet">{dietOf(x)}</p>
                          )}
                          {x.dietToConfirm && (
                            <p>Sin confirmar por el invitado</p>
                          )}
                          {x.rsvpStatus !== 'DECLINED' &&
                            menuName.has(x.menuId ?? '') && (
                              <p>{menuName.get(x.menuId!)}</p>
                            )}
                        </IonLabel>
                        <IonNote
                          slot="end"
                          color={
                            x.rsvpStatus === 'ATTENDING'
                              ? 'success'
                              : x.rsvpStatus === 'PENDING'
                                ? 'warning'
                                : 'medium'
                          }
                        >
                          {RSVP_LABEL[x.rsvpStatus]}
                        </IonNote>
                      </IonItem>
                    ))}
                  </IonItemGroup>
                ))}
              </IonList>
            )}
          </>
        )}

        {weddingId && data?.canEdit && (
          <IonFab slot="fixed" vertical="bottom" horizontal="end">
            <IonFabButton
              aria-label="Añadir familia o grupo"
              onClick={() => setAdding(true)}
            >
              <IonIcon icon={add} />
            </IonFabButton>
          </IonFab>
        )}

        {weddingId && (
          <GuestModal
            guest={editing?.guest ?? null}
            groupName={editing?.groupName}
            weddingId={weddingId}
            onClose={() => setEditing(null)}
            onSaved={() => void reload()}
          />
        )}
        {weddingId && (
          <GuestMessageModal
            open={message}
            weddingId={weddingId}
            onClose={() => setMessage(null)}
            onSent={() => void reload()}
          />
        )}
        {weddingId && (
          <GuestSheetModal
            isOpen={uploading}
            weddingId={weddingId}
            onClose={() => setUploading(false)}
            onAdded={() => void reload()}
          />
        )}
        {weddingId && (
          <AddGroupModal
            isOpen={adding}
            weddingId={weddingId}
            onClose={() => setAdding(false)}
            onAdded={() => void reload()}
          />
        )}
      </IonContent>
    </IonPage>
  );
}

function AddGroupModal({
  isOpen,
  weddingId,
  onClose,
  onAdded,
}: {
  isOpen: boolean;
  weddingId: string;
  onClose: () => void;
  onAdded: () => void;
}) {
  const [groupName, setGroupName] = useState('');
  const [phone, setPhone] = useState('');
  const [people, setPeople] = useState('');
  const [saving, setSaving] = useState(false);

  async function save() {
    const guests = parsePeople(people);
    if (!groupName.trim() || !guests.length) {
      toast.warning('Pon un nombre al grupo y al menos una persona');
      return;
    }
    if (phone.trim() && !isPhone(phone)) {
      toast.warning(BAD_PHONE);
      return;
    }
    setSaving(true);
    const { error } = await apiClient.POST('/weddings/{id}/guest-groups', {
      params: { path: { id: weddingId } },
      body: {
        name: groupName.trim(),
        contactPhone: phone.trim() || null,
        contactName: guests[0].firstName,
        guests,
      },
    });
    setSaving(false);
    if (error) {
      toast.error(apiMessage(error, 'No se pudo añadir'));
      return;
    }
    toast.success('Grupo añadido');
    setGroupName('');
    setPhone('');
    setPeople('');
    onAdded();
    onClose();
  }

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>Cancelar</IonButton>
          </IonButtons>
          <IonTitle>Nueva familia o grupo</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={saving} onClick={() => void save()}>
              {saving ? <IonSpinner name="crescent" /> : 'Guardar'}
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="bodas-form" style={{ display: 'grid', gap: 14 }}>
          <IonInput
            className="core-field"
            label="Nombre del grupo"
            labelPlacement="stacked"
            fill="outline"
            placeholder="Familia Ortega"
            value={groupName}
            onIonInput={(e) => setGroupName(e.detail.value ?? '')}
          />
          <IonInput
            className="core-field"
            label="Móvil para la invitación"
            labelPlacement="stacked"
            fill="outline"
            type="tel"
            inputmode="tel"
            placeholder="600 111 222"
            value={phone}
            onIonInput={(e) => setPhone(e.detail.value ?? '')}
          />
          <IonTextarea
            className="core-field"
            label="Personas (una por línea)"
            labelPlacement="stacked"
            fill="outline"
            autoGrow
            rows={4}
            placeholder={'Isabel Ortega\nLucas Ortega (niño)'}
            value={people}
            onIonInput={(e) => setPeople(e.detail.value ?? '')}
          />
        </div>
      </IonContent>
    </IonModal>
  );
}
