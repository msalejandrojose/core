import { Link } from 'react-router-dom';
import { IonContent, IonModal } from '@ionic/react';
import { CheckCircle, Icon, SectionHeader, SheetBar } from '../ui/kit';
import { PATHS } from '../ui/paths';
import { ActivityIcon } from '../ui/activity-icons';
import { SWIPE_TO_CLOSE } from '../sheets/swipe';
import type { Routine } from '../routines/routines.api';
import type { PlanFavorite, PlanLoad, PlanTemplate } from './plan.api';
import { favoriteMeta, isFavoriteSelected } from './session-pick';

/** Icono del descanso: una luna en gris, del mismo tamaño que los de actividad. */
export function RestIcon({ size = 36 }: { size?: number }) {
  return (
    <span className="brio-activity-icon session__rest-icon" aria-hidden="true" style={{ width: size, height: size }}>
      <Icon d={PATHS.moon} size={Math.round(size * 0.55)} stroke={2} />
    </span>
  );
}

export interface SessionSelection {
  routineId: string | null;
  templateCode: string | null;
  title: string;
  load: PlanLoad;
}

/**
 * Hoja «¿Qué toca?» de la sesión de un día: lo que más repites arriba, el
 * descanso y, debajo, tus rutinas y las sesiones tipo. Elegir algo cierra la
 * hoja; la página se queda solo con lo elegido.
 */
export function SessionPickSheet({
  isOpen,
  onClose,
  selection,
  favorites,
  routines,
  templates,
  newRoutinePath,
  onFavorite,
  onRoutine,
  onTemplate,
}: {
  isOpen: boolean;
  onClose: () => void;
  selection: SessionSelection;
  favorites: PlanFavorite[];
  routines: Routine[];
  templates: PlanTemplate[];
  newRoutinePath: string;
  onFavorite: (f: PlanFavorite) => void;
  onRoutine: (r: Routine) => void;
  onTemplate: (code: string) => void;
}) {
  const rest = selection.load === 'REST';
  const pickAnd =
    <T,>(f: (x: T) => void) =>
    (x: T) => {
      f(x);
      onClose();
    };
  const favorite = pickAnd(onFavorite);
  const routine = pickAnd(onRoutine);
  const template = pickAnd(onTemplate);
  const others = templates.filter((t) => t.code !== 'rest');

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} className="rk-modal-full" {...SWIPE_TO_CLOSE}>
      <IonContent>
        <div className="rk-sheet session-pick">
          <span className="rk-grab" aria-hidden="true" />
          <SheetBar title="¿Qué toca?" cancelLabel="Cerrar" onCancel={onClose} />

          <ul className="rk-list" aria-label="Lo que más repites">
            {favorites.map((f) => {
              const on = !rest && isFavoriteSelected(f, selection);
              return (
                <li key={f.key}>
                  <button type="button" className="rk-row session__opt" aria-pressed={on} onClick={() => favorite(f)}>
                    <ActivityIcon code={f.templateCode} kind={f.kind} name={f.title} tone="soft" size={36} />
                    <span className="rk-row__main">
                      <span className="rk-row__title">{f.title}</span>
                      <span className="rk-row__sub">{favoriteMeta(f)}</span>
                    </span>
                    <CheckCircle on={on} />
                  </button>
                </li>
              );
            })}
            <li>
              <button type="button" className="rk-row session__opt" aria-pressed={rest} onClick={() => template('rest')}>
                <RestIcon />
                <span className="rk-row__main">
                  <span className="rk-row__title">Descanso</span>
                  <span className="rk-row__sub">Ese día comes algo menos</span>
                </span>
                <CheckCircle on={rest} />
              </button>
            </li>
          </ul>

          <section className="rk-section" aria-labelledby="pick-rutinas">
            <SectionHeader id="pick-rutinas">Tus rutinas</SectionHeader>
            <div className="plan__chips" role="group" aria-label="Tus rutinas">
              {routines.map((r) => {
                const on = !rest && selection.routineId === r.id;
                return (
                  <button key={r.id} type="button" aria-pressed={on} className={`plan__chip${on ? ' is-on' : ''}`} onClick={() => routine(r)}>
                    {r.name}
                  </button>
                );
              })}
              <Link to={newRoutinePath} className="plan__chip plan__chip--new" onClick={onClose}>
                + Nueva rutina
              </Link>
            </div>
          </section>

          {others.length ? (
            <section className="rk-section" aria-labelledby="pick-tipo">
              <SectionHeader id="pick-tipo">Sesiones tipo</SectionHeader>
              <div className="plan__chips" role="group" aria-label="Sesiones tipo">
                {others.map((t) => {
                  const on = !rest && !selection.routineId && selection.templateCode === t.code;
                  return (
                    <button key={t.code} type="button" aria-pressed={on} className={`plan__chip${on ? ' is-on' : ''}`} onClick={() => template(t.code)}>
                      {t.short}
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}
        </div>
      </IonContent>
    </IonModal>
  );
}
