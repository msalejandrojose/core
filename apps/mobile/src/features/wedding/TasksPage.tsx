import { useState } from 'react';
import {
  IonButton,
  IonCheckbox,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonSegment,
  IonSegmentButton,
  useIonActionSheet,
} from '@ionic/react';
import { alarmOutline } from 'ionicons/icons';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/auth.store';
import { apiMessage, daysUntil, dueLabel } from './format';
import { Muted, Pill, Progress, Screen, SectionTitle } from './ui';
import { useMyWedding } from './use-my-wedding';
import { useTasks, type Task } from './data';
import {
  byDue,
  filterTasks,
  FIRST,
  initialFilter,
  moreLabel,
  partnerName,
  pendingOf,
  type TaskFilter,
} from './tasks';

const WHO: Record<Task['responsible'], string> = {
  COUPLE: 'Vosotros',
  PLANNER: 'Organización',
  VENUE: 'Finca',
};

/** Tareas visibles para los novios: lo que os toca, lo que lleva el equipo y lo hecho. */
export default function TasksPage() {
  const wedding = useMyWedding();
  const w = wedding.status === 'ok' ? wedding.wedding : undefined;
  const weddingId = w?.id;
  const me = useAuthStore((s) => s.user?.id);
  const couple = w?.couple ?? [];
  const { data, setData, error, reload, loading } = useTasks(weddingId);
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<TaskFilter | null>(null);
  const [all, setAll] = useState(false);
  const [sheet] = useIonActionSheet();

  async function assign(t: Task, assigneeId: string | null) {
    if (assigneeId === (t.assignee?.id ?? null)) return;
    // Se queda en la lista en la que está: si no, la fila se iría sola.
    setPicked(filter);
    const { data: updated, error: err } = await apiClient.PATCH(
      '/wedding-tasks/{taskId}',
      { params: { path: { taskId: t.id } }, body: { assigneeId } },
    );
    if (err || !updated) {
      toast.warning(apiMessage(err, 'No se pudo cambiar quién la hace'));
      return;
    }
    const other = couple.find((c) => c.id === assigneeId && c.id !== me);
    if (other) toast.success(`Se la pasamos a ${partnerName(other, me)}`);
    await reload();
  }

  function chooseWho(t: Task) {
    void sheet({
      header: '¿Quién la hace?',
      subHeader: t.title,
      buttons: [
        ...couple.map((c) => ({
          text: c.id === me ? 'Yo' : partnerName(c, me),
          handler: () => void assign(t, c.id),
        })),
        ...(t.assignee
          ? [
              {
                text: 'Dejarla sin repartir',
                handler: () => void assign(t, null),
              },
            ]
          : []),
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
  }

  async function toggle(t: Task) {
    const status: Task['status'] = t.status === 'DONE' ? 'TODO' : 'DONE';
    if (!data) return;
    const before = data;
    // Se marca ya y, si no se guarda, vuelve a como estaba.
    const tasks = data.tasks.map((x) => (x.id === t.id ? { ...x, status } : x));
    setData({
      ...data,
      tasks,
      progress: {
        ...data.progress,
        done: tasks.filter((x) => x.status === 'DONE').length,
      },
    });
    const { data: updated, error: err } = await apiClient.PATCH(
      '/wedding-tasks/{taskId}',
      {
        params: { path: { taskId: t.id } },
        body: { status },
      },
    );
    if (err || !updated) {
      setData(before);
      toast.warning(apiMessage(err, 'No se pudo actualizar la tarea'));
      return;
    }
    if (status === 'DONE') toast.success('¡Hecho!');
  }

  const tasks = data?.tasks ?? [];
  const pending = pendingOf(tasks);
  // Con una sola cuenta no hay a quién pasarle nada.
  const shared = couple.length > 1;
  const filter = shared ? (picked ?? initialFilter(pending, me)) : 'all';
  const shown = filterTasks(pending, filter);
  const free = pending.filter((t) => !t.assignee).length;
  const visible = all ? shown : shown.slice(0, FIRST);
  const rest = shown.slice(visible.length);
  const team = tasks
    .filter((t) => t.responsible !== 'COUPLE' && t.status !== 'DONE')
    .sort(byDue);
  const done = tasks.filter((t) => t.status === 'DONE');

  const who = (t: Task) => {
    const p = couple.find((c) => c.id === t.assignee?.id);
    return p ? partnerName(p, me) : '¿Quién?';
  };

  const row = (t: Task) => {
    const late =
      t.status !== 'DONE' && t.dueDate !== null && daysUntil(t.dueDate) < 0;
    return (
      <div key={t.id}>
        <IonItem
          lines="inset"
          button={!!t.description}
          onClick={() => setOpen(open === t.id ? null : t.id)}
        >
          <IonCheckbox
            slot="start"
            aria-label={t.title}
            checked={t.status === 'DONE'}
            disabled={!t.canUpdateStatus}
            onClick={(e) => e.stopPropagation()}
            onIonChange={() => void toggle(t)}
          />
          <IonLabel className="ion-text-wrap bodas-row">
            <div
              style={{
                fontWeight: 600,
                textDecoration:
                  t.status === 'DONE' ? 'line-through' : undefined,
                color: t.status === 'DONE' ? 'var(--core-muted)' : undefined,
              }}
            >
              {t.title}
            </div>
            <IonNote>
              {t.status === 'DONE' ? (
                WHO[t.responsible]
              ) : late ? (
                <Pill tone="plum">{dueLabel(t.dueDate)}</Pill>
              ) : (
                dueLabel(t.dueDate)
              )}
            </IonNote>
            {open === t.id && t.description && <p>{t.description}</p>}
          </IonLabel>
          {shared && t.canAssign && t.status !== 'DONE' && (
            <button
              slot="end"
              type="button"
              className={`bodas-who${t.assignee ? '' : ' bodas-who--free'}`}
              aria-label={
                t.assignee
                  ? `La hace ${who(t)}. Cambiar quién hace ${t.title}`
                  : `Elegir quién hace ${t.title}`
              }
              onClick={(e) => {
                e.stopPropagation();
                chooseWho(t);
              }}
            >
              {who(t)}
            </button>
          )}
        </IonItem>
      </div>
    );
  };

  return (
    <Screen title="Tareas" onRefresh={reload}>
      <IonList inset style={{ margin: 0 }}>
        <IonItem
          button
          detail
          lines="none"
          routerLink="/tabs/tareas/recordatorios"
        >
          <IonIcon
            slot="start"
            icon={alarmOutline}
            color="primary"
            aria-hidden="true"
          />
          <IonLabel className="ion-text-wrap">
            <strong>Recordatorios</strong>
            <p>Avisos con fecha, también los de pagos y firmas</p>
          </IonLabel>
        </IonItem>
      </IonList>
      {error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : loading || !data ? (
        <SkeletonList rows={6} />
      ) : tasks.length === 0 ? (
        <EmptyState
          title="Sin tareas todavía"
          description="Vuestra coordinadora os irá dejando aquí lo que os toca."
        />
      ) : (
        <>
          <div className="bodas-card" style={{ display: 'grid', gap: 8 }}>
            <span className="bodas-big">
              {data.progress.done}{' '}
              <Muted>de {data.progress.total} hechas</Muted>
            </span>
            <Progress
              value={
                data.progress.total
                  ? data.progress.done / data.progress.total
                  : 0
              }
            />
            <Muted>
              {pending.length === 0
                ? 'Nada pendiente por vuestra parte'
                : pending.length === 1
                  ? 'Os toca 1 a vosotros'
                  : `${pending.length} os tocan a vosotros`}
              {shared && free > 0 && ` · ${free} sin repartir`}
            </Muted>
          </div>
          {pending.length > 0 && (
            <>
              {shared && (
                <IonSegment
                  value={filter}
                  aria-label="De quién son las tareas"
                  onIonChange={(e) => {
                    setPicked(e.detail.value as TaskFilter);
                    setAll(false);
                  }}
                >
                  <IonSegmentButton value="all">
                    <IonLabel>Todas</IonLabel>
                  </IonSegmentButton>
                  {[...couple]
                    .sort((a, b) => Number(b.id === me) - Number(a.id === me))
                    .map((c) => (
                      <IonSegmentButton key={c.id} value={c.id}>
                        <IonLabel>{partnerName(c, me)}</IonLabel>
                      </IonSegmentButton>
                    ))}
                </IonSegment>
              )}
              <SectionTitle>
                {shown.length > FIRST && !all
                  ? 'Lo primero'
                  : filter === 'all'
                    ? 'Os toca a vosotros'
                    : filter === me
                      ? 'Te toca a ti'
                      : `Le toca a ${partnerName(
                          couple.find((c) => c.id === filter)!,
                          me,
                        )}`}
              </SectionTitle>
              {shown.length === 0 ? (
                <Muted>
                  {filter === me
                    ? 'No tienes ninguna a tu nombre.'
                    : 'No tiene ninguna a su nombre.'}{' '}
                  {free > 0 &&
                    'En «Todas» podéis repartiros las que quedan libres.'}
                </Muted>
              ) : (
                <IonList inset style={{ margin: 0 }}>
                  {visible.map(row)}
                </IonList>
              )}
              {rest.length > 0 && (
                <IonButton fill="clear" onClick={() => setAll(true)}>
                  {moreLabel(rest)}
                </IonButton>
              )}
            </>
          )}
          {team.length > 0 && (
            <>
              <SectionTitle>Lo lleva el equipo</SectionTitle>
              <IonList inset style={{ margin: 0 }}>
                {team.map(row)}
              </IonList>
            </>
          )}
          {done.length > 0 && (
            <>
              <SectionTitle>Ya hechas</SectionTitle>
              <IonList inset style={{ margin: 0 }}>
                {done.map(row)}
              </IonList>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
