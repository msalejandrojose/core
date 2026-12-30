import { EyeOff, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useWeddingPlanners, type WeddingDetail } from '../api';
import { selectClass } from '../catering/dialogs';
import {
  EmptyState,
  fieldClass,
  Panel,
  Pill,
  Progress,
  Segmented,
} from '../components/kit';
import { daysUntil, formatDay, personName } from '../format';
import { WeddingShell } from '../guests/WeddingShell';
import { Field } from '../pages/NewWeddingPage';
import {
  PARTY_LABEL,
  PARTY_TONE,
  STATUS_LABEL,
  useDefaultPlan,
  useDeletePhase,
  useDeleteTask,
  useSavePhase,
  useSaveTask,
  useTasks,
  type PartyRole,
  type Task,
  type TaskPhase,
  type TaskStatus,
  type Tasks,
} from './api';

type Who = 'all' | PartyRole;

export function TasksPage() {
  return (
    <WeddingShell section="Tareas">{(w) => <TaskBoard w={w} />}</WeddingShell>
  );
}

function TaskBoard({ w }: { w: WeddingDetail }) {
  const { data, isLoading } = useTasks(w.id);
  const plan = useDefaultPlan(w.id);
  const savePhase = useSavePhase(w.id);
  const [who, setWho] = useState<Who>('all');
  const [hideDone, setHideDone] = useState(false);
  const [phaseOpen, setPhaseOpen] = useState(false);
  const [dialog, setDialog] = useState<{
    task: Task | null;
    phaseId: string | null;
  } | null>(null);

  if (isLoading || !data)
    return <Skeleton className="h-96 w-full rounded-[18px]" />;

  if (data.tasks.length === 0 && data.phases.length === 0) {
    return (
      <Panel>
        <EmptyState
          title="Aún no hay plan de tareas"
          action={
            data.canAdd && (
              <div className="flex flex-wrap justify-center gap-2">
                {data.canManage && (
                  <Button
                    onClick={() => plan.mutate()}
                    disabled={plan.isPending}
                  >
                    <Sparkles /> Crear plan por defecto
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={() => setDialog({ task: null, phaseId: null })}
                >
                  <Plus />{' '}
                  {data.canManage ? 'Tarea suelta' : 'Añadir una tarea'}
                </Button>
              </div>
            )
          }
        >
          {data.canManage
            ? 'El plan por defecto trae 5 fases (arranque, proveedores, invitados, menú y últimos detalles) con fechas según el día de la boda. Si falta menos de un año, reparte los plazos en el tiempo que queda.'
            : 'El organizador aún no ha preparado las tareas.'}
        </EmptyState>
        {dialog && (
          <TaskDialog
            w={w}
            data={data}
            task={dialog.task}
            phaseId={dialog.phaseId}
            onClose={() => setDialog(null)}
          />
        )}
      </Panel>
    );
  }

  const filtered = data.tasks.filter(
    (t) =>
      (who === 'all' || t.responsible === who) &&
      !(hideDone && t.status === 'DONE'),
  );
  const groups: { phase: TaskPhase | null; tasks: Task[] }[] = [
    ...data.phases.map((p) => ({
      phase: p,
      tasks: filtered.filter((t) => t.phaseId === p.id),
    })),
    { phase: null, tasks: filtered.filter((t) => !t.phaseId) },
  ].filter((g) => g.phase || g.tasks.length);
  const visible = data.tasks.filter((t) => t.visibleToCouple).length;
  const pct = data.progress.total
    ? Math.round((data.progress.done / data.progress.total) * 100)
    : 0;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {/* La finca solo ve las suyas: no hay nada que filtrar. */}
        {data.tasks.some((t) => t.responsible !== 'VENUE') && (
          <Segmented
            label="Responsable"
            value={who}
            onChange={setWho}
            options={[
              { value: 'all', label: 'Todas', count: data.tasks.length },
              ...(['COUPLE', 'PLANNER', 'VENUE'] as const).map((r) => ({
                value: r,
                label: PARTY_LABEL[r],
                count: data.tasks.filter((t) => t.responsible === r).length,
              })),
            ]}
          />
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={hideDone}
            onChange={(e) => setHideDone(e.target.checked)}
          />
          Ocultar hechas
        </label>
        <div className="flex w-full flex-wrap items-center gap-3 sm:ml-auto sm:w-auto">
          <span className="text-muted-foreground text-sm">
            {data.progress.done} de {data.progress.total} hechas
            {data.canManage &&
              visible < data.tasks.length &&
              ` · los novios ven ${visible}`}
          </span>
          <Progress value={pct} />
          {data.canManage && (
            <Button
              variant="outline"
              size="sm"
              disabled={savePhase.isPending}
              onClick={() => setPhaseOpen(true)}
            >
              <Plus /> Fase
            </Button>
          )}
          {data.canAdd && (
            <Button
              size="sm"
              onClick={() => setDialog({ task: null, phaseId: null })}
            >
              <Plus /> Tarea
            </Button>
          )}
        </div>
      </div>

      {phaseOpen && (
        <PhaseDialog
          pending={savePhase.isPending}
          onSave={(body) =>
            savePhase.mutate({ body }, { onSuccess: () => setPhaseOpen(false) })
          }
          onClose={() => setPhaseOpen(false)}
        />
      )}

      {/* A quien no organiza, las fases vacías no le dicen nada. */}
      {groups
        .filter((g) => data.canManage || g.tasks.length > 0)
        .map((g) => (
          <PhasePanel
            key={g.phase?.id ?? 'none'}
            w={w}
            phase={g.phase}
            tasks={g.tasks}
            canManage={data.canManage}
            onAdd={() =>
              setDialog({ task: null, phaseId: g.phase?.id ?? null })
            }
            onEdit={(t) => setDialog({ task: t, phaseId: t.phaseId })}
          />
        ))}

      {dialog && (
        <TaskDialog
          w={w}
          data={data}
          task={dialog.task}
          phaseId={dialog.phaseId}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

function PhasePanel({
  w,
  phase,
  tasks,
  canManage,
  onAdd,
  onEdit,
}: {
  w: WeddingDetail;
  phase: TaskPhase | null;
  tasks: Task[];
  canManage: boolean;
  onAdd: () => void;
  onEdit: (t: Task) => void;
}) {
  const removePhase = useDeletePhase(w.id);
  const done = tasks.filter((t) => t.status === 'DONE').length;
  return (
    <Panel
      padded={false}
      title={
        <span className="flex items-baseline gap-2">
          {phase?.name ?? 'Sin fase'}
          {phase?.monthsBefore != null && (
            <span className="text-muted-foreground text-sm font-semibold">
              {phase.monthsBefore
                ? `${phase.monthsBefore} meses antes`
                : 'El último mes'}
            </span>
          )}
          <span className="text-muted-foreground text-sm font-semibold">
            · {done}/{tasks.length}
          </span>
        </span>
      }
      action={
        canManage && (
          <span className="flex">
            <Button variant="ghost" size="sm" onClick={onAdd}>
              <Plus /> Tarea
            </Button>
            {phase && (
              <ConfirmDialog
                trigger={
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Borrar la fase ${phase.name}`}
                  >
                    <Trash2 />
                  </Button>
                }
                title={`¿Borrar la fase ${phase.name}?`}
                description="Sus tareas no se borran: pasan a Sin fase."
                destructiveLabel="Borrar"
                isPending={removePhase.isPending}
                onConfirm={() => removePhase.mutate(phase.id)}
              />
            )}
          </span>
        )
      }
    >
      {tasks.length === 0 ? (
        <p className="text-muted-foreground px-6 pb-6 text-sm">Sin tareas.</p>
      ) : (
        <ul className="pb-2">
          {tasks.map((t) => (
            <TaskRow key={t.id} w={w} t={t} onEdit={() => onEdit(t)} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function TaskRow({
  w,
  t,
  onEdit,
}: {
  w: WeddingDetail;
  t: Task;
  onEdit: () => void;
}) {
  const save = useSaveTask(w.id);
  const remove = useDeleteTask(w.id);
  const done = t.status === 'DONE';
  const left = daysUntil(t.dueDate);
  const late = !done && left !== null && left < 0;
  return (
    <li className="dark:border-border flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#F1EEEA] px-6 py-2.5">
      <input
        type="checkbox"
        className="size-4 accent-[var(--primary)]"
        checked={done}
        disabled={!t.canUpdateStatus || save.isPending}
        aria-label={
          done
            ? `Marcar ${t.title} como pendiente`
            : `Marcar ${t.title} como hecha`
        }
        onChange={() =>
          save.mutate({ id: t.id, body: { status: done ? 'TODO' : 'DONE' } })
        }
      />
      <div className="flex flex-1 basis-[calc(100%-2rem)] flex-col sm:basis-0">
        <span
          className={cn(
            'text-sm font-semibold',
            done && 'text-muted-foreground line-through',
          )}
        >
          {t.title}
        </span>
        {(t.assignee || t.description) && (
          <span className="text-muted-foreground text-xs">
            {[t.assignee ? personName(t.assignee) : null, t.description]
              .filter(Boolean)
              .join(' · ')}
          </span>
        )}
      </div>
      {!t.visibleToCouple && (
        <EyeOff
          className="text-muted-foreground size-4"
          aria-label="No la ven los novios"
        />
      )}
      {t.status === 'IN_PROGRESS' && <Pill tone="blue">En curso</Pill>}
      {t.status === 'BLOCKED' && <Pill tone="amber">Bloqueada</Pill>}
      <Pill tone={PARTY_TONE[t.responsible]}>{PARTY_LABEL[t.responsible]}</Pill>
      <span
        className={cn(
          'w-24 text-right text-xs font-semibold',
          late ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        {t.dueDate ? formatDay(t.dueDate) : 'Sin fecha'}
      </span>
      {t.canEdit && (
        <span className="flex">
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Editar ${t.title}`}
            onClick={onEdit}
          >
            <Pencil />
          </Button>
          <ConfirmDialog
            trigger={
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Borrar ${t.title}`}
              >
                <Trash2 />
              </Button>
            }
            title="¿Borrar la tarea?"
            description={t.title}
            destructiveLabel="Borrar"
            isPending={remove.isPending}
            onConfirm={() => remove.mutate(t.id)}
          />
        </span>
      )}
    </li>
  );
}

function TaskDialog({
  w,
  data,
  task,
  phaseId,
  onClose,
}: {
  w: WeddingDetail;
  data: Tasks;
  task: Task | null;
  phaseId: string | null;
  onClose: () => void;
}) {
  const save = useSaveTask(w.id);
  const { data: planners = [] } = useWeddingPlanners(data.canManage);
  // El gerente de la finca solo pone tareas a su finca.
  const parties = data.canManage
    ? (['COUPLE', 'PLANNER', 'VENUE'] as const)
    : (['VENUE'] as const);
  const [f, setF] = useState({
    title: task?.title ?? '',
    description: task?.description ?? '',
    phaseId: task?.phaseId ?? phaseId ?? '',
    responsible: (task?.responsible ??
      (data.canManage ? 'PLANNER' : 'VENUE')) as PartyRole,
    assigneeId: task?.assignee?.id ?? '',
    status: (task?.status ?? 'TODO') as TaskStatus,
    dueDate: task?.dueDate ?? '',
    visibleToCouple: task?.visibleToCouple ?? data.canManage,
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate(
      {
        id: task?.id,
        body: {
          title: f.title.trim(),
          description: f.description.trim() || null,
          phaseId: f.phaseId || null,
          responsible: f.responsible,
          assigneeId:
            f.responsible !== 'VENUE' && f.assigneeId ? f.assigneeId : null,
          status: f.status,
          dueDate: f.dueDate || null,
          visibleToCouple: f.visibleToCouple,
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{task ? 'Editar tarea' : 'Nueva tarea'}</DialogTitle>
            <DialogDescription>
              {data.canManage
                ? 'Los novios y la finca solo pueden marcar como hechas las tareas de las que son responsables.'
                : 'La ven vuestro equipo y la organización. A los novios les sale solo si lo marcas.'}
            </DialogDescription>
          </DialogHeader>
          <Field label="Tarea">
            <Input
              required
              autoFocus
              className={fieldClass}
              value={f.title}
              onChange={(e) => setF({ ...f, title: e.target.value })}
              placeholder="Elegir fotógrafo y vídeo"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Responsable">
              <select
                className={selectClass}
                value={f.responsible}
                onChange={(e) =>
                  setF({
                    ...f,
                    responsible: e.target.value as PartyRole,
                    // Quien la tenía no es de la otra parte.
                    assigneeId: '',
                  })
                }
              >
                {parties.map((r) => (
                  <option key={r} value={r}>
                    {PARTY_LABEL[r]}
                  </option>
                ))}
              </select>
            </Field>
            {f.responsible !== 'VENUE' ? (
              <Field
                label={
                  f.responsible === 'COUPLE'
                    ? 'Quién de los dos'
                    : 'Quién del equipo'
                }
              >
                <select
                  className={selectClass}
                  value={f.assigneeId}
                  onChange={(e) => setF({ ...f, assigneeId: e.target.value })}
                >
                  <option value="">
                    {f.responsible === 'COUPLE'
                      ? 'Que se la repartan ellos'
                      : 'Sin asignar'}
                  </option>
                  {(f.responsible === 'COUPLE' ? w.couple : planners).map(
                    (p) => (
                      <option key={p.id} value={p.id}>
                        {personName(p)}
                      </option>
                    ),
                  )}
                </select>
              </Field>
            ) : (
              <div />
            )}
            <Field label="Fase">
              <select
                className={selectClass}
                value={f.phaseId}
                onChange={(e) => setF({ ...f, phaseId: e.target.value })}
              >
                <option value="">Sin fase</option>
                {data.phases.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Fecha límite">
              <Input
                type="date"
                className={fieldClass}
                value={f.dueDate}
                onChange={(e) => setF({ ...f, dueDate: e.target.value })}
              />
            </Field>
            <Field label="Estado">
              <select
                className={selectClass}
                value={f.status}
                onChange={(e) =>
                  setF({ ...f, status: e.target.value as TaskStatus })
                }
              >
                {Object.entries(STATUS_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-end gap-2 pb-3 text-sm">
              <input
                type="checkbox"
                checked={f.visibleToCouple}
                onChange={(e) =>
                  setF({ ...f, visibleToCouple: e.target.checked })
                }
              />
              Visible para los novios
            </label>
          </div>
          <Field label="Notas (opcional)">
            <Textarea
              rows={2}
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={save.isPending || !f.title.trim()}>
              {save.isPending ? 'Guardando…' : 'Guardar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PhaseDialog({
  pending,
  onSave,
  onClose,
}: {
  pending: boolean;
  onSave: (body: { name: string; monthsBefore: number | null }) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [months, setMonths] = useState('');
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            onSave({
              name: name.trim(),
              monthsBefore: months ? Number(months) : null,
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>Nueva fase</DialogTitle>
            <DialogDescription>
              Agrupa tareas por etapa de la preparación.
            </DialogDescription>
          </DialogHeader>
          <Field label="Nombre">
            <Input
              required
              autoFocus
              className={fieldClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Decoración"
            />
          </Field>
          <Field label="Meses antes de la boda (opcional)">
            <Input
              type="number"
              min={0}
              max={36}
              className={fieldClass}
              value={months}
              onChange={(e) => setMonths(e.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending || !name.trim()}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
