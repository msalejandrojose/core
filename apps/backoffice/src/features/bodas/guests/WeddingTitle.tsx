import type { ReactNode } from 'react';
import type { WeddingDetail } from '../api';
import { PageTitle } from '../components/kit';
import { formatDayLong } from '../format';

/**
 * Título de una sección de la boda. De qué boda es lo dice la cabecera, que no
 * sale en papel: al imprimir va debajo del título.
 */
export function WeddingTitle({
  w,
  title,
  actions,
}: {
  w: WeddingDetail;
  title: string;
  actions?: ReactNode;
}) {
  return (
    <>
      <PageTitle title={title} actions={actions} />
      <p className="hidden text-[15px] print:block">
        {[w.title, formatDayLong(w.date), w.venue?.name]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </>
  );
}
