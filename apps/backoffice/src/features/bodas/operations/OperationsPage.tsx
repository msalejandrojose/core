import { AlertTriangle, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useVenueSpaces, type WeddingDetail } from '../api';
import { selectClass } from '../catering/dialogs';
import { EmptyState, Panel } from '../components/kit';
import { WeddingShell } from '../guests/WeddingShell';
import { VenueNotePanel } from '../notices/VenueNotePanel';
import {
  useSetWeddingSpaces,
  useSetWeddingStaff,
  useStaff,
  useWeddingSpaces,
  useWeddingStaff,
  type WeddingSpaces,
  type WeddingStaff,
} from './api';

const pad = (n: number) => String(n).padStart(2, '0');
const time = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** Hora local del día de la boda → ISO. Si acaba antes de empezar, es del día siguiente. */
function toIso(day: string, hhmm: string, after?: Date): Date {
  const d = new Date(`${day}T${hhmm}`);
  if (after && d <= after) d.setDate(d.getDate() + 1);
  return d;
}
const tinyField = 'h-9 rounded-lg';

/** Espacios y personal de la boda: espacios por franjas y personal con turnos. */
export function OperationsPage() {
  return (
    <WeddingShell section="Espacios y personal">
      {(w) =>
        !w.venue ? (
          <Panel>
            <EmptyState title="Sin finca">
              Asigna una finca a la boda para organizar espacios y personal.
            </EmptyState>
          </Panel>
        ) : !w.date ? (
          <>
            <VenueNotePanel weddingId={w.id} />
            <Panel>
              <EmptyState title="Sin fecha">
                La boda necesita fecha para reservar espacios y turnos.
              </EmptyState>
            </Panel>
          </>
        ) : (
          <>
            <VenueNotePanel weddingId={w.id} />
            <SpacesPanel w={w} venueId={w.venue.id} day={w.date} />
            <StaffPanel w={w} venueId={w.venue.id} day={w.date} />
          </>
        )
      }
    </WeddingShell>
  );
}

// ── Espacios ─────────────────────────────────────────────────────────────

interface SpaceRow {
  spaceId: string;
  purpose: string;
  start: string;
  end: string;
}

function SpacesPanel({
  w,
  venueId,
  day,
}: {
  w: WeddingDetail;
  venueId: string;
  day: string;
}) {
  const { data, isLoading } = useWeddingSpaces(w.id);
  return isLoading || !data ? (
    <Skeleton className="h-48 w-full rounded-[18px]" />
  ) : (
    <SpacesEditor
      key={JSON.stringify(data.bookings)}
      w={w}
      venueId={venueId}
      day={day}
      data={data}
    />
  );
}

function SpacesEditor({
  w,
  venueId,
  day,
  data,
}: {
  w: WeddingDetail;
  venueId: string;
  day: string;
  data: WeddingSpaces;
}) {
  const { data: spaces = [] } = useVenueSpaces(venueId);
  const save = useSetWeddingSpaces(w.id);
  const initial: SpaceRow[] = data.bookings.map((b) => ({
    spaceId: b.space.id,
    purpose: b.purpose,
    start: time(b.startsAt),
    end: time(b.endsAt),
  }));
  const [rows, setRows] = useState(initial);
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);
  const set = (i: number, patch: Partial<SpaceRow>) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const valid = rows.every(
    (r) => r.spaceId && r.purpose.trim() && r.start && r.end,
  );

  function submit() {
    save.mutate(
      rows.map((r) => {
        const startsAt = toIso(day, r.start);
        return {
          spaceId: r.spaceId,
          purpose: r.purpose.trim(),
          startsAt: startsAt.toISOString(),
          endsAt: toIso(day, r.end, startsAt).toISOString(),
        };
      }),
    );
  }

  return (
    <Panel
      title="Espacios del día"
      action={
        data.canEdit && (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setRows([
                  ...rows,
                  {
                    spaceId: spaces[0]?.id ?? '',
                    purpose: '',
                    start: '',
                    end: '',
                  },
                ])
              }
            >
              <Plus /> Franja
            </Button>
            {dirty && (
              <Button
                size="sm"
                disabled={!valid || save.isPending}
                onClick={submit}
              >
                {save.isPending ? 'Guardando…' : 'Guardar'}
              </Button>
            )}
          </div>
        )
      }
    >
      {rows.length === 0 ? (
        <EmptyState title="Sin espacios reservados">
          Indica qué espacio se usa para cada momento (ceremonia, cóctel,
          banquete, fiesta) para que no se cruce con otra boda.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="text-muted-foreground hidden grid-cols-[1.2fr_1.5fr_90px_90px_36px] gap-2 text-xs font-semibold sm:grid">
            <span>Espacio</span>
            <span>Para</span>
            <span>Desde</span>
            <span>Hasta</span>
          </div>
          {rows.map((r, i) => (
            <div
              key={i}
              className="grid grid-cols-2 gap-2 sm:grid-cols-[1.2fr_1.5fr_90px_90px_36px]"
            >
              <select
                aria-label="Espacio"
                disabled={!data.canEdit}
                className={`${selectClass} ${tinyField}`}
                value={r.spaceId}
                onChange={(e) => set(i, { spaceId: e.target.value })}
              >
                <option value="">Elige</option>
                {spaces.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <Input
                aria-label="Para qué"
                disabled={!data.canEdit}
                className={tinyField}
                placeholder="Ceremonia"
                value={r.purpose}
                onChange={(e) => set(i, { purpose: e.target.value })}
              />
              <Input
                aria-label="Desde"
                type="time"
                disabled={!data.canEdit}
                className={tinyField}
                value={r.start}
                onChange={(e) => set(i, { start: e.target.value })}
              />
              <Input
                aria-label="Hasta"
                type="time"
                disabled={!data.canEdit}
                className={tinyField}
                value={r.end}
                onChange={(e) => set(i, { end: e.target.value })}
              />
              {data.canEdit && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Quitar franja"
                  onClick={() => setRows(rows.filter((_, j) => j !== i))}
                >
                  <X />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

// ── Personal ─────────────────────────────────────────────────────────────

interface StaffRow {
  staffId: string;
  role: string;
  start: string;
  end: string;
}

function StaffPanel({
  w,
  venueId,
  day,
}: {
  w: WeddingDetail;
  venueId: string;
  day: string;
}) {
  const { data, isLoading } = useWeddingStaff(w.id);
  return isLoading || !data ? (
    <Skeleton className="h-48 w-full rounded-[18px]" />
  ) : (
    <StaffEditor
      key={JSON.stringify(data.assignments)}
      w={w}
      venueId={venueId}
      day={day}
      data={data}
    />
  );
}

function StaffEditor({
  w,
  venueId,
  day,
  data,
}: {
  w: WeddingDetail;
  venueId: string;
  day: string;
  data: WeddingStaff;
}) {
  const { data: staff = [] } = useStaff(venueId);
  const save = useSetWeddingStaff(w.id);
  const initial: StaffRow[] = data.assignments.map((a) => ({
    staffId: a.staff.id,
    role: a.role ?? '',
    start: time(a.startsAt),
    end: time(a.endsAt),
  }));
  const [rows, setRows] = useState(initial);
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);
  const set = (i: number, patch: Partial<StaffRow>) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const used = new Set(rows.map((r) => r.staffId));
  const free = staff.filter((s) => s.isActive && !used.has(s.id));
  const names = new Map(staff.map((s) => [s.id, s]));
  const valid = rows.every((r) => r.staffId);

  function submit() {
    save.mutate(
      rows.map((r) => {
        const startsAt = r.start ? toIso(day, r.start) : null;
        const endsAt = r.end ? toIso(day, r.end, startsAt ?? undefined) : null;
        return {
          staffId: r.staffId,
          role: r.role.trim() || null,
          startsAt: startsAt?.toISOString() ?? null,
          endsAt: endsAt?.toISOString() ?? null,
        };
      }),
    );
  }

  return (
    <Panel
      title={`Personal (${rows.length})`}
      action={
        data.canEdit && (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={free.length === 0}
              onClick={() =>
                setRows([
                  ...rows,
                  { staffId: free[0].id, role: '', start: '', end: '' },
                ])
              }
            >
              <Plus /> Persona
            </Button>
            {dirty && (
              <Button
                size="sm"
                disabled={!valid || save.isPending}
                onClick={submit}
              >
                {save.isPending ? 'Guardando…' : 'Guardar'}
              </Button>
            )}
          </div>
        )
      }
    >
      {data.conflicts.length > 0 && (
        <div className="bg-warning-soft text-warning mb-3 flex flex-col gap-1 rounded-xl px-4 py-3 text-sm">
          {data.conflicts.map((c) => (
            <span
              key={`${c.staffId}-${c.weddingId}`}
              className="flex items-center gap-2"
            >
              <AlertTriangle className="size-4" />
              {names.get(c.staffId)?.name ?? 'Alguien'} también está ese día en{' '}
              <Link
                className="font-semibold underline"
                to={`/bodas/${c.weddingId}/operativa`}
              >
                {c.weddingTitle}
              </Link>
            </span>
          ))}
        </div>
      )}
      {rows.length === 0 ? (
        <EmptyState title="Nadie asignado">
          {staff.length === 0 ? (
            <>
              Primero da de alta al personal en la{' '}
              <Link
                className="text-primary font-semibold"
                to={`/fincas/${venueId}?tab=personal`}
              >
                ficha de la finca
              </Link>
              .
            </>
          ) : (
            'Asigna camareros, cocina y coordinación con su turno.'
          )}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((r, i) => (
            <div
              key={i}
              className="grid grid-cols-2 gap-2 sm:grid-cols-[1.4fr_1.2fr_90px_90px_36px]"
            >
              <select
                aria-label="Persona"
                disabled={!data.canEdit}
                className={`${selectClass} ${tinyField}`}
                value={r.staffId}
                onChange={(e) => set(i, { staffId: e.target.value })}
              >
                {staff
                  .filter(
                    (s) =>
                      s.id === r.staffId || (s.isActive && !used.has(s.id)),
                  )
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.position}
                    </option>
                  ))}
              </select>
              <Input
                aria-label="Función"
                disabled={!data.canEdit}
                className={tinyField}
                placeholder={names.get(r.staffId)?.position ?? 'Función'}
                value={r.role}
                onChange={(e) => set(i, { role: e.target.value })}
              />
              <Input
                aria-label="Entra"
                type="time"
                disabled={!data.canEdit}
                className={tinyField}
                value={r.start}
                onChange={(e) => set(i, { start: e.target.value })}
              />
              <Input
                aria-label="Sale"
                type="time"
                disabled={!data.canEdit}
                className={tinyField}
                value={r.end}
                onChange={(e) => set(i, { end: e.target.value })}
              />
              {data.canEdit && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Quitar"
                  onClick={() => setRows(rows.filter((_, j) => j !== i))}
                >
                  <X />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
