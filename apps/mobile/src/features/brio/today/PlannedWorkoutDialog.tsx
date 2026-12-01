import { useEffect, useState } from 'react';
import { Link, useHistory } from 'react-router-dom';
import { toast } from '@/lib/toast';
import { fmtMinutes, LOAD_LABEL } from '../plan/plan-labels';
import type { PlannedSession } from '../plan/plan.api';
import { emptyWorkout } from '../live/live-workout';
import { useLiveStore } from '../live/live.store';
import { useRegisterStore } from '../register.store';
import { restLabel } from '../routines/supersets';
import { useStartRoutine } from '../routines/use-start-routine';
import { routinesApi, type Routine } from '../routines/routines.api';
import './planned-dialog.css';

/** Una línea por ejercicio de la rutina: «3 × 10 · 60 kg». */
function exerciseLine(e: Routine['exercises'][number]): string {
  if (e.measure !== 'REPS') return `${e.sets} ${e.sets === 1 ? 'serie' : 'series'}`;
  const reps = e.setPlan?.length ? e.setPlan.map((s) => s.reps).join('/') : String(e.reps);
  const kg = e.weightKg ? ` · ${String(e.weightKg).replace('.', ',')} kg` : '';
  return `${e.sets} × ${reps}${kg}`;
}

/**
 * Lo que toca entrenar, antes de empezar: el nombre, la duración, los
 * ejercicios de la rutina y dos botones, Empezar o Cancelar (por si se tocó
 * sin querer). Es una ventana centrada para no perder el foco.
 */
export function PlannedWorkoutDialog({ session, isToday, onClose }: { session: PlannedSession; isToday: boolean; onClose: () => void }) {
  const history = useHistory();
  const live = useLiveStore((s) => s.workout);
  const startLive = useLiveStore((s) => s.set);
  const openRegister = useRegisterStore((s) => s.open);
  const starter = useStartRoutine(onClose);
  const routineId = typeof session.structure?.routineId === 'string' ? session.structure.routineId : null;
  // `null`: sin rutina o no cargada; `undefined`: cargando.
  const [routine, setRoutine] = useState<Routine | null | undefined>(routineId ? undefined : null);

  useEffect(() => {
    if (!routineId) return;
    let alive = true;
    routinesApi
      .get(routineId)
      .then((r) => alive && setRoutine(r))
      .catch(() => alive && setRoutine(null));
    return () => {
      alive = false;
    };
  }, [routineId]);

  const gym = session.kind === 'STRENGTH';
  const meta = [
    `Carga ${LOAD_LABEL[session.load].toLowerCase()}`,
    session.plannedDurationMin ? fmtMinutes(session.plannedDurationMin) : null,
    session.plannedDistanceM ? `${(session.plannedDistanceM / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} km` : null,
    session.startTime,
  ].filter(Boolean);

  function start() {
    // Gimnasio con rutina: el entreno en directo con sus pesos.
    if (gym && routine) {
      void starter.start(routine);
      return;
    }
    // Gimnasio sin rutina (o ya con uno en curso): el directo, vacío o el que hay.
    if (gym && isToday) {
      if (live) toast.info('Ya tienes un entreno en curso', 'Termínalo o descártalo antes de empezar otro.');
      else startLive(emptyWorkout(session.title));
      onClose();
      history.push('/tabs/today/entreno');
      return;
    }
    // El resto (o otro día): se registra a mano con la rutina ya elegida.
    onClose();
    openRegister('activity', undefined, { routineId });
  }

  return (
    <div
      className="pwd"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwd-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !starter.busy) onClose();
      }}
    >
      <section className="pwd__card">
        <span className="pwd__kicker">{isToday ? 'Hoy entrenas' : 'Tocaba entrenar'}</span>
        <h2 id="pwd-title" className="pwd__title">
          {session.title}
        </h2>
        <p className="pwd__meta">{meta.join(' · ')}</p>

        {routineId ? (
          routine === undefined ? (
            <div className="pwd__loading" aria-busy="true" aria-label="Cargando la rutina" />
          ) : routine ? (
            <ul className="pwd__list" aria-label={`Ejercicios de ${routine.name}`}>
              {routine.exercises.map((e) => (
                <li key={e.exerciseId}>
                  <span className="pwd__ex">{e.name}</span>
                  <span className="pwd__sets">{exerciseLine(e)}</span>
                </li>
              ))}
            </ul>
          ) : null
        ) : session.notes ? (
          <p className="pwd__notes">{session.notes}</p>
        ) : null}
        {routine && routine.exercises[0]?.restSec ? <p className="pwd__hint">Descanso habitual: {restLabel(routine.exercises[0].restSec)}</p> : null}

        <div className="pwd__actions">
          <button type="button" className="rk-btn pwd__start" disabled={starter.busy || routine === undefined} onClick={start}>
            {gym && isToday ? 'Empezar entreno' : 'Registrar entreno'}
          </button>
          <button type="button" className="rk-textbtn pwd__cancel" disabled={starter.busy} onClick={onClose}>
            Cancelar
          </button>
        </div>
        <Link to={`/tabs/entrenos/plan/sesion/${session.day}?s=${session.id}`} className="pwd__more" onClick={onClose}>
          Ver o editar la sesión
        </Link>
      </section>
    </div>
  );
}
