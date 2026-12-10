import { useEffect, useRef, useState } from 'react';
import { useHistory } from 'react-router-dom';
import { IonActionSheet, IonContent, IonModal, IonPage } from '@ionic/react';
import { toast } from '@/lib/toast';
import { brioApi, isApiError, type Effort } from '../api';
import { useBrioStore } from '../brio.store';
import { tapSuccess } from '../haptics';
import { MUSCLE_NAME } from '../performance/labels';
import { perfApi, type Exercise, type ExerciseAnalysis } from '../performance/perf.api';
import { ExercisePickerSheet } from '../routines/ExercisePicker';
import { GuideButton } from '../exercise-guide/GuideButton';
import { useExerciseGuide } from '../exercise-guide/use-exercise-guide';
import { routinesApi } from '../routines/routines.api';
import { BackLink, NavRow, Segmented, SectionHeader, SheetBar } from '../ui/kit';
import { SWIPE_TO_CLOSE } from '../sheets/swipe';
import {
  addExercise,
  addRest,
  addSet,
  clock,
  linkWithNext,
  setRest,
  type LiveExercise,
  addLadderRound,
  doneSummary,
  editSet,
  isExerciseDone,
  isHybrid,
  liveUnits,
  markRecord,
  repSets,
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
import { REST_OPTIONS, closesRound, restLabel, supersetLetter } from '../routines/supersets';
import { LADDER_REST_OPTIONS, LADDER_RUNG_REST_SEC, LADDER_TIP, ladderRounds } from '../routines/ladder';
import type { Measure } from '../performance/perf.api';
import { cancelRestEnd, scheduleRestEnd } from '../reminders/reminders.native';
import { exerciseNotesApi, previousSetsApi } from './live.api';
import { Keypad } from './Keypad';
import { DragList, type DragItem } from './DragList';
import {
  addWarmups,
  alternatives,
  applyWeight,
  canWarmUp,
  dropExercise,
  hasWeight,
  suggestWeight,
  swapExercise,
  unlinkExercise,
  weightStep,
} from './smart';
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

/**
 * Un valor de la serie. No abre el teclado del sistema: abre el del entreno
 * (más grande, con ±2,5 e «igual que la anterior»).
 */
function Num({ label, value, placeholder, active, onOpen }: { label: string; value: string; placeholder?: string; active: boolean; onOpen: () => void }) {
  return (
    <span className="live__num">
      <button
        type="button"
        className={`live__num-btn${value ? '' : ' is-empty'}${active ? ' is-active' : ''}`}
        aria-label={`${label}: ${value || 'vacío'}`}
        aria-expanded={active}
        onClick={onOpen}
      >
        {value || placeholder || '—'}
      </button>
    </span>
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

/** Para el teclado: qué teclas lleva cada columna y cuánto sube el ±. */
const KEYPAD_KIND: Record<Column, 'decimal' | 'int' | 'time'> = { weight: 'decimal', reps: 'int', distance: 'int', time: 'time', cal: 'int' };
const columnStep = (c: Column, value: string): number | undefined =>
  c === 'weight' ? weightStep(Number(value.replace(',', '.')) || 0) : c === 'reps' || c === 'cal' ? 1 : c === 'distance' ? 100 : undefined;

/** Repeticiones en reserva tras una serie: 0 = al fallo. */
const RIR_OPTIONS = ['0', '1', '2', '3'] as const;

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
  /** Casilla abierta en el teclado del entreno; `fresh`: la próxima tecla sustituye el valor. */
  const [kp, setKp] = useState<{ i: number; k: number; col: Column; fresh: boolean } | null>(null);
  /** Última serie marcada, para preguntar cuántas te quedaban. */
  const [rirFor, setRirFor] = useState<{ i: number; k: number } | null>(null);
  /** Menú ⋯ de un ejercicio, y la hoja de cambiarlo por otro parecido. */
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [swapFor, setSwapFor] = useState<number | null>(null);
  const [catalog, setCatalog] = useState<Exercise[] | null>(null);
  /** Tus notas por ejercicio, y la que estás escribiendo. */
  const [notes, setNotes] = useState<Map<string, string>>(() => new Map());
  const askedNotes = useRef(new Set<string>());
  const [noteDraft, setNoteDraft] = useState<{ exerciseId: string; text: string } | null>(null);
  /** Ejercicio que llega levantado al modo ordenar (pulsación larga). */
  const [lift, setLift] = useState<number | null>(null);
  const longPress = useRef<{ timer: number; y: number } | null>(null);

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
  // Tus notas de cada ejercicio (una vez cada uno).
  useEffect(() => {
    const ids = (workout?.exercises ?? []).map((e) => e.exerciseId).filter((id) => !askedNotes.current.has(id));
    if (!ids.length) return;
    ids.forEach((id) => askedNotes.current.add(id));
    exerciseNotesApi
      .get(ids)
      .then((list) =>
        setNotes((m) => {
          const next = new Map(m);
          list.forEach((n) => next.set(n.exerciseId, n.note));
          return next;
        }),
      )
      .catch(() => undefined);
  }, [workout?.exercises]);
  // Entreno libre recién empezado: directo a elegir ejercicios.
  const emptyStart = !!workout && workout.exercises.length === 0;
  useEffect(() => {
    if (emptyStart) setPicking(true);
  }, [emptyStart]);
  // Con el teclado abierto, la casilla que editas queda a la vista encima de él.
  const kpKey = kp ? `${kp.i}-${kp.k}-${kp.col}` : null;
  useEffect(() => {
    if (!kpKey) return;
    const t = window.setTimeout(() => document.querySelector('.live__num-btn.is-active')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    return () => window.clearTimeout(t);
  }, [kpKey]);
  // El catálogo, solo cuando hace falta (cambiar por uno parecido).
  useEffect(() => {
    if (swapFor === null || catalog) return;
    perfApi
      .exercises()
      .then(setCatalog)
      .catch(() => setCatalog([]));
  }, [swapFor, catalog]);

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
    setRirFor(!wasDone ? { i, k } : null);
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

  /** Teclado: siguiente casilla de la serie y, al acabar la fila, la serie de abajo. */
  function kpNext() {
    if (!kp || !workout) return;
    const cols = columnsFor(workout.exercises[kp.i].measure, workout.exercises[kp.i].bodyweight);
    const c = cols.indexOf(kp.col);
    if (c < cols.length - 1) setKp({ ...kp, col: cols[c + 1], fresh: true });
    else if (kp.k + 1 < workout.exercises[kp.i].sets.length) setKp({ ...kp, k: kp.k + 1, col: cols[0], fresh: true });
    else setKp(null);
  }

  /** «Igual que la anterior»: lo de la serie de arriba o, en la primera, lo de la última vez. */
  function kpSame() {
    if (!kp || !workout) return;
    const e = workout.exercises[kp.i];
    const above = e.sets[kp.k - 1];
    if (above) {
      const { weight, reps, distance, time, cal } = above;
      update((w) => editSet(w, kp.i, kp.k, { weight, reps, distance, time, cal }));
    } else {
      const p = previousSetAt(e, kp.k);
      if (p) update((w) => editSet(w, kp.i, kp.k, previousAsSet(p, e.measure)));
    }
    setKp({ ...kp, fresh: true });
  }

  /** «Serie hecha» desde el teclado: la marca y pasa a la siguiente pendiente del ejercicio. */
  function kpDone() {
    if (!kp || !workout) return;
    const e = workout.exercises[kp.i];
    if (!e.sets[kp.k].done) toggle(kp.i, kp.k);
    const next = e.sets.findIndex((s, y) => y > kp.k && !s.done);
    setKp(next >= 0 ? { ...kp, k: next, col: columnsFor(e.measure, e.bodyweight)[0], fresh: true } : null);
  }

  /** Mantener pulsado un ejercicio lo levanta para moverlo (abre ordenar con él cogido). */
  const pressToLift = (i: number) => {
    const stop = () => {
      if (longPress.current) window.clearTimeout(longPress.current.timer);
      longPress.current = null;
    };
    return {
      onPointerDown: (ev: React.PointerEvent) => {
        if ((ev.target as HTMLElement).closest('button:not(.live__folded)')) return;
        stop();
        const timer = window.setTimeout(() => {
          longPress.current = null;
          void tapSuccess();
          setKp(null);
          setLift(i);
          setOrdering(true);
        }, 450);
        longPress.current = { timer, y: ev.clientY };
      },
      // Si se desplaza la pantalla, no era una pulsación larga.
      onPointerMove: (ev: React.PointerEvent) => {
        if (longPress.current && Math.abs(ev.clientY - longPress.current.y) > 8) stop();
      },
      onPointerUp: stop,
      onPointerCancel: stop,
      onContextMenu: (ev: React.MouseEvent) => ev.preventDefault(),
    };
  };

  /** Añade los elegidos en el buscador (con lo de la última vez), sueltos o juntos en superserie. */
  function addPicked(list: Exercise[], asSuperset: boolean) {
    setPicking(false);
    const bases = list.map((ex) => ({
      exerciseId: ex.id,
      name: ex.name,
      bodyweight: ex.isBodyweight,
      measure: ex.measure ?? 'REPS',
      muscles: ex.muscles
        .filter((m) => m.weight >= 1)
        .map((m) => MUSCLE_NAME[m.muscle] ?? m.muscle)
        .join(', '),
      restSec: (ex.measure ?? 'REPS') === 'REPS' ? 90 : null,
    }));
    const add = (prev: (LiveExercise['previous'] | undefined)[]) =>
      update((w) => {
        const from = w.exercises.length;
        let out = bases.reduce((acc, b, n) => addExercise(acc, b, prev[n] ?? null), w);
        if (asSuperset && bases.length >= 2) {
          const g = Math.max(0, ...out.exercises.map((e) => e.group ?? 0)) + 1;
          out = { ...out, exercises: out.exercises.map((e, j) => (j >= from ? { ...e, group: g } : e)) };
        }
        return out;
      });
    void previousSetsApi
      .get(list.map((e) => e.id))
      .then((prev) => add(list.map((e) => prev.find((p) => p.exerciseId === e.id))))
      .catch(() => add([]));
  }

  /** Cambia un ejercicio por otro parecido, con lo que hiciste la última vez en el nuevo. */
  function swapTo(i: number, ex: Exercise) {
    setSwapFor(null);
    const next = {
      exerciseId: ex.id,
      name: ex.name,
      bodyweight: ex.isBodyweight,
      measure: ex.measure ?? 'REPS',
      muscles: ex.muscles
        .filter((m) => m.weight >= 1)
        .map((m) => MUSCLE_NAME[m.muscle] ?? m.muscle)
        .join(', '),
    };
    void previousSetsApi
      .get([ex.id])
      .then((prev) => update((w) => swapExercise(w, i, next, prev[0] ?? null)))
      .catch(() => update((w) => swapExercise(w, i, next, null)));
  }

  async function saveNote() {
    if (!noteDraft) return;
    const { exerciseId, text } = noteDraft;
    setNoteDraft(null);
    setNotes((m) => {
      const next = new Map(m);
      if (text.trim()) next.set(exerciseId, text.trim());
      else next.delete(exerciseId);
      return next;
    });
    try {
      await exerciseNotesApi.save(exerciseId, text);
    } catch {
      toast.warning('No se pudo guardar la nota', 'Inténtalo otra vez en un momento.');
    }
  }

  /** Sugerencia de peso y nota del ejercicio, dentro de su tarjeta. */
  const extras = (i: number) => {
    const e = workout.exercises[i];
    const sug = e.sets.some((x) => x.done && !x.warmup) ? null : suggestWeight(e);
    const note = notes.get(e.exerciseId);
    const editing = noteDraft?.exerciseId === e.exerciseId;
    return (
      <>
        {sug && !hasWeight(e, sug.kg) ? (
          <div className={`live__hint${sug.progress ? ' is-up' : ''}`}>
            <span className="live__hint-text">
              <strong>Hoy: {String(sug.kg).replace('.', ',')} kg.</strong> {sug.why}
            </span>
            <button type="button" onClick={() => update((w) => applyWeight(w, i, sug.kg))}>
              Usar
            </button>
          </div>
        ) : null}
        {editing ? (
          <div className="live__note-edit">
            <label className="rk-visually-hidden" htmlFor={`note-${i}`}>
              Nota de {e.name}
            </label>
            <textarea
              id={`note-${i}`}
              autoFocus
              maxLength={300}
              placeholder="Agarre estrecho, banco en la 3…"
              value={noteDraft.text}
              onChange={(ev) => setNoteDraft({ exerciseId: e.exerciseId, text: ev.target.value })}
            />
            <div>
              <button type="button" className="rk-textbtn" onClick={() => setNoteDraft(null)}>
                Cancelar
              </button>
              <button type="button" className="rk-textbtn rk-textbtn--strong" onClick={() => void saveNote()}>
                Guardar nota
              </button>
            </div>
          </div>
        ) : note ? (
          <button type="button" className="live__note" aria-label={`Nota: ${note}. Toca para cambiarla.`} onClick={() => setNoteDraft({ exerciseId: e.exerciseId, text: note })}>
            {note}
          </button>
        ) : null}
      </>
    );
  };

  /** Botón ⋯ del ejercicio: cambiar, calentamiento, nota, superserie, quitar. */
  const moreBtn = (i: number) => (
    <button type="button" className="live__more" aria-label={`Más opciones de ${workout.exercises[i].name}`} onClick={() => setMenuFor(i)}>
      ···
    </button>
  );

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
        {...pressToLift(u[0])}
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
              placeholder={c === 'time' ? 'm:ss' : undefined}
              active={kp?.i === i && kp.k === k && kp.col === c}
              onOpen={() => setKp({ i, k, col: c, fresh: true })}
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
        {rirFor?.i === i && rirFor.k === k && s.done && !s.warmup && e.measure === 'REPS' ? (
          <div className="live__rir" role="group" aria-label="¿Cuántas repeticiones te quedaban?">
            <span>¿Te quedaban?</span>
            {RIR_OPTIONS.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={s.rir === r}
                aria-label={r === '0' ? 'Ninguna, al fallo' : r === '3' ? 'Tres o más' : `${r}`}
                onClick={() => {
                  update((w) => editSet(w, i, k, { rir: s.rir === r ? '' : r }));
                  setRirFor(null);
                }}
              >
                {r === '3' ? '3+' : r}
              </button>
            ))}
          </div>
        ) : s.done && s.rir ? (
          <span className="rk-visually-hidden">{`Te quedaban ${s.rir}`}</span>
        ) : null}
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

  /** Un ejercicio suelto, desplegado. */
  const single = (i: number, isDone: boolean, active: boolean) => {
    const e = workout.exercises[i];
    const key = unitKey([i]);
    return (
      <div
        key={key}
        ref={(el) => {
          if (el) cards.current.set(i, el);
          else cards.current.delete(i);
        }}
        className={`live__card${active ? ' is-active' : ''}`}
      >
        <section className="rk-list live__exercise" aria-label={e.name}>
          <div className="rk-row live__ex-head" {...pressToLift(i)}>
            <span className="rk-row__main">
              {active ? (
                <span className="live__now">
                  Ahora · {units.findIndex((u) => u.includes(i)) + 1} de {units.length}
                </span>
              ) : null}
              <span className="rk-row__title">{e.name}</span>
              {e.muscles ? <span className="rk-row__sub">{e.muscles}</span> : null}
            </span>
            <GuideButton name={e.name} onClick={() => guide.open(e.exerciseId)} />
            {!active && (isDone || units.length > 1) ? (
              <button type="button" className="rk-textbtn" onClick={() => setExpanded(key, false)}>
                Plegar
              </button>
            ) : null}
            {moreBtn(i)}
          </div>
          {extras(i)}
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
      </div>
    );
  };

  /** Una superserie: sus ejercicios mezclados serie a serie (A1, B1, A1, B2…), todo junto. */
  const superset = (u: number[], isDone: boolean, active: boolean) => {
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
        className={`live__card${active ? ' is-active' : ''}`}
      >
        <section className="rk-list live__exercise is-superset" aria-label={`Superserie ${supersetLetter(g)}`}>
          <div className="live__ss-top" {...pressToLift(u[0])}>
            <span className="live__ss-title">
              {active ? `Ahora · ${units.findIndex((x) => x[0] === u[0]) + 1} de ${units.length} · ` : ''}Superserie {supersetLetter(g)}
            </span>
            {!active && (isDone || units.length > 1) ? (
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
                {moreBtn(i)}
              </span>
            ))}
          </div>
          {u.map((i) => (
            <div key={`x-${i}`}>{extras(i)}</div>
          ))}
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
    return u.length > 1 ? superset(u, isDone, active) : single(u[0], isDone, active);
  };

  return (
    <IonPage>
      <IonContent>
        <div className={`rk-screen live${kp ? ' has-keypad' : ''}${ordering ? '' : ' has-dock'}`}>
          <NavRow
            back={<BackLink label="Hoy" fallback="/tabs/today" />}
            actions={
              ordering ? (
                <button
                  type="button"
                  className="rk-textbtn rk-textbtn--strong"
                  onClick={() => {
                    setOrdering(false);
                    setLift(null);
                  }}
                >
                  Listo
                </button>
              ) : (
                <button type="button" className="rk-textbtn rk-textbtn--strong" onClick={() => setFinishing(true)}>
                  Terminar
                </button>
              )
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
            {units.length > 1 ? (
              <div className="live__bar" role="img" aria-label={`${doneUnits.length} de ${units.length} ejercicios hechos`}>
                {units.map((u) => {
                  const all = u.flatMap((i) => workout.exercises[i].sets);
                  const pct = all.length ? (all.filter((x) => x.done).length / all.length) * 100 : 0;
                  return (
                    <span key={unitKey(u)} className="live__bar-seg">
                      <span style={{ width: `${pct}%` }} />
                    </span>
                  );
                })}
              </div>
            ) : null}
          </header>

          {ordering ? (
            <DragList
              items={workout.exercises.map((e, i): DragItem => {
                const g = e.group;
                const pos = g != null ? workout.exercises.slice(0, i + 1).filter((x) => x.group === g).length : 0;
                return {
                  key: `${e.exerciseId}-${i}`,
                  name: e.name,
                  sub: isExerciseDone(e) ? doneSummary(e) : plannedSummary(e),
                  tag: g != null ? `Superserie ${supersetLetter(g)} · ${supersetLetter(g)}${pos}` : e.method === 'LADDER' ? 'Escalera' : undefined,
                  look: g != null ? 'ss' : e.method === 'LADDER' ? 'ladder' : null,
                  joinedAbove: g != null && workout.exercises[i - 1]?.group === g,
                  joinedBelow: g != null && workout.exercises[i + 1]?.group === g,
                  inGroup: g != null,
                  locked: isExerciseDone(e),
                };
              })}
              initialLift={lift}
              onDrop={(from, target, zone) => {
                void tapSuccess();
                update((w) => dropExercise(w, from, target, zone));
              }}
              onUnlink={(i) => update((w) => unlinkExercise(w, i))}
            />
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

            </>
          )}
        </div>

        <ExercisePickerSheet
          isOpen={picking}
          exclude={workout.exercises.map((e) => e.exerciseId)}
          onCancel={() => setPicking(false)}
          onPick={(ex) => addPicked([ex], false)}
          onPickMany={addPicked}
        />
        {ordering || kp ? null : (
          <nav className="live__dock" aria-label="Acciones del entreno">
            <button type="button" onClick={() => setPicking(true)}>
              + Ejercicio
            </button>
            <button type="button" className="is-secondary" disabled={workout.exercises.length < 2} onClick={() => setOrdering(true)}>
              Ordenar
            </button>
          </nav>
        )}
        {kp && workout.exercises[kp.i]?.sets[kp.k]
          ? (() => {
              const e = workout.exercises[kp.i];
              const set = e.sets[kp.k];
              const n = workNumber(e, kp.k);
              const hasSame = kp.k > 0 || !!previousSetAt(e, kp.k);
              return (
                <Keypad
                  key={`${kp.i}-${kp.k}-${kp.col}`}
                  label={`${e.name} · ${n === null ? 'Calentamiento' : `Serie ${n}`} · ${COLUMN_LABEL[kp.col]}`}
                  value={set[kp.col]}
                  kind={KEYPAD_KIND[kp.col]}
                  step={columnStep(kp.col, set[kp.col])}
                  fresh={kp.fresh}
                  onChange={(v, fresh) => {
                    update((w) => editSet(w, kp.i, kp.k, { [kp.col]: v }));
                    setKp({ ...kp, fresh });
                  }}
                  onSame={hasSame ? kpSame : undefined}
                  sameLabel={kp.k > 0 ? 'Igual que la anterior' : 'Como la última vez'}
                  onNext={kpNext}
                  onDone={set.done ? undefined : kpDone}
                  onClose={() => setKp(null)}
                />
              );
            })()
          : null}
        <IonActionSheet
          isOpen={menuFor !== null}
          header={menuFor !== null ? workout.exercises[menuFor]?.name : undefined}
          onDidDismiss={() => setMenuFor(null)}
          buttons={
            menuFor === null || !workout.exercises[menuFor]
              ? []
              : (() => {
                  const i = menuFor;
                  const e = workout.exercises[i];
                  const started = e.sets.some((x) => x.done);
                  const inGroup = e.group != null;
                  const canLink = i + 1 < workout.exercises.length && !isExerciseDone(workout.exercises[i + 1]);
                  return [
                    ...(!started ? [{ text: 'Cambiar por otro parecido', handler: () => setSwapFor(i) }] : []),
                    ...(canWarmUp(e) ? [{ text: 'Añadir calentamiento', handler: () => update((w) => addWarmups(w, i)) }] : []),
                    {
                      text: notes.get(e.exerciseId) ? 'Cambiar la nota' : 'Añadir una nota',
                      handler: () => setNoteDraft({ exerciseId: e.exerciseId, text: notes.get(e.exerciseId) ?? '' }),
                    },
                    {
                      text: `Descanso: ${restLabel(e.restSec)}`,
                      handler: () => {
                        const last = inGroup ? workout.exercises.reduce((acc, x, j) => (x.group === e.group ? j : acc), i) : i;
                        setRestOpen(last);
                        setExpanded(unitKey(units.find((u) => u.includes(i))!), true);
                      },
                    },
                    ...(inGroup
                      ? [{ text: 'Sacar de la superserie', handler: () => update((w) => unlinkExercise(w, i)) }]
                      : canLink
                        ? [{ text: 'Superserie con el siguiente', handler: () => update((w) => linkWithNext(w, i)) }]
                        : []),
                    ...(!started ? [{ text: 'Quitar del entreno', role: 'destructive', handler: () => update((w) => removeExercise(w, i)) }] : []),
                    { text: 'Cancelar', role: 'cancel' },
                  ];
                })()
          }
        />
        <IonModal isOpen={swapFor !== null} onDidDismiss={() => setSwapFor(null)} className="rk-modal-full" {...SWIPE_TO_CLOSE}>
          <IonContent>
            <div className="rk-sheet">
              <SheetBar title="Cambiar por otro parecido" cancelLabel="Cancelar" onCancel={() => setSwapFor(null)} />
              {swapFor !== null && workout.exercises[swapFor] ? (
                <>
                  <p className="rk-note">
                    Trabajan lo mismo que {workout.exercises[swapFor].name}. Se quedan las series y repeticiones; el peso, el de la última vez que hiciste el nuevo.
                  </p>
                  {catalog === null ? (
                    <p className="rk-note">Buscando…</p>
                  ) : (
                    (() => {
                      const alts = alternatives(
                        workout.exercises[swapFor].exerciseId,
                        catalog,
                        workout.exercises.map((x) => x.exerciseId),
                      );
                      return alts.length ? (
                        <div className="rk-list">
                          {alts.map((a) => (
                            <button key={a.id} type="button" className="rk-row" onClick={() => swapTo(swapFor, a)}>
                              <span className="rk-row__main">
                                <span className="rk-row__title">{a.name}</span>
                                <span className="rk-row__sub">
                                  {a.muscles
                                    .filter((m) => m.weight >= 1)
                                    .map((m) => MUSCLE_NAME[m.muscle] ?? m.muscle)
                                    .join(', ')}
                                </span>
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="rk-note">No hay ninguno parecido en el catálogo. Usa «+ Ejercicio» para elegir otro.</p>
                      );
                    })()
                  )}
                </>
              ) : null}
            </div>
          </IonContent>
        </IonModal>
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
          <div className={`live__rest${ordering || kp ? '' : ' is-above-dock'}`} role="timer" aria-live="polite">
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
