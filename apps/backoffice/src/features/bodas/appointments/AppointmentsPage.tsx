import { CalendarHeart, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, PageTitle, Panel, Pill } from '../components/kit';
import type { SharedOutletContext } from '../layout/BodasLayout';
import { AgendaPanel } from './AgendaPanel';
import { NewAppointmentDialog } from './NewAppointmentDialog';
import {
  APPOINTMENT_LABEL,
  APPOINTMENT_STATUS,
  slotLabel,
  useAnswerAppointment,
  useAppointments,
  type Appointment,
} from './api';

/** Pruebas de menú y visitas: contestar las que llegan y decir a qué horas se atiende. */
export function AppointmentsPage() {
  const { ctx, view } = useOutletContext<SharedOutletContext>();
  const { data, isLoading, isError, refetch } = useAppointments();
  const [all, setAll] = useState(false);
  const [adding, setAdding] = useState(false);
  const canAdd =
    view !== 'PLANNER' || ctx.permissions.areas.weddings === 'WRITE';
  const list = data ?? [];
  const waiting = list.filter((a) => a.status === 'REQUESTED');
  const confirmed = list.filter((a) => a.status === 'CONFIRMED');
  const closed = list.filter(
    (a) => a.status === 'DECLINED' || a.status === 'CANCELLED',
  );
  // Las horas de todo lo que lleve la cuenta: puede ser de finca y de catering.
  const hosts = [
    ...ctx.venues.map((v) => ({ ...v, type: 'venue' as const })),
    ...ctx.caterers.map((c) => ({ ...c, type: 'caterer' as const })),
  ];

  return (
    <>
      <PageTitle
        title="Citas"
        subtitle={
          !hosts.length
            ? 'Pruebas de menú y visitas de todas las bodas. Las confirma la finca o el catering.'
            : 'Las parejas eligen entre vuestras horas libres. Ninguna cita queda cerrada hasta que la confirmáis.'
        }
        actions={
          canAdd && (
            <Button
              className="h-11 rounded-[10px] px-4 font-semibold"
              onClick={() => setAdding(true)}
            >
              <Plus /> Nueva cita
            </Button>
          )
        }
      />
      {adding && <NewAppointmentDialog onClose={() => setAdding(false)} />}
      {isLoading ? (
        <Skeleton className="h-60 w-full rounded-[18px]" />
      ) : isError ? (
        <Panel>
          <EmptyState
            title="No se han podido cargar las citas"
            action={
              <Button variant="outline" onClick={() => void refetch()}>
                Reintentar
              </Button>
            }
          />
        </Panel>
      ) : !list.length ? (
        <Panel>
          <EmptyState title="No hay citas próximas">
            {hosts.length
              ? 'Pon abajo a qué horas atendéis para que las parejas puedan pedir una.'
              : 'Aparecerán aquí cuando una pareja pida una prueba de menú o una visita.'}
          </EmptyState>
        </Panel>
      ) : (
        <>
          <List title="Por confirmar" items={waiting} />
          <List title="Confirmadas" items={confirmed} />
          {closed.length > 0 &&
            (all ? (
              <List title="Canceladas o rechazadas" items={closed} />
            ) : (
              <Button
                variant="outline"
                className="self-start"
                onClick={() => setAll(true)}
              >
                Ver {closed.length === 1 ? 'la cancelada' : 'las canceladas'}
              </Button>
            ))}
        </>
      )}
      {hosts.map((h) => (
        <AgendaPanel
          key={h.id}
          type={h.type}
          hostId={h.id}
          name={hosts.length > 1 ? h.name : undefined}
        />
      ))}
      {view === 'PLANNER' && (
        <p className="text-muted-foreground text-sm">
          Las horas en las que atiende cada finca se cambian en su ficha, y las
          del catering, en Proveedores.
        </p>
      )}
    </>
  );
}

function List({ title, items }: { title: string; items: Appointment[] }) {
  if (!items.length) return null;
  return (
    <Panel title={title} padded={false}>
      <ul className="divide-y border-t">
        {items.map((a) => (
          <Item key={a.id} a={a} />
        ))}
      </ul>
    </Panel>
  );
}

function Item({ a }: { a: Appointment }) {
  const answer = useAnswerAppointment();
  const act = (action: 'confirm' | 'decline' | 'cancel') =>
    answer.mutate({ id: a.id, action });
  const status = APPOINTMENT_STATUS[a.status];
  const waiting = a.status === 'REQUESTED';
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 px-6 py-4">
      <div className="min-w-0 flex-1 basis-72">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold">{slotLabel(a.startsAt)}</span>
          <Pill tone={status.tone}>{status.label}</Pill>
        </div>
        <div className="text-body mt-1 text-sm break-words">
          {[
            APPOINTMENT_LABEL[a.kind],
            a.wedding?.title ?? 'Pareja que pregunta en la web',
            a.people && (a.people === 1 ? '1 persona' : `${a.people} personas`),
            a.placeName,
          ]
            .filter(Boolean)
            .join(' · ')}
          {a.contactEmail && (
            <>
              {' · '}
              <a
                href={`mailto:${a.contactEmail}`}
                className="text-primary hover:underline"
              >
                {a.contactEmail}
              </a>
            </>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {waiting && a.canDecide && (
          <>
            <Button disabled={answer.isPending} onClick={() => act('confirm')}>
              Confirmar
            </Button>
            <ConfirmDialog
              trigger={
                <Button variant="outline" disabled={answer.isPending}>
                  No puede ser
                </Button>
              }
              title="¿Decir que no a esta cita?"
              description="Avisamos a la pareja para que pida otra hora."
              destructiveLabel="Decir que no"
              onConfirm={() => act('decline')}
            />
          </>
        )}
        {a.canCancel && !(waiting && a.canDecide) && (
          <ConfirmDialog
            trigger={
              <Button variant="outline" disabled={answer.isPending}>
                Cancelar la cita
              </Button>
            }
            title="¿Cancelar esta cita?"
            description="Avisamos a todos y la hora vuelve a quedar libre."
            destructiveLabel="Cancelar la cita"
            onConfirm={() => act('cancel')}
          />
        )}
      </div>
    </li>
  );
}

/** En el panel de la finca y del catering: lo que hay que contestar y lo próximo. */
export function AppointmentsSummary() {
  const { data } = useAppointments();
  const open = (data ?? []).filter(
    (a) => a.status === 'REQUESTED' || a.status === 'CONFIRMED',
  );
  const waiting = open.filter((a) => a.status === 'REQUESTED' && a.canDecide);
  const next = [...waiting, ...open.filter((a) => !waiting.includes(a))];
  return (
    <Panel title="Citas">
      {next.length ? (
        <ul className="flex flex-col gap-3 text-sm">
          {next.slice(0, 3).map((a) => (
            <li key={a.id} className="flex flex-col gap-0.5">
              <span className="font-bold">{slotLabel(a.startsAt)}</span>
              <span className="text-body">
                {APPOINTMENT_LABEL[a.kind]}
                {a.wedding && ` · ${a.wedding.title}`}
              </span>
              {a.status === 'REQUESTED' && (
                <span className="text-warning font-semibold">
                  Por confirmar
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm">
          Pruebas de menú y visitas. Pon a qué horas atendéis para que las
          parejas puedan pedirlas.
        </p>
      )}
      <Button asChild variant="outline">
        <Link to="/citas">
          <CalendarHeart />
          {waiting.length
            ? `Contestar ${waiting.length === 1 ? 'la cita' : `las ${waiting.length} citas`}`
            : next.length
              ? 'Ver las citas'
              : 'Poner horario'}
        </Link>
      </Button>
    </Panel>
  );
}
