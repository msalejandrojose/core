import { Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  useOutletContext,
} from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EFFORT_LABELS, useAiAgents, type AiAgent } from '@/features/ai/hooks';
import { cn } from '@/lib/utils';
import { EmptyState, PageTitle, Panel } from '../components/kit';
import type { BodasOutletContext } from '../layout/BodasLayout';
import {
  audienceLabel,
  connectorsOf,
  useAgentCatalog,
  useToggleAgent,
  type Catalog,
} from './api';

/** Solo administración: a los demás la API tampoco les daría nada. */
export function AgentsGuard() {
  const context = useOutletContext<BodasOutletContext>();
  if (!context.ctx.canManageAgents || context.view !== 'PLANNER')
    return <Navigate to="/" replace />;
  return <Outlet context={context} />;
}

export function AgentsHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: ReactNode;
}) {
  return (
    <>
      <PageTitle title={title} subtitle={subtitle} actions={actions} />
      <nav
        aria-label="Apartados de agentes"
        className="bg-secondary flex gap-1 self-start rounded-xl p-1"
      >
        {[
          { to: '/agentes', label: 'Agentes' },
          { to: '/agentes/conectores', label: 'Conectores' },
        ].map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end
            className={({ isActive }) =>
              cn(
                'flex min-h-11 items-center rounded-[9px] px-4 text-sm',
                isActive
                  ? 'bg-card font-bold shadow-[0_1px_2px_rgba(31,27,26,.08)]'
                  : 'text-body font-medium',
              )
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
    </>
  );
}

/** Todos los agentes: de qué se encargan, quién los usa y si están activos. */
export function AgentsPage() {
  const agents = useAiAgents();
  const catalog = useAgentCatalog();
  const [who, setWho] = useState<string | null>(null);
  // Los de un perfil que ya no entra (el catering) no los usa nadie.
  const known = new Set(catalog.data?.audiences.map((a) => a.code));
  const rows = (agents.data ?? []).filter((a) =>
    who
      ? a.audience === who
      : !a.audience || !catalog.data || known.has(a.audience),
  );

  return (
    <>
      <AgentsHeader
        title="Agentes"
        subtitle="Cada agente se encarga de una cosa y atiende a un tipo de persona. Esta sección solo la ve administración."
        actions={
          <Button asChild className="h-11 rounded-[10px]">
            <Link to="/agentes/nuevo">
              <Plus /> Nuevo agente
            </Link>
          </Button>
        }
      />
      <div
        role="group"
        aria-label="Filtrar por quién lo usa"
        className="flex flex-wrap gap-2"
      >
        {[
          { code: null, label: 'Todos' },
          ...(catalog.data?.audiences ?? []),
        ].map((a) => (
          <button
            key={a.code ?? 'all'}
            type="button"
            aria-pressed={who === a.code}
            onClick={() => setWho(a.code)}
            className={cn(
              'min-h-11 rounded-full border px-3.5 text-sm',
              who === a.code
                ? 'border-primary bg-primary-soft text-primary font-bold'
                : 'bg-card text-body font-semibold',
            )}
          >
            {a.label}
          </button>
        ))}
      </div>
      {agents.isLoading || catalog.isLoading ? (
        <Skeleton className="h-80 w-full rounded-[18px]" />
      ) : agents.isError || catalog.isError ? (
        <Panel>
          <EmptyState
            title="No se han podido cargar los agentes"
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void agents.refetch();
                  void catalog.refetch();
                }}
              >
                Reintentar
              </Button>
            }
          />
        </Panel>
      ) : (
        <Panel padded={false} className="gap-0 overflow-hidden">
          <div
            aria-hidden="true"
            className={cn(
              COLS,
              'text-muted-foreground hidden py-3 text-[13px] font-semibold lg:grid',
            )}
          >
            <span>Agente</span>
            <span>Lo usan</span>
            <span>Modelo y esfuerzo</span>
            <span>Conectores</span>
            <span>Estado</span>
          </div>
          {rows.length ? (
            <ul className="divide-y lg:border-t">
              {rows.map((a) => (
                <AgentRow key={a.id} a={a} catalog={catalog.data} />
              ))}
            </ul>
          ) : (
            <EmptyState title="Aún no hay agentes para ellos" />
          )}
        </Panel>
      )}
      <p className="text-muted-foreground text-sm">
        Apagar un agente lo quita de la app en el momento. Sus conversaciones se
        conservan.
      </p>
    </>
  );
}

const COLS =
  'grid gap-x-5 gap-y-2 px-6 lg:grid-cols-[minmax(0,2.4fr)_1fr_1.2fr_1.4fr_132px]';

function AgentRow({ a, catalog }: { a: AiAgent; catalog?: Catalog }) {
  const toggle = useToggleAgent();
  const connectors = connectorsOf(catalog, a.tools)
    .map((c) => c.label)
    .join(', ');
  return (
    <li className={cn(COLS, 'py-4 text-[15px]')}>
      <div className="min-w-0">
        <Link
          to={`/agentes/${a.id}`}
          className="text-[15px] font-extrabold hover:underline"
        >
          {a.name}
        </Link>
        {a.description && (
          <p className="text-body mt-0.5 leading-snug">{a.description}</p>
        )}
      </div>
      <div>
        <Label>Lo usan</Label>
        {audienceLabel(catalog, a.audience)}
      </div>
      <div>
        <Label>Modelo y esfuerzo</Label>
        <span className="font-bold lg:block">{a.model.label}</span>
        <span className="lg:hidden">, </span>
        <span className="text-muted-foreground">
          Esfuerzo{' '}
          {(
            EFFORT_LABELS[a.reasoningEffort] ?? a.reasoningEffort
          ).toLowerCase()}
        </span>
      </div>
      <div className="leading-snug">
        <Label>Conectores</Label>
        {connectors || 'Ninguno'}
      </div>
      <div>
        <button
          type="button"
          role="switch"
          aria-checked={a.enabled}
          aria-label={`Activar ${a.name}`}
          disabled={toggle.isPending}
          onClick={() =>
            toggle.mutate({ id: a.id, name: a.name, enabled: !a.enabled })
          }
          className="flex min-h-11 items-center gap-2.5 font-bold lg:-my-2.5"
        >
          <span
            aria-hidden="true"
            className={cn(
              'flex h-[26px] w-11 flex-none items-center rounded-full p-[3px] transition-colors',
              a.enabled ? 'bg-success justify-end' : 'bg-[#857C76]',
            )}
          >
            <span className="size-5 rounded-full bg-white" />
          </span>
          {a.enabled ? 'Activo' : 'Apagado'}
        </button>
      </div>
    </li>
  );
}

/** En el móvil no hay cabecera de columnas. */
const Label = ({ children }: { children: ReactNode }) => (
  <span className="text-muted-foreground mr-1.5 text-[13px] font-semibold lg:sr-only">
    {children}:
  </span>
);
