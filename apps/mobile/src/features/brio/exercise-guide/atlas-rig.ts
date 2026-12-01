import { BODY, type Frame, type LimbFrame, type Motion, type Vec } from './motion';
import { RIG, type Pt, type RigData, type SegmentName } from './rig-data';

/**
 * Mueve la figura anatómica del mapa muscular con los movimientos de los
 * ejercicios. Cada ejercicio ya describe cómo se mueven las articulaciones (el
 * muñeco de palitos); aquí esas posiciones se traducen a giros y estiramientos
 * de los trozos de la figura (brazo, antebrazo, muslo, pierna, tronco), vista
 * de frente o de espalda:
 *
 * - de la pose solo se usa lo que se ve de frente: la altura de cada
 *   articulación y, en los movimientos de frente, también el lado;
 * - lo que en el movimiento va hacia delante o atrás se ve como escorzo: el
 *   segmento se acorta a lo largo de su eje (una sentadilla vista de frente
 *   baja la cadera y acorta los muslos).
 */

export type FigureKey = keyof typeof RIG;
/** Matriz de SVG: [a, b, c, d, e, f]. */
export type Matrix = [number, number, number, number, number, number];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

const mul = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const translate = (x: number, y: number): Matrix => [1, 0, 0, 1, x, y];
const rotate = (a: number): Matrix => [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0];
const scale = (sx: number, sy: number): Matrix => [sx, 0, 0, sy, 0, 0];
const apply = (m: Matrix, p: Pt): Pt => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });

export const matrixAttr = (m: Matrix) => `matrix(${m.map((n) => +n.toFixed(3)).join(' ')})`;

/** Lo más que se acorta un trozo en escorzo: de frente, un muslo que apunta a la cámara no desaparece. */
const MIN_STRETCH = 0.32;

/** Giro y estiramiento a lo largo del eje de un trozo: de `axis` (en reposo) a `target` (en la pose), colgando de `to`. */
function limbMatrix(pivot: Pt, axis: Pt, to: Pt, target: Pt): Matrix {
  const lenA = Math.hypot(axis.x, axis.y) || 1;
  const lenT = Math.hypot(target.x, target.y);
  // Un segmento casi de punta (escorzo total) no desaparece: se queda en un mínimo.
  const k = Math.max(lenT / lenA, MIN_STRETCH);
  const angleA = Math.atan2(axis.y, axis.x);
  const angleT = lenT < 1e-6 ? angleA : Math.atan2(target.y, target.x);
  return mul(translate(to.x, to.y), mul(rotate(angleT), mul(scale(k, 1), mul(rotate(-angleA), translate(-pivot.x, -pivot.y)))));
}

const sub = (p: Pt, q: Pt): Pt => ({ x: p.x - q.x, y: p.y - q.y });
const add = (p: Pt, q: Pt): Pt => ({ x: p.x + q.x, y: p.y + q.y });
const len = (p: Pt) => Math.hypot(p.x, p.y);

/** Cuánto sobresale la mano por debajo de la muñeca, en unidades del atlas. */
const HAND_REACH = 55;

/** Pose de referencia del muñeco: de pie, con la cadera en [100, 94]. */
const REF_HIP: Vec = [100, 94];

export interface RigPose {
  /** Matriz de cada trozo; `all` mueve el conjunto (para que los pies pisen el suelo). */
  groups: Record<SegmentName, Matrix>;
  all: Matrix;
  /** Dónde queda cada mano (muñeca) y el centro de la cadera, para colgar el material. */
  wrists: [Pt, Pt];
  /** Centro de cada mano (un poco más allá de la muñeca). */
  hands: [Pt, Pt];
  hip: Pt;
}

export interface RigOptions {
  /** `front`: el movimiento ya está en el plano de frente; `side`: está de perfil y se ve en escorzo. */
  view: 'side' | 'front';
  /** Con suelo, los pies se quedan apoyados; sin él (dominadas), el cuerpo sube y baja. */
  ground: boolean;
}

/** Vector de un segmento del muñeco llevado a la figura: en escorzo se pierde lo que va hacia delante o atrás. */
function target(v: Vec, k: number, neutral: Pt, view: 'side' | 'front'): Pt {
  return view === 'front' ? { x: v[0] * k, y: v[1] * k } : { x: neutral.x, y: v[1] * k };
}

/** Qué miembro del muñeco es el de cada lado de la figura (izquierda y derecha vistas de frente). */
function bySide(limbs: LimbFrame[], view: 'side' | 'front'): [LimbFrame, LimbFrame] {
  if (limbs.length === 0) throw new Error('Sin miembros');
  if (limbs.length === 1) return [limbs[0], limbs[0]];
  if (view === 'front') return limbs[0].root[0] <= limbs[1].root[0] ? [limbs[0], limbs[1]] : [limbs[1], limbs[0]];
  return [limbs[0], limbs[1]];
}

export function rigPose(key: FigureKey, frame: Frame, opts: RigOptions): RigPose {
  const rig: RigData = RIG[key];
  const p = rig.pivots;
  const hipN: Pt = { x: rig.body.cx, y: rig.body.hipY };
  const shoulderMidN: Pt = { x: rig.body.cx, y: rig.body.shoulderY };
  const torsoLenN = hipN.y - shoulderMidN.y;
  const kT = torsoLenN / BODY.torso;

  // Tronco: sube o baja con la cadera y se acorta si se inclina.
  const hipT: Pt = {
    x: hipN.x + (opts.view === 'front' ? (frame.hip[0] - REF_HIP[0]) * kT : 0),
    y: hipN.y + (frame.hip[1] - REF_HIP[1]) * kT,
  };
  const torsoVec: Vec = [frame.shoulder[0] - frame.hip[0], frame.shoulder[1] - frame.hip[1]];
  const torsoAxis: Pt = { x: 0, y: -torsoLenN };
  const torsoTarget = target(torsoVec, kT, torsoAxis, opts.view);
  const mTorso = limbMatrix(hipN, torsoAxis, hipT, torsoTarget);

  // La cabeza viaja con el cuello, sin deformarse.
  const neckT = apply(mTorso, rig.body.neck);
  const mHead = translate(neckT.x - rig.body.neck.x, neckT.y - rig.body.neck.y);

  const groups = { torso: mTorso, head: mHead } as Record<SegmentName, Matrix>;
  const [armL, armR] = bySide(frame.arms, opts.view);
  const [legL, legR] = bySide(frame.legs, opts.view);
  const wrists: [Pt, Pt] = [p.wristL, p.wristR];
  const hands: [Pt, Pt] = [p.wristL, p.wristR];
  const ankles: Pt[] = [];

  (['L', 'R'] as const).forEach((s, i) => {
    const arm = s === 'L' ? armL : armR;
    const leg = s === 'L' ? legL : legR;
    const shoulderN = p[`shoulder${s}`];
    const elbowN = p[`elbow${s}`];
    const wristN = p[`wrist${s}`];
    const hipJointN = p[`hip${s}`];
    const kneeN = p[`knee${s}`];
    const ankleN = p[`ankle${s}`];

    // Brazo: el hombro va con el tronco; después, cada segmento cuelga del anterior.
    const shoulderT = apply(mTorso, shoulderN);
    const upperAxis = sub(elbowN, shoulderN);
    const upperT = target(sub2(arm.mid, arm.root), len(upperAxis) / BODY.upperArm, upperAxis, opts.view);
    groups[`upperArm${s}`] = limbMatrix(shoulderN, upperAxis, shoulderT, upperT);
    const elbowT = add(shoulderT, upperT);
    const lowerAxis = sub(wristN, elbowN);
    const lowerT = target(sub2(arm.end, arm.mid), len(lowerAxis) / BODY.forearm, lowerAxis, opts.view);
    groups[`lowerArm${s}`] = limbMatrix(elbowN, lowerAxis, elbowT, lowerT);
    wrists[i] = add(elbowT, lowerT);
    const reach = len(lowerT) || 1;
    hands[i] = add(wrists[i], { x: (lowerT.x / reach) * HAND_REACH, y: (lowerT.y / reach) * HAND_REACH });

    // Pierna: la cadera va con la pelvis (sube y baja, no se estira).
    const hipJointT = add(hipT, sub(hipJointN, hipN));
    const thighAxis = sub(kneeN, hipJointN);
    const thighT = target(sub2(leg.mid, leg.root), len(thighAxis) / BODY.thigh, thighAxis, opts.view);
    groups[`thigh${s}`] = limbMatrix(hipJointN, thighAxis, hipJointT, thighT);
    const kneeT = add(hipJointT, thighT);
    const shinAxis = sub(ankleN, kneeN);
    const shinT = target(sub2(leg.end, leg.mid), len(shinAxis) / BODY.shin, shinAxis, opts.view);
    groups[`lowerLeg${s}`] = limbMatrix(kneeN, shinAxis, kneeT, shinT);
    ankles.push(add(kneeT, shinT));
  });

  // Con suelo, el pie más bajo se queda en el suelo, suba o baje la cadera.
  const lowest = Math.max(...ankles.map((a) => a.y));
  const all = opts.ground ? translate(0, rig.body.floor - lowest) : IDENTITY;
  return { groups, all, wrists, hands, hip: hipT };
}

const sub2 = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];

/**
 * ¿Se puede enseñar este movimiento con la figura de frente? Solo si el tronco
 * se mantiene más o menos de pie: tumbado (banca, abdominales) de frente no se ve nada.
 */
export function suitableForRig(torsoAngles: number[], minUpright = 0.55): boolean {
  return torsoAngles.every((a) => Math.abs(Math.sin((a * Math.PI) / 180)) >= minUpright);
}

/** ¿El movimiento se puede enseñar con la figura (tronco más o menos de pie en todo el recorrido)? */
export function rigSuitable(motion: Motion | null): motion is Motion {
  if (!motion) return false;
  const poses = [motion.a, motion.mid, motion.b].filter((p): p is NonNullable<typeof p> => !!p);
  return suitableForRig(poses.map((p) => p.torso));
}
