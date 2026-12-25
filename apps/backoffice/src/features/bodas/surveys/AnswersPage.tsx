import { useState } from 'react';
import { Link, Navigate, useOutletContext } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { EmptyState, Panel } from '../components/kit';
import { formatDay } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import { canManageLegal } from '../legal/model';
import {
  count,
  PAGE,
  rate,
  stars,
  useHandleAlert,
  useSurveyResponses,
  type SurveyAlert,
  type SurveyRow,
} from './api';
import { SurveysHeader } from './SurveysHeader';

const th =
  'text-muted-foreground px-3 py-3 text-left text-sm font-semibold first:pl-6';
const td =
  'dark:border-border border-t border-[#F1EEEA] px-3 py-4 align-middle first:pl-6';

/** Una nota así de la organización merece una llamada. */
const LOW = 2;

/** Encuestas: lo que han contestado las parejas y los invitados de cada boda. */
export function SurveyAnswersPage() {
  const { ctx, view } = useOutletContext<BodasOutletContext>();
  const [page, setPage] = useState(1);
  const { data, isLoading } = useSurveyResponses(page);

  if (view !== 'PLANNER') return <Navigate to="/" replace />;
  const pages = Math.ceil((data?.total ?? 0) / PAGE);

  return (
    <>
      <SurveysHeader canManage={canManageLegal(ctx)} />
      {isLoading ? (
        <Skeleton className="h-96 w-full rounded-[18px]" />
      ) : !data ? (
        <Panel>
          <EmptyState title="No se han podido cargar las respuestas">
            Prueba a recargar la página.
          </EmptyState>
        </Panel>
      ) : (
        <>
          {data.alerts.map((a) => (
            <Alert key={a.weddingId} alert={a} />
          ))}
          <Panel
            padded={false}
            className="gap-1 overflow-hidden"
            title="Notas por boda, sobre 5"
          >
            {data.items.length === 0 ? (
              <EmptyState title="Todavía no hay bodas celebradas">
                Unos días después de cada boda preguntamos a los invitados y a
                la pareja, y sus notas salen aquí.
              </EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-[15px]">
                  <thead>
                    <tr>
                      <th scope="col" className={cn(th, 'w-[24%]')}>
                        Boda
                      </th>
                      <th scope="col" className={th}>
                        Finca
                      </th>
                      <th scope="col" className={th}>
                        Comida
                      </th>
                      <th scope="col" className={th}>
                        Organización
                      </th>
                      <th scope="col" className={th}>
                        App y web
                      </th>
                      <th scope="col" className={th}>
                        Invitados
                      </th>
                      <th scope="col" className={cn(th, 'w-[22%]')}>
                        Reseña pública
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((r) => (
                      <Row key={r.weddingId} row={r} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
          {pages > 1 && (
            <nav
              aria-label="Páginas"
              className="flex items-center justify-center gap-3 text-sm"
            >
              <Button
                variant="outline"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Anterior
              </Button>
              Página {page} de {pages}
              <Button
                variant="outline"
                disabled={page >= pages}
                onClick={() => setPage(page + 1)}
              >
                Siguiente
              </Button>
            </nav>
          )}
          <p className="text-body max-w-[80ch] text-[15px] leading-relaxed">
            Ni la finca ni Unaly pueden quitar una reseña por ser mala.
            Administración solo la retira si lo pide la pareja, tiene insultos,
            cuenta datos de otras personas o no es de una boda real, y queda
            anotado el motivo.
          </p>
        </>
      )}
    </>
  );
}

function Alert({ alert: a }: { alert: SurveyAlert }) {
  const handle = useHandleAlert();
  return (
    <section className="bg-warning-soft flex flex-wrap items-center justify-between gap-3.5 rounded-[18px] border px-6 py-4">
      <div className="min-w-0 flex-[1_1_420px]">
        <h2 className="text-[17px] font-extrabold">
          {a.couple} pusieron un {a.rating} a la organización
        </h2>
        <p className="text-body mt-1 text-[15px] leading-relaxed break-words">
          {a.comment && `«${a.comment}» `}
          Quizá merezca una llamada.
        </p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <Button asChild>
          <Link to={`/bodas/${a.weddingId}/mensajes`}>Escribirles</Link>
        </Button>
        {a.canHandle && (
          <Button
            variant="outline"
            disabled={handle.isPending}
            onClick={() => handle.mutate(a.weddingId)}
          >
            Ya está hablado
          </Button>
        )}
      </div>
    </section>
  );
}

const Sub = ({ children }: { children: string }) => (
  <span className="text-muted-foreground block text-sm font-medium">
    {children}
  </span>
);

const note = (n: number | null | undefined) => (n ? rate(n) : '–');

function Row({ row: r }: { row: SurveyRow }) {
  const organization = r.ratings?.organization;
  return (
    <tr>
      <th scope="row" className={cn(td, 'text-left font-extrabold')}>
        <Link
          to={`/encuestas/bodas/${r.weddingId}`}
          className="text-primary hover:underline"
        >
          {r.couple}
        </Link>
        <Sub>
          {[formatDay(r.date), r.venueName].filter(Boolean).join(' · ')}
        </Sub>
      </th>
      <td className={td}>{note(r.ratings?.venue)}</td>
      <td className={td}>{note(r.ratings?.food)}</td>
      <td className={td}>
        <span
          className={cn(
            organization &&
              organization <= LOW &&
              'bg-warning-soft text-warning inline-block rounded-lg px-2.5 py-0.5 font-extrabold',
          )}
        >
          {note(organization)}
        </span>
      </td>
      <td className={td}>{note(r.ratings?.app)}</td>
      <td className={td}>
        {r.guestAverage !== null ? (
          <>
            {rate(r.guestAverage)}
            <Sub>{count(r.guestResponses, 'respuesta', 'respuestas')}</Sub>
          </>
        ) : r.guestResponses ? (
          <>
            Oculta
            <Sub>Menos de 5 respuestas</Sub>
          </>
        ) : (
          '–'
        )}
      </td>
      <td className={td}>
        <ReviewCell row={r} />
      </td>
    </tr>
  );
}

function ReviewCell({
  row: { review, ratings, state, closesOn },
}: {
  row: SurveyRow;
}) {
  if (review?.isWithdrawn)
    return (
      <>
        Retirada
        <Sub>{`Tenía ${stars(review.rating)}`}</Sub>
      </>
    );
  if (review)
    return (
      <>
        {stars(review.rating)}
        <Sub>
          {[
            review.reply
              ? 'La finca ha respondido'
              : 'Sin respuesta de la finca',
            !review.signsWithNames && 'firmada sin nombres',
          ]
            .filter(Boolean)
            .join(', ')}
        </Sub>
      </>
    );
  const closed = state === 'CLOSED';
  return (
    <>
      {ratings
        ? 'Sin reseña'
        : closed
          ? 'No contestaron'
          : 'Aún no han contestado'}
      {state !== 'NOT_YET' && (
        <Sub>{`${closed ? 'Se cerró' : 'Se cierra'} el ${formatDay(closesOn)}`}</Sub>
      )}
    </>
  );
}
