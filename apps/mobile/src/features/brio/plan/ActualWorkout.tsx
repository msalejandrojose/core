import { useEffect, useState } from 'react';
import type { ActivitySession } from '../api';
import { formatNumber } from '../format';
import { GuideButton } from '../exercise-guide/GuideButton';
import { useExerciseGuide } from '../exercise-guide/use-exercise-guide';
import { perfApi } from '../performance/perf.api';
import { draftsFromSets, type DraftExercise } from '../sheets/workout-draft';
import './plan.css';

/**
 * Lo que se hizo en un entreno de fuerza ya registrado: cada ejercicio con sus
 * series y pesos. Sale dentro de la sesión del plan, sin tener que abrir el entreno.
 */
export function ActualWorkout({ sessionId }: { sessionId: string }) {
  // La ficha de cada ejercicio (animación, músculos y cómo se hace) se abre encima, sin salir.
  const guide = useExerciseGuide();
  const [state, setState] = useState<{ session: ActivitySession; drafts: DraftExercise[] } | 'error' | null>(null);

  useEffect(() => {
    let alive = true;
    setState(null);
    Promise.all([perfApi.session(sessionId), perfApi.exercises()])
      .then(([session, catalog]) => alive && setState({ session, drafts: draftsFromSets(session.sets ?? [], catalog) }))
      .catch(() => alive && setState('error'));
    return () => {
      alive = false;
    };
  }, [sessionId]);

  if (state === null) return <p className="rk-note">Cargando lo que hiciste…</p>;
  if (state === 'error') return null;
  const { session, drafts } = state;

  if (!drafts.length) {
    const facts = [
      session.distanceM ? `${formatNumber(session.distanceM / 1000, 1)} km` : null,
      session.avgHeartRate ? `${session.avgHeartRate} ppm de media` : null,
      session.rpe ? `RPE ${session.rpe}` : null,
    ].filter(Boolean);
    return facts.length ? <p className="rk-note">{facts.join(' · ')}</p> : null;
  }

  const kgOf = (d: DraftExercise) => d.sets.filter((s) => !s.warmup).reduce((t, s) => t + Number(s.weight || 0) * Number(s.reps || 0), 0);
  const workSets = drafts.reduce((n, d) => n + d.sets.filter((s) => !s.warmup).length, 0);
  const volume = drafts.reduce((v, d) => v + kgOf(d), 0);
  const stats: { n: string; label: string }[] = [
    { n: String(drafts.length), label: drafts.length === 1 ? 'ejercicio' : 'ejercicios' },
    { n: String(workSets), label: 'series' },
    ...(volume > 0 ? [{ n: formatNumber(Math.round(volume), 0), label: 'kg movidos' }] : []),
  ];
  return (
    <section className="rk-section actual" aria-label="Lo que hiciste">
      <div className="rk-sechead">
        <h2>Lo que hiciste</h2>
      </div>
      <div className="actual__stats">
        {stats.map((x) => (
          <div key={x.label} className="actual__stat">
            <strong>{x.n}</strong>
            <span>{x.label}</span>
          </div>
        ))}
      </div>
      <div className="actual__cards">
        {drafts.map((d, i) => {
          const work = d.sets.filter((s) => !s.warmup);
          const top = work.length > 1 ? work.reduce((b, s) => (Number(s.weight) > Number(b.weight) ? s : b), work[0]) : null;
          // Solo se marca la más pesada si de verdad destaca (no si todas pesan lo mismo).
          const best = top && Number(top.weight) > 0 && work.some((s) => Number(s.weight) < Number(top.weight)) ? top : null;
          const vol = kgOf(d);
          let n = 0;
          return (
            <section key={`${d.exerciseId}-${i}`} className="actual__card" aria-label={d.name}>
              <header className="actual__head">
                <span className="actual__name">{d.name}</span>
                <GuideButton name={d.name} onClick={() => guide.open(d.exerciseId)} />
                <span className="actual__meta">
                  {work.length} {work.length === 1 ? 'serie' : 'series'}
                  {vol > 0 ? ` · ${formatNumber(Math.round(vol), 0)} kg` : ''}
                </span>
              </header>
              <div className="actual__row actual__row--head" aria-hidden="true">
                <span>Serie</span>
                <span>{d.bodyweight ? 'Lastre' : 'kg'}</span>
                <span>Reps</span>
                <span />
              </div>
              {d.sets.map((set, k) => {
                if (!set.warmup) n += 1;
                const kg = Number(set.weight);
                return (
                  <div key={k} className={`actual__row${set.warmup ? ' is-warmup' : ''}${set === best ? ' is-best' : ''}`}>
                    <span className="actual__n" aria-label={set.warmup ? 'Calentamiento' : `Serie ${n}`}>
                      {set.warmup ? 'C' : n}
                    </span>
                    <span className="actual__val">{kg > 0 ? formatNumber(kg, Number.isInteger(kg) ? 0 : 1) : '—'}</span>
                    <span className="actual__val">{set.reps}</span>
                    <span className="actual__tick" aria-label="Hecha">
                      ✓
                    </span>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
      {guide.sheet}
    </section>
  );
}
