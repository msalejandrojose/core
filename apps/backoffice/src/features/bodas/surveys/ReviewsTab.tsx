import { Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { EmptyState, Panel } from '../components/kit';
import {
  count,
  monthText,
  rate,
  stars,
  useReplyReview,
  useVenueReviews,
  type PublicReview,
  type VenueReviews,
} from './api';
import { StarsShown } from './StarsShown';

const FILTERS = [
  { key: 'all', label: 'Todas', test: () => true },
  {
    key: 'todo',
    label: 'Sin responder',
    test: (r: PublicReview) => !r.reply,
  },
  {
    key: 'low',
    label: '3 estrellas o menos',
    test: (r: PublicReview) => r.rating <= 3,
  },
] as const;

/** Las reseñas de la finca: se leen, se responden y se enseñan fuera. */
export function ReviewsTab({ venueId }: { venueId: string }) {
  const { data, isError } = useVenueReviews(venueId);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('all');
  const [editing, setEditing] = useState<string | null>(null);

  if (isError)
    return (
      <Panel>
        <EmptyState title="No se han podido abrir las reseñas">
          Prueba a recargar la página.
        </EmptyState>
      </Panel>
    );
  if (!data) return <Skeleton className="h-96 w-full rounded-[18px]" />;

  const test = FILTERS.find((f) => f.key === filter)!.test;
  const shown = data.reviews.filter((r) => test(r) || r.id === editing);

  async function copy() {
    try {
      await navigator.clipboard.writeText(data!.url);
      toast.success('Enlace copiado');
    } catch {
      toast.error('No se pudo copiar el enlace');
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filtrar reseñas"
          className="flex flex-wrap gap-2"
        >
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                'min-h-11 rounded-full border px-4 text-sm',
                filter === f.key
                  ? 'border-primary bg-primary-soft text-primary font-bold'
                  : 'bg-card text-body font-medium',
              )}
            >
              {f.label} ({data.reviews.filter(f.test).length})
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void copy()}>
            <Copy /> Copiar enlace para tu web
          </Button>
          <Button asChild>
            <a href={data.url} target="_blank" rel="noreferrer">
              Ver la página pública
            </a>
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <section
          aria-label="Reseñas de las parejas"
          className="flex min-w-0 flex-[3_1_min(560px,100%)] flex-col gap-3.5"
        >
          {shown.length === 0 && (
            <Panel>
              <EmptyState
                title={
                  data.reviews.length
                    ? 'Ninguna con este filtro'
                    : 'Todavía no hay reseñas'
                }
              >
                {!data.reviews.length &&
                  'Una semana después de cada boda, Unaly pregunta a la pareja y le ofrece escribir una.'}
              </EmptyState>
            </Panel>
          )}
          {shown.map((r) => (
            <ReviewCard
              key={r.id}
              venueId={venueId}
              review={r}
              canReply={data.canReply}
              editing={editing === r.id}
              onEdit={(on) => setEditing(on ? r.id : null)}
            />
          ))}
        </section>
        <Summary data={data} />
      </div>
    </>
  );
}

function ReviewCard({
  venueId,
  review: r,
  canReply,
  editing,
  onEdit,
}: {
  venueId: string;
  review: PublicReview;
  canReply: boolean;
  editing: boolean;
  onEdit: (on: boolean) => void;
}) {
  return (
    <article className="bg-card rounded-[18px] border px-6 py-5">
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="text-[17px] font-extrabold break-words">
            {r.signature}
          </h2>
          {r.signsWithNames && (
            <p className="text-muted-foreground text-sm">
              Boda en {monthText(r.month)}
            </p>
          )}
        </div>
        <StarsShown value={r.rating} size={18} />
      </div>
      <p className="mt-3 max-w-[68ch] text-base leading-relaxed break-words whitespace-pre-line">
        {r.text}
      </p>
      {editing ? (
        <ReplyForm venueId={venueId} review={r} onClose={() => onEdit(false)} />
      ) : r.reply ? (
        <div className="bg-role-venue/10 mt-3.5 rounded-xl px-4 py-3.5">
          <h3 className="text-sm font-extrabold">
            {canReply ? 'Vuestra respuesta' : 'Respuesta de la finca'}
          </h3>
          <p className="mt-1 text-[15px] leading-relaxed break-words whitespace-pre-line">
            {r.reply}
          </p>
          {canReply && (
            <button
              type="button"
              onClick={() => onEdit(true)}
              className="text-primary mt-1 min-h-11 text-[15px] font-bold hover:underline"
            >
              Cambiar respuesta
            </button>
          )}
        </div>
      ) : (
        canReply && (
          <Button
            variant="outline"
            className="mt-3.5"
            onClick={() => onEdit(true)}
          >
            Responder
          </Button>
        )
      )}
    </article>
  );
}

function ReplyForm({
  venueId,
  review,
  onClose,
}: {
  venueId: string;
  review: PublicReview;
  onClose: () => void;
}) {
  const [text, setText] = useState(review.reply ?? '');
  const reply = useReplyReview(venueId);
  const send = (value: string) =>
    reply.mutate(
      { reviewId: review.id, text: value.trim() },
      { onSuccess: onClose },
    );
  return (
    <form
      className="mt-3.5 flex flex-col gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        send(text);
      }}
    >
      <label className="flex flex-col gap-2 text-[15px] font-bold">
        Respuesta pública
        <Textarea
          autoFocus
          rows={3}
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="text-base font-medium"
        />
      </label>
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" disabled={!text.trim() || reply.isPending}>
          Publicar respuesta
        </Button>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        {review.reply && (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive ml-auto"
            disabled={reply.isPending}
            onClick={() => send('')}
          >
            Quitar respuesta
          </Button>
        )}
      </div>
    </form>
  );
}

function Summary({ data }: { data: VenueReviews }) {
  const [at, setAt] = useState(0);
  const total = data.reviews.length;
  const guests = data.guests[at];
  return (
    <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
      {data.average !== null && (
        <Panel title="Las parejas">
          <div className="flex items-center gap-3">
            <span className="text-[44px] leading-none font-extrabold tracking-[-0.03em]">
              {rate(data.average)}
            </span>
            <span className="text-body text-sm">
              de 5
              <br />
              {count(total, 'reseña', 'reseñas')}
            </span>
          </div>
          <dl className="flex flex-col gap-1.5 text-sm">
            {[5, 4, 3, 2, 1].map((n) => {
              const many = data.reviews.filter((r) => r.rating === n).length;
              return (
                <div
                  key={n}
                  className="grid grid-cols-[82px_minmax(0,1fr)_24px] items-center gap-2.5"
                >
                  <dt>{stars(n)}</dt>
                  <dd className="contents">
                    <span
                      aria-hidden="true"
                      className="bg-secondary h-2 overflow-hidden rounded-full"
                    >
                      <span
                        className="block h-full rounded-full bg-[#D9A441]"
                        style={{ width: `${(many / total) * 100}%` }}
                      />
                    </span>
                    <span className="text-right font-bold">{many}</span>
                  </dd>
                </div>
              );
            })}
          </dl>
        </Panel>
      )}
      <Panel title="Los invitados">
        {guests ? (
          <>
            {data.guests.length > 1 && (
              <select
                aria-label="De qué boda"
                value={at}
                onChange={(e) => setAt(Number(e.target.value))}
                className="border-input bg-card h-11 w-full rounded-[10px] border px-3 text-[15px]"
              >
                {data.guests.map((g, i) => (
                  <option key={g.weddingId} value={i}>
                    {g.couple}, {monthText(g.date.slice(0, 7))}
                  </option>
                ))}
              </select>
            )}
            <p className="text-muted-foreground -my-1 text-sm">
              {count(guests.responses, 'respuesta', 'respuestas')} en la boda de{' '}
              {guests.couple}
            </p>
            <dl className="text-[15px]">
              {guests.ratings.map((g) => (
                <div
                  key={g.label}
                  className="flex justify-between gap-3 border-t py-2.5"
                >
                  <dt>{g.label}</dt>
                  <dd className="font-extrabold">{rate(g.average)}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <p className="text-body text-[15px]">
            Aún no hay ninguna boda con 5 respuestas.
          </p>
        )}
        <p className="text-muted-foreground text-sm leading-relaxed">
          Solo lo veis vosotros y la organización. Sin nombres, y a partir de 5
          respuestas.
        </p>
      </Panel>
      {data.improvements.length > 0 && (
        <Panel title="Qué mejorarían las parejas">
          <ul className="flex flex-col gap-4">
            {data.improvements.map((i) => (
              <li key={i.weddingId}>
                <p className="text-[15px] leading-relaxed break-words whitespace-pre-line">
                  «{i.text}»
                </p>
                <p className="text-muted-foreground mt-1 text-sm">
                  {i.couple} · no se publica
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </aside>
  );
}
