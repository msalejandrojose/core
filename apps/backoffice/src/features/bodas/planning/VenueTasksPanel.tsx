import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { EmptyState, Panel } from '../components/kit';
import { daysUntil, formatDay } from '../format';
import { useSaveTask, useVenueTasks, type VenueTask } from './api';

const SHOWN = 6;

/** Panel de la finca: lo que le toca hacer, en todas sus bodas. */
export function VenueTasksPanel() {
  const { data, isError, refetch } = useVenueTasks();
  const [all, setAll] = useState(false);
  const tasks = data ?? [];
  return (
    <Panel
      title={
        tasks.length
          ? `Tareas de la finca · ${tasks.length}`
          : 'Tareas de la finca'
      }
      padded={false}
    >
      {isError && !data ? (
        <EmptyState
          title="No se han podido cargar"
          action={
            <Button variant="outline" onClick={() => void refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : !data ? (
        <div className="px-6 pb-6">
          <Skeleton className="h-20 w-full" />
        </div>
      ) : !tasks.length ? (
        <p className="text-muted-foreground m-0 px-6 pb-6 text-sm">
          No tenéis nada pendiente. Aquí saldrá lo que os asigne la organización
          y lo que añadáis en las tareas de cada boda.
        </p>
      ) : (
        <>
          <ul className="m-0 list-none divide-y border-t p-0">
            {(all ? tasks : tasks.slice(0, SHOWN)).map((t) => (
              <Item key={t.id} t={t} />
            ))}
          </ul>
          {tasks.length > SHOWN && (
            <div className="border-t px-6 py-1.5">
              <button
                type="button"
                className="text-primary min-h-11 text-sm font-semibold hover:underline"
                onClick={() => setAll(!all)}
              >
                {all ? 'Ver menos' : `Ver las ${tasks.length}`}
              </button>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

function Item({ t }: { t: VenueTask }) {
  const save = useSaveTask(t.wedding.id);
  const left = daysUntil(t.dueDate);
  const late = left !== null && left < 0;
  return (
    <li className="flex items-center gap-1 pr-6 pl-3">
      <label className="flex size-11 flex-none items-center justify-center">
        <input
          type="checkbox"
          className="size-4 accent-[var(--primary)]"
          checked={save.isPending || save.isSuccess}
          disabled={save.isPending || save.isSuccess}
          aria-label={`Marcar «${t.title}» como hecha`}
          onChange={() => save.mutate({ id: t.id, body: { status: 'DONE' } })}
        />
      </label>
      <Link
        to={`/bodas/${t.wedding.id}/tareas`}
        className="hover:text-primary flex min-w-0 flex-1 flex-wrap items-center gap-x-3 py-3"
      >
        <span className="min-w-0 flex-1 basis-48">
          <span className="block text-sm font-semibold break-words">
            {t.title}
          </span>
          <span className="text-muted-foreground block text-[13px]">
            {t.wedding.title}
            {t.wedding.date && `, ${formatDay(t.wedding.date)}`}
          </span>
        </span>
        <span
          className={cn(
            'text-[13px] font-semibold',
            late ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {t.dueDate
            ? late
              ? `Era para el ${formatDay(t.dueDate)}`
              : `Para el ${formatDay(t.dueDate)}`
            : 'Sin fecha'}
        </span>
      </Link>
    </li>
  );
}
