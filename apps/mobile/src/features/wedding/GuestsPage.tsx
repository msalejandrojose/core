import { useState } from 'react';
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
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage } from './format';
import { useMyWedding } from './use-my-wedding';
import {
  parsePeople,
  RSVP_LABEL,
  useGuests,
  type Guest,
  type GuestGroup,
} from './use-guests';

type Filter = 'all' | 'PENDING' | 'ATTENDING' | 'DECLINED';

const name = (g: Pick<Guest, 'firstName' | 'lastName'>) =>
  [g.firstName, g.lastName].filter(Boolean).join(' ');

/**
 * Lista de invitados de los novios: por familias, con su respuesta. Pueden
 * añadir grupos y mandar a cada uno su invitación por WhatsApp o copiar el
 * enlace para enviarlo por donde quieran.
 */
export default function GuestsPage() {
  const wedding = useMyWedding();
  const weddingId = wedding.status === 'ok' ? wedding.wedding.id : undefined;
  const { data, error, reload } = useGuests(weddingId);
  const [filter, setFilter] = useState<Filter>('all');
  const [adding, setAdding] = useState(false);
  const [sheet] = useIonActionSheet();
  const [alert] = useIonAlert();

  async function sendWhatsapp(group: GuestGroup) {
    if (!weddingId) return;
    const reminder = !!group.lastInvitation;
    const { data: res, error: err } = await apiClient.POST(
      '/weddings/{id}/invitations/send',
      {
        params: { path: { id: weddingId } },
        body: { channel: 'WHATSAPP', groupIds: [group.id], reminder },
      },
    );
    const r = res?.[0];
    if (r?.whatsappUrl) window.open(r.whatsappUrl, '_blank');
    else
      toast.warning(
        r?.reason ?? apiMessage(err, 'No se pudo preparar el mensaje'),
      );
    if (!err) void reload();
  }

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

  function openGroup(group: GuestGroup) {
    void sheet({
      header: group.name,
      buttons: [
        ...(group.contactPhone && !group.respondedAt
          ? [
              {
                text: group.lastInvitation
                  ? 'Recordar por WhatsApp'
                  : 'Enviar invitación por WhatsApp',
                handler: () => void sendWhatsapp(group),
              },
            ]
          : []),
        ...(group.rsvpUrl
          ? [
              {
                text: 'Copiar enlace de confirmación',
                handler: () => {
                  void navigator.clipboard
                    .writeText(group.rsvpUrl!)
                    .then(() => toast.success('Enlace copiado'));
                },
              },
            ]
          : []),
        {
          text: 'Borrar grupo',
          role: 'destructive',
          handler: () => confirmDelete(group),
        },
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
  }

  const groups =
    data?.groups
      .map((g) => ({
        g,
        guests: g.guests.filter(
          (x) => filter === 'all' || x.rsvpStatus === filter,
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
              <div
                style={{
                  fontSize: 28,
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                }}
              >
                {data.summary.attending}
                <span
                  style={{
                    fontSize: 17,
                    color: 'var(--core-muted)',
                    fontWeight: 600,
                  }}
                >
                  {' '}
                  de {data.summary.guests} confirman
                </span>
              </div>
              <IonNote>
                {data.summary.pending} sin responder · {data.summary.declined}{' '}
                no vienen · {data.summary.groupsInvited} de{' '}
                {data.summary.groups} invitaciones enviadas
              </IonNote>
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
            </div>

            {data.groups.length === 0 ? (
              <EmptyState
                title="Aún no hay invitados"
                description="Añadid a vuestros invitados por familias: cada una recibe su invitación y confirma con su enlace."
                actionLabel="Añadir familia"
                onAction={() => setAdding(true)}
              />
            ) : (
              <IonList inset>
                {groups.map(({ g, guests }) => (
                  <IonItemGroup key={g.id}>
                    <IonItem
                      button
                      detail={false}
                      lines="full"
                      className="bodas-group"
                      onClick={() => openGroup(g)}
                    >
                      <IonLabel>
                        <strong>{g.name}</strong>
                      </IonLabel>
                      <IonNote slot="end" style={{ fontSize: 12 }}>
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
                    {guests.map((x) => (
                      <IonItem key={x.id} lines="inset">
                        <IonLabel>
                          {name(x)}
                          {x.ageGroup !== 'ADULT' && (
                            <IonNote style={{ fontSize: 13 }}>
                              {' '}
                              · {x.ageGroup === 'CHILD' ? 'niño/a' : 'bebé'}
                            </IonNote>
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
              aria-label="Añadir familia"
              onClick={() => setAdding(true)}
            >
              <IonIcon icon={add} />
            </IonFabButton>
          </IonFab>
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
    toast.success('Familia añadida');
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
          <IonTitle>Nueva familia</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={saving} onClick={() => void save()}>
              {saving ? <IonSpinner name="crescent" /> : 'Guardar'}
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div style={{ display: 'grid', gap: 14 }}>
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
