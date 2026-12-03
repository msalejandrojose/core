import { useEffect, useState } from 'react';
import { Link, useHistory, useLocation, useParams } from 'react-router-dom';
import { IonContent, IonPage } from '@ionic/react';
import { toast } from '@/lib/toast';
import { isApiError } from '../api';
import { formatNumber } from '../format';
import { Chevron, FloatingSave, SectionHeader, Segmented } from '../ui/kit';
import { ActivityIcon } from '../ui/activity-icons';
import { hevyApi, hevyErrorText, useHevyStatus } from '../profile/hevy.api';
import { exerciseSetsLine, routineSummary } from '../routines/routine-draft';
import { newRoutineForDayPath, routinesForKind, sessionFromRoutine, useRoutinePick } from '../routines/routine-pick';
import { useRoutines, type Routine } from '../routines/routines.api';
import { planApi, usePlanWeekData, type PlanFavorite, type PlanLoad, type PlanSession } from './plan.api';
import { favoriteForm, hasDistance } from './session-pick';
import { LOAD_CLASS, LOAD_LABEL, STATUS_TEXT, dayFull, dayNumber, fmtMinutes } from './plan-labels';
import { ActualWorkout } from './ActualWorkout';
import { usePlanTemplates } from './usePlanTemplates';
import { RestIcon, SessionPickSheet } from './SessionPickSheet';
import './plan.css';
import '../performance/performance.css';

// El descanso se elige arriba, como una opción más; aquí solo la intensidad.
const LOADS: { value: PlanLoad; label: string }[] = [
  { value: 'LOW', label: 'Baja' },
  { value: 'MEDIUM', label: 'Media' },
  { value: 'HIGH', label: 'Alta' },
];
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Quitar la rutina de la estructura de la sesión, sin tocar el resto (series, Hevy…). */
function withoutRoutine(structure: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!structure || !('routineId' in structure)) return structure;
  const rest = { ...structure };
  delete rest.routineId;
  return rest;
}
const numOrNull = (v: string) => {
  const n = Number(v.replace(',', '.'));
  return v.trim() && Number.isFinite(n) && n > 0 ? n : null;
};

/** Lo que se edita de una sesión, tal como sale de la planificada (o vacío si es nueva). */
function formFrom(p: PlanSession | null) {
  return {
    kind: p?.kind ?? 'OTHER',
    title: p?.title ?? '',
    load: p?.load ?? ('MEDIUM' as PlanLoad),
    time: p?.startTime ?? '',
    minutes: p?.plannedDurationMin ? String(p.plannedDurationMin) : '',
    km: p?.plannedDistanceM ? formatNumber(p.plannedDistanceM / 1000, 1) : '',
    reps: typeof p?.structure?.reps === 'number' ? p.structure.reps : null,
    notes: p?.notes ?? '',
    templateCode: p?.templateCode ?? null,
    routineId: typeof p?.structure?.routineId === 'string' ? p.structure.routineId : null,
  };
}

/** Sesión de un día (lienzo "Editar sesión"): lo planificado, y debajo cómo fue de verdad. */
export default function EditSessionPage() {
  const history = useHistory();
  const params = useParams<{ day: string }>();
  const day = DAY_RE.test(params.day) ? params.day : undefined;
  const { data, error, reload } = usePlanWeekData(day);
  const templates = usePlanTemplates();
  const { status: hevy } = useHevyStatus();
  const entry = data?.days.find((d) => d.day === (day ?? data.today));
  // Un día puede tener varias sesiones: `?s=<id>` elige una y `?s=new` prepara otra nueva.
  const wanted = new URLSearchParams(useLocation().search).get('s');
  const sessions: PlanSession[] = entry?.sessions ?? (entry?.planned ? [{ ...entry.planned, status: entry.status, actual: entry.actual, autoCompleted: entry.autoCompleted }] : []);
  const current = wanted === 'new' ? null : (sessions.find((x) => x.id === wanted) ?? sessions.find((x) => x.id === entry?.planned?.id) ?? sessions[0] ?? null);
  const planned = current;
  /** Qué se está editando: cambia al cambiar de día o de sesión y vuelve a rellenar el formulario. */
  const formKey = entry ? `${entry.day}:${current?.id ?? 'new'}` : null;

  const [kind, setKind] = useState<string>('OTHER');
  const [favorites, setFavorites] = useState<PlanFavorite[]>([]);
  const [picking, setPicking] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  /** Cómo estaba el formulario al cargarlo, para saber si hay algo que guardar. */
  const [initial, setInitial] = useState('');
  const [title, setTitle] = useState('');
  const [load, setLoad] = useState<PlanLoad>('MEDIUM');
  const [time, setTime] = useState('');
  const [minutes, setMinutes] = useState('');
  const [km, setKm] = useState('');
  const [reps, setReps] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [actualNotes, setActualNotes] = useState('');
  const [templateCode, setTemplateCode] = useState<string | null>(null);
  const [routineId, setRoutineId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const { routines, reload: reloadRoutines } = useRoutines();
  const pick = useRoutinePick((st) => st.pick);
  const clearPick = useRoutinePick((st) => st.clear);

  /** Elegir una rutina guardada: la sesión toma su tipo, nombre, duración y distancia. */
  function chooseRoutine(r: Routine | null) {
    setRoutineId(r?.id ?? null);
    if (!r) return;
    const from = sessionFromRoutine(r);
    setKind(from.kind);
    setTitle(from.title);
    if (from.minutes) setMinutes(from.minutes);
    if (from.km) setKm(from.km);
  }

  // El formulario se rellena una vez por día cargado; después manda lo que escribes.
  useEffect(() => {
    if (!entry || !formKey || loadedFor === formKey) return;
    setLoadedFor(formKey);
    const f = formFrom(current);
    setKind(f.kind);
    setTitle(f.title);
    setLoad(f.load);
    setTime(f.time);
    setMinutes(f.minutes);
    setKm(f.km);
    setReps(f.reps);
    setNotes(f.notes);
    setTemplateCode(f.templateCode);
    setRoutineId(f.routineId);
    setInitial(JSON.stringify(f));
    setActualNotes(current?.actualNotes ?? '');
    setNoteOpen(false);
  }, [entry, formKey, loadedFor]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    planApi
      .favorites()
      .then((f) => alive && setFavorites(f))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  // Vuelta del editor con una rutina recién creada para este día: se recarga la lista y se elige.
  const pickedId = pick && entry && pick.day === entry.day ? pick.routineId : null;
  useEffect(() => {
    if (pickedId) reloadRoutines();
  }, [pickedId, reloadRoutines]);
  useEffect(() => {
    if (!pickedId || !entry || loadedFor !== formKey) return;
    const r = routines?.find((x) => x.id === pickedId);
    if (!r) return;
    clearPick();
    chooseRoutine(r);
  }, [pickedId, routines, entry, loadedFor, formKey, clearPick]);

  const back = () => (history.length > 1 ? history.goBack() : history.replace('/tabs/entrenos/plan'));

  async function run(action: () => Promise<unknown>, ok: string, leave = false) {
    setSaving(true);
    try {
      await action();
      toast.success(ok);
      if (leave) back();
      else reload();
    } catch (e) {
      toast.error('No se pudo guardar', isApiError(e) ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function sendToHevy() {
    if (!entry) return;
    setSaving(true);
    try {
      const r = await hevyApi.sendRoutine(entry.day);
      const from = `Copiada de tu entreno del ${dayNumber(r.basedOnDay)}/${r.basedOnDay.slice(5, 7)}`;
      toast.success(
        `Rutina en Hevy · ${r.exercises} ${r.exercises === 1 ? 'ejercicio' : 'ejercicios'}`,
        r.skipped.length ? `${from}. Sin equivalente en Hevy: ${r.skipped.join(', ')}.` : `${from}.`,
      );
      reload();
    } catch (e) {
      toast.error('No se pudo enviar', hevyErrorText(e));
    } finally {
      setSaving(false);
    }
  }

  function applyTemplate(code: string) {
    const t = templates.find((x) => x.code === code);
    if (!t) return;
    setTemplateCode(code);
    setKind(t.kind);
    setTitle(t.title);
    setLoad(t.load);
    setMinutes(t.durationMin ? String(t.durationMin) : '');
    setKm(t.distanceM ? formatNumber(t.distanceM / 1000, 1) : '');
    setReps(typeof t.structure?.reps === 'number' ? t.structure.reps : null);
  }

  /** Uno de «lo que más repites»: se rellena con lo de siempre (rutina, duración, intensidad). */
  function chooseFavorite(f: PlanFavorite) {
    const form = favoriteForm(f, templates);
    setRoutineId(form.routineId);
    setTemplateCode(form.templateCode);
    setKind(form.kind);
    setTitle(form.title);
    setLoad(form.load === 'REST' ? 'MEDIUM' : form.load);
    setMinutes(form.minutes);
    setKm(form.km);
    setReps(form.reps);
  }

  /** Una sesión tipo de «Otra actividad» (o el descanso): sin rutina. */
  function chooseTemplate(code: string) {
    applyTemplate(code);
    setRoutineId(null);
  }

  /** Una rutina de «Otra actividad». */
  function pickRoutine(r: Routine) {
    chooseRoutine(r);
    setTemplateCode(null);
    setReps(null);
    if (load === 'REST') setLoad('MEDIUM');
  }

  function changeReps(delta: number) {
    setReps((r) => {
      const next = Math.min(20, Math.max(2, (r ?? 6) + delta));
      setTitle((t) => t.replace(/\d+\s*×/, `${next} ×`));
      return next;
    });
  }

  if (!entry) {
    return (
      <IonPage>
        <IonContent>
          <div className="rk-sheet plan-sheet">
            <div className="rk-sheetbar">
              <button type="button" className="rk-textbtn" onClick={back}>
                Cerrar
              </button>
            </div>
            {error ? <p className="rk-note">No se pudo cargar el día.</p> : null}
          </div>
        </IonContent>
      </IonPage>
    );
  }

  const full = dayFull(entry.day);
  const heading = `${full[0].toUpperCase()}${full.slice(1)} ${dayNumber(entry.day)}`;
  const isCardio = hasDistance(kind);
  const diet = data?.diet?.find((d) => d.day === entry.day) ?? null;
  const canCheck = !!planned && planned.load !== 'REST' && entry.day <= (data?.today ?? '');
  const status = current?.status ?? (sessions.length ? 'FREE' : entry.status);
  const actual = current ? current.actual : sessions.length ? null : entry.actual;
  const autoCompleted = current?.autoCompleted ?? false;
  const done = status === 'DONE';
  const sessionPath = `/tabs/entrenos/plan/sesion/${entry.day}`;
  /** El check de la sesión que se está editando (o del día, con una API antigua). */
  const check = (body: { done: boolean; skipped?: boolean; sessionId?: string | null; actualNotes?: string | null }) =>
    current ? planApi.completeSession(current.id, body) : planApi.complete(entry.day, body);
  const withReps = reps != null ? { ...(planned?.structure ?? templates.find((t) => t.code === templateCode)?.structure ?? {}), reps } : null;
  const structure = routineId ? { ...(withReps ?? planned?.structure ?? {}), routineId } : withoutRoutine(withReps);
  const routine = routines?.find((r) => r.id === routineId) ?? null;
  const routineList = routinesForKind(routines ?? [], kind);
  const rest = load === 'REST';
  const hasChoice = rest || title.trim().length > 0;
  const dirty = loadedFor === formKey && JSON.stringify({ kind, title, load, time, minutes, km, reps, notes, templateCode, routineId }) !== initial;
  const heroMeta = rest
    ? 'Recuperar también es entrenar'
    : [time || null, numOrNull(minutes) ? fmtMinutes(Math.round(numOrNull(minutes)!)) : null, isCardio && numOrNull(km) ? `${km} km` : null, `Carga ${LOAD_LABEL[load].toLowerCase()}`]
        .filter(Boolean)
        .join(' · ');
  const notesVisible = noteOpen || actualNotes.trim().length > 0;

  const save = () => {
    const body = {
      ...(templateCode ? { templateCode } : {}),
      kind,
      title: title.trim(),
      load,
      startTime: time || null,
      plannedDurationMin: numOrNull(minutes) ? Math.round(numOrNull(minutes)!) : null,
      plannedDistanceM: isCardio && numOrNull(km) ? Math.round(numOrNull(km)! * 1000) : null,
      structure,
      notes: notes.trim() || null,
    };
    // Sesión que ya existe: se cambia. Otra nueva en un día con sesiones: se añade. Día vacío: se pone.
    const action = current ? () => planApi.updateSession(current.id, body) : sessions.length ? () => planApi.addSession(entry.day, body) : () => planApi.setDay(entry.day, body);
    return run(action, 'Sesión guardada', true);
  };

  return (
    <IonPage>
      <IonContent>
        <div className="rk-sheet plan-sheet session">
          <span className="rk-grab" aria-hidden="true" />
          <div className="rk-sheetbar">
            <button type="button" className="rk-textbtn" onClick={back}>
              {dirty ? 'Cancelar' : 'Cerrar'}
            </button>
            <span className="rk-sheetbar__title">{heading}</span>
            <span />
          </div>

          {sessions.length > 0 ? (
            <div className="plan__chips plan__sessions" role="group" aria-label="Entrenos de este día">
              {sessions.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  aria-pressed={current?.id === x.id}
                  className={`plan__chip${current?.id === x.id ? ' is-on' : ''}`}
                  onClick={() => history.replace(`${sessionPath}?s=${x.id}`)}
                >
                  {x.startTime ? `${x.startTime} · ` : ''}
                  {x.title}
                  {x.status === 'DONE' ? ' ✓' : ''}
                </button>
              ))}
              <button type="button" aria-pressed={!current} className={`plan__chip plan__chip--new${!current ? ' is-on' : ''}`} onClick={() => history.replace(`${sessionPath}?s=new`)}>
                + Otro
              </button>
            </div>
          ) : null}

          {/* Lo que toca: una tarjeta con lo elegido; «Cambiar» abre la hoja con todo lo demás. */}
          <section className={`session-hero${hasChoice ? '' : ' is-empty'}`} aria-label="Qué toca">
            <button type="button" className="session-hero__main" onClick={() => setPicking(true)}>
              {rest ? <RestIcon size={48} /> : <ActivityIcon code={templateCode} kind={kind} name={title} tone="soft" size={48} />}
              <span className="rk-row__main">
                <span className="session-hero__title">{rest ? 'Descanso' : title.trim() || 'Elige qué toca'}</span>
                <span className="session-hero__meta">{hasChoice ? heroMeta : 'Una rutina, un deporte o descanso'}</span>
              </span>
              <span className="session-hero__change">{hasChoice ? 'Cambiar' : 'Elegir'}</span>
            </button>
            {routine && !rest ? (
              routine.kind === 'STRENGTH' && routine.exercises.length ? (
                <ul className="session-hero__list" aria-label={`Ejercicios de ${routine.name}`}>
                  {routine.exercises.map((e) => (
                    <li key={e.exerciseId}>
                      <span className="plan__routine-ex">{e.name}</span>
                      <span className="plan__routine-sets">{exerciseSetsLine(e)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="session-hero__note">{routineSummary(routine) || 'Rutina guardada'}</p>
              )
            ) : routineId && routines !== null && !routine && !rest ? (
              <p className="session-hero__note">La rutina que tenía este día ya no existe.</p>
            ) : null}
          </section>

          {actual ? (
            <div className="rk-list">
              <Link to={`/tabs/entrenos/rendimiento/entrenos/${actual.id}`} className="rk-row">
                <span className="rk-row__main">
                  <span className="rk-row__title">{actual.title}</span>
                  <span className="rk-row__sub">
                    Entreno registrado · {fmtMinutes(Math.round(actual.durationSec / 60))}
                    {actual.distanceM ? ` · ${formatNumber(actual.distanceM / 1000, 1)} km` : ''}
                  </span>
                </span>
                <Chevron />
              </Link>
            </div>
          ) : null}

          {actual ? <ActualWorkout sessionId={actual.id} /> : null}

          {canCheck ? (
            <section className="rk-section session-check" aria-labelledby="chk">
              <SectionHeader
                id="chk"
                action={done || status === 'SKIPPED' ? <span className={`session-check__status${done ? ' is-done' : ''}`}>{STATUS_TEXT[status]}</span> : undefined}
              >
                Cómo fue
              </SectionHeader>
              {!done ? (
                <button
                  type="button"
                  className="plan__btn plan__btn--primary"
                  disabled={saving}
                  onClick={() => void run(() => check({ done: true, sessionId: actual?.id ?? null, actualNotes }), 'Sesión hecha')}
                >
                  Marcar como hecha
                </button>
              ) : null}
              {notesVisible ? (
                <textarea
                  className="perf__notes"
                  rows={2}
                  maxLength={500}
                  placeholder="Cómo salió (opcional)"
                  aria-label="Notas de cómo salió"
                  value={actualNotes}
                  onChange={(e) => setActualNotes(e.target.value)}
                />
              ) : null}
              <div className="session-check__more">
                {done && !autoCompleted ? (
                  <button type="button" className="rk-textbtn" disabled={saving} onClick={() => void run(() => check({ done: false, actualNotes }), 'Sesión desmarcada')}>
                    Desmarcar
                  </button>
                ) : null}
                {!done ? (
                  <button
                    type="button"
                    className="rk-textbtn"
                    disabled={saving}
                    onClick={() => void run(() => check({ done: false, skipped: status !== 'SKIPPED', actualNotes }), status === 'SKIPPED' ? 'Sesión recuperada' : 'Sesión saltada')}
                  >
                    {status === 'SKIPPED' ? 'No saltar' : 'Saltar'}
                  </button>
                ) : null}
                {!notesVisible ? (
                  <button type="button" className="rk-textbtn" onClick={() => setNoteOpen(true)}>
                    Añadir nota
                  </button>
                ) : done ? (
                  <button
                    type="button"
                    className="rk-textbtn rk-textbtn--strong"
                    disabled={saving}
                    onClick={() => void run(() => check({ done: true, sessionId: actual?.id ?? null, actualNotes }), 'Notas guardadas')}
                  >
                    Guardar nota
                  </button>
                ) : null}
              </div>
              {autoCompleted ? <p className="rk-note">Se ha marcado sola porque registraste un entreno de este tipo ese día.</p> : null}
            </section>
          ) : null}

          {hasChoice ? (
            <section className="rk-section" aria-labelledby="det">
              <SectionHeader id="det">Detalles</SectionHeader>
              {!rest ? (
                <div className="rk-list">
                  <label className="rk-row perf__field">
                    <span className="rk-row__main rk-row__title">Nombre</span>
                    <input type="text" className="perf__text session__input" value={title} maxLength={120} placeholder="Qué vas a hacer" onChange={(e) => setTitle(e.target.value)} />
                  </label>
                  <label className="rk-row perf__field">
                    <span className="rk-row__main rk-row__title">Hora</span>
                    <input type="time" className="perf__date" value={time} onChange={(e) => setTime(e.target.value)} />
                  </label>
                  <label className="rk-row perf__field">
                    <span className="rk-row__main rk-row__title">Duración (min)</span>
                    <input type="text" inputMode="numeric" className="session__input" value={minutes} placeholder="—" onChange={(e) => setMinutes(e.target.value)} />
                  </label>
                  {isCardio ? (
                    <label className="rk-row perf__field">
                      <span className="rk-row__main rk-row__title">Distancia (km)</span>
                      <input type="text" inputMode="decimal" className="session__input" value={km} placeholder="—" onChange={(e) => setKm(e.target.value)} />
                    </label>
                  ) : null}
                  {reps != null ? (
                    <div className="rk-row perf__field">
                      <span className="rk-row__main">
                        <span className="rk-row__title">Series</span>
                        <span className="rk-row__sub">{reps} repeticiones</span>
                      </span>
                      <div className="plan__pm">
                        <button type="button" aria-label="Una serie menos" onClick={() => changeReps(-1)}>
                          −
                        </button>
                        <button type="button" aria-label="Una serie más" onClick={() => changeReps(1)}>
                          +
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {!rest ? (
                <div className="session__load">
                  <span className="session__label">Intensidad · mueve las kcal del día</span>
                  <Segmented label="Intensidad" options={LOADS} value={load} onChange={setLoad} small />
                </div>
              ) : null}

              <textarea
                className="perf__notes"
                rows={2}
                maxLength={500}
                placeholder="Notas del plan (opcional)"
                aria-label="Notas del plan"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />

              {diet ? (
                <div className="plan__diet-hint">
                  <span className={`plan__load ${LOAD_CLASS[diet.load]}`}>Carga {LOAD_LABEL[diet.load].toLowerCase()}</span>
                  <span>
                    Dieta del {full}: {formatNumber(diet.kcalTarget)} kcal
                  </span>
                </div>
              ) : null}
            </section>
          ) : null}

          {planned?.kind === 'STRENGTH' && hevy?.connected ? (
            <>
              <button type="button" className="plan__btn" disabled={saving} onClick={() => void sendToHevy()}>
                {planned.structure?.hevyRoutineId ? 'Volver a enviar a Hevy' : 'Enviar rutina a Hevy'}
              </button>
              <p className="rk-note">
                {planned.structure?.hevyRoutineId
                  ? 'Ya está en tus rutinas de Hevy. Si la vuelves a enviar se crea otra.'
                  : 'Se crea en Hevy con los ejercicios y pesos de tu último entreno parecido.'}
              </p>
            </>
          ) : null}

          {planned ? (
            <button
              type="button"
              className="perf__delete"
              disabled={saving}
              onClick={() =>
                void run(
                  () => (current ? planApi.removeSession(current.id) : planApi.clearDay(entry.day)),
                  sessions.length > 1 ? 'Entreno quitado del plan' : 'Día quitado del plan',
                  true,
                )
              }
            >
              {sessions.length > 1 ? 'Quitar este entreno del plan' : 'Quitar del plan'}
            </button>
          ) : null}

          {dirty ? <FloatingSave disabled={!rest && title.trim().length < 2} busy={saving} onClick={() => void save()} /> : null}

          <SessionPickSheet
            isOpen={picking}
            onClose={() => setPicking(false)}
            selection={{ routineId, templateCode, title, load }}
            favorites={favorites}
            routines={routineList}
            templates={templates}
            newRoutinePath={newRoutineForDayPath(entry.day, kind)}
            onFavorite={chooseFavorite}
            onRoutine={pickRoutine}
            onTemplate={chooseTemplate}
          />
        </div>
      </IonContent>
    </IonPage>
  );
}
