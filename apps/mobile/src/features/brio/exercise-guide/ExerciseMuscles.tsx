import { useMemo } from 'react';
import { useAtlas } from '../performance/use-atlas';
import { MUSCLE_NAME } from '../performance/labels';
import type { AtlasView } from '../performance/body-atlas';
import { motionFor } from './motions';
import { roleOf, viewShare, viewsToShow, weightsOf, zoneWeight, type MuscleWeights } from './muscles-view';
import './exercise-muscles.css';

/** Tempo del latido: el del movimiento del ejercicio si lo conocemos; si no, uno tranquilo. */
const DEFAULT_MS = 2600;

function Silhouette({ title, view, weights, ms }: { title: string; view: AtlasView; weights: MuscleWeights; ms: number }) {
  return (
    <figure className="exmus__view">
      <svg viewBox={view.viewBox} aria-hidden="true" style={{ ['--ms' as string]: `${ms}ms` }}>
        <path d={view.outline} className="exmus__outline" />
        {view.parts.map((part) => {
          const w = zoneWeight(part.muscles, weights);
          if (!part.muscles.length || w === 0) {
            return (
              <g key={part.slug} className={part.muscles.length ? 'exmus__zone' : `exmus__detail exmus__detail--${part.slug}`}>
                {part.d.map((d, i) => (
                  <path key={i} d={d} />
                ))}
              </g>
            );
          }
          return (
            <g key={part.slug} className={`exmus__zone is-working is-${roleOf(w)}`}>
              {part.d.map((d, i) => (
                <path key={i} d={d} />
              ))}
            </g>
          );
        })}
      </svg>
      <figcaption>{title}</figcaption>
    </figure>
  );
}

const names = (muscles: { muscle: string; weight: number }[], pick: (w: number) => boolean) =>
  muscles
    .filter((m) => pick(m.weight))
    .map((m) => MUSCLE_NAME[m.muscle] ?? m.muscle)
    .join(', ');

/**
 * La silueta del cuerpo (de hombre o de mujer según tu perfil) con los músculos
 * del ejercicio iluminados y latiendo al ritmo del movimiento: más fuerte lo
 * principal, más suave lo secundario. Enseña la vista donde se ve el trabajo
 * (frente, espalda o las dos). Con «reducir movimiento» quedan fijos.
 */
export function ExerciseMuscles({ code, muscles, name }: { code: string | null; muscles: { muscle: string; weight: number }[]; name: string }) {
  const { atlas, figure } = useAtlas();
  const weights = useMemo(() => weightsOf(muscles), [muscles]);
  const ms = motionFor(code)?.ms ?? DEFAULT_MS;

  const sides = useMemo(() => {
    if (!atlas) return [];
    const f = atlas[figure];
    return viewsToShow(viewShare(f.front, weights), viewShare(f.back, weights));
  }, [atlas, figure, weights]);

  const main = names(muscles, (w) => w >= 1);
  const rest = names(muscles, (w) => w < 1);
  const label = `Músculos que trabaja ${name}${main ? `: ${main}` : ''}${rest ? `. También: ${rest}` : ''}`;

  return (
    <div className="exmus" role="img" aria-label={label}>
      <div className={`exmus__views${sides.length === 1 ? ' is-single' : ''}`}>
        {atlas ? (
          sides.map((side) => <Silhouette key={side} title={side === 'front' ? 'Frente' : 'Espalda'} view={atlas[figure][side]} weights={weights} ms={ms} />)
        ) : (
          <div className="exmus__loading" aria-hidden="true" />
        )}
      </div>
      <div className="exmus__legend" aria-hidden="true">
        <span>
          <i className="is-primary" />
          Principal
        </span>
        {rest ? (
          <span>
            <i className="is-secondary" />
            Secundario
          </span>
        ) : null}
      </div>
    </div>
  );
}
