import { useEffect, useMemo, useState } from 'react';
import { useHistory, useLocation, useParams } from 'react-router-dom';
import { IonContent, IonItem, IonLabel, IonPage, IonReorder, IonReorderGroup } from '@ionic/react';
import { toast } from '@/lib/toast';
import { MUSCLE_NAME } from '../performance/labels';
import { selectOnFocus } from '../ui/select-on-focus';
import { BackLink, FloatingSave, LargeTitle, NavRow, SectionHeader, Segmented, Stepper } from '../ui/kit';
import { ExercisePickerSheet } from './ExercisePicker';
import { routineForDayParams, useRoutinePick } from './routine-pick';
import { GuideButton } from '../exercise-guide/GuideButton';
import { useExerciseGuide } from '../exercise-guide/use-exercise-guide';
import { REST_OPTIONS, linkedWithNext, normalizeGroups, restLabel, supersetLetter, toggleLink } from './supersets';
import {
  EMPTY_ROUTINE,
  ROUTINE_KINDS,
  addRow,
  draftFrom,
  ladderOf,
  ladderRows,
  musclesOf,
  newRows,
  resizeRows,
  routineBody,
  type DraftSetRow,
  type RoutineDraft,
  type RoutineDraftExercise,
  withMethod,
} from './routine-draft';
import { LADDER_REST_OPTIONS, LADDER_RUNG_REST_SEC, LADDER_TIP, clampLadder, ladderReps, type LadderShape } from './ladder';
import { routineErrorText, routinesApi } from './routines.api';
import { useStartRoutine } from './use-start-routine';
import '../sheets/sheets.css';
import './routines.css';

function TextField({
  label,
  value,
  onChange,
  placeholder,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  inputMode?: 'decimal' | 'numeric' | 'text';
}) {
  return (
    <label className="rk-row routine__field">
      <span className="rk-row__main rk-row__title">{label}</span>
      <input
        type="text"
        inputMode={inputMode ?? 'text'}
        onFocus={selectOnFocus}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** Crear o editar una rutina: nombre, tipo y, en gimnasio, ejercicios con series y peso. */
export default function RoutineEditorPage() {
  const { id } = useParams<{ id?: string }>();
  const isNew = !id || id === 'nueva';
  const history = useHistory();
  // Creada desde «Editar sesión» de un día del plan: al guardar vuelve allí con ella elegida.
  const forDay = routineForDayParams(useLocation().search);
  const pickForDay = useRoutinePick((st) => st.set);
  const [draft, setDraft] = useState<RoutineDraft | null>(isNew ? { ...EMPTY_ROUTINE, ...(forDay.kind ? { kind: forDay.kind } : {}) } : null);
  const [picking, setPicking] = useState(false);
  /** Modo de ordenar los ejercicios arrastrando. */
  const [ordering, setOrdering] = useState(false);
  const [saving, setSaving] = useState(false);
  const starter = useStartRoutine();
  const guide = useExerciseGuide();

  useEffect(() => {
    if (isNew) return;
    let alive = true;
    routinesApi
      .get(id)
      .then((r) => alive && setDraft(draftFrom(r)))
      .catch(() => {
        toast.error('No se encontró la rutina');
        history.replace('/tabs/entrenos/rutinas');
      });
    return () => {
      alive = false;
    };
  }, [id, isNew, history]);

  const muscles = useMemo(
    () => musclesOf((draft?.exercises ?? []).map((e) => ({ sets: e.rows.length, muscles: e.muscles }))),
    [draft?.exercises],
  );

  if (!draft) {
    return (
      <IonPage>
        <IonContent>
          <div className="rk-screen">
            <p className="rk-note">Cargando…</p>
          </div>
        </IonContent>
      </IonPage>
    );
  }

  const set = (changes: Partial<RoutineDraft>) => setDraft({ ...draft, ...changes });
  const patch = (i: number, changes: Partial<RoutineDraftExercise>) =>
    set({ exercises: draft.exercises.map((e, j) => (j === i ? { ...e, ...changes } : e)) });
  const move = (i: number, by: number) => moveTo(i, i + by);
  /** Mueve el ejercicio `from` a la posición `to` (las superseries se rehacen según queden). */
  const moveTo = (from: number, to: number) => {
    const next = [...draft.exercises];
    const [it] = next.splice(from, 1);
    next.splice(Math.max(0, Math.min(next.length, to)), 0, it);
    set({ exercises: withGroups(next, normalizeGroups(next.map((e) => e.group))) });
  };
  const groups = draft.exercises.map((e) => e.group);
  const withGroups = (exs: RoutineDraftExercise[], gs: (number | null)[]) => exs.map((e, k) => ({ ...e, group: gs[k] }));
  const link = (i: number) => set({ exercises: withGroups(draft.exercises, toggleLink(groups, i)) });
  const setRow = (i: number, k: number, changes: Partial<DraftSetRow>) =>
    patch(i, { rows: draft.exercises[i].rows.map((r, j) => (j === k ? { ...r, ...changes } : r)) });
  const removeAt = (i: number) => {
    const exs = draft.exercises.filter((_, j) => j !== i);
    set({ exercises: withGroups(exs, normalizeGroups(exs.map((e) => e.group))) });
  };
  /** Cambia la escalera del ejercicio `i` (desde, hasta o cuántas) manteniendo su peso. */
  const setLadder = (i: number, changes: Partial<LadderShape>) => {
    const e = draft.exercises[i];
    const shape = clampLadder({ ...ladderOf(e.rows), ...changes });
    patch(i, { rows: ladderRows(shape, e.rows[0]?.weight ?? '') });
  };
  const strength = draft.kind === 'STRENGTH';
  const canSave = !!draft.name.trim() && (!strength || draft.exercises.length > 0);

  async function save() {
    if (!draft || !canSave) return;
    setSaving(true);
    try {
      const body = routineBody(draft);
      if (isNew && forDay.day) {
        const created = await routinesApi.create(body);
        pickForDay(forDay.day, created.id);
        toast.success('Rutina creada', 'Ya está elegida para ese día del plan.');
        if (history.length > 1) history.goBack();
        else history.replace(`/tabs/entrenos/plan/sesion/${forDay.day}`);
        return;
      }
      if (isNew) await routinesApi.create(body);
      else await routinesApi.update(id, body);
      toast.success(isNew ? 'Rutina creada' : 'Rutina guardada');
      history.replace('/tabs/entrenos/rutinas');
    } catch (e) {
      toast.error('No se pudo guardar', routineErrorText(e));
    } finally {
      setSaving(false);
    }
  }

  /** Guarda lo que hayas cambiado y empieza la sesión con la rutina tal cual queda. */
  async function saveAndStart() {
    if (!draft || isNew || !canSave) return;
    setSaving(true);
    try {
      const saved = await routinesApi.update(id, routineBody(draft));
      await starter.start(saved);
    } catch (e) {
      toast.error('No se pudo empezar', routineErrorText(e));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (isNew) return;
    setSaving(true);
    try {
      await routinesApi.remove(id);
      toast.success('Rutina quitada', 'Los entrenos que hiciste con ella se quedan.');
      history.replace('/tabs/entrenos/rutinas');
    } catch (e) {
      toast.error('No se pudo quitar', routineErrorText(e));
      setSaving(false);
    }
  }

  return (
    <IonPage>
      <IonContent>
        <div className="rk-screen routine">
          <NavRow
            back={
              forDay.day ? (
                <BackLink label="Sesión" fallback={`/tabs/entrenos/plan/sesion/${forDay.day}`} />
              ) : (
                <BackLink label="Rutinas" fallback="/tabs/entrenos/rutinas" />
              )
            }
          />
          <LargeTitle>{isNew ? 'Nueva rutina' : draft.name || 'Rutina'}</LargeTitle>

          {!isNew ? (
            <button
              type="button"
              className="rk-btn routine__start-big"
              disabled={!canSave || saving || starter.busy}
              onClick={() => void saveAndStart()}
            >
              {saving || starter.busy ? 'Un momento…' : strength ? 'Empezar entreno' : 'Hacer sesión'}
            </button>
          ) : null}

          <div className="rk-list">
            <TextField label="Nombre" value={draft.name} onChange={(v) => set({ name: v })} placeholder={strength ? 'Torso A' : 'Rodaje Z2'} />
          </div>

          <section className="rk-section" aria-labelledby="tipo">
            <SectionHeader id="tipo">Tipo</SectionHeader>
            <div className="routine__kinds" role="group" aria-label="Tipo de rutina">
              {ROUTINE_KINDS.map((k) => (
                <button key={k.value} type="button" className="workout__chip" aria-pressed={draft.kind === k.value} onClick={() => set({ kind: k.value })}>
                  {k.label}
                </button>
              ))}
            </div>
            <p className="rk-note">
              {strength
                ? 'Las de gimnasio se mandan a Hevy con sus ejercicios y pesos. Al acabar en Hevy, el entreno vuelve solo a Brío.'
                : 'Las de cardio las haces con el reloj. Al acabar, Brío trae el entreno de Garmin y lo enlaza con la rutina.'}
            </p>
          </section>

          {strength ? (
            <section className="rk-section" aria-labelledby="ej">
              <SectionHeader id="ej">Ejercicios</SectionHeader>

              {muscles.length ? (
                <div className="routine__muscles routine__muscles--big" aria-label="Músculos que trabaja">
                  {muscles
                    .filter((m) => m.share >= 0.05)
                    .map((m) => (
                      <span key={m.muscle} className={`routine__muscle${m.primary ? ' is-main' : ''}`}>
                        {MUSCLE_NAME[m.muscle] ?? m.muscle} {Math.round(m.share * 100)} %
                      </span>
                    ))}
                </div>
              ) : null}

              {draft.exercises.length > 1 ? (
                <div className="routine__order-bar">
                  <button type="button" className="rk-textbtn" aria-pressed={ordering} onClick={() => setOrdering((x) => !x)}>
                    {ordering ? 'Listo' : 'Ordenar arrastrando'}
                  </button>
                </div>
              ) : null}

              {ordering ? (
                <IonReorderGroup
                  disabled={false}
                  className="routine__reorder"
                  onIonItemReorder={(ev) => {
                    const { from, to } = ev.detail;
                    // El orden lo lleva el estado: el DOM no se toca.
                    ev.detail.complete(false);
                    moveTo(from, to);
                  }}
                >
                  {draft.exercises.map((e, i) => (
                    <IonItem key={`${e.exerciseId}-${i}`} lines="full">
                      <IonLabel>
                        <h2>{e.name}</h2>
                        <p>
                          {e.method === 'LADDER' ? 'Escalera · ' : ''}
                          {e.rows.length} {e.rows.length === 1 ? 'serie' : 'series'}
                          {e.group ? ` · Superserie ${supersetLetter(e.group)}` : ''}
                        </p>
                      </IonLabel>
                      <IonReorder slot="end" />
                    </IonItem>
                  ))}
                </IonReorderGroup>
              ) : null}

              {!ordering && draft.exercises.map((e, i) => (
                <div key={`${e.exerciseId}-${i}`}>
                {e.group && groups[i - 1] !== e.group ? (
                  <p className="routine__ss-label">
                    Superserie {supersetLetter(e.group)} · se alternan sus series y se descansa al acabar la vuelta
                  </p>
                ) : null}
                <div className={`rk-list routine__exercise${e.group ? ' is-superset' : ''}`}>
                  <div className="rk-row">
                    <span className="routine__n" aria-hidden="true">
                      {i + 1}
                    </span>
                    <span className="rk-row__main">
                      <span className="rk-row__title">{e.name}</span>
                      <span className="rk-row__sub">
                        {e.muscles
                          .filter((m) => m.weight >= 1)
                          .map((m) => MUSCLE_NAME[m.muscle] ?? m.muscle)
                          .join(', ')}
                      </span>
                    </span>
                    <GuideButton name={e.name} onClick={() => guide.open(e.exerciseId)} />
                    <div className="routine__order">
                      <button type="button" aria-label={`Subir ${e.name}`} disabled={i === 0} onClick={() => move(i, -1)}>
                        ↑
                      </button>
                      <button type="button" aria-label={`Bajar ${e.name}`} disabled={i === draft.exercises.length - 1} onClick={() => move(i, 1)}>
                        ↓
                      </button>
                    </div>
                  </div>
                  {e.measure === 'REPS' ? (
                    <div className="routine__rest-options routine__method" role="group" aria-label={`Método de ${e.name}`}>
                      <button
                        type="button"
                        className="workout__chip routine__rest-chip"
                        aria-pressed={e.method !== 'LADDER'}
                        onClick={() => e.method === 'LADDER' && patch(i, withMethod(e, null))}
                      >
                        Series normales
                      </button>
                      <button
                        type="button"
                        className="workout__chip routine__rest-chip"
                        aria-pressed={e.method === 'LADDER'}
                        onClick={() => e.method !== 'LADDER' && patch(i, withMethod(e, 'LADDER'))}
                      >
                        Escalera
                      </button>
                    </div>
                  ) : null}
                  {e.measure === 'REPS' && e.method === 'LADDER' ? (
                    (() => {
                      const shape = ladderOf(e.rows);
                      const steps = ladderReps({ ...shape, rounds: 1 });
                      return (
                        <div className="routine__ladder" role="group" aria-label={`Escalera de ${e.name}`}>
                          <p className="routine__ladder-steps" aria-label={`Peldaños: ${steps.join(', ')} repeticiones`}>
                            {steps.map((r, k) => (
                              <span key={k} className="routine__ladder-step" style={{ height: `${18 + (k / Math.max(1, steps.length - 1)) * 22}px` }}>
                                {r}
                              </span>
                            ))}
                          </p>
                          <p className="routine__ladder-note">
                            {LADDER_RUNG_REST_SEC} s entre peldaños · {shape.rounds} {shape.rounds === 1 ? 'escalera' : 'escaleras'} · {e.rows.length} series
                          </p>
                          <div className="rk-row routine__line">
                            <span className="rk-row__main rk-row__title">Empieza en</span>
                            <Stepper
                              value={`${shape.from} reps`}
                              minusLabel="Un peldaño menos al empezar"
                              plusLabel="Un peldaño más al empezar"
                              onMinus={() => setLadder(i, { from: shape.from - 1, to: shape.to - 1 })}
                              onPlus={() => setLadder(i, { from: shape.from + 1, to: shape.to + 1 })}
                            />
                          </div>
                          <div className="rk-row routine__line">
                            <span className="rk-row__main rk-row__title">Sube hasta</span>
                            <Stepper
                              value={`${shape.to} reps`}
                              minusLabel="Quitar el último peldaño"
                              plusLabel="Añadir un peldaño"
                              onMinus={() => setLadder(i, { to: shape.to - 1 })}
                              onPlus={() => setLadder(i, { to: shape.to + 1 })}
                            />
                          </div>
                          <div className="rk-row routine__line">
                            <span className="rk-row__main rk-row__title">Escaleras</span>
                            <Stepper
                              value={shape.rounds}
                              minusLabel="Una escalera menos"
                              plusLabel="Una escalera más"
                              onMinus={() => setLadder(i, { rounds: shape.rounds - 1 })}
                              onPlus={() => setLadder(i, { rounds: shape.rounds + 1 })}
                            />
                          </div>
                          <label className="rk-row routine__line routine__field">
                            <span className="rk-row__main rk-row__title">{e.bodyweight ? 'Lastre (kg)' : 'Peso (kg)'}</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              onFocus={selectOnFocus}
                              value={e.rows[0]?.weight ?? ''}
                              placeholder="—"
                              onChange={(ev) => {
                                const weight = ev.target.value.replace(/[^0-9.,]/g, '');
                                patch(i, { rows: e.rows.map((r) => ({ ...r, weight })) });
                              }}
                            />
                          </label>
                          <p className="routine__ladder-note">{LADDER_TIP}</p>
                        </div>
                      );
                    })()
                  ) : e.measure === 'REPS' ? (
                    <div className="routine__sets" role="group" aria-label={`Series de ${e.name}`}>
                      <div className="routine__set routine__set--head" aria-hidden="true">
                        <span>Serie</span>
                        <span>Reps</span>
                        <span>{e.bodyweight ? 'Lastre kg' : 'Kg'}</span>
                        <span />
                      </div>
                      {e.rows.map((r, k) => (
                        <div key={k} className="routine__set">
                          <span className="routine__set-n">{k + 1}</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            onFocus={selectOnFocus}
                            aria-label={`Repeticiones de la serie ${k + 1}`}
                            value={r.reps}
                            placeholder="10"
                            onChange={(ev) => setRow(i, k, { reps: ev.target.value.replace(/[^0-9]/g, '').slice(0, 3) })}
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            onFocus={selectOnFocus}
                            aria-label={`Peso de la serie ${k + 1}`}
                            value={r.weight}
                            placeholder="—"
                            onChange={(ev) => setRow(i, k, { weight: ev.target.value.replace(/[^0-9.,]/g, '') })}
                          />
                          <button
                            type="button"
                            className="routine__set-remove"
                            aria-label={`Quitar la serie ${k + 1}`}
                            disabled={e.rows.length === 1}
                            onClick={() => patch(i, { rows: e.rows.filter((_, j) => j !== k) })}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="routine__set-add"
                        disabled={e.rows.length >= 20}
                        onClick={() => patch(i, { rows: addRow(e.rows) })}
                      >
                        + Añadir serie
                      </button>
                    </div>
                  ) : (
                    <div className="rk-row routine__line">
                      <span className="rk-row__main rk-row__title">Series</span>
                      <Stepper
                        value={e.rows.length}
                        minusLabel="Una serie menos"
                        plusLabel="Una serie más"
                        onMinus={() => patch(i, { rows: resizeRows(e.rows, e.rows.length - 1) })}
                        onPlus={() => patch(i, { rows: resizeRows(e.rows, Math.min(20, e.rows.length + 1)) })}
                      />
                    </div>
                  )}
                  {e.measure === 'DISTANCE' ? (
                    <label className="rk-row routine__line routine__field">
                      <span className="rk-row__main rk-row__title">Metros por serie</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        onFocus={selectOnFocus}
                        value={e.distance}
                        placeholder="1000"
                        onChange={(ev) => patch(i, { distance: ev.target.value.replace(/[^0-9]/g, '') })}
                      />
                    </label>
                  ) : e.measure === 'TIME' ? (
                    <label className="rk-row routine__line routine__field">
                      <span className="rk-row__main rk-row__title">Tiempo por serie</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        onFocus={selectOnFocus}
                        value={e.time}
                        placeholder="1:00"
                        onChange={(ev) => patch(i, { time: ev.target.value.replace(/[^0-9:]/g, '') })}
                      />
                    </label>
                  ) : e.measure === 'CALORIES' ? (
                    <label className="rk-row routine__line routine__field">
                      <span className="rk-row__main rk-row__title">Calorías por serie</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        onFocus={selectOnFocus}
                        value={e.calories}
                        placeholder="15"
                        onChange={(ev) => patch(i, { calories: ev.target.value.replace(/[^0-9]/g, '') })}
                      />
                    </label>
                  ) : null}
                  {e.measure !== 'REPS' && !e.bodyweight ? (
                    <label className="rk-row routine__line routine__field">
                      <span className="rk-row__main rk-row__title">Peso (kg)</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        onFocus={selectOnFocus}
                        value={e.rows[0]?.weight ?? ''}
                        placeholder="—"
                        onChange={(ev) => {
                          const weight = ev.target.value.replace(/[^0-9.,]/g, '');
                          patch(i, { rows: e.rows.map((r) => ({ ...r, weight })) });
                        }}
                      />
                    </label>
                  ) : null}
                  {linkedWithNext(groups, i) ? (
                    <p className="routine__rest-note">Sin descanso: pasas al siguiente ejercicio de la superserie.</p>
                  ) : (
                  <div className="routine__rest">
                    <span className="rk-row__title">
                      {e.method === 'LADDER'
                        ? 'Descanso al acabar cada escalera'
                        : e.group
                          ? 'Descanso al acabar la vuelta'
                          : 'Descanso entre series'}
                    </span>
                    <div className="routine__rest-options" role="group" aria-label={`Descanso de ${e.name}`}>
                      {(e.method === 'LADDER' ? LADDER_REST_OPTIONS : REST_OPTIONS).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          className="workout__chip routine__rest-chip"
                          aria-pressed={(Number(e.rest) || 0) === sec}
                          onClick={() => patch(i, { rest: sec ? String(sec) : '' })}
                        >
                          {sec ? restLabel(sec) : 'Nada'}
                        </button>
                      ))}
                    </div>
                  </div>
                  )}
                  <button type="button" className="rk-row routine__remove" onClick={() => removeAt(i)}>
                    Quitar ejercicio
                  </button>
                </div>
                {i < draft.exercises.length - 1 ? (
                  <button
                    type="button"
                    className={`routine__link${linkedWithNext(groups, i) ? ' is-on' : ''}`}
                    aria-pressed={linkedWithNext(groups, i)}
                    onClick={() => link(i)}
                  >
                    {linkedWithNext(groups, i) ? '⛓ En superserie con el siguiente · separar' : '＋ Superserie con el siguiente'}
                  </button>
                ) : null}
                </div>
              ))}

              <>
                <ExercisePickerSheet
                  isOpen={picking}
                  exclude={draft.exercises.map((e) => e.exerciseId)}
                  onCancel={() => setPicking(false)}
                  onPick={(ex) => {
                    set({
                      exercises: [
                        ...draft.exercises,
                        {
                          exerciseId: ex.id,
                          name: ex.name,
                          bodyweight: ex.isBodyweight,
                          muscles: ex.muscles,
                          rows: newRows((ex.measure ?? 'REPS') === 'REPS' ? 3 : 1),
                          rest: (ex.measure ?? 'REPS') === 'REPS' ? '90' : '',
                          group: null,
                          measure: ex.measure ?? 'REPS',
                          distance: ex.measure === 'DISTANCE' ? '1000' : '',
                          time: ex.measure === 'TIME' ? '1:00' : '',
                          calories: ex.measure === 'CALORIES' ? '15' : '',
                        },
                      ],
                    });
                    setPicking(false);
                  }}
                />
                <button type="button" className="plan__btn routine__add-btn" onClick={() => setPicking(true)}>
                  Añadir ejercicio
                </button>
              </>
            </section>
          ) : (
            <section className="rk-section" aria-labelledby="obj">
              <SectionHeader id="obj">Objetivo</SectionHeader>
              <div className="rk-list">
                <TextField label="Duración (min)" value={draft.minutes} onChange={(v) => set({ minutes: v.replace(/[^0-9]/g, '') })} placeholder="45" inputMode="numeric" />
                <TextField label="Distancia (km)" value={draft.distanceKm} onChange={(v) => set({ distanceKm: v.replace(/[^0-9.,]/g, '') })} placeholder="—" inputMode="decimal" />
                <TextField label="Ritmo (min/km)" value={draft.pace} onChange={(v) => set({ pace: v.replace(/[^0-9:]/g, '') })} placeholder="5:30" />
              </div>
            </section>
          )}

          {strength ? (
            <section className="rk-section" aria-labelledby="dur">
              <SectionHeader id="dur">Duración aproximada</SectionHeader>
              <Segmented
                label="Duración aproximada"
                value={(['45', '60', '75', '90'].includes(draft.minutes) ? draft.minutes : '60') as '45' | '60' | '75' | '90'}
                onChange={(v) => set({ minutes: v })}
                options={['45', '60', '75', '90'].map((m) => ({ value: m as '45' | '60' | '75' | '90', label: `${m} min` }))}
              />
            </section>
          ) : null}

          <section className="rk-section" aria-labelledby="notas">
            <SectionHeader id="notas">Notas</SectionHeader>
            <textarea
              className="routine__notes"
              rows={3}
              maxLength={500}
              value={draft.notes}
              placeholder={strength ? 'Calentar con 2 series ligeras de press…' : '10 min suaves, 6×800 a 4:00, 10 min suaves'}
              onChange={(e) => set({ notes: e.target.value })}
            />
          </section>

          {!isNew ? (
            <button type="button" className="rk-textbtn routine__delete" disabled={saving} onClick={() => void remove()}>
              Quitar rutina
            </button>
          ) : null}
          <FloatingSave label={isNew ? 'Crear rutina' : 'Guardar cambios'} disabled={!canSave} busy={saving} onClick={() => void save()} />
        </div>
        {guide.sheet}
      </IonContent>
    </IonPage>
  );
}
