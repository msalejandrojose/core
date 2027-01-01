import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchVenueReviews,
  SurveyError,
  type VenueReviews as Data,
} from '../../lib/surveys';
import { Message } from './AlbumParts';
import { rateText, StarsShown } from './Stars';

// Las reseñas públicas de una finca: /resenas/<finca>.

const slug = decodeURIComponent(
  window.location.pathname.split('/').filter(Boolean)[1] ?? '',
);

const month = new Intl.DateTimeFormat('es-ES', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

type Order = 'new' | 'low' | 'high';

type State =
  | { phase: 'loading' }
  | { phase: 'missing' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; data: Data };

export default function VenueReviews() {
  const [state, setState] = useState<State>({ phase: 'loading' });
  const load = useCallback(async () => {
    try {
      if (!slug) throw new SurveyError(404, '');
      const data = await fetchVenueReviews(slug);
      document.title = `Reseñas de ${data.venueName} | Unaly`;
      setState({ phase: 'ready', data });
    } catch (e) {
      setState(
        e instanceof SurveyError && e.status === 404
          ? { phase: 'missing' }
          : { phase: 'error', message: (e as Error).message },
      );
    }
  }, []);
  useEffect(() => void load(), [load]);

  if (state.phase === 'loading')
    return (
      <p role="status" className="p-7 text-center text-[#3D3734]">
        Abriendo las reseñas…
      </p>
    );
  if (state.phase === 'missing')
    return (
      <Message title="No encontramos esta finca">
        Comprueba la dirección o pide el enlace a la finca.
      </Message>
    );
  if (state.phase === 'error')
    return (
      <Message
        title="No se han podido abrir las reseñas"
        onRetry={() => {
          setState({ phase: 'loading' });
          void load();
        }}
      >
        {state.message}
      </Message>
    );
  return <Page data={state.data} />;
}

function Page({ data }: { data: Data }) {
  const [order, setOrder] = useState<Order>('new');
  // La API las da por fecha, y al ordenar por nota ese orden se mantiene.
  const reviews = useMemo(
    () =>
      order === 'new'
        ? data.reviews
        : [...data.reviews].sort((a, b) =>
            order === 'low' ? a.rating - b.rating : b.rating - a.rating,
          ),
    [data.reviews, order],
  );
  const n = data.reviews.length;
  const subtitle = 'lo que cuentan las parejas que se casaron aquí';

  return (
    <div className="min-h-svh bg-white text-[#1F1B1A]">
      <header className="bg-[#2F5A8C] text-white">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-end justify-between gap-6 px-6 pt-10 pb-9">
          <div className="min-w-0">
            <h1 className="m-0 text-[clamp(1.9rem,6vw,2.75rem)] leading-[1.05] font-black tracking-[-0.03em] break-words text-white">
              {data.venueName}
            </h1>
            <p className="mt-2.5 mb-0 text-lg">
              {data.venueCity
                ? `${data.venueCity} · ${subtitle}`
                : subtitle.charAt(0).toUpperCase() + subtitle.slice(1)}
            </p>
          </div>
          <a
            href={`/?${new URLSearchParams({ visita: data.venueName })}#empezar`}
            className="inline-flex min-h-12 items-center rounded-xl bg-white px-[18px] text-base font-extrabold text-[#234569] no-underline"
          >
            Pedir una visita
          </a>
        </div>
      </header>
      <main className="mx-auto flex max-w-[1080px] flex-wrap items-start gap-12 px-6 pt-10 pb-16">
        <section aria-label="Nota media" className="min-w-0 flex-[1_1_240px]">
          {data.average !== null && (
            <div className="mb-8 flex items-center gap-3.5">
              <span className="text-[64px] leading-none font-black tracking-[-0.04em]">
                {rateText(data.average)}
              </span>
              <span>
                <StarsShown value={data.average} size={22} />
                <span className="mt-0.5 block text-[15px] text-[#3D3734]">
                  {n} {n === 1 ? 'reseña' : 'reseñas'}
                </span>
              </span>
            </div>
          )}
          <h2 className="mt-0 mb-1.5 text-[17px] font-extrabold">
            De dónde salen
          </h2>
          <p className="m-0 text-[15px] leading-[1.55] text-[#3D3734]">
            Solo puede escribir la pareja de una boda celebrada aquí y
            organizada con Unaly, en los 30 días siguientes. Se publican las
            buenas y las malas, salvo las que incumplen las{' '}
            <a
              href="/legal/condiciones"
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              normas
            </a>
            , y nadie recibe nada a cambio.
          </p>
        </section>
        <section aria-label="Reseñas" className="min-w-0 flex-[2_1_min(480px,100%)]">
          {n === 0 && (
            <p className="m-0 text-lg">
              Todavía no hay reseñas. Aquí saldrán las de las parejas que se
              casen en {data.venueName}.
            </p>
          )}
          {n > 1 && (
            <label className="mb-2 flex items-center gap-2.5 text-[15px] font-bold">
              Ordenar
              <select
                value={order}
                onChange={(e) => setOrder(e.target.value as Order)}
                className="min-h-11 rounded-[10px] border border-[#D9D2CA] bg-white px-2.5 text-[15px] font-semibold"
              >
                <option value="new">Más recientes</option>
                <option value="low">Peor nota primero</option>
                <option value="high">Mejor nota primero</option>
              </select>
            </label>
          )}
          {reviews.map((r) => (
            <article key={r.id} className="border-t border-[#E7E2DC] py-6">
              <StarsShown value={r.rating} size={20} />
              <p className="mt-2 mb-0 text-lg leading-[1.55] break-words whitespace-pre-line">
                {r.text}
              </p>
              <p className="mt-2.5 mb-0 text-[15px]">
                <span className="font-extrabold">{r.signature}</span>
                {r.signsWithNames && (
                  <span className="text-[#6B635E]">
                    {' '}
                    · Boda en {month.format(new Date(`${r.month}-01`))}
                  </span>
                )}
              </p>
              {r.reply && (
                <div className="mt-3.5 rounded-xl bg-[#EEF3F9] px-4 py-3.5">
                  <h3 className="m-0 text-[15px] font-extrabold text-[#234569]">
                    Respuesta de la finca
                  </h3>
                  <p className="mt-1 mb-0 text-base leading-normal break-words whitespace-pre-line">
                    {r.reply}
                  </p>
                </div>
              )}
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
