import {
  Check,
  Eye,
  FileSpreadsheet,
  History,
  MessageCircle,
  Printer,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { AgentButtons } from '../assistant/AgentButton';
import { KitchenSheetPanel } from '../catering/KitchenSheetPanel';
import { EmptyState, PageTitle, Panel, Pill, Stat } from '../components/kit';
import {
  alertPill,
  byPriority,
  changeKey,
  deadlineText,
  KIND_LABEL,
} from '../deliveries/api';
import { ChangeList } from '../deliveries/ChangeList';
import { daysUntil, formatDateTime, formatDayLong } from '../format';
import {
  sectionMeta,
  useAcknowledge,
  useCatererExcel,
  useCatererWedding,
  type CatererSection,
  type CatererWedding,
} from './api';

/** Una boda para el catering: lo entregado, lo que cambia y la hoja de cocina. */
export function CatererWeddingPage() {
  const { id = '' } = useParams<{ id: string }>();
  const {
    data: w,
    isLoading,
    isError,
    refetch,
    dataUpdatedAt,
  } = useCatererWedding(id);

  if (isLoading) return <Skeleton className="h-96 w-full rounded-[18px]" />;
  if (isError || !w)
    return (
      <Panel>
        <EmptyState
          title="No encontramos esta boda"
          action={
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => void refetch()}>
                Reintentar
              </Button>
              <Button asChild variant="outline">
                <Link to="/catering">Volver al panel</Link>
              </Button>
            </div>
          }
        >
          Puede que ya no la lleves o que se celebrara hace más de una semana.
        </EmptyState>
      </Panel>
    );
  return <Detail key={id} w={w} updatedAt={dataUpdatedAt} />;
}

function Detail({ w, updatedAt }: { w: CatererWedding; updatedAt: number }) {
  const { wedding, headcount } = w;
  const excel = useCatererExcel(wedding.id);
  const days = daysUntil(wedding.date);
  // Lo que se enseña porque ya hay alergias, pero aún no han dado por cerrado.
  const open = w.sections.filter(
    (s) =>
      s.status === 'DRAFT' &&
      (s.kind === 'MENUS' || s.kind === 'TABLES') &&
      w.allergiesReady,
  );

  return (
    <>
      <div className="print:hidden">
        <PageTitle
          title={wedding.title}
          subtitle={[
            formatDayLong(wedding.date),
            wedding.venueName,
            wedding.venueAddress,
          ]
            .filter(Boolean)
            .join(' · ')}
          crumbs={[
            { label: 'Panel', to: '/catering' },
            { label: wedding.title },
          ]}
          actions={
            <>
              <AgentButtons
                audience="CATERER"
                placement="wedding"
                wedding={wedding}
              />
              <Button asChild variant="outline">
                <Link to={`/mensajes?nueva=${wedding.id}&vista=catering`}>
                  <MessageCircle /> Escribir a la organización
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to={`/catering/bodas/${wedding.id}/historial`}>
                  <History /> Historial
                </Link>
              </Button>
              {w.allergiesReady && (
                <Button
                  disabled={excel.isPending}
                  onClick={() => excel.mutate()}
                >
                  <FileSpreadsheet /> Excel de cocina
                </Button>
              )}
            </>
          }
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        <Stat
          label="Comensales"
          value={headcount.attending + headcount.pending}
          hint={
            headcount.pending
              ? `${headcount.attending} confirmados · ${headcount.pending} sin responder`
              : 'Todos confirmados'
          }
        />
        <Stat
          label="Niños y bebés"
          value={headcount.children + headcount.babies}
          hint={`${headcount.children} niños · ${headcount.babies} bebés`}
        />
        <Stat
          label="Con alergia o dieta"
          value={w.dietGuests ?? '—'}
          hint={
            w.dietGuests === null
              ? 'Aún sin entregar'
              : w.severeGuests
                ? `${w.severeGuests} de alergia grave`
                : 'Ninguna alergia grave'
          }
        />
        <Stat
          label="Faltan"
          value={
            days === null
              ? '—'
              : days < 0
                ? 'Celebrada'
                : days === 0
                  ? 'Es hoy'
                  : `${days} ${days === 1 ? 'día' : 'días'}`
          }
        />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2 print:hidden">
        {byPriority(w.sections).map((s) => (
          <SectionPanel key={s.kind} weddingId={wedding.id} s={s} />
        ))}
      </div>

      {open.length > 0 && (
        <p className="bg-warning-soft rounded-xl px-4 py-3 text-sm">
          <strong>
            {open.map((s) => KIND_LABEL[s.kind]).join(' y ')} sin entregar.
          </strong>{' '}
          Lo que ves de eso en la hoja puede cambiar sin aviso.
        </p>
      )}
      {w.kitchen ? (
        <div className="flex flex-col gap-3">
          <Button
            variant="outline"
            className="self-end print:hidden"
            onClick={() => window.print()}
          >
            <Printer /> Imprimir
          </Button>
          <KitchenSheetPanel
            k={w.kitchen}
            seating={w.seating}
            updatedAt={updatedAt}
            allergiesReady={w.allergiesReady}
          />
        </div>
      ) : (
        <Panel title="Hoja de cocina">
          <p className="text-muted-foreground text-sm">
            Saldrá aquí cuando los novios entreguen los menús o las alergias. Te
            avisaremos por email.
          </p>
        </Panel>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-2 print:hidden">
        {/* Con alergias, la hoja de cocina ya trae las mesas con más detalle. */}
        {w.tables && !w.allergiesReady && (
          <Panel title="Mesas">
            <ul className="flex flex-col divide-y text-sm">
              {w.tables.map((t) => (
                <li key={t.id} className="flex justify-between py-2">
                  <span className="font-semibold">{t.name}</span>
                  <span className="tabular-nums">
                    {t.guests} {t.guests === 1 ? 'persona' : 'personas'}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <Timeline w={w} />
      </div>
    </>
  );
}

function SectionPanel({
  weddingId,
  s,
}: {
  weddingId: string;
  s: CatererSection;
}) {
  const ack = useAcknowledge(weddingId);
  // Lo que ya había leído al intentar marcarlo, por si llega algo más.
  const [read, setRead] = useState<Set<string> | null>(null);
  const label = KIND_LABEL[s.kind];
  const meta = sectionMeta(s);
  const toSee = s.status === 'NEW' || s.status === 'CHANGED';

  return (
    <Panel
      title={label}
      action={
        <Pill
          tone={meta.tone}
          className={cn(
            s.kind === 'ALLERGIES' && s.status === 'CHANGED' && alertPill,
          )}
        >
          {meta.label}
        </Pill>
      }
    >
      <div className="text-muted-foreground flex flex-col gap-1 text-sm">
        <div>
          {s.status === 'DRAFT'
            ? deadlineText(s.dueDate)
            : s.reopened
              ? 'Entregado, y los novios lo han reabierto para cambiar algo.'
              : `Entregado el ${formatDateTime(s.deliveredAt)}`}
        </div>
        {s.missing > 0 && s.status !== 'DRAFT' && (
          <div className="text-warning font-semibold">
            {s.missing === 1
              ? 'Falta 1 persona por resolver'
              : `Faltan ${s.missing} personas por resolver`}
          </div>
        )}
        {s.status === 'SEEN' && s.seenAt && (
          <div className="flex items-center gap-2">
            <Eye className="size-4 flex-none" /> {s.seenBy ?? 'Tu equipo'} lo
            vio el {formatDateTime(s.seenAt)}
          </div>
        )}
      </div>
      {s.changes.length > 0 && (
        <div className="bg-warning-soft flex flex-col gap-3 rounded-xl p-4">
          <h3 className="text-sm font-bold">
            Ha cambiado desde el {formatDateTime(s.seenAt)}
          </h3>
          <ChangeList kind={s.kind} changes={s.changes} read={read} />
        </div>
      )}
      {toSee && (
        <Button
          className="self-start"
          disabled={ack.isPending}
          aria-label={`Marcar ${label.toLowerCase()} como visto`}
          onClick={() => {
            const seen = new Set(s.changes.map(changeKey));
            ack.mutate(s, {
              onSuccess: () => setRead(null),
              onError: () => setRead(seen),
            });
          }}
        >
          <Check /> Marcar como visto
        </Button>
      )}
    </Panel>
  );
}

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });

function Timeline({ w }: { w: CatererWedding }) {
  return (
    <Panel title="Horarios del día">
      {!w.timeline.length ? (
        <p className="text-muted-foreground text-sm">
          La organización aún no ha puesto los horarios.
        </p>
      ) : (
        <ol className="flex flex-col divide-y text-sm">
          {w.timeline.map((i) => (
            <li key={i.id} className="flex items-baseline gap-4 py-2">
              <span className="w-24 flex-none font-semibold tabular-nums">
                {time(i.startsAt)}
                {i.endsAt && `–${time(i.endsAt)}`}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn(i.mine && 'font-bold')}>{i.title}</span>
                {i.place && (
                  <span className="text-muted-foreground"> · {i.place}</span>
                )}
              </span>
              {i.mine && <Pill tone="plum">Tú</Pill>}
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
