import { useState } from 'react';
import {
  IonButton,
  IonButtons,
  IonCheckbox,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonNote,
  IonTitle,
  IonToolbar,
  useIonViewWillEnter,
} from '@ionic/react';
import { addOutline, sparklesOutline } from 'ionicons/icons';
import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage, dateTime } from './format';
import { Pill, Screen, SectionTitle } from './ui';
import { useLoad } from './use-load';
import { useMyWedding } from './use-my-wedding';

type List = components['schemas']['ReminderListDto'];
type Reminder = components['schemas']['ReminderDto'];
type Group = Reminder['group'];

const GROUPS: { id: Group; label: string }[] = [
  { id: 'LATE', label: 'Atrasados' },
  { id: 'TODAY', label: 'Hoy' },
  { id: 'WEEK', label: 'Esta semana' },
  { id: 'LATER', label: 'Más adelante' },
  { id: 'DONE', label: 'Hechos' },
];

/**
 * Recordatorios de los novios: los suyos, los que les pone la organización y
 * los avisos que salen solos (pagos que vencen, documentos por firmar).
 */
export default function RemindersPage() {
  const wedding = useMyWedding();
  const weddingId = wedding.status === 'ok' ? wedding.wedding.id : undefined;
  const list = useLoad<List>(weddingId, () =>
    apiClient.GET('/wedding-reminders', {
      params: { query: { view: 'COUPLE' } },
    }),
  );
  const [sheet, setSheet] = useState(false);

  useIonViewWillEnter(() => {
    if (weddingId) void list.reload();
  });

  async function toggle(r: Reminder) {
    const before = list.data;
    if (!before) return;
    // Se marca ya y, si no se guarda, vuelve a como estaba.
    list.setData({
      ...before,
      reminders: before.reminders.map((x) =>
        x.id === r.id ? { ...x, done: !r.done } : x,
      ),
    });
    const res = await apiClient.PUT('/wedding-reminders/{id}/done', {
      params: { path: { id: r.id }, query: { view: 'COUPLE' } },
      body: { done: !r.done },
    });
    if (res.error) {
      list.setData(before);
      toast.warning(apiMessage(res.error, 'No se pudo actualizar'));
      return;
    }
    void list.reload();
  }

  const end = (
    <>
      <IonButton
        routerLink="/tabs/home/asistente"
        aria-label="Pregunta a Unaly"
      >
        <IonIcon slot="icon-only" icon={sparklesOutline} />
      </IonButton>
      <IonButton onClick={() => setSheet(true)} aria-label="Nuevo recordatorio">
        <IonIcon slot="icon-only" icon={addOutline} />
      </IonButton>
    </>
  );

  const reminders = list.data?.reminders ?? [];
  const auto = list.data?.auto ?? [];

  return (
    <Screen
      title="Recordatorios"
      back="/tabs/tareas"
      end={end}
      onRefresh={() => list.reload()}
    >
      {list.error ? (
        <ErrorState onRetry={() => void list.reload()} />
      ) : !list.data ? (
        <SkeletonList rows={4} />
      ) : reminders.length + auto.length === 0 ? (
        <EmptyState
          title="Nada que recordar"
          description="Cread uno con el + o pedídselo a Unaly."
        />
      ) : (
        GROUPS.map((g) => {
          const mine = reminders.filter((r) => r.group === g.id);
          const autos = auto.filter((a) => a.group === g.id);
          if (!mine.length && !autos.length) return null;
          return (
            <div key={g.id} style={{ display: 'grid', gap: 10 }}>
              <SectionTitle>{g.label}</SectionTitle>
              <IonList inset style={{ margin: 0 }}>
                {mine.map((r) => (
                  <IonItem key={r.id} lines="inset">
                    <IonCheckbox
                      slot="start"
                      aria-label={r.title}
                      checked={r.done}
                      onIonChange={() => void toggle(r)}
                    />
                    <IonLabel className="ion-text-wrap">
                      <div
                        style={{
                          fontWeight: 600,
                          textDecoration: r.done ? 'line-through' : undefined,
                          color: r.done ? 'var(--core-muted)' : undefined,
                        }}
                      >
                        {r.title}
                      </div>
                      <p
                        style={{
                          color:
                            !r.done && (g.id === 'LATE' || g.id === 'TODAY')
                              ? 'var(--bodas-amber)'
                              : undefined,
                          fontWeight: 600,
                        }}
                      >
                        {dateTime(r.dueAt)}
                        {r.assignee ? ` · ${r.assignee.firstName ?? ''}` : ''}
                      </p>
                    </IonLabel>
                    {r.origin === 'ASSISTANT' && (
                      <IonNote slot="end">
                        <Pill tone="plum">Asistente</Pill>
                      </IonNote>
                    )}
                  </IonItem>
                ))}
                {autos.map((a) => (
                  <IonItem
                    key={a.key}
                    lines="inset"
                    routerLink={
                      a.kind === 'PAYMENT'
                        ? '/tabs/pagos'
                        : a.kind === 'SIGNATURE'
                          ? '/tabs/home/documentos'
                          : a.kind === 'DELIVERY'
                            ? '/tabs/home/entregas'
                            : '/tabs/invitados'
                    }
                    detail
                  >
                    <IonLabel className="ion-text-wrap">
                      <div style={{ fontWeight: 600 }}>{a.title}</div>
                      <p>{dateTime(a.dueAt)}</p>
                    </IonLabel>
                    <IonNote slot="end">
                      <Pill tone="blue">Automático</Pill>
                    </IonNote>
                  </IonItem>
                ))}
              </IonList>
            </div>
          );
        })
      )}
      <NewReminder
        open={sheet}
        weddingId={weddingId}
        couple={wedding.status === 'ok' ? wedding.wedding.couple : []}
        onClose={() => setSheet(false)}
        onSaved={() => {
          setSheet(false);
          void list.reload();
        }}
      />
    </Screen>
  );
}

const WHENS = ['Esta tarde', 'Mañana', 'El lunes', 'Elegir'] as const;

/** Fecha de cada atajo: esta tarde 19:00, mañana 10:00, el lunes 10:00. */
function whenFor(i: number): Date {
  const d = new Date();
  if (i === 0) d.setHours(19, 0, 0, 0);
  if (i === 1) {
    d.setDate(d.getDate() + 1);
    d.setHours(10, 0, 0, 0);
  }
  if (i === 2) {
    d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
    d.setHours(10, 0, 0, 0);
  }
  return d;
}

function NewReminder({
  open,
  weddingId,
  couple,
  onClose,
  onSaved,
}: {
  open: boolean;
  weddingId: string | undefined;
  couple: { id: string; firstName: string | null; email: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState(1);
  const [custom, setCustom] = useState('');
  const [who, setWho] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!title.trim() || !weddingId) return;
    const dueAt = when === 3 && custom ? new Date(custom) : whenFor(when);
    setSaving(true);
    const res = await apiClient.POST('/wedding-reminders', {
      params: { query: { view: 'COUPLE' } },
      body: {
        title: title.trim(),
        dueAt: dueAt.toISOString(),
        weddingId,
        audience: 'COUPLE',
        assigneeId: who,
      },
    });
    setSaving(false);
    if (res.error) {
      toast.warning(apiMessage(res.error, 'No se pudo guardar'));
      return;
    }
    toast.success('Recordatorio guardado');
    setTitle('');
    setWho(null);
    onSaved();
  }

  const chip = (on: boolean) => ({
    font: 'inherit',
    fontSize: 'var(--fs-sm)',
    borderRadius: 999,
    padding: '0 14px',
    minHeight: 40,
    cursor: 'pointer',
    border: `1px solid ${on ? 'var(--ion-color-primary)' : 'var(--core-border)'}`,
    background: on ? 'var(--ion-color-primary)' : 'var(--core-surface)',
    color: on ? 'var(--ion-color-primary-contrast)' : 'inherit',
    fontWeight: on ? 600 : 500,
  });

  return (
    <IonModal isOpen={open} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>Cancelar</IonButton>
          </IonButtons>
          <IonTitle>Nuevo recordatorio</IonTitle>
          <IonButtons slot="end">
            <IonButton
              strong
              disabled={!title.trim() || saving || (when === 3 && !custom)}
              onClick={() => void save()}
            >
              Guardar
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonInput
          label="Recordadnos…"
          labelPlacement="stacked"
          fill="outline"
          value={title}
          onIonInput={(e) => setTitle(e.detail.value ?? '')}
          placeholder="Recoger los trajes en la tintorería"
        />
        <h3
          style={{
            fontSize: 'var(--fs-sm)',
            fontWeight: 700,
            margin: '20px 0 8px',
          }}
        >
          Cuándo
        </h3>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {WHENS.map((w, i) => (
            <button
              key={w}
              type="button"
              aria-pressed={when === i}
              onClick={() => setWhen(i)}
              style={chip(when === i)}
            >
              {w}
            </button>
          ))}
        </div>
        {when === 3 && (
          <input
            type="datetime-local"
            aria-label="Fecha y hora"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            style={{
              marginTop: 10,
              width: '100%',
              minHeight: 44,
              font: 'inherit',
              borderRadius: 10,
              border: '1px solid var(--core-border)',
              padding: '0 12px',
              background: 'var(--core-surface)',
              color: 'inherit',
            }}
          />
        )}
        {couple.length > 1 && (
          <>
            <h3
              style={{
                fontSize: 'var(--fs-sm)',
                fontWeight: 700,
                margin: '20px 0 8px',
              }}
            >
              A quién avisar
            </h3>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                aria-pressed={who === null}
                onClick={() => setWho(null)}
                style={chip(who === null)}
              >
                Los dos
              </button>
              {couple.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={who === c.id}
                  onClick={() => setWho(c.id)}
                  style={chip(who === c.id)}
                >
                  Solo {c.firstName || c.email}
                </button>
              ))}
            </div>
          </>
        )}
      </IonContent>
    </IonModal>
  );
}
