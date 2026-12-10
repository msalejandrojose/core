import { useEffect, useMemo, useState } from 'react';
import { IonContent, IonModal } from '@ionic/react';
import { ExerciseGuideSheet } from '../exercise-guide/ExerciseGuide';
import { hasExactName, searchExercises } from '../exercise-guide/search';
import { SWIPE_TO_CLOSE } from '../sheets/swipe';
import { MUSCLE_NAME } from '../performance/labels';
import { perfApi, type Exercise } from '../performance/perf.api';
import { Icon, SearchField, SheetBar } from '../ui/kit';
import { PATHS } from '../ui/paths';

/** Grupos para filtrar: los músculos del MuscleEngine agrupados como en el gimnasio. */
const GROUPS: { id: string; label: string; muscles: string[] }[] = [
  { id: 'chest', label: 'Pecho', muscles: ['CHEST'] },
  { id: 'back', label: 'Espalda', muscles: ['LATS', 'TRAPS', 'LOWER_BACK'] },
  { id: 'shoulders', label: 'Hombro', muscles: ['FRONT_DELT', 'SIDE_DELT', 'REAR_DELT'] },
  { id: 'arms', label: 'Brazos', muscles: ['BICEPS', 'TRICEPS', 'FOREARMS'] },
  { id: 'legs', label: 'Pierna', muscles: ['QUADS', 'HAMSTRINGS', 'GLUTES', 'CALVES'] },
  { id: 'core', label: 'Core', muscles: ['ABS'] },
];

/** Músculos principales de un ejercicio, en texto. */
const primaryMuscles = (e: Pick<Exercise, 'muscles'>) =>
  e.muscles
    .filter((m) => m.weight >= 1)
    .map((m) => MUSCLE_NAME[m.muscle] ?? m.muscle)
    .join(', ');

/**
 * Buscador del catálogo de ejercicios con filtro por grupo muscular. Muestra
 * qué trabaja cada uno para elegir con criterio, y con ⓘ abre su ficha
 * (animación, cómo se hace y qué trabaja) para verlo antes de añadirlo.
 */
export function ExercisePicker({
  onPick,
  onCancel,
  exclude = [],
  sheet = false,
}: {
  onPick: (e: Exercise) => void;
  onCancel: () => void;
  exclude?: string[];
  /** Dentro de una hoja: cabecera fija arriba, la lista ocupa el resto y no se abre el teclado solo. */
  sheet?: boolean;
}) {
  const [catalog, setCatalog] = useState<Exercise[] | null>(null);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [guide, setGuide] = useState<Exercise | null>(null);

  useEffect(() => {
    perfApi
      .exercises()
      .then(setCatalog)
      .catch(() => setCatalog([]));
  }, []);

  const q = query.trim();
  const { matches, approximate } = useMemo(() => {
    const muscles = GROUPS.find((g) => g.id === group)?.muscles ?? null;
    const base = (catalog ?? [])
      .filter((e) => !exclude.includes(e.id))
      .filter((e) => !muscles || e.muscles.some((m) => m.weight >= 1 && muscles.includes(m.muscle)));
    // Con búsqueda, por lo bien que encaja (perdonando letras mal puestas); sin ella, por orden alfabético.
    const list = q ? searchExercises(base, q) : [...base].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    return { matches: list, approximate: !!q && list.length > 0 && !hasExactName(base, q) };
  }, [catalog, q, group, exclude]);

  return (
    <div className={`routine__picker${sheet ? ' routine__picker--sheet' : ''}`}>
      <div className="routine__head">
        <SearchField label="Buscar ejercicio" placeholder="Press banca, sentadilla…" value={query} onChange={setQuery} autoFocus={!sheet} />
        <div className="routine__groups" role="group" aria-label="Filtrar por músculo">
          {GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              className="workout__chip"
              aria-pressed={group === g.id}
              onClick={() => setGroup((x) => (x === g.id ? null : g.id))}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>
      {approximate ? <p className="rk-note routine__approx">No hay ninguno con ese nombre exacto. ¿Buscabas alguno de estos?</p> : null}
      <div className="rk-list routine__matches">
        {catalog === null ? (
          <div className="rk-row rk-row__sub">Cargando ejercicios…</div>
        ) : matches.length ? (
          matches.slice(0, 40).map((e) => (
            <div key={e.id} className="rk-row routine__match">
              <button type="button" className="routine__info" aria-label={`Ver cómo se hace ${e.name}`} onClick={() => setGuide(e)}>
                <Icon d={PATHS.info} size={18} stroke={2.2} />
              </button>
              <button type="button" className="routine__pick" onClick={() => onPick(e)}>
                <span className="rk-row__main">
                  <span className="rk-row__title">{e.name}</span>
                  <span className="rk-row__sub">{primaryMuscles(e) || 'Sin músculos asignados'}</span>
                </span>
                <span className="routine__add" aria-hidden="true">
                  +
                </span>
              </button>
            </div>
          ))
        ) : (
          <div className="rk-row rk-row__sub">Ningún ejercicio coincide.</div>
        )}
      </div>
      {sheet ? null : (
        <button type="button" className="rk-textbtn routine__cancel" onClick={onCancel}>
          Cancelar
        </button>
      )}
      <ExerciseGuideSheet
        exercise={guide}
        onClose={() => setGuide(null)}
        action={{
          label: 'Añadir',
          onClick: (e) => {
            setGuide(null);
            onPick(e);
          },
        }}
      />
    </div>
  );
}

/**
 * El buscador en una hoja a pantalla completa: el campo y los grupos se quedan
 * arriba y la lista ocupa el resto, así al abrirse el teclado se siguen viendo los
 * ejercicios (antes el buscador iba al final de la pantalla y el teclado lo tapaba).
 */
export function ExercisePickerSheet({
  isOpen,
  onPick,
  onCancel,
  exclude,
}: {
  isOpen: boolean;
  onPick: (e: Exercise) => void;
  onCancel: () => void;
  exclude?: string[];
}) {
  return (
    <IonModal isOpen={isOpen} onDidDismiss={onCancel} className="rk-modal-full" {...SWIPE_TO_CLOSE}>
      <IonContent>
        <div className="rk-sheet routine__sheet">
          <SheetBar title="Añadir ejercicio" cancelLabel="Cancelar" onCancel={onCancel} />
          {isOpen ? <ExercisePicker sheet onPick={onPick} onCancel={onCancel} exclude={exclude} /> : null}
        </div>
      </IonContent>
    </IonModal>
  );
}
