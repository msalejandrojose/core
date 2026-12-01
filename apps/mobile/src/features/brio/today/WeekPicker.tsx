import { useEffect, useMemo, useState } from 'react';
import { planApi, type PlanDay, type PlanWeek } from '../plan/plan.api';
import { shiftDay, weekRange } from '../plan/plan-labels';
import { mondayOf } from '../progress/stats';
import { dayInMonth, monthCells, monthStart, shiftMonth } from './month';
import { weekDots } from './today-visuals';
import { Dot, WeekStrip } from './TodayVisuals';
import './week-picker.css';

type Mode = 'week' | 'month';

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/** «Diciembre 2026» (sin el «de» que pone el idioma). */
const monthTitle = (first: string) => {
  const name = new Date(`${first}T12:00:00Z`).toLocaleDateString('es-ES', { month: 'long', timeZone: 'UTC' });
  return `${name[0].toUpperCase()}${name.slice(1)} ${first.slice(0, 4)}`;
};

/** Los días de un mes (con su estado en el plan), bajando las semanas que lo cubren. */
function useMonthDays(first: string, enabled: boolean) {
  const [days, setDays] = useState<Map<string, PlanDay>>(new Map());
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setLoading(true);
    const last = shiftMonth(first, 1);
    const mondays: string[] = [];
    for (let m = mondayOf(first); m < last; m = shiftDay(m, 7)) mondays.push(m);
    Promise.all(mondays.map((m) => planApi.week(m).catch((): PlanWeek | null => null)))
      .then((weeks) => {
        if (!alive) return;
        const map = new Map<string, PlanDay>();
        for (const w of weeks) for (const d of w?.days ?? []) map.set(d.day, d);
        setDays(map);
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [first, enabled]);
  return { days, loading };
}

const Chevron = ({ dir }: { dir: 'left' | 'right' }) => (
  <svg
    aria-hidden="true"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
  </svg>
);

/**
 * La semana de Hoy, pero navegable: flechas para cambiar de semana y un
 * selector Semana/Mes. El mes enseña de un vistazo cada día (hecho, sin hacer,
 * planificado) y tocar un día lo abre debajo. No se puede ir al futuro: el
 * diario de un día que no ha llegado no existe.
 */
export function WeekPicker({
  week,
  today,
  selected,
  onSelect,
}: {
  week: PlanWeek | null;
  today: string;
  /** Día que se está viendo. */
  selected: string;
  onSelect: (day: string) => void;
}) {
  const [mode, setMode] = useState<Mode>('week');
  const [month, setMonth] = useState(() => monthStart(selected));
  const { days, loading } = useMonthDays(month, mode === 'month');

  // Al ver otro día (deslizando la rueda, por ejemplo) el mes sigue al día.
  useEffect(() => {
    setMonth((m) => (m.slice(0, 7) === selected.slice(0, 7) ? m : monthStart(selected)));
  }, [selected]);

  const from = week?.from ?? mondayOf(selected);
  const to = week?.to ?? shiftDay(from, 6);
  const thisMonth = monthStart(today);
  const cells = useMemo(() => monthCells(month), [month]);

  // Ir a otra semana/mes lleva al mismo día de la semana (o del mes), sin pasar de hoy.
  const clamp = (day: string) => (day > today ? today : day);
  const canNextWeek = shiftDay(from, 7) <= today;
  const canNextMonth = shiftMonth(month, 1) <= today;
  const goMonth = (delta: number) => {
    const next = shiftMonth(month, delta);
    setMonth(next);
    onSelect(dayInMonth(next, selected, today));
  };

  const dots = useMemo(() => {
    const list = cells.filter((c): c is string => !!c).map((c) => days.get(c));
    return weekDots(
      list.filter((d): d is PlanDay => !!d),
      today,
    );
  }, [cells, days, today]);
  const byDay = useMemo(() => new Map(dots.map((d) => [d.day, d])), [dots]);
  const count = (state: string) => dots.filter((d) => d.state === state).length;

  return (
    <section className="wpick" aria-label="Tu semana y tu mes">
      <div className="wpick__head">
        <div className="wpick__nav">
          <button
            type="button"
            className="rk-iconbtn"
            aria-label={mode === 'week' ? 'Semana anterior' : 'Mes anterior'}
            onClick={() => (mode === 'week' ? onSelect(shiftDay(selected, -7)) : goMonth(-1))}
          >
            <Chevron dir="left" />
          </button>
          <button
            type="button"
            className="wpick__title"
            disabled={mode === 'week' ? today >= from && today <= to : month === thisMonth}
            onClick={() => onSelect(today)}
          >
            <span>{mode === 'week' ? weekRange(from, to) : monthTitle(month)}</span>
            {(mode === 'week' ? !(today >= from && today <= to) : month !== thisMonth) ? <span className="wpick__back">Volver a hoy</span> : null}
          </button>
          <button
            type="button"
            className="rk-iconbtn"
            aria-label={mode === 'week' ? 'Semana siguiente' : 'Mes siguiente'}
            disabled={mode === 'week' ? !canNextWeek : !canNextMonth}
            onClick={() => (mode === 'week' ? onSelect(clamp(shiftDay(selected, 7))) : goMonth(1))}
          >
            <Chevron dir="right" />
          </button>
        </div>
        <button type="button" className="wpick__toggle" onClick={() => setMode(mode === 'week' ? 'month' : 'week')}>
          {mode === 'week' ? 'Ver mes' : 'Ver semana'}
        </button>
      </div>

      {mode === 'week' ? (
        week ? (
          <WeekStrip key={week.from} days={week.days} today={today} selected={selected} onSelect={onSelect} />
        ) : null
      ) : (
        <div className="wpick__expand">
          <div key={month} className={`wpick__month${loading ? ' is-loading' : ''}`} aria-busy={loading}>
            <div className="wpick__letters" aria-hidden="true">
              {LETTERS.map((l) => (
                <span key={l}>{l}</span>
              ))}
            </div>
            <div className="wpick__grid" role="group" aria-label={monthTitle(month)}>
              {cells.map((c, i) => {
                if (!c) return <span key={`b${i}`} />;
                const d = byDay.get(c);
                return (
                  <button
                    key={c}
                    type="button"
                    className={`wpick__cell${c === selected ? ' is-selected' : ''}${c === today ? ' is-today' : ''}`}
                    aria-pressed={c === selected}
                    aria-label={d ? `${Number(c.slice(8, 10))}, ${d.label}` : `${Number(c.slice(8, 10))}`}
                    disabled={c > today}
                    style={{ ['--c' as string]: i }}
                    onClick={() => onSelect(c)}
                  >
                    <span className="wpick__n">{Number(c.slice(8, 10))}</span>
                    {d ? <Dot d={d} /> : <span className="tv-week__dot is-free" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
            {!loading ? (
              <p className="wpick__sum">
                {count('done')} con entreno · {count('missed')} sin hacer · {count('planned') + count('today')} por hacer
              </p>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
