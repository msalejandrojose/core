import { IonContent, IonModal } from '@ionic/react';
import { lazy, Suspense, useState } from 'react';
import { Segmented, SheetBar } from '../ui/kit';
import { MUSCLE_NAME } from '../performance/labels';
import type { Exercise } from '../performance/perf.api';
import { ExerciseAnimation } from './ExerciseAnimation';
import { ExerciseMuscles } from './ExerciseMuscles';
import { rigSuitable } from './atlas-rig';
import { ExerciseRig } from './ExerciseRig';
import { webglAvailable } from './webgl';
import { ExerciseProgress } from './ExerciseProgress';
import { motionFor } from './motions';
import './exercise-guide.css';

/** Vista 3D: prueba con un solo ejercicio. Pesa (three.js), así que se carga aparte. */
const Exercise3D = lazy(() => import('./Exercise3D'));
const EXPERIMENT_3D = new Set(['back_squat']);

const names = (muscles: Exercise['muscles'], pick: (w: number) => boolean) =>
  muscles
    .filter((m) => pick(m.weight))
    .map((m) => MUSCLE_NAME[m.muscle] ?? m.muscle)
    .join(', ');

/** Ficha de un ejercicio: animación, qué es, cómo se hace y qué trabaja. */
export function ExerciseGuide({ exercise }: { exercise: Exercise }) {
  const primary = exercise.muscles.filter((m) => m.weight >= 1).map((m) => m.muscle);
  const main = names(exercise.muscles, (w) => w >= 1);
  const rest = names(exercise.muscles, (w) => w < 1);
  const steps = exercise.steps ?? [];
  const animated = !!motionFor(exercise.code);
  const hasMuscles = exercise.muscles.length > 0;
  // Por defecto la silueta con los músculos; el muñeco que hace el movimiento queda en su pestaña.
  const [view, setView] = useState<'muscles' | 'motion' | '3d'>('muscles');
  const has3d = !!exercise.code && EXPERIMENT_3D.has(exercise.code) && webglAvailable();
  const showMotion = animated && (view === 'motion' || !hasMuscles);
  const show3d = has3d && view === '3d';

  return (
    <div className="exguide">
      {hasMuscles && animated ? (
        <Segmented
          label="Qué ver"
          small
          value={view}
          onChange={setView}
          options={[
            { value: 'muscles', label: 'Músculos' },
            { value: 'motion', label: 'Movimiento' },
            ...(has3d ? [{ value: '3d' as const, label: '3D' }] : []),
          ]}
        />
      ) : null}
      {show3d ? (
        <Suspense fallback={<div className="exmus__loading" aria-busy="true" />}>
          <Exercise3D code={exercise.code} muscles={exercise.muscles} name={exercise.name} />
        </Suspense>
      ) : null}
      {hasMuscles && !showMotion && !show3d ? <ExerciseMuscles code={exercise.code} muscles={exercise.muscles} name={exercise.name} /> : null}
      {/* La figura realista si el movimiento se ve de frente; si no (tumbado, muy inclinado), el muñeco de perfil. */}
      {showMotion && !show3d && hasMuscles && rigSuitable(motionFor(exercise.code)) ? (
        <ExerciseRig code={exercise.code} muscles={exercise.muscles} name={exercise.name} />
      ) : null}
      {showMotion && !show3d && !(hasMuscles && rigSuitable(motionFor(exercise.code))) ? (
        <ExerciseAnimation code={exercise.code} primary={primary} name={exercise.name} />
      ) : null}
      {showMotion && main ? <span className="exguide__legend">En verde, lo que más trabaja</span> : null}

      {exercise.description ? (
        <p className="exguide__desc">{exercise.description}</p>
      ) : (
        <p className="exguide__empty">
          {exercise.ownerUserId
            ? 'Es un ejercicio tuyo, así que no tiene explicación ni animación del catálogo.'
            : 'Este ejercicio todavía no tiene explicación.'}
        </p>
      )}

      {steps.length ? (
        <>
          <h3 className="exguide__h">Cómo se hace</h3>
          <ol className="exguide__steps">
            {steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </>
      ) : null}

      {main ? (
        <>
          <h3 className="exguide__h">Qué trabaja</h3>
          <p className="exguide__muscles">
            <strong>{main}</strong>
            {rest ? `. También: ${rest}` : null}
          </p>
        </>
      ) : null}
    </div>
  );
}

/**
 * La ficha en una hoja, para abrirla desde el registro de un entreno o desde
 * el buscador de ejercicios (con `action`, p. ej. «Añadir a la rutina»).
 */
export function ExerciseGuideSheet({
  exercise,
  onClose,
  action,
}: {
  exercise: Exercise | null;
  onClose: () => void;
  action?: { label: string; onClick: (e: Exercise) => void };
}) {
  return (
    <IonModal isOpen={!!exercise} onDidDismiss={onClose} initialBreakpoint={0.92} breakpoints={[0, 0.92]} handle>
      <IonContent>
        <div className="rk-sheet">
          <SheetBar title={exercise?.name ?? ''} onCancel={onClose} cancelLabel="Cerrar" />
          {exercise ? (
            <div className="exguide__sheet">
              <ExerciseGuide exercise={exercise} />
              {action ? (
                <button type="button" className="rk-btn exguide__action" onClick={() => action.onClick(exercise)}>
                  {action.label}
                </button>
              ) : null}
              <ExerciseProgress exerciseId={exercise.id} isBodyweight={exercise.isBodyweight} />
            </div>
          ) : null}
        </div>
      </IonContent>
    </IonModal>
  );
}
