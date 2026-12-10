import { useEffect, useRef, useState } from 'react';
import { useHistory } from 'react-router-dom';
import { IonContent, IonItem, IonLabel, IonPage, IonReorder, IonReorderGroup } from '@ionic/react';
import { toast } from '@/lib/toast';
import { brioApi, isApiError, type Effort } from '../api';
import { useBrioStore } from '../brio.store';
import { tapSuccess } from '../haptics';
import { selectOnFocus } from '../ui/select-on-focus';
import { MUSCLE_NAME } from '../performance/labels';
import { perfApi, type ExerciseAnalysis } from '../performance/perf.api';
import { ExercisePickerSheet } from '../routines/ExercisePicker';
import { GuideButton } from '../exercise-guide/GuideButton';
import { useExerciseGuide } from '../exercise-guide/use-exercise-guide';
import { routinesApi } from '../routines/routines.api';
import { BackLink, NavRow, Segmented, SectionHeader } from '../ui/kit';
import {
  addExercise,
  addRest,
  addSet,
  clock,
  linkWithNext,
  setRest,
  addLadderRound,
  doneSummary,
  editSet,
  isExerciseDone,
  isHybrid,
  liveUnits,
  markRecord,
  repSets,
  moveExercise,
  nextPending,
  plannedSummary,
  previousAsSet,
  isAssisted,
  nextToDo,
  type LiveWorkout,
  previousSetAt,
  previousSetLabel,
  progress,
  removeExercise,
  removeLastSet,
  routineFromWorkout,
  skipRest,
  toLogBody,
  toggleSet,
  tidyWeights,
  toggleWarmup,
  workNumber,
} from './live-workout';
import { REST_OPTIONS, closesRound, linkedWithNext, restLabel, supersetLetter } from '../routines/supersets';
import { LADDER_REST_OPTIONS, LADDER_RUNG_REST_SEC, LADDER_TIP, ladderRounds } from '../routines/ladder';
import type { Measure } from '../performance/perf.api';
import { cancelRestEnd, scheduleRestEnd } from '../reminders/reminders.native';
import { previousSetsApi } from './live.api';
import { detectRecords, muscleLoad, recordForSet, type ExerciseBest } from './records';
import { WorkoutSummary, type WorkoutSummaryData } from './WorkoutSummary';
import { useLiveStore } from './live.store';
import { useNow } from './useNow';
import '../sheets/sheets.css';
import '../routines/routines.css';
import './live.css';

const LEVELS: { value: Effort; label: string }[] = [
  { value: 'LIGHT', label: 'Suave' },
  { value: 'MODERATE', label: 'Normal' },
  { value: 'VIGOROUS', label: 'Duro' },
];

function Num({
  label,
  value,
  onChange,
  decimal,
  time,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  decimal?: boolean;
  time?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="live__num">
      <span className="rk-visually-hidden">{label}</span>
      <input
        type="text"
        inputMode={decimal ? 'decimal' : 'numeric'}
        value={value}
        placeholder={placeholder ?? '—'}
        // Al entrar se selecciona todo: cambiar un peso es teclear encima.
        onFocus={selectOnFocus}
        onChange={(e) => onChange(e.target.value.replace(time ? /[^0-9:]/g : /[^0-9.,]/g, ''))}
      />
    </label>
  );
}

/** Lo mejor que habías hecho en un ejercicio (de su análisis de fuerza); null si es la primera vez. */
function toBest(a: ExerciseAnalysis | null): ExerciseBest | null {
  if (!a || !a.sessions) return null;
  return {
    heaviestKg: a.heaviestKg,
    bestSet: a.bestSet ? { weightKg: a.bestSet.weightKg, reps: a.bestSet.reps } : null,
    maxReps: a.history.length ? Math.max(...a.history.map((h) => h.maxReps)) : null,
    lightestKg: a.lightestKg ?? null,
  };
}

/** Ejercicio que toca ahora (el actual si le quedan series; si no, el siguiente pendiente), para el aviso de fin de descanso. */
function nextExerciseName(w: LiveWorkout): string | null {
  const t = nextToDo(w);
  return t ? w.exercises[t.exercise].name : null;
}

type Column = 'weight' | 'reps' | 'distance' | 'time' | 'cal';
const COLUMN_LABEL: Record<Column, string> = {
  weight: 'kg',
  reps: 'Reps',
  distance: 'Metros',
  time: 'Tiempo',
  cal: 'Cal',
};

/** Qué se apunta en cada serie según cómo se mide el ejercicio. */
function columnsFor(measure: Measure, bodyweight: boolean): Column[] {
  const kg: Column[] = bodyweight ? [] : ['weight'];
  switch (measure) {
    case 'DISTANCE':
      return [...kg, 'distance', 'time'];
    case 'TIME':
      return [...kg, 'time'];
    case 'CALORIES':
      return ['cal', 'time'];
    default:
      return ['weight', 'reps'];
  }
}

/**
 * Entrenar en Brío: la rutina serie a serie. Cada serie se marca al hacerla
 * (con sus kg y repeticiones reales), arranca el descanso y, al terminar, se
 * guarda como entreno enlazado con la rutina.
 */
export default function LiveWorkoutPage() {
  const history = useHistory();
  const workout = useLiveStore((s) => s.workout);
  const update = useLiveStore((s) => s.update);
  const setWorkout = useLiveStore((s) => s.set);
  const refreshDay = useBrioStore((s) => s.refreshDay);
  const now = useNow();
  /** Ficha del ejercicio («Cómo se hace») sin salir del entreno. */
  const guide = useExerciseGuide({ prefetch: true });
  const [picking, setPicking] = useState(false);
  const [finishing, setFinishing] = useState(false);
  // «Finalizar entreno» tocado en la Live Activity: se abre directamente la ventana de terminar.
  const finishRequested = useLiveStore((st) => st.finishRequested);
  const clearFinish = useLiveStore((st) => st.clearFinish);
  useEffect(() => {
    if (!finishRequested) return;
    setFinishing(true);
    clearFinish();
  }, [finishRequested, clearFinish]);
  const [effort, setEffort] = useState<Effort>('MODERATE');
  const [updateRoutine, setUpdateRoutine] = useState(true);
  const [saving, setSaving] = useState(false);
  /** Resumen al terminar (récords y músculos); mientras está, ya no hay entreno en curso. */
  const [summary, setSummary] = useState<WorkoutSummaryData | null>(null);
  /** Modo de ordenar ejercicios arrastrando. */
  const [ordering, setOrdering] = useState(false);
  /** Lo mejor de antes de hoy en cada ejercicio, para dar la medalla al batir una marca en directo. */
  const [bests, setBests] = useState<Map<string, ExerciseBest | null>>(() => new Map());
  const askedBests = useRef(new Set<string>());
  const medalSeq = useRef(0);
  /** Medalla que se enseña un momento al batir una marca. */
  const [medal, setMedal] = useState<{ id: number; name: string; detail: string } | null>(null);

  /** Ejercicio con el selector de descanso abierto. */
  const [restOpen, setRestOpen] = useState<number | null>(null);
  const restWasRunning = useRef(false);
  /** Ejercicios hechos que se han vuelto a desplegar (por `exerciseId-índice`). */
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());
  const cards = useRef(new Map<number, HTMLElement>());

  // Notificación al acabar el descanso, para cuando la app esté en segundo plano.
  // Lo mejor de cada ejercicio (una vez cada uno), para detectar marcas mientras entrenas.
  useEffect(() => {
    for (const e of workout?.exercises ?? []) {
      if (e.measure !== 'REPS' || askedBests.current.has(e.exerciseId)) continue;
      askedBests.current.add(e.exerciseId);
      perfApi
        .exerciseHistory(e.exerciseId, 'all')
        .then((r) => setBests((m) => new Map(m).set(e.exerciseId, toBest(r.analysis))))
        .catch(() => undefined);
    }
  }, [workout?.exercises]);
  // La medalla se retira sola.
  useEffect(() => {
    if (!medal) return;
    const t = window.setTimeout(() => setMedal(null), 2800);
    return () => window.clearTimeout(t);
  }, [medal]);

  // Pesos con muchos decimales (de una conversión de unidades): se ordenan al abrir el entreno.
  useEffect(() => {
    if (workout && tidyWeights(workout) !== workout) update(tidyWeights);
  }, [workout, update]);
  const restUntil = workout?.restUntil ?? null;
  const nextName = workout ? nextExerciseName(workout) : null;
  useEffect(() => {
    if (restUntil) void scheduleRestEnd(new Date(restUntil), nextName);
    else void cancelRestEnd();
  }, [restUntil, nextName]);

  // Vibración al acabar el descanso (si la pantalla está delante).
  const resting = !!workout?.restUntil && workout.restUntil > now;
  useEffect(() => {
    if (restWasRunning.current && !resting && workout?.restUntil) void tapSuccess();
    restWasRunning.current = resting;
  }, [resting, workout?.restUntil]);

  if (summary) return <WorkoutSummary data={summary} onClose={() => history.replace('/tabs/today')} />;

  if (!workout) {
    return (
      <IonPage>
        <IonContent>
          <div className="rk-screen">
            <NavRow back={<BackLink label="Hoy" fallback="/tabs/today" />} />
            <p className="rk-note">No hay ningún entreno en curso. Empieza uno desde + → Entreno, eligiendo una rutina.</p>
          </div>
        </IonContent>
      </IonPage>
    );
  }

  const p = progress(workout);

  async function finish() {
    if (!workout) return;
    setSaving(true);
    // La misma píldora pasa de «Guardando…» al resultado.
    const t = toast.progress('Guardando entreno…', `${workout.name} · ${p.done} ${p.done === 1 ? 'serie' : 'series'}`);
    try {
      // Lo mejor de antes de hoy, para detectar récords, y los músculos de cada ejercicio.
      const [types, bestsList, catalog] = await Promise.all([
        brioApi.activityTypes(),
        Promise.all(
          workout.exercises.map((e) =>
            e.measure === 'REPS'
              ? perfApi
                  .exerciseHistory(e.exerciseId, 'all')
                  .then((r) => toBest(r.analysis))
                  .catch(() => null)
              : Promise.resolve(null),
          ),
        ),
        perfApi.exercises().catch(() => []),
      ]);
      // Con carrera, remo, trineo… cuenta como híbrido (más gasto que pesas).
      const strength =
        (isHybrid(workout) ? types.find((t) => t.code === 'hybrid') : undefined) ??
        types.find((t) => t.code === 'strength') ??
        types.find((t) => t.kind === 'STRENGTH');
      if (!strength) throw new Error('Sin tipo de fuerza');
      const session = await brioApi.logActivity(toLogBody(workout, strength.id, effort));
      if (updateRoutine && workout.routineId) {
        try {
          const r = await routinesApi.get(workout.routineId);
          const body = routineFromWorkout(r, workout);
          if (body) await routinesApi.update(r.id, body);
        } catch {
          toast.warning('Entreno guardado', 'No se pudieron guardar los cambios en la rutina.');
        }
      }
      const bests = new Map(workout.exercises.map((e, i) => [e.exerciseId, bestsList[i]] as const));
      const records = detectRecords(workout, bests);
      const load = muscleLoad(workout, new Map(catalog.map((c) => [c.id, c.muscles] as const)));
      const data: WorkoutSummaryData = {
        name: workout.name,
        minutes: Math.max(1, Math.round((now - workout.startedAt) / 60000)),
        sets: p.done,
        volumeKg: p.volumeKg,
        kcal: session.kcalBurned ?? null,
        records,
        load,
      };
      setWorkout(null);
      void cancelRestEnd();
      await refreshDay();
      setFinishing(false);
      toast.dismiss(t.id);
      setSummary(data);
    } catch (e) {
      if (isApiError(e) && e.code === 'BRIO_WEIGHT_UNKNOWN') {
        toast.dismiss(t.id);
        toast.warning('Falta tu peso', 'Regístralo para poder calcular las calorías del entreno.');
      } else {
        t.error('No se pudo guardar', isApiError(e) ? e.message : 'Tus series siguen aquí.', {
          action: { label: 'Reintentar', run: () => void finish() },
        });
      }
    } finally {
      setSaving(false);
    }
  }

  function discard() {
    setWorkout(null);
    void cancelRestEnd();
    toast.info('Entreno descartado');
    history.replace('/tabs/today');
  }

  const groups = workout.exercises.map((x) => x.group);
  const units = liveUnits(workout.exercises);
  // Lo hecho sube arriba (plegado salvo que se despliegue) y lo pendiente queda
  // debajo, con solo el ejercicio en el que estás desplegado: así pasar de uno
  // a otro es un toque y no un scroll larguísimo. Solo cambia cómo se ve: el
  // orden guardado es el de la rutina.
  const unitDone = (u: number[]) => u.every((i) => isExerciseDone(workout.exercises[i]));
  const doneUnits = units.filter(unitDone);
  const todoUnits = units.filter((u) => !unitDone(u));
  const unitKey = (u: number[]) => u.map((i) => `${workout.exercises[i].exerciseId}-${i}`).join('+');
  // El bloque activo: donde estás (el último ejercicio marcado) o el primero pendiente.
  const activeUnit = todoUnits.find((u) => workout.focus !== undefined && u.includes(workout.focus)) ?? todoUnits[0];
  const setExpanded = (key: string, open: boolean) =>
    setExpandedKeys((cur) => {
      const next = new Set(cur);
      if (open) next.add(key);
      else next.delete(key);
      return next;
    });

  function toggle(i: number, k: number) {
    if (!workout) return;
    const wasDone = workout.exercises[i].sets[k].done;
    if (!wasDone) void tapSuccess();
    const after = toggleSet(workout, i, k);
    update((w) => toggleSet(w, i, k));
    if (!wasDone) {
      // ¿Marca personal? La medalla va en la serie y sale un aviso con confeti de haptics.
      const e = after.exercises[i];
      const kind = recordForSet(e, k, bests.get(e.exerciseId));
      if (kind) {
        const v = repSets(e).find((x) => x.k === k)!;
        update((w) => markRecord(w, i, k, kind));
        void tapSuccess();
        const kg = `${String(v.weightKg).replace('.', ',')} kg`;
        const detail = kind === 'reps' ? `${v.reps} repeticiones` : `${kg} × ${v.reps}${kind === 'weight' ? ' · peso máximo' : ' · mejor 1RM'}`;
        medalSeq.current += 1;
        setMedal({ id: medalSeq.current, name: e.name, detail });
      }
      const unit = units.find((u) => u.includes(i))!;
      if (unit.every((j) => isExerciseDone(after.exercises[j]))) {
        // Bloque terminado: se pliega arriba y la pantalla baja al siguiente pendiente.
        setExpanded(unitKey(unit), false);
        const target = nextPending(after, unit[unit.length - 1]);
        if (target !== null) {
          window.setTimeout(() => cards.current.get(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
        }
      }
    }
  }

  /** Fila plegada de un bloque: nombre y resumen; al tocarla se despliega. */
  const folded = (u: number[], isDone: boolean) => {
    const names = u.map((i) => workout.exercises[i].name).join(' + ');
    const summary = u.map((i) => (isDone ? doneSummary(workout.exercises[i]) : plannedSummary(workout.exercises[i]))).join(' · ');
    const key = unitKey(u);
    return (
      <button
        key={key}
        type="button"
        ref={(el) => {
          if (el) cards.current.set(u[0], el);
          else cards.current.delete(u[0]);
        }}
        className={`live__folded${isDone ? '' : ' is-pending'}`}
        aria-label={`${names}, ${isDone ? `hecho: ${summary}` : `pendiente: ${summary}`}. Toca para desplegarlo.`}
        onClick={() => setExpanded(key, true)}
      >
        <span className="live__folded-check" aria-hidden="true">
          {isDone ? '✓' : u.length > 1 ? supersetLetter(workout.exercises[u[0]].group!) : u[0] + 1}
        </span>
        <span className="live__folded-text">
          <span className="live__folded-name">{names}</span>
          <span className="live__folded-meta">{summary}</span>
        </span>
        <span className="live__folded-chev" aria-hidden="true">
          ›
        </span>
      </button>
    );
  };

  /** Cabecera de columnas de un ejercicio (Serie, Anterior, kg, Reps…). */
  const columnsOf = (i: number) => {
    const e = workout.exercises[i];
    const hasPrev = !!e.previous?.sets.length;
    const cols = columnsFor(e.measure, e.bodyweight);
    const grid = {
      // El peso lleva más sitio que lo demás: «102,5» tiene que verse entero.
      gridTemplateColumns: `32px ${hasPrev ? '62px ' : ''}${cols.map((c) => (c === 'weight' ? 'minmax(0, 1.35fr)' : 'minmax(0, 1fr)')).join(' ')} 42px`,
    };
    return { e, hasPrev, cols, grid };
  };

  const headRow = (i: number, first = 'Serie') => {
    const { e, hasPrev, cols, grid } = columnsOf(i);
    return (
      <>
        <div className="live__sets-head" style={grid}>
          <span aria-hidden="true">{first}</span>
          {hasPrev ? <span aria-hidden="true">Anterior</span> : null}
          {cols.map((c) => (
            <span key={c} aria-hidden="true">
              {c === 'weight' && e.bodyweight ? (isAssisted(e) ? 'Ayuda' : 'Lastre') : COLUMN_LABEL[c]}
            </span>
          ))}
          <span aria-hidden="true" />
        </div>
      </>
    );
  };

  /**
   * Una serie de un ejercicio. En una superserie lleva su letra («A1», «A2») en vez del
   * número de serie: la ronda ya dice cuál es y el nombre está arriba, una sola vez.
   */
  const setRow = (i: number, k: number, badge?: string) => {
    const { e, hasPrev, cols, grid } = columnsOf(i);
    const s = e.sets[k];
    const p = previousSetAt(e, k);
    const prevText = p ? previousSetLabel(p, e.measure, e.bodyweight, isAssisted(e)) : null;
    const n = workNumber(e, k);
    const name = n === null ? 'Calentamiento' : `Serie ${n}`;
    return (
      <div key={`${i}-${k}`} className="live__set-wrap">
        <div className={`live__set${s.done ? ' is-done' : ''}${s.warmup ? ' is-warmup' : ''}${s.pr ? ' has-pr' : ''}`} style={grid}>
          {badge ? (
            <span className="live__ss-badge live__ss-badge--row" role="img" aria-label={`${e.name}, ${name}`}>
              {badge}
            </span>
          ) : (
            <button
              type="button"
              className="live__set-n"
              aria-pressed={!!s.warmup}
              aria-label={s.warmup ? 'Serie de calentamiento. Toca para contarla como serie de trabajo.' : `Serie ${n}. Toca para marcarla como calentamiento.`}
              disabled={s.done}
              onClick={() => update((w) => toggleWarmup(w, i, k))}
            >
              {s.pr ? '🏅' : (n ?? 'C')}
            </button>
          )}
          {hasPrev ? (
            p && prevText ? (
              <button
                type="button"
                className="live__prev"
                disabled={s.done}
                aria-label={`La última vez: ${prevText}. Toca para copiarlo en ${name.toLowerCase()}.`}
                onClick={() => update((w) => editSet(w, i, k, previousAsSet(p, e.measure)))}
              >
                {prevText}
              </button>
            ) : (
              <span className="live__prev is-empty" aria-hidden="true">
                —
              </span>
            )
          ) : null}
          {cols.map((c) => (
            <Num
              key={c}
              label={`${e.name}, ${name}, ${COLUMN_LABEL[c]}`}
              value={s[c]}
              decimal={c === 'weight'}
              time={c === 'time'}
              placeholder={c === 'time' ? 'm:ss' : undefined}
              onChange={(v) => update((w) => editSet(w, i, k, { [c]: v }))}
            />
          ))}
          <button
            type="button"
            className="live__check"
            aria-pressed={s.done}
            aria-label={s.done ? `${e.name}, ${name} hecha. Toca para desmarcarla.` : `Marcar ${e.name}, ${name.toLowerCase()} como hecha`}
            onClick={() => toggle(i, k)}
          >
            ✓
          </button>
        </div>
      </div>
    );
  };

  /** Pie de un ejercicio: añadir/quitar serie y descanso (en superserie, solo el último del grupo lo lleva). */
  const footRow = (i: number, opts: { sets: boolean; rest: boolean }) => {
    const e = workout.exercises[i];
    const last = e.sets[e.sets.length - 1];
    const ladder = e.method === 'LADDER';
    return (
      <>
        <div className="live__ex-foot">
          <span className="live__sets-btns">
            {opts.sets ? (
              <>
                <button
                  type="button"
                  className="rk-textbtn"
                  disabled={ladder && e.sets.length >= 20}
                  onClick={() => update((w) => (ladder ? addLadderRound(w, i) : addSet(w, i)))}
                >
                  {ladder ? 'Añadir escalera' : 'Añadir serie'}
                </button>
                {e.sets.length > 1 && !last.done ? (
                  <button type="button" className="live__minus" aria-label="Quitar la última serie" onClick={() => update((w) => removeLastSet(w, i))}>
                    −
                  </button>
                ) : null}
              </>
            ) : null}
          </span>
          {opts.rest ? (
            <button type="button" className="rk-textbtn live__rest-btn" aria-expanded={restOpen === i} onClick={() => setRestOpen((x) => (x === i ? null : i))}>
              {ladder ? 'Entre escaleras' : 'Descanso'}: {restLabel(e.restSec)}
            </button>
          ) : (
            <span className="live__rest-note">Sin descanso: sigue con el siguiente</span>
          )}
        </div>
        {restOpen === i ? (
          <div className="routine__rest-options live__rest-options" role="group" aria-label={`Descanso de ${e.name}`}>
            {(ladder ? LADDER_REST_OPTIONS : REST_OPTIONS).map((sec) => (
              <button
                key={sec}
                type="button"
                className="workout__chip routine__rest-chip"
                aria-pressed={(e.restSec ?? 0) === sec}
                onClick={() => {
                  update((w) => setRest(w, i, sec));
                  setRestOpen(null);
                }}
              >
                {sec ? restLabel(sec) : 'Nada'}
              </button>
            ))}
          </div>
        ) : null}
      </>
    );
  };

  /** Botón de enlazar con el siguiente ejercicio de la rutina (solo si va justo debajo). */
  const linkBtn = (i: number) => (
    <button
      type="button"
      className={`routine__link${linkedWithNext(groups, i) ? ' is-on' : ''}`}
      aria-pressed={linkedWithNext(groups, i)}
      onClick={() => update((w) => linkWithNext(w, i))}
    >
      {linkedWithNext(groups, i) ? '⛓ En superserie con el siguiente · separar' : '＋ Superserie con el siguiente'}
    </button>
  );

  /** Un ejercicio suelto, desplegado. */
  const single = (i: number, isDone: boolean, linkNext: boolean) => {
    const e = workout.exercises[i];
    const key = unitKey([i]);
    return (
      <div
        key={key}
        ref={(el) => {
          if (el) cards.current.set(i, el);
          else cards.current.delete(i);
        }}
        className="live__card"
      >
        <section className="rk-list live__exercise" aria-label={e.name}>
          <div className="rk-row live__ex-head">
            <span className="rk-row__main">
              <span className="rk-row__title">{e.name}</span>
              {e.muscles ? <span className="rk-row__sub">{e.muscles}</span> : null}
            </span>
            <GuideButton name={e.name} onClick={() => guide.open(e.exerciseId)} />
            {isDone || units.length > 1 ? (
              <button type="button" className="rk-textbtn" onClick={() => setExpanded(key, false)}>
                Plegar
              </button>
            ) : null}
            {!isDone ? (
              <button type="button" className="rk-textbtn" onClick={() => update((w) => removeExercise(w, i))}>
                Quitar
              </button>
            ) : null}
          </div>
          {e.method === 'LADDER' ? (
            <p className="live__ladder-note">
              Escalera · {LADDER_RUNG_REST_SEC} s entre peldaños y {restLabel(e.restSec)} al acabar cada escalera.
              {e.sets.some((x) => x.done) ? null : ` ${LADDER_TIP}`}
            </p>
          ) : null}
          {headRow(i)}
          {e.method === 'LADDER'
            ? ladderRounds(e.sets.map((x) => (x.warmup ? 0 : Number(x.reps) || 0))).map((round, r) => (
                <div key={r} className="live__round" role="group" aria-label={`Escalera ${r + 1}`}>
                  <span className="live__round-label">Escalera {r + 1}</span>
                  {round.map((k) => setRow(i, k))}
                </div>
              ))
            : e.sets.map((_, k) => setRow(i, k))}
          {footRow(i, { sets: true, rest: closesRound(groups, i) })}
        </section>
        {linkNext ? linkBtn(i) : null}
      </div>
    );
  };

  /** Una superserie: sus ejercicios mezclados serie a serie (A1, B1, A1, B2…), todo junto. */
  const superset = (u: number[], isDone: boolean, linkNext: boolean) => {
    const key = unitKey(u);
    const g = workout.exercises[u[0]].group!;
    const rounds = Math.max(...u.map((i) => workout.exercises[i].sets.length));
    const sameCols = u.every((i) => columnsOf(i).cols.join() === columnsOf(u[0]).cols.join() && columnsOf(i).hasPrev === columnsOf(u[0]).hasPrev);
    const last = u[u.length - 1];
    return (
      <div
        key={key}
        ref={(el) => {
          if (el) cards.current.set(u[0], el);
          else cards.current.delete(u[0]);
        }}
        className="live__card"
      >
        <section className="rk-list live__exercise is-superset" aria-label={`Superserie ${supersetLetter(g)}`}>
          <div className="live__ss-top">
            <span className="live__ss-title">Superserie {supersetLetter(g)}</span>
            {isDone || units.length > 1 ? (
              <button type="button" className="rk-textbtn" onClick={() => setExpanded(key, false)}>
                Plegar
              </button>
            ) : null}
          </div>
          <div className="live__ss-head">
            {u.map((i, n) => (
              <span key={i} className="live__ss-ex">
                <span className="live__ss-badge" aria-hidden="true">
                  {supersetLetter(g)}
                  {n + 1}
                </span>
                <span className="live__ss-name">{workout.exercises[i].name}</span>
                <GuideButton name={workout.exercises[i].name} onClick={() => guide.open(workout.exercises[i].exerciseId)} />
              </span>
            ))}
          </div>
          {sameCols ? headRow(u[0], '') : null}
          {/* Cada ronda: una serie de cada ejercicio, una debajo de otra. Al acabar la ronda se descansa. */}
          {Array.from({ length: rounds }, (_, k) => (
            <div key={k} className="live__round" role="group" aria-label={`Ronda ${k + 1}`}>
              <span className="live__round-label">Ronda {k + 1}</span>
              {u.map((i, n) => (workout.exercises[i].sets[k] ? setRow(i, k, `${supersetLetter(g)}${n + 1}`) : null))}
            </div>
          ))}
          <div className="live__ss-foot">
            <span className="live__sets-btns">
              <button type="button" className="rk-textbtn" onClick={() => update((w) => u.reduce((acc, i) => addSet(acc, i), w))}>
                Añadir serie
              </button>
              {u.every((i) => workout.exercises[i].sets.length > 1 && !workout.exercises[i].sets[workout.exercises[i].sets.length - 1].done) ? (
                <button
                  type="button"
                  className="live__minus"
                  aria-label="Quitar la última serie de cada ejercicio"
                  onClick={() => update((w) => u.reduce((acc, i) => removeLastSet(acc, i), w))}
                >
                  −
                </button>
              ) : null}
            </span>
            <button
              type="button"
              className="rk-textbtn live__rest-btn"
              aria-expanded={restOpen === last}
              onClick={() => setRestOpen((x) => (x === last ? null : last))}
            >
              Descanso: {restLabel(workout.exercises[last].restSec)}
            </button>
          </div>
          {restOpen === last ? footRestOptions(last) : null}
        </section>
        {linkNext ? linkBtn(last) : null}
      </div>
    );
  };

  const footRestOptions = (i: number) => {
    const e = workout.exercises[i];
    return (
      <div className="routine__rest-options live__rest-options" role="group" aria-label={`Descanso de ${e.name}`}>
        {REST_OPTIONS.map((sec) => (
          <button
            key={sec}
            type="button"
            className="workout__chip routine__rest-chip"
            aria-pressed={(e.restSec ?? 0) === sec}
            onClick={() => {
              update((w) => setRest(w, i, sec));
              setRestOpen(null);
            }}
          >
            {sec ? restLabel(sec) : 'Nada'}
          </button>
        ))}
      </div>
    );
  };

  /** Un bloque, plegado o desplegado según toque. */
  const unit = (u: number[], isDone: boolean, active: boolean) => {
    const open = active || expandedKeys.has(unitKey(u));
    if (!open) return folded(u, isDone);
    const last = u[u.length - 1];
    const linkNext =
      !isDone && last + 1 < workout.exercises.length && !unitDone([last + 1]) && units.find((x) => x[0] === last + 1)?.length === 1 && u.length === 1;
    return u.length > 1 ? superset(u, isDone, false) : single(u[0], isDone, linkNext);
  };

  return (
    <IonPage>
      <IonContent>
        <div className="rk-screen live">
          <NavRow
            back={<BackLink label="Hoy" fallback="/tabs/today" />}
            actions={
              <>
                {workout.exercises.length > 1 ? (
                  <button type="button" className="rk-textbtn" aria-pressed={ordering} onClick={() => setOrdering((x) => !x)}>
                    {ordering ? 'Listo' : 'Ordenar'}
                  </button>
                ) : null}
                <button type="button" className="rk-textbtn rk-textbtn--strong" onClick={() => setFinishing(true)}>
                  Terminar
                </button>
              </>
            }
          />
          <header className="live__head">
            <h1 className="live__title">{workout.name}</h1>
            <div className="live__stats" aria-live="off">
              <span>
                <strong>{clock(now - workout.startedAt)}</strong> tiempo
              </span>
              <span>
                <strong>
                  {p.done}/{p.total}
                </strong>{' '}
                series
              </span>
              {p.volumeKg || !p.distanceM ? (
                <span>
                  <strong>{p.volumeKg.toLocaleString('es-ES')}</strong> kg
                </span>
              ) : null}
              {p.distanceM ? (
                <span>
                  <strong>
                    {(p.distanceM / 1000).toLocaleString('es-ES', {
                      maximumFractionDigits: 2,
                    })}
                  </strong>{' '}
                  km
                </span>
              ) : null}
            </div>
          </header>

          {ordering ? (
            <>
              <p className="rk-note live__order-note">Arrastra el asa de cada ejercicio para cambiar el orden. Las superseries se rehacen según queden.</p>
              <IonReorderGroup
                disabled={false}
                className="live__reorder"
                onIonItemReorder={(ev) => {
                  const { from, to } = ev.detail;
                  // El orden lo lleva el estado: el DOM no se toca.
                  ev.detail.complete(false);
                  update((w) => moveExercise(w, from, to));
                }}
              >
                {workout.exercises.map((e, i) => (
                  <IonItem key={`${e.exerciseId}-${i}`} lines="full" className="live__reorder-item">
                    <IonLabel>
                      <h2>{e.name}</h2>
                      <p>
                        {isExerciseDone(e) ? doneSummary(e) : plannedSummary(e)}
                        {e.group ? ` · Superserie ${supersetLetter(e.group)}` : ''}
                      </p>
                    </IonLabel>
                    <IonReorder slot="end" />
                  </IonItem>
                ))}
              </IonReorderGroup>
            </>
          ) : (
            <>
              {doneUnits.length > 0 ? (
                <>
                  <SectionHeader
                    id="hechos"
                    action={
                      <span className="live__group-count">
                        {doneUnits.flat().length} de {workout.exercises.length}
                      </span>
                    }
                  >
                    Hechos
                  </SectionHeader>
                  <div className="live__done" role="group" aria-labelledby="hechos">
                    {doneUnits.map((u) => unit(u, true, false))}
                  </div>
                  {todoUnits.length ? <SectionHeader id="por-hacer">Por hacer</SectionHeader> : null}
                </>
              ) : null}

              {todoUnits.map((u) => unit(u, false, u === activeUnit))}
              {doneUnits.length > 0 && todoUnits.length === 0 ? <p className="live__all-done">Todo hecho. Añade otro ejercicio o pulsa Terminar.</p> : null}

              <>
                <ExercisePickerSheet
                  isOpen={picking}
                  exclude={workout.exercises.map((e) => e.exerciseId)}
                  onCancel={() => setPicking(false)}
                  onPick={(ex) => {
                    setPicking(false);
                    const base = {
                      exerciseId: ex.id,
                      name: ex.name,
                      bodyweight: ex.isBodyweight,
                      measure: ex.measure ?? 'REPS',
                      muscles: ex.muscles
                        .filter((m) => m.weight >= 1)
                        .map((m) => MUSCLE_NAME[m.muscle] ?? m.muscle)
                        .join(', '),
                      restSec: (ex.measure ?? 'REPS') === 'REPS' ? 90 : null,
                    };
                    void previousSetsApi
                      .get([ex.id])
                      .then((prev) => update((w) => addExercise(w, base, prev[0] ?? null)))
                      .catch(() => update((w) => addExercise(w, base, null)));
                  }}
                />
                <button type="button" className="routine__add-btn live__add-ex" onClick={() => setPicking(true)}>
                  Añadir ejercicio
                </button>
              </>
            </>
          )}
        </div>

        {finishing ? (
          <div
            className="live__modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fin"
            onClick={(e) => {
              if (e.target === e.currentTarget && !saving) setFinishing(false);
            }}
          >
            <section className="live__modal-card live__finish">
              <h2 id="fin" className="live__modal-title">
                Terminar entreno
              </h2>
              <p className="rk-note">
                {p.done
                  ? `${p.done} series hechas en ${clock(now - workout.startedAt)}. Solo se guardan las marcadas con ✓.`
                  : 'Aún no has marcado ninguna serie: se guardará solo el tiempo.'}
              </p>
              <Segmented label="Cómo ha ido" value={effort} onChange={setEffort} options={LEVELS} />
              {workout.routineId ? (
                <button type="button" className="rk-row conn__toggle live__toggle" aria-pressed={updateRoutine} onClick={() => setUpdateRoutine((x) => !x)}>
                  <span className="rk-row__main">
                    <span className="rk-row__title">Guardar los cambios en la rutina</span>
                    <span className="rk-row__sub">Ejercicios, series, repeticiones y pesos: la próxima vez empezará como hoy</span>
                  </span>
                  <span className={`live__tick${updateRoutine ? ' is-on' : ''}`} aria-hidden="true">
                    ✓
                  </span>
                </button>
              ) : null}
              <button type="button" className="rk-btn live__save" disabled={saving} onClick={() => void finish()}>
                {saving ? 'Guardando…' : 'Guardar entreno'}
              </button>
              <div className="live__finish-more">
                <button type="button" className="rk-textbtn" disabled={saving} onClick={() => setFinishing(false)}>
                  Seguir entrenando
                </button>
                <button type="button" className="rk-textbtn live__discard" disabled={saving} onClick={discard}>
                  Descartar
                </button>
              </div>
            </section>
          </div>
        ) : null}

        {resting ? (
          <div className="live__rest" role="timer" aria-live="polite">
            <span className="live__rest-label">Descanso</span>
            <strong className="live__rest-time">{clock(workout.restUntil! - now)}</strong>
            <span
              className="live__rest-bar"
              style={{
                width: `${Math.max(0, Math.min(100, ((workout.restUntil! - now) / ((workout.restFor ?? 1) * 1000)) * 100))}%`,
              }}
              aria-hidden="true"
            />
            <button type="button" onClick={() => update((w) => addRest(w, 15))}>
              +15 s
            </button>
            <button type="button" onClick={() => update(skipRest)}>
              Saltar
            </button>
          </div>
        ) : null}
        {medal ? (
          <div key={medal.id} className="live__medal" role="status" aria-live="polite">
            <span className="live__medal-icon" aria-hidden="true">
              🏅
            </span>
            <strong className="live__medal-title">¡Nuevo récord!</strong>
            <span className="live__medal-name">{medal.name}</span>
            <span className="live__medal-detail">{medal.detail}</span>
          </div>
        ) : null}
        {guide.sheet}
      </IonContent>
    </IonPage>
  );
}
