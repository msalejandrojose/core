import { useState } from 'react';
import { Link, Navigate, useOutletContext, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState, PageTitle, Panel, Pill } from '../components/kit';
import { formatDay } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import { canManageLegal } from '../legal/model';
import { Field } from '../pages/NewWeddingPage';
import {
  count,
  rate,
  useRestoreReview,
  useWeddingSurvey,
  useWithdrawReview,
  WITHDRAWAL,
  type Review,
  type SurveyDetail,
  type WithdrawalReason,
} from './api';
import { StarsShown } from './StarsShown';

/** Todo lo que se ha contestado de una boda, y su reseña. */
export function WeddingSurveyPage() {
  const { weddingId = '' } = useParams();
  const { ctx, view } = useOutletContext<BodasOutletContext>();
  const { data, isError } = useWeddingSurvey(weddingId);

  if (view !== 'PLANNER') return <Navigate to="/" replace />;
  if (isError)
    return (
      <Panel>
        <EmptyState title="No encontramos esta encuesta">
          Puede que la boda no exista o que no tengas acceso.
        </EmptyState>
      </Panel>
    );
  if (!data) return <Skeleton className="h-96 w-full rounded-[18px]" />;

  return (
    <>
      <PageTitle
        title={data.couple}
        subtitle={[formatDay(data.date), data.venueName]
          .filter(Boolean)
          .join(' · ')}
        crumbs={[
          { label: 'Encuestas', to: '/encuestas' },
          { label: data.couple },
        ]}
        actions={
          <Button variant="outline" asChild>
            <Link to={`/bodas/${data.weddingId}`}>Ver la boda</Link>
          </Button>
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="La pareja">
          {data.answers.length ? (
            <dl>
              {data.answers.map((a) => (
                <div key={a.label} className="border-t py-3 first:border-t-0">
                  <dt className="text-muted-foreground text-sm">{a.label}</dt>
                  <dd className="font-semibold break-words whitespace-pre-line">
                    {a.answer}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-body text-[15px]">
              {data.state === 'CLOSED'
                ? 'No contestaron.'
                : 'Aún no han contestado.'}
            </p>
          )}
        </Panel>
        <Guests data={data} />
      </div>
      <ReviewPanel
        review={data.review}
        venueName={data.venueName}
        canManage={canManageLegal(ctx)}
      />
    </>
  );
}

function Guests({ data }: { data: SurveyDetail }) {
  const { guests, guestResponses: n } = data;
  return (
    <Panel title="Los invitados">
      <p className="text-muted-foreground -mt-2 text-sm">
        {n ? count(n, 'respuesta', 'respuestas') : 'Sin respuestas'}. Los
        mensajes para los novios solo los leen ellos.
      </p>
      {guests ? (
        <dl>
          {guests.map((q) => (
            <div key={q.key} className="border-t py-3">
              <div className="flex justify-between gap-3">
                <dt>{q.label}</dt>
                <dd className="font-extrabold">
                  {q.average !== null
                    ? rate(q.average)
                    : q.yes !== null
                      ? `${q.yes} de ${q.answers} dicen que sí`
                      : count(q.answers, 'respuesta', 'respuestas')}
                </dd>
              </div>
              {q.texts.map((t, i) => (
                <dd
                  key={i}
                  className="text-body mt-2 text-[15px] break-words whitespace-pre-line"
                >
                  «{t}»
                </dd>
              ))}
            </div>
          ))}
        </dl>
      ) : (
        n > 0 && (
          <p className="text-body text-[15px]">
            Las notas se ven a partir de 5 respuestas, para que no se sepa de
            quién es cada una.
          </p>
        )
      )}
    </Panel>
  );
}

function ReviewPanel({
  review: r,
  venueName,
  canManage,
}: {
  review: Review | null;
  venueName: string | null;
  canManage: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const restore = useRestoreReview();
  if (!r)
    return (
      <Panel title="Reseña pública">
        <p className="text-body text-[15px]">
          {venueName
            ? `La pareja no ha publicado ninguna reseña de ${venueName}.`
            : 'Esta boda no tiene finca, así que no hay reseña.'}
        </p>
      </Panel>
    );
  return (
    <Panel
      title="Reseña pública"
      action={
        r.isWithdrawn ? (
          <Pill tone="amber">Retirada</Pill>
        ) : (
          <Pill tone="green">Publicada</Pill>
        )
      }
    >
      <div>
        <StarsShown value={r.rating} size={18} />
        <p className="mt-2 max-w-[68ch] leading-relaxed break-words whitespace-pre-line">
          {r.text}
        </p>
        <p className="mt-2 text-sm font-bold">{r.signature}</p>
      </div>
      {r.reply && (
        <div className="bg-role-venue/10 rounded-xl px-4 py-3.5">
          <h3 className="text-sm font-extrabold">Respuesta de la finca</h3>
          <p className="mt-1 text-[15px] leading-relaxed break-words whitespace-pre-line">
            {r.reply}
          </p>
        </div>
      )}
      {r.isWithdrawn && r.withdrawnReason && (
        <p className="text-[15px]">
          <strong>Motivo:</strong> {WITHDRAWAL[r.withdrawnReason]}.
          {r.withdrawnNote && ` ${r.withdrawnNote}`}
        </p>
      )}
      {canManage && (
        <div className="border-t pt-4">
          {r.isWithdrawn ? (
            <Button
              variant="outline"
              disabled={restore.isPending}
              onClick={() => restore.mutate(r.id)}
            >
              Volver a publicarla
            </Button>
          ) : (
            <Button variant="outline" onClick={() => setAsking(true)}>
              Retirar la reseña
            </Button>
          )}
        </div>
      )}
      {asking && (
        <WithdrawDialog reviewId={r.id} onClose={() => setAsking(false)} />
      )}
    </Panel>
  );
}

function WithdrawDialog({
  reviewId,
  onClose,
}: {
  reviewId: string;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<WithdrawalReason | null>(null);
  const [note, setNote] = useState('');
  const withdraw = useWithdrawReview();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Retirar la reseña</DialogTitle>
          <DialogDescription>
            Deja de verse en la página de la finca. La pareja recibe un correo
            con el motivo. Una mala nota no es motivo.
          </DialogDescription>
        </DialogHeader>
        <form
          id="withdraw"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason)
              withdraw.mutate(
                { reviewId, reason, note: note.trim() || undefined },
                { onSuccess: onClose },
              );
          }}
        >
          <fieldset className="flex flex-col">
            <legend className="mb-1 text-sm font-semibold">Motivo</legend>
            {(Object.keys(WITHDRAWAL) as WithdrawalReason[]).map((k) => (
              <label key={k} className="flex min-h-11 items-center gap-3">
                <input
                  type="radio"
                  name="reason"
                  checked={reason === k}
                  onChange={() => setReason(k)}
                  className="accent-primary size-5"
                />
                {WITHDRAWAL[k]}
              </label>
            ))}
          </fieldset>
          <Field label="Explicación (opcional)" hint="La lee la pareja.">
            <Textarea
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="withdraw"
            disabled={!reason || withdraw.isPending}
          >
            Retirar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
