import { Skeleton } from '@/components/ui/skeleton';
import { useAiAgents } from '@/features/ai/hooks';
import { Panel } from '../components/kit';
import { AgentsHeader } from './AgentsPage';
import { useAgentCatalog } from './api';

const LATER = [
  {
    label: 'Google Calendar',
    description:
      'Pasa las citas al calendario de la finca, del catering o de los novios.',
    note: 'Necesita que cada uno conecte su cuenta.',
  },
  {
    label: 'WhatsApp',
    description: 'Contesta a las parejas nuevas por WhatsApp.',
    note: 'Necesita una cuenta de empresa.',
  },
];

/** Las funciones de la app que se le pueden dar a un agente. */
export function ConnectorsPage() {
  const { data, isLoading } = useAgentCatalog();
  const agents = useAiAgents().data ?? [];
  return (
    <>
      <AgentsHeader
        title="Conectores"
        subtitle="Las funciones de la app que puedes dar a un agente. Un conector nunca enseña más de lo que ya ve la persona que pregunta."
      />
      {isLoading ? (
        <Skeleton className="h-80 w-full rounded-[18px]" />
      ) : (
        <Group title="Ya funcionan">
          {(data?.connectors ?? []).map((c) => {
            const users = agents.filter((a) =>
              c.actions.some((x) => a.tools.includes(x.code)),
            );
            return (
              <Panel key={c.code} className="gap-2.5 p-5">
                <h3 className="text-[18px] font-extrabold">{c.label}</h3>
                <p className="text-body text-[15px] leading-normal">
                  {c.description}
                </p>
                <ul className="text-body flex flex-col gap-1 text-sm">
                  {c.actions.map((a) => (
                    <li key={a.code} className="flex gap-2">
                      <span aria-hidden="true">·</span>
                      <span>
                        {a.label}
                        {a.access.some((x) => x.confirms) && (
                          <span className="text-primary font-semibold">
                            {' '}
                            (pide confirmación)
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-muted-foreground mt-auto pt-1.5 text-sm">
                  {users.length
                    ? `Lo tienen: ${users.map((a) => a.name).join(', ')}`
                    : 'Aún no lo tiene ningún agente.'}
                </p>
              </Panel>
            );
          })}
        </Group>
      )}
      <Group title="Más adelante">
        {LATER.map((c) => (
          <Panel key={c.label} className="gap-2.5 p-5">
            <h3 className="text-[18px] font-extrabold">{c.label}</h3>
            <p className="text-body text-[15px] leading-normal">
              {c.description}
            </p>
            <p className="text-muted-foreground mt-auto pt-1.5 text-sm">
              {c.note}
            </p>
          </Panel>
        ))}
      </Group>
    </>
  );
}

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold tracking-[-0.01em]">{title}</h2>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}
