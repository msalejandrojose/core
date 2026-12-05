import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useWedding, type WeddingDetail } from '../api';
import { EmptyState, PageTitle, Panel } from '../components/kit';
import { WeddingTabs } from '../components/WeddingTabs';
import { formatDayLong } from '../format';

/** Cabecera común de las pestañas de una boda (título, ruta y pestañas). */
export function WeddingShell({
  section,
  actions,
  children,
}: {
  section: string;
  actions?: ReactNode;
  children: (w: WeddingDetail) => ReactNode;
}) {
  const { id } = useParams<{ id: string }>();
  const { data: w, isLoading, isError } = useWedding(id);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full rounded-[18px]" />
      </div>
    );
  }
  if (isError || !w) {
    return (
      <Panel>
        <EmptyState
          title="No encontramos esta boda"
          action={
            <Button asChild variant="outline">
              <Link to="/bodas">Volver a bodas</Link>
            </Button>
          }
        />
      </Panel>
    );
  }
  return (
    <>
      <PageTitle
        title={w.title}
        subtitle={[formatDayLong(w.date), w.venue?.name]
          .filter(Boolean)
          .join(' · ')}
        crumbs={[
          { label: 'Bodas', to: '/bodas' },
          { label: w.title, to: `/bodas/${w.id}` },
          { label: section },
        ]}
        actions={actions}
      />
      <WeddingTabs id={w.id} />
      {children(w)}
    </>
  );
}
