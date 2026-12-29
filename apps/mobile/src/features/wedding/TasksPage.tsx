import { useState } from 'react';
import {
  IonCheckbox,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
} from '@ionic/react';
import { alarmOutline } from 'ionicons/icons';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage, daysUntil, dueLabel } from './format';
import { Muted, Pill, Progress, Screen, SectionTitle } from './ui';
import { useWeddingId } from './use-my-wedding';
import { useTasks, type Task } from './data';

const WHO: Record<Task['responsible'], string> = {
  COUPLE: 'Vosotros',
  PLANNER: 'Organización',
  VENUE: 'Finca',
};

/** Tareas visibles para los novios: lo que os toca, lo que lleva el equipo y lo hecho. */
export default function TasksPage() {
  const weddingId = useWeddingId();
  const { data, setData, error, reload, loading } = useTasks(weddingId);
  const [open, setOpen] = useState<string | null>(null);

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
  const sortByDue = (a: Task, b: Task) =>
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');
  const mine = tasks
    .filter((t) => t.responsible === 'COUPLE' && t.status !== 'DONE')
    .sort(sortByDue);
  const team = tasks
    .filter((t) => t.responsible !== 'COUPLE' && t.status !== 'DONE')
    .sort(sortByDue);
  const done = tasks.filter((t) => t.status === 'DONE');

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
              {mine.length
                ? `${mine.length} os tocan a vosotros`
                : 'Nada pendiente por vuestra parte'}
            </Muted>
          </div>
          {mine.length > 0 && (
            <>
              <SectionTitle>Os toca a vosotros</SectionTitle>
              <IonList inset style={{ margin: 0 }}>
                {mine.map(row)}
              </IonList>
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
