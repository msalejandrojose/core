import { memo, useMemo } from 'react';
import { useAtlas } from '../performance/use-atlas';
import type { AtlasView } from '../performance/body-atlas';
import { matrixAttr, rigPose, rigSuitable, type FigureKey } from './atlas-rig';
import { poseAt, solvePose, type Motion } from './motion';
import { motionFor } from './motions';
import { viewShare, weightsOf, zoneWeight, type MuscleWeights, roleOf } from './muscles-view';
import { RIG, type PathRef, type Pt, type SegmentName } from './rig-data';
import { useLoop, usePrefersReducedMotion } from './use-loop';
import './exercise-muscles.css';

/** Orden de dibujo: el tronco al fondo, luego piernas y brazos. */
const ORDER: SegmentName[] = ['torso', 'head', 'thighL', 'thighR', 'lowerLegL', 'lowerLegR', 'upperArmL', 'upperArmR', 'lowerArmL', 'lowerArmR'];

const Segment = memo(function Segment({ refs, view, weights }: { refs: PathRef[]; view: AtlasView; weights: MuscleWeights }) {
  return (
    <>
      {refs.map(([slug, pi, di]) => {
        const part = view.parts[pi];
        const w = part.muscles.length ? zoneWeight(part.muscles, weights) : 0;
        return <path key={`${slug}-${pi}-${di}`} d={part.d[di]} className={`exmus__zone${w > 0 ? ` is-working is-${roleOf(w)}` : part.muscles.length ? '' : ' exmus__detail'}`} />;
      })}
    </>
  );
});

function Gear({ motion, hands }: { motion: Motion; hands: [Pt, Pt] }) {
  const kinds = new Set((motion.props ?? []).map((p) => p.kind));
  const [l, r] = hands;
  if (kinds.has('bar') || kinds.has('plate')) {
    // Barra entre las dos manos, con discos en los extremos.
    const left = Math.min(l.x, r.x) - 70;
    const right = Math.max(l.x, r.x) + 70;
    const y = (l.y + r.y) / 2;
    return (
      <g className="exrig__gear">
        <rect x={left} y={y - 6} width={right - left} height={12} rx={6} />
        <rect x={left - 16} y={y - 60} width={26} height={120} rx={8} />
        <rect x={right - 10} y={y - 60} width={26} height={120} rx={8} />
      </g>
    );
  }
  if (kinds.has('dumbbell')) {
    return (
      <g className="exrig__gear">
        {[l, r].map((h, i) => (
          <g key={i}>
            <rect x={h.x - 40} y={h.y - 6} width={80} height={12} rx={6} />
            <rect x={h.x - 52} y={h.y - 34} width={24} height={68} rx={8} />
            <rect x={h.x + 28} y={h.y - 34} width={24} height={68} rx={8} />
          </g>
        ))}
      </g>
    );
  }
  return null;
}

/** El viewBox del atlas con sitio arriba y abajo: el cuerpo sube y baja. */
function roomy(viewBox: string): string {
  const [x, y, w, h] = viewBox.split(/\s+/).map(Number);
  return `${x} ${y - h * 0.22} ${w} ${h * 1.3}`;
}

/**
 * (`at` fija el punto del recorrido, de 0 a 1: para pruebas.)
 *
 * La figura realista del mapa muscular haciendo el ejercicio: los músculos que
 * trabaja, en verde, y el cuerpo moviéndose según las poses del ejercicio
 * (sentadilla, curl, press…). Vista de frente o de espalda, de hombre o de
 * mujer según el perfil. Con «reducir movimiento» se ve la posición final.
 */
export function ExerciseRig({ code, muscles, name, at }: { code: string | null; muscles: { muscle: string; weight: number }[]; name: string; at?: number }) {
  const motion = motionFor(code);
  const { atlas, figure } = useAtlas();
  const reduced = usePrefersReducedMotion();
  const suitable = rigSuitable(motion);
  const t = useLoop(suitable ? motion : null, !reduced);
  const weights = useMemo(() => weightsOf(muscles), [muscles]);

  const side = useMemo<'front' | 'back'>(() => {
    if (!atlas) return 'front';
    const f = atlas[figure];
    return viewShare(f.back, weights) > viewShare(f.front, weights) ? 'back' : 'front';
  }, [atlas, figure, weights]);

  if (!suitable) return null;
  const key = `${figure}-${side}` as FigureKey;
  const view = atlas?.[figure][side];
  const mview = motion.view ?? 'side';
  const rig = RIG[key];
  const pose = rigPose(key, solvePose(poseAt(motion, at ?? (reduced ? 1 : t)), mview), { view: mview, ground: motion.ground !== false });

  return (
    <div className="exmus exrig" role="img" aria-label={`Animación de cómo se hace: ${name}`}>
      {view ? (
        <svg viewBox={roomy(view.viewBox)} className="exrig__svg" aria-hidden="true">
          <g transform={matrixAttr(pose.all)}>
            {ORDER.map((seg) => (
              <g key={seg} transform={matrixAttr(pose.groups[seg])}>
                <Segment refs={rig.groups[seg]} view={view} weights={weights} />
              </g>
            ))}
            <Gear motion={motion} hands={pose.hands} />
          </g>
        </svg>
      ) : (
        <div className="exmus__loading" aria-hidden="true" />
      )}
    </div>
  );
}
