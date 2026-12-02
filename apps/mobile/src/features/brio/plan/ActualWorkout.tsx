import { useEffect, useState } from 'react';
import type { ActivitySession } from '../api';
import { formatNumber } from '../format';
import { perfApi } from '../performance/perf.api';
import { draftsFromSets, type DraftExercise } from '../sheets/workout-draft';
import { setsSummary } from './sets-summary';
import './plan.css';

/**
 * Lo que se hizo en un entreno de fuerza ya registrado: cada ejercicio con sus
 * series y pesos. Sale dentro de la sesión del plan, sin tener que abrir el entreno.
 */
export function ActualWorkout({ sessionId }: { sessionId: string }) {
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

  const workSets = drafts.reduce((n, d) => n + d.sets.filter((s) => !s.warmup).length, 0);
  const volume = drafts.reduce((v, d) => v + d.sets.filter((s) => !s.warmup).reduce((t, s) => t + Number(s.weight || 0) * Number(s.reps || 0), 0), 0);
  return (
    <section className="rk-section actual" aria-label="Lo que hiciste">
      <div className="rk-sechead">
        <h2>Lo que hiciste</h2>
        <span className="rk-row__sub">
          {drafts.length} {drafts.length === 1 ? 'ejercicio' : 'ejercicios'} · {workSets} series
          {volume > 0 ? ` · ${formatNumber(Math.round(volume), 0)} kg` : ''}
        </span>
      </div>
      <ul className="rk-list">
        {drafts.map((d, i) => (
          <li key={`${d.exerciseId}-${i}`} className="rk-row actual__row">
            <span className="rk-row__main">
              <span className="rk-row__title">{d.name}</span>
              <span className="rk-row__sub">{setsSummary(d)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
