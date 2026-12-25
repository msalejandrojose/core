import { ChevronRight } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  applyChanges,
  inherited,
  isYesNo,
  levelFor,
  levelWord,
  rankOf,
  realChanges,
  rowsOf,
  specialLevelFor,
  specialsOf,
  specialState,
  VERBS,
  type Catalog,
  type Changes,
  type Grants,
  type Rank,
  type Section,
  type Special,
  type Subject,
} from './model';
import { Switch, type SwitchTone } from './Switch';
import type { PermissionChange } from './api';

interface Props {
  catalog: Catalog;
  subject: Subject;
  saved: Grants;
  /** De quién son, para quien oye la pantalla: «Marta Gil». */
  who: string;
  saving: boolean;
  onSave: (changes: PermissionChange[], done: () => void) => void;
}

/**
 * Los permisos de un rol o de un usuario: los grupos a un lado y, en cada uno,
 * sus apartados con un interruptor por cosa que se puede hacer. Lo gris viene
 * heredado; lo de color está puesto aquí. Nada se guarda hasta pulsar Guardar.
 */
export function PermissionsEditor({
  catalog,
  subject,
  saved,
  who,
  saving,
  onSave,
}: Props) {
  const [changes, setChanges] = useState<Changes>({});
  const [groupId, setGroupId] = useState(
    () =>
      (catalog.groups.find((g) => g.code === 'weddings') ?? catalog.groups[0])
        ?.id,
  );
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const selectId = useId();

  const own = applyChanges(saved, changes);
  const pending = realChanges(saved, changes);
  const dirty = pending.length > 0;
  const user = subject.kind === 'user';

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const group = catalog.groups.find((g) => g.id === groupId);
  if (!group)
    return (
      <p className="text-muted-foreground text-sm">No hay secciones todavía.</p>
    );

  const set = (id: string, level: Changes[string]) =>
    setChanges((c) => ({ ...c, [id]: level }));

  /** Cuántos cambios propios hay dentro, para verlo sin entrar. */
  const count = (g: Section) =>
    rowsOf(catalog, g).reduce((n, s) => {
      const mine = user ? !!own[s.id] : s !== g && differs(s);
      return (
        n +
        (mine ? 1 : 0) +
        specialsOf(catalog, s.id).filter((p) => own[p.id]).length
      );
    }, 0);

  /** En un rol, puesto aparte y además distinto de lo que heredaría. */
  function differs(s: Section) {
    return (
      !!own[s.id] &&
      rankOf(catalog, subject, own, s.id) !==
        Math.min(inherited(catalog, subject, own, s.id).rank, s.max)
    );
  }

  const rows = rowsOf(catalog, group);
  const cols = Math.max(...rows.map((s) => s.max));

  const describe = (id: string, grants: Grants): string => {
    const s = catalog.sections.get(id);
    const level = grants[id];
    if (s) {
      if (user && !level) return 'hereda';
      if (user && level === 'NONE') return 'denegado';
      return levelWord(s, rankOf(catalog, subject, grants, id));
    }
    if (!level) return user ? 'hereda' : 'sí';
    if (level !== 'NONE') return 'permitido';
    return user ? 'denegado' : 'no';
  };
  const summary = pending.map(({ sectionId: id }) => {
    const name =
      catalog.sections.get(id)?.name ??
      catalog.specials.find((p) => p.id === id)?.name;
    const [from, to] = [describe(id, saved), describe(id, own)];
    return from === to ? `${name}: ${to}` : `${name}: ${from} → ${to}`;
  });

  return (
    <div className="@container flex flex-col gap-5">
      <div className="flex flex-col gap-4 @4xl:flex-row @4xl:items-start @4xl:gap-7">
        <div className="flex flex-col gap-1.5 @4xl:hidden">
          <label htmlFor={selectId} className="text-sm font-bold">
            Sección
          </label>
          <select
            id={selectId}
            value={group.id}
            onChange={(e) => setGroupId(e.target.value)}
            className="border-input bg-card h-12 w-full rounded-[10px] border px-3 text-base"
          >
            {catalog.groups.map((g) => {
              const n = count(g);
              return (
                <option key={g.id} value={g.id}>
                  {g.name}
                  {n > 0 && ` (${n})`}
                </option>
              );
            })}
          </select>
        </div>

        <nav
          aria-label="Secciones"
          className="hidden w-[236px] shrink-0 flex-col gap-0.5 @4xl:flex"
        >
          {catalog.groups.map((g) => {
            const on = g.id === group.id;
            const n = count(g);
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={on}
                onClick={() => setGroupId(g.id)}
                className={cn(
                  'flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl pr-3 pl-4 text-left text-[15.5px]',
                  on
                    ? 'bg-primary text-primary-foreground font-extrabold'
                    : 'hover:bg-secondary font-semibold',
                )}
              >
                <span className="min-w-0 flex-1">{g.name}</span>
                {n > 0 && (
                  <span
                    aria-label={
                      user ? `${n} puestos a mano` : `${n} distintos del grupo`
                    }
                    className={cn(
                      'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[13px] font-extrabold',
                      on
                        ? 'bg-card text-primary'
                        : 'bg-primary-soft text-primary',
                    )}
                  >
                    {n}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <section
          aria-label={group.name}
          className="bg-card min-w-0 flex-1 overflow-hidden rounded-[20px] border"
        >
          <div className="flex gap-4 px-4 pt-4 pb-3.5 @4xl:pt-5 @4xl:pr-4 @4xl:pl-6">
            <div className="min-w-0 flex-1">
              <h2 className="m-0 text-[22px] font-extrabold tracking-[-0.015em]">
                {group.name}
              </h2>
              {group.help && (
                <p className="text-muted-foreground m-0 mt-0.5 text-[15px]">
                  {group.help}
                </p>
              )}
            </div>
            <div
              aria-hidden="true"
              className="text-muted-foreground hidden self-end text-sm font-bold @4xl:flex"
            >
              {VERBS.slice(1, cols + 1).map((v) => (
                <span key={v} className="w-[68px] text-center">
                  {v}
                </span>
              ))}
            </div>
          </div>
          {rows.map((s) => (
            <SectionRow
              key={s.id}
              s={s}
              isGroup={s === group}
              cols={cols}
              catalog={catalog}
              subject={subject}
              own={own}
              who={who}
              set={set}
              open={open.has(s.id)}
              onToggle={() =>
                setOpen((o) => {
                  const next = new Set(o);
                  if (!next.delete(s.id)) next.add(s.id);
                  return next;
                })
              }
            />
          ))}
        </section>
      </div>

      {dirty && (
        <div
          role="status"
          className="bg-card sticky bottom-4 z-10 flex flex-wrap items-center gap-x-5 gap-y-2.5 rounded-2xl border border-[#cfc7be] py-3 pr-3.5 pl-5 shadow-[0_8px_24px_rgba(31,27,26,0.14)] dark:border-border"
        >
          <div className="min-w-0 flex-[1_1_240px]">
            <div className="text-base font-extrabold">
              {pending.length === 1
                ? '1 cambio sin guardar'
                : `${pending.length} cambios sin guardar`}
            </div>
            <div className="text-muted-foreground text-sm">
              {summary.slice(0, 3).join(' · ')}
              {summary.length > 3 && ` · y ${summary.length - 3} más`}
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              className="h-11 px-4 font-bold"
              disabled={saving}
              onClick={() => setChanges({})}
            >
              Descartar
            </Button>
            <Button
              className="h-11 px-5 font-bold"
              disabled={saving}
              onClick={() => onSave(pending, () => setChanges({}))}
            >
              {saving ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

interface RowProps {
  catalog: Catalog;
  subject: Subject;
  own: Grants;
  who: string;
  set: (id: string, level: Changes[string]) => void;
}

function SectionRow({
  s,
  isGroup,
  cols,
  catalog,
  subject,
  own,
  who,
  set,
  open,
  onToggle,
}: RowProps & {
  s: Section;
  isGroup: boolean;
  cols: number;
  open: boolean;
  onToggle: () => void;
}) {
  const user = subject.kind === 'user';
  const level = own[s.id];
  const inh = inherited(catalog, subject, own, s.id);
  const rank = rankOf(catalog, subject, own, s.id);
  const same = rank === Math.min(inh.rank, s.max);
  const tone: SwitchTone = !level
    ? 'inherited'
    : level === 'NONE'
      ? 'denied'
      : 'own';
  const specials = specialsOf(catalog, s.id);
  const pick = (r: Rank) => set(s.id, levelFor(catalog, subject, own, s.id, r));

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-4 py-3.5 @4xl:py-2.5 @4xl:pr-4 @4xl:pl-6',
        isGroup && 'bg-muted/40',
      )}
    >
      <div className="min-w-0 flex-[1_1_200px]">
        <div
          className={cn(
            'text-[16.5px]',
            isGroup ? 'font-extrabold' : 'font-bold',
          )}
        >
          {!isGroup
            ? s.name
            : s.parentId
              ? `Todo en ${s.name}`
              : 'Todo por defecto'}
        </div>
        <div className="text-muted-foreground text-sm">
          {user ? (
            <UserSource s={s} inh={inh} who={who} />
          ) : (
            <RoleSource
              // Lo de un grupo entero no se compara con la plataforma.
              own={!!level}
              hide={!!level && isGroup}
              same={same}
              from={
                inh.from?.name ?? (inh.role ? `el rol ${inh.role}` : undefined)
              }
              onClear={() => set(s.id, null)}
            />
          )}
        </div>
      </div>

      {user && (
        <Modes
          label={`Permiso de ${who} en ${s.name}`}
          value={!level ? 'inherit' : level === 'NONE' ? 'deny' : 'set'}
          options={{ inherit: 'Heredar', set: 'Fijar', deny: 'Denegar' }}
          onPick={(m) =>
            m === 'inherit'
              ? set(s.id, null)
              : pick(m === 'deny' ? 0 : (Math.max(1, rank) as Rank))
          }
        />
      )}

      <div className="flex w-full gap-x-3.5 @4xl:w-auto @4xl:gap-0">
        {([1, 2, 3] as const).slice(0, cols).map((r) => {
          if (r > s.max)
            return <span key={r} className="hidden w-[68px] @4xl:block" />;
          const on = rank >= r;
          const verb = isYesNo(s) ? 'Sí' : VERBS[r];
          return (
            <div
              key={r}
              className="flex items-center gap-1 @4xl:w-[68px] @4xl:justify-center"
            >
              <span
                aria-hidden="true"
                className="text-body text-sm @4xl:hidden"
              >
                {verb}
              </span>
              <Switch
                on={on}
                tone={tone}
                label={isYesNo(s) ? s.name : `${VERBS[r]} en ${s.name}`}
                onChange={() => pick((on ? r - 1 : r) as Rank)}
              />
            </div>
          );
        })}
      </div>

      {specials.length > 0 && (
        <div className="w-full">
          <button
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className="text-primary inline-flex min-h-10 cursor-pointer items-center gap-1.5 pr-2 text-[15px] font-bold"
          >
            <ChevronRight
              className={cn(
                'size-4 transition-transform motion-reduce:transition-none',
                open && 'rotate-90',
              )}
            />
            {specials.length === 1
              ? '1 permiso especial'
              : `${specials.length} permisos especiales`}
            <SpecialCount
              n={specials.filter((p) => own[p.id]).length}
              user={user}
            />
          </button>
          {open && (
            <ul className="bg-background m-0 mt-1 mb-1.5 list-none divide-y rounded-[14px] p-0">
              {specials.map((p) => (
                <SpecialRow
                  key={p.id}
                  p={p}
                  section={s}
                  catalog={catalog}
                  subject={subject}
                  own={own}
                  who={who}
                  set={set}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function SpecialCount({ n, user }: { n: number; user: boolean }) {
  if (!n) return null;
  const word = user ? 'cambiado' : 'quitado';
  return <>{`, ${n} ${word}${n === 1 ? '' : 's'}`}</>;
}

/** «Rol Coordinación: ver y editar», o el rol que lo bloquea. */
function UserSource({
  s,
  inh,
  who,
}: {
  s: Section;
  inh: ReturnType<typeof inherited>;
  who: string;
}) {
  const word = levelWord(s, inh.rank);
  if (inh.blocked)
    return (
      <span className="text-destructive font-bold">
        Bloqueado por el rol {inh.role}
      </span>
    );
  if (inh.role) return <>{`Rol ${inh.role}: ${word}`}</>;
  if (inh.from) return <>{`${inh.from.name}, solo ${who}: ${word}`}</>;
  return <>{`Sus roles no dicen nada: ${word}`}</>;
}

function RoleSource({
  own,
  hide,
  same,
  from,
  onClear,
}: {
  own: boolean;
  hide: boolean;
  same: boolean;
  from: string | undefined;
  onClear: () => void;
}) {
  if (!from || hide) return null;
  if (!own || same) return <>Igual que {from}</>;
  return (
    <>
      Distinto de {from}.{' '}
      <button
        type="button"
        onClick={onClear}
        className="text-foreground min-h-7 cursor-pointer px-1 font-bold underline underline-offset-3"
      >
        Igualar
      </button>
    </>
  );
}

function SpecialRow({
  p,
  section,
  catalog,
  subject,
  own,
  who,
  set,
}: RowProps & { p: Special; section: Section }) {
  const user = subject.kind === 'user';
  const level = own[p.id];
  const { off, on, blockedBy } = specialState(catalog, subject, own, p);
  const verb = VERBS[p.needs];

  let source: string;
  if (off) source = `Necesita ${verb} en ${section.name}`;
  else if (blockedBy) source = `Rol ${blockedBy}: no`;
  else if (!user && level === 'NONE') source = 'Quitado en este rol';
  else source = `Va con ${verb} en ${section.name}`;

  return (
    <li className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 px-3 py-2.5 @4xl:py-2 @4xl:pr-3.5 @4xl:pl-4.5">
      <div className="min-w-0 flex-[1_1_180px]">
        <div className="text-[15.5px] font-semibold">{p.name}</div>
        <div className="text-muted-foreground text-sm">{source}</div>
      </div>
      {user && (
        <Modes
          className="order-2 @4xl:order-none"
          label={`${p.name}, permiso de ${who}`}
          disabled={off}
          value={!level ? 'inherit' : level === 'NONE' ? 'deny' : 'set'}
          options={{ inherit: 'Heredar', set: 'Permitir', deny: 'Denegar' }}
          onPick={(m) =>
            set(
              p.id,
              m === 'inherit'
                ? null
                : specialLevelFor(subject, p.id, m === 'set'),
            )
          }
        />
      )}
      <Switch
        className="order-1 @4xl:order-none"
        on={on}
        tone={!level ? 'inherited' : level === 'NONE' ? 'denied' : 'own'}
        label={p.name}
        disabled={off}
        onChange={() => set(p.id, specialLevelFor(subject, p.id, !on))}
      />
    </li>
  );
}

type Mode = 'inherit' | 'set' | 'deny';

const MODE_ON: Record<Mode, string> = {
  inherit: 'border-[#a79d95] bg-card text-foreground',
  set: 'border-primary bg-primary-soft text-primary',
  deny: 'border-destructive bg-destructive/10 text-destructive',
};

/** Qué manda para esta persona: su rol, lo suyo o un no. */
function Modes({
  label,
  value,
  options,
  disabled,
  onPick,
  className,
}: {
  label: string;
  value: Mode;
  options: Record<Mode, string>;
  disabled?: boolean;
  onPick: (m: Mode) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('flex w-full gap-0.5 @4xl:w-auto', className)}
    >
      {(['inherit', 'set', 'deny'] as const).map((m) => {
        const on = value === m;
        return (
          <button
            key={m}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onPick(m)}
            className={cn(
              'min-h-10 flex-1 cursor-pointer rounded-full border px-3 text-[14.5px] disabled:cursor-default @4xl:flex-none',
              on && !disabled
                ? cn('font-extrabold', MODE_ON[m])
                : 'text-muted-foreground border-transparent font-semibold',
              !on && !disabled && 'hover:bg-secondary',
            )}
          >
            {options[m]}
          </button>
        );
      })}
    </div>
  );
}

export function PermissionsSkeleton() {
  return (
    <div className="flex gap-7">
      <Skeleton className="hidden h-96 w-[236px] rounded-[20px] lg:block" />
      <Skeleton className="h-96 flex-1 rounded-[20px]" />
    </div>
  );
}

export function PermissionsError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="bg-card flex flex-col items-start gap-3 rounded-[20px] border p-6">
      <p className="m-0 font-bold">No se han podido cargar los permisos</p>
      <p className="text-muted-foreground m-0 text-sm">
        Puede que tu cuenta no pueda verlos. Si crees que sí, inténtalo de
        nuevo.
      </p>
      <Button variant="outline" className="h-11" onClick={onRetry}>
        Reintentar
      </Button>
    </div>
  );
}
