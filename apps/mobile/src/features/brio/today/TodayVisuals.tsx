import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useIonViewDidEnter } from '@ionic/react';
import { Link } from 'react-router-dom';
import { ActivityIcon } from '../ui/activity-icons';
import { activityLook } from '../ui/activity-look';
import type { DayTotals } from '../api';
import { formatDuration, formatNumber } from '../format';
import { pendingSessions, type PlanDay, type PlannedSession } from '../plan/plan.api';
import { LOAD_LABEL, fmtMinutes } from '../plan/plan-labels';
import { Chevron, Icon } from '../ui/kit';
import { macroBars, weekDots, type DayRing, type WeekDot } from './today-visuals';
import { doneWorkoutFacts, type DoneWorkoutInfo } from './done-workout';
import { SwipeRow } from './SwipeRow';
import './today-visuals.css';

/** Número que sube desde 0 hasta `target` al aparecer (y al volver a pasar `run`). */
function useCountUp(target: number, run: number, ms = 900): number {
  const [value, setValue] = useState(target);
  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || typeof requestAnimationFrame === 'undefined') {
      setValue(target);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run, ms]);
  return value;
}

/** Gramos de un macro: cuentan hacia arriba al cargar el día. */
function MacroValue({ grams, target, run }: { grams: number; target: number | null; run: number }) {
  const shown = useCountUp(grams, run);
  return (
    <span className="tv-macro__value">
      {shown}
      {target ? `/${target}` : ''} g
    </span>
  );
}

/** Anillos concéntricos (de fuera a dentro), estilo «actividad» de iOS. */
function Rings({ rings, size }: { rings: DayRing[]; size: number }) {
  const stroke = 11;
  const gap = 3;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" className="tv-rings__svg">
      {rings.map((r, i) => {
        const radius = 54 - i * (stroke + gap);
        const c = 2 * Math.PI * radius;
        // Más de una vuelta se queda en una vuelta llena: el texto dice el resto.
        const dash = Math.min(1, r.ratio) * c;
        return (
          <g key={r.key}>
            <circle cx="60" cy="60" r={radius} fill="none" stroke={r.soft} strokeWidth={stroke} />
            {dash > 0.5 ? (
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke={r.color}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={`${dash} ${c}`}
                transform="rotate(-90 60 60)"
                className="tv-rings__arc"
                style={{ ['--c' as string]: c, ['--i' as string]: i }}
              />
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

/** Tarjeta del día: tres anillos con su leyenda y las barras de macros. */
export function DayRingsCard({
  rings,
  totals,
  targets,
}: {
  rings: DayRing[];
  totals: DayTotals;
  targets: { proteinG: number | null; carbsG: number | null; fatG: number | null };
}) {
  const macros = macroBars(totals, targets);
  // Los anillos y los macros se vuelven a «cargar» al entrar en la pantalla.
  const [run, setRun] = useState(0);
  const lastRun = useRef(0);
  useEffect(() => {
    lastRun.current = Date.now();
  }, []);
  useIonViewDidEnter(() => {
    if (Date.now() - lastRun.current < 1500) return;
    lastRun.current = Date.now();
    setRun((r) => r + 1);
  });
  return (
    <Link to="/tabs/today/comida" className="tv-card tv-rings" aria-label="Tu día: comida, entreno y pasos. Abrir comida.">
      <div className="tv-rings__top" key={run}>
        <Rings rings={rings} size={112} />
        <ul className="tv-rings__legend">
          {rings.map((r, i) => (
            <li key={r.key} style={{ ['--i' as string]: i }}>
              <span className="tv-rings__dot" style={{ background: r.color }} aria-hidden="true" />
              <span className="tv-rings__label">{r.label}</span>
              <span className="tv-rings__value">{r.value}</span>
            </li>
          ))}
        </ul>
        <Chevron />
      </div>
      <div className="tv-macros" key={`m${run}`}>
        {macros.map((m, i) => (
          <div key={m.key} className="tv-macro" style={{ ['--i' as string]: i }}>
            <span className="tv-macro__label">{m.label}</span>
            <span className="tv-macro__bar" aria-hidden="true">
              <span style={{ transform: `scaleX(${Math.min(1, m.ratio)})`, background: m.color }} />
            </span>
            <MacroValue grams={m.grams} target={m.target} run={run} />
          </div>
        ))}
      </div>
    </Link>
  );
}

/**
 * Punto de un día: lleno con el icono del deporte si entrenaste (el «check»),
 * vacío con el icono de lo planificado si no, y sin icono en descanso o sin plan.
 */
export function Dot({ d }: { d: WeekDot }) {
  const look = d.sport ? activityLook(d.sport) : null;
  const done = d.state === 'done';
  return (
    <span
      className={`tv-week__dot is-${d.state}${d.isToday ? ' is-now' : ''}${look ? ' has-icon' : ''}`}
      style={look ? ({ '--sport': look.color } as CSSProperties) : undefined}
      aria-hidden="true"
    >
      {look ? (
        <Icon d={look.path} size={15} stroke={2.3} />
      ) : done ? (
        <svg width="14" height="14" viewBox="0 0 24 24">
          <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
      {done && look ? (
        <span className="tv-week__tick">
          <svg width="8" height="8" viewBox="0 0 24 24">
            <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      ) : null}
      {d.extra ? <span className="tv-week__extra">+{d.extra}</span> : null}
    </span>
  );
}

/** Tira de la semana del plan: un punto por día (hecho, falló, planificado, descanso). */
export function WeekStrip({
  days,
  today,
  selected,
  onSelect,
}: {
  days: PlanDay[];
  today: string;
  /** Día que se está viendo; con `onSelect`, la tira sirve para cambiar de día. */
  selected?: string;
  onSelect?: (day: string) => void;
}) {
  const dots = weekDots(days, today);
  if (!dots.length) return null;
  if (onSelect) {
    return (
      <div className="tv-week" role="group" aria-label="Elegir día de la semana">
        {dots.map((d) => (
          <button
            key={d.day}
            type="button"
            className={`tv-week__day tv-week__pick${d.isToday ? ' is-today' : ''}${d.day === selected ? ' is-selected' : ''}`}
            aria-pressed={d.day === selected}
            aria-label={d.label}
            disabled={d.day > today}
            onClick={() => onSelect(d.day)}
          >
            <span className="tv-week__letter">{d.letter}</span>
            <Dot d={d} />
          </button>
        ))}
      </div>
    );
  }
  return (
    <Link to="/tabs/entrenos/plan" className="tv-week" aria-label={`Tu semana. ${dots.map((d) => d.label).join(', ')}. Abrir plan.`}>
      {dots.map((d) => (
        <span key={d.day} className={`tv-week__day${d.isToday ? ' is-today' : ''}`}>
          <span className="tv-week__letter">{d.letter}</span>
          <Dot d={d} />
        </span>
      ))}
    </Link>
  );
}

/**
 * El entreno de hoy en grande: lo planificado (con su botón para empezarlo),
 * lo ya hecho o el día de descanso. Sin plan para hoy no sale.
 */
export interface DoneWorkout {
  id: string;
  name: string;
  kind: string;
  /** Código del tipo (`football_7`, `padel`…), para su icono. */
  code?: string | null;
  durationSec: number;
  kcal: number;
  /** Abre el entreno para verlo entero y editarlo. */
  to?: string;
  /** Detalle que se enseña al tocar la fila: hora, datos y notas. */
  info?: DoneWorkoutInfo;
}

/**
 * Un entreno de la lista: tocar lo abre (datos y descripción) y deslizar a la
 * izquierda deja borrarlo.
 */
function DoneRow({ w, onDelete }: { w: DoneWorkout; onDelete?: (w: DoneWorkout) => void }) {
  const [open, setOpen] = useState(false);
  const facts = w.info ? doneWorkoutFacts(w.info) : [];
  const notes = w.info?.notes?.trim();
  const panelId = `tv-done-${w.id}`;
  const head = (
    <button
      type="button"
      className={`tv-done-list__row${open ? ' is-open' : ''}`}
      aria-expanded={open}
      aria-controls={panelId}
      onClick={() => setOpen((x) => !x)}
    >
      <ActivityIcon code={w.code} kind={w.kind} name={w.name} />
      <span className="tv-done-list__name">{w.name}</span>
      <span className="tv-done-list__meta">
        {formatDuration(w.durationSec)} · {formatNumber(Math.round(w.kcal))} kcal
      </span>
      <span className="tv-done-list__chev" aria-hidden="true">
        <Chevron />
      </span>
    </button>
  );
  return (
    <li>
      {onDelete ? <SwipeRow onDelete={() => onDelete(w)}>{head}</SwipeRow> : head}
      {open ? (
        <div id={panelId} className="tv-done-list__detail">
          {facts.length ? (
            <span className="tv-done-list__facts">
              {facts.map((f) => (
                <span key={f} className="tv-workout__chip">
                  {f}
                </span>
              ))}
            </span>
          ) : null}
          <p className={`tv-done-list__notes${notes ? '' : ' is-empty'}`}>{notes || 'Sin descripción.'}</p>
          <div className="tv-done-list__actions">
            {w.to ? (
              <Link to={w.to} className="tv-done-list__edit">
                Ver y editar
              </Link>
            ) : null}
            {onDelete ? (
              <button type="button" className="tv-done-list__delete" onClick={() => onDelete(w)}>
                Eliminar
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </li>
  );
}

export function TodayWorkoutCard({
  day,
  onStart,
  onPlanned,
  doneMinutes,
  done = [],
  isToday = true,
  onDelete,
}: {
  /** Borrar un entreno de la lista (deslizando a la izquierda o desde su detalle). */
  onDelete?: (w: DoneWorkout) => void;
  day: PlanDay | null;
  /** «Añadir otro entreno»: registrar uno cualquiera. */
  onStart: () => void;
  /** Tocar una sesión planificada: ver qué toca y empezarla o cancelar. */
  onPlanned: (session: PlannedSession) => void;
  doneMinutes: number;
  /** Otro día: los textos hablan de «ese día» y no se ofrece empezar lo planificado. */
  isToday?: boolean;
  /** Entrenos registrados hoy (puede haber varios: fútbol y gimnasio, p. ej.). */
  done?: DoneWorkout[];
}) {
  const planned: PlannedSession | null = day?.planned ?? null;
  const pending = pendingSessions(day);
  // Sesiones ya cumplidas a mano o por un entreno (la primera da el título si no hay lista).
  const doneSession = day?.sessions?.find((x) => x.status === 'DONE') ?? null;
  const hasDone = done.length > 0 || day?.status === 'DONE' || !!day?.actual || !!doneSession;
  // Entrenos sin plan también cuentan (un pádel improvisado, por ejemplo).
  if (!hasDone && !pending.length && (!day || !planned)) return null;

  const doneBlock = hasDone ? (
    done.length > 1 ? (
      <section className="tv-card tv-workout is-done is-stack" aria-labelledby="tv-done">
        <div className="tv-workout__done-head">
          <span id="tv-done" className="tv-workout__kicker">
            {isToday ? 'Hoy has entrenado' : 'Entrenaste'} {done.length} veces
          </span>
          <span className="tv-workout__total">
            {fmtMinutes(doneMinutes)} · {formatNumber(Math.round(done.reduce((t, w) => t + w.kcal, 0)))} kcal
          </span>
        </div>
        <ul className="tv-done-list">
          {done.map((w) => (
            <DoneRow key={w.id} w={w} onDelete={onDelete} />
          ))}
        </ul>
        <button type="button" className="tv-workout__another" onClick={onStart}>
          + Añadir otro entreno
        </button>
      </section>
    ) : (
      <section className="tv-card tv-workout is-done is-stack">
        <Link
          to={done[0]?.to ?? (day ? `/tabs/entrenos/plan/sesion/${day.day}` : '/tabs/entrenos/plan')}
          className="tv-workout__done"
        >
          <span className="tv-workout__check" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24">
              <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="rk-row__main">
            <span className="tv-workout__kicker">{isToday ? 'Entreno de hoy hecho' : 'Entreno hecho'}</span>
            <span className="tv-workout__title">{done[0]?.name ?? day?.actual?.title ?? doneSession?.title ?? planned?.title ?? 'Entreno'}</span>
            <span className="tv-workout__meta">
              {done[0]
                ? formatDuration(done[0].durationSec)
                : day?.actual
                  ? formatDuration(day.actual.durationSec)
                  : doneMinutes
                    ? `${doneMinutes} min`
                    : 'Buen trabajo'}
            </span>
          </span>
          <Chevron />
        </Link>
        <button type="button" className="tv-workout__another" onClick={onStart}>
          + Añadir otro entreno
        </button>
      </section>
    )
  ) : null;

  // Día de descanso (solo si no hay nada más que enseñar).
  if (!hasDone && !pending.length && planned && day && planned.load === 'REST') {
    return (
      <Link to={`/tabs/entrenos/plan/sesion/${day.day}`} className="tv-card tv-workout is-rest">
        <span className="rk-row__main">
          <span className="tv-workout__kicker">{isToday ? 'Hoy descansas' : 'Día de descanso'}</span>
          <span className="tv-workout__title">{planned.title}</span>
          <span className="tv-workout__meta">Recuperar también es entrenar.</span>
        </span>
        <Chevron />
      </Link>
    );
  }

  // Cada sesión pendiente en su tarjeta: tocarla abre qué toca, con Empezar o Cancelar.
  const pendingBlocks = pending.map((p) => {
    const meta = [
      `Carga ${LOAD_LABEL[p.load].toLowerCase()}`,
      p.plannedDurationMin ? fmtMinutes(p.plannedDurationMin) : null,
      p.plannedDistanceM ? `${(p.plannedDistanceM / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} km` : null,
    ].filter(Boolean);
    return (
      <section key={p.id} className="tv-card tv-workout" aria-label={p.title}>
        <span className="tv-workout__kicker">
          {isToday ? 'Hoy entrenas' : 'Tocaba entrenar'}
          {p.startTime ? ` · ${p.startTime}` : ''}
        </span>
        <span className="tv-workout__title">{p.title}</span>
        <span className="tv-workout__chips">
          {meta.map((m) => (
            <span key={m} className="tv-workout__chip">
              {m}
            </span>
          ))}
        </span>
        <div className="tv-workout__actions">
          <button type="button" className="tv-workout__start" onClick={() => onPlanned(p)}>
            {isToday && p.kind === 'STRENGTH' ? 'Empezar entreno' : 'Registrar entreno'}
          </button>
          <Link to={`/tabs/entrenos/plan/sesion/${p.day}?s=${p.id}`} className="tv-workout__more">
            Ver sesión
          </Link>
        </div>
      </section>
    );
  });

  if (!doneBlock && pendingBlocks.length === 1) return pendingBlocks[0];
  return (
    <>
      {doneBlock}
      {pendingBlocks}
      {pendingBlocks.length && !doneBlock ? (
        <button type="button" className="tv-workout__another tv-workout__another--solo" onClick={onStart}>
          + Añadir otro entreno
        </button>
      ) : null}
    </>
  );
}
