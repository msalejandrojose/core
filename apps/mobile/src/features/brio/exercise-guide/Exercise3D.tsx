import { useEffect, useRef, useState } from 'react';
import {
  AmbientLight,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { BODY, GROUND, jointOf, poseAt, solvePose, torsoOffset, type Frame, type Vec } from './motion';
import { motionFor } from './motions';
import { roleOf, weightsOf, type MuscleWeights } from './muscles-view';
import { useLoop, usePrefersReducedMotion } from './use-loop';
import './exercise-3d.css';

/** Unidades del muñeco (cm de la figura) a unidades de la escena. */
const S = 38;

const BASE = new Color('#d4d4da');
const PRIMARY = new Color('#34c759');
const SECONDARY = new Color('#7fdc98');
const MINOR = new Color('#b9ecc7');
const colorFor = (w: number) => (w <= 0 ? BASE : roleOf(w) === 'primary' ? PRIMARY : roleOf(w) === 'secondary' ? SECONDARY : MINOR);

type Seg = 'torso' | 'thigh' | 'shin' | 'upperArm' | 'forearm';

/**
 * Un músculo como un bulto sobre un segmento: dónde (a lo largo del segmento,
 * hacia delante o atrás) y de qué tamaño. Es un muñeco de maniquí, no
 * anatomía: lo justo para ver qué músculo trabaja y cómo se mueve.
 */
interface Blob {
  muscle: string;
  seg: Seg;
  along: number;
  front: number;
  side: number;
  size: [number, number, number];
}
const BLOBS: Blob[] = [
  { muscle: 'QUADS', seg: 'thigh', along: 0.5, front: 0.12, side: 0, size: [0.12, 0.4, 0.12] },
  { muscle: 'HAMSTRINGS', seg: 'thigh', along: 0.5, front: -0.12, side: 0, size: [0.115, 0.38, 0.12] },
  { muscle: 'GLUTES', seg: 'thigh', along: 0.0, front: -0.12, side: 0, size: [0.12, 0.13, 0.14] },
  { muscle: 'CALVES', seg: 'shin', along: 0.28, front: -0.08, side: 0, size: [0.095, 0.3, 0.095] },
  { muscle: 'BICEPS', seg: 'upperArm', along: 0.5, front: 0.065, side: 0, size: [0.07, 0.3, 0.07] },
  { muscle: 'TRICEPS', seg: 'upperArm', along: 0.5, front: -0.065, side: 0, size: [0.07, 0.3, 0.07] },
  { muscle: 'FOREARMS', seg: 'forearm', along: 0.3, front: 0.03, side: 0, size: [0.07, 0.3, 0.07] },
  { muscle: 'CHEST', seg: 'torso', along: 0.74, front: 0.17, side: 0.16, size: [0.1, 0.16, 0.16] },
  { muscle: 'ABS', seg: 'torso', along: 0.38, front: 0.2, side: 0, size: [0.06, 0.34, 0.2] },
  { muscle: 'LATS', seg: 'torso', along: 0.6, front: -0.18, side: 0.2, size: [0.07, 0.34, 0.2] },
  { muscle: 'TRAPS', seg: 'torso', along: 0.92, front: -0.14, side: 0, size: [0.09, 0.16, 0.24] },
  { muscle: 'LOWER_BACK', seg: 'torso', along: 0.22, front: -0.18, side: 0, size: [0.07, 0.24, 0.2] },
];
const DELTS = ['FRONT_DELT', 'SIDE_DELT', 'REAR_DELT'];

const Y = new Vector3(0, 1, 0);
const FRONT = new Vector3(1, 0, 0);
const SIDE = new Vector3(0, 0, 1);

function place(mesh: Object3D, a: Vector3, b: Vector3) {
  const d = b.clone().sub(a);
  const l = d.length() || 1e-4;
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.quaternion.setFromUnitVectors(Y, d.clone().divideScalar(l));
}

interface Rig {
  scene: Scene;
  render: (frame: Frame, view: 'side' | 'front', azimuth: number) => void;
  resize: (w: number, h: number) => void;
  dispose: () => void;
}

function buildRig(canvas: HTMLCanvasElement, weights: MuscleWeights, female: boolean, codeRef: string | null): Rig {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 50);
  scene.add(new HemisphereLight('#ffffff', '#c8c8d0', 1.1), new AmbientLight('#ffffff', 0.35));
  const sun = new DirectionalLight('#ffffff', 1.4);
  sun.position.set(3, 6, 4);
  scene.add(sun);

  const geos: BufferGeometry[] = [];
  const mats: Material[] = [];
  const geo = <T extends BufferGeometry>(g: T) => (geos.push(g), g);
  const mat = (c: Color) => {
    const m = new MeshStandardMaterial({ color: c.clone(), roughness: 0.72, metalness: 0.02 });
    mats.push(m);
    return m;
  };

  // Suelo.
  const floor = new Mesh(geo(new CircleGeometry(2.6, 48)), new MeshStandardMaterial({ color: '#ececf1', roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.01;
  mats.push(floor.material as Material);
  scene.add(floor);

  const gearMat = mat(new Color('#4a4a52'));
  const gear = new Group();
  scene.add(gear);
  const rod = new Mesh(geo(new CylinderGeometry(0.035, 0.035, 2.3, 12)), gearMat);
  const discL = new Mesh(geo(new CylinderGeometry(0.34, 0.34, 0.07, 28)), gearMat);
  const discR = new Mesh(geo(new CylinderGeometry(0.34, 0.34, 0.07, 28)), gearMat);
  for (const m of [rod, discL, discR]) {
    m.rotation.x = Math.PI / 2;
    gear.add(m);
  }
  discL.position.z = 1.05;
  discR.position.z = -1.05;
  gear.visible = false;

  const hipScale = female ? 1.12 : 1;
  const shoulderScale = female ? 0.9 : 1;

  // Piezas del cuerpo: cápsulas con la longitud de cada segmento del muñeco.
  const capsule = (r: number, length: number, color = BASE) => {
    const m = new Mesh(geo(new CapsuleGeometry(r, length, 6, 14)), mat(color));
    scene.add(m);
    return m;
  };
  const sphere = (r: number, color = BASE) => {
    const m = new Mesh(geo(new SphereGeometry(r, 20, 14)), mat(color));
    scene.add(m);
    return m;
  };
  const torsoLen = BODY.torso / S;
  const torso = capsule(0.3, torsoLen);
  const head = sphere(0.25);
  const pelvis = sphere(0.3 * hipScale);
  const limbs = [0, 1].map(() => ({
    upperArm: capsule(0.105, BODY.upperArm / S),
    forearm: capsule(0.085, BODY.forearm / S),
    hand: sphere(0.09),
    thigh: capsule(0.17 * hipScale, BODY.thigh / S),
    shin: capsule(0.125, BODY.shin / S),
    foot: capsule(0.07, BODY.foot / S),
    shoulder: sphere(0.15 * shoulderScale),
  }));

  // Músculos como bultos de color; los que no se trabajan, del color del cuerpo.
  const blobGeo = geo(new SphereGeometry(1, 18, 12));
  const blobs: { def: Blob; mesh: Mesh; limb: number }[] = [];
  for (const def of BLOBS) {
    const limbsNeeded = def.seg === 'torso' ? [0] : [0, 1];
    for (const limb of limbsNeeded) {
      for (const sgn of def.side ? [1, -1] : [0]) {
        const mesh = new Mesh(blobGeo, mat(colorFor(weights[def.muscle] ?? 0)));
        mesh.userData.sgn = sgn;
        scene.add(mesh);
        blobs.push({ def: { ...def, side: def.side * sgn }, mesh, limb });
      }
    }
  }
  const deltW = Math.max(...DELTS.map((m) => weights[m] ?? 0));
  for (const l of limbs) {
    l.shoulder.material = mat(colorFor(deltW));
  }

  const resize = (w: number, h: number) => {
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
  };

  const target = new Vector3(0, 1.65, 0);
  const render: Rig['render'] = (frame, view, azimuth) => {
    const v = (p: Vec, z = 0): Vector3 =>
      view === 'front' ? new Vector3(0, (GROUND - p[1]) / S, (p[0] - 100) / S) : new Vector3((p[0] - 100) / S, (GROUND - p[1]) / S, z);

    const hip = v(frame.hip);
    const sh = v(frame.shoulder);
    const hd = v(frame.head);
    // Cadera y hombros a los lados en vista de perfil; en la de frente ya vienen separados.
    const armZ = (BODY.shoulderW * shoulderScale) / S;
    const hipZ = (BODY.hipW * hipScale) / S;

    // Tronco y cabeza.
    place(torso, hip, sh);
    // El tronco se acorta con la inclinación en las poses de frente (escorzo); el resto no cambia de largo.
    torso.scale.set(0.78, hip.distanceTo(sh) / torsoLen, (female ? 1.15 : 1.35));
    const pts: Record<string, [Vector3, Vector3]> = { torso0: [hip, sh] };
    head.position.copy(hd);
    pelvis.position.copy(hip);

    // Brazos y piernas.
    limbs.forEach((l, i) => {
      const arm = frame.arms[i] ?? frame.arms[0];
      const leg = frame.legs[i] ?? frame.legs[0];
      const side = i === 0 ? 1 : -1;
      const shoulder = view === 'front' ? v(arm.root) : v(arm.root, side * armZ);
      const elbow = view === 'front' ? v(arm.mid) : v(arm.mid, side * armZ);
      const wrist = view === 'front' ? v(arm.end) : v(arm.end, side * armZ);
      place(l.upperArm, shoulder, elbow);
      place(l.forearm, elbow, wrist);
      pts[`upperArm${i}`] = [shoulder, elbow];
      pts[`forearm${i}`] = [elbow, wrist];
      l.hand.position.copy(wrist);
      l.shoulder.position.copy(shoulder);

      const hipJ = view === 'front' ? v(leg.root) : v(leg.root, side * hipZ);
      const knee = view === 'front' ? v(leg.mid) : v(leg.mid, side * hipZ);
      const ankle = view === 'front' ? v(leg.end) : v(leg.end, side * hipZ);
      const toe = leg.tip ? (view === 'front' ? v(leg.tip) : v(leg.tip, side * hipZ)) : ankle.clone().add(new Vector3(0.3, 0, 0));
      place(l.thigh, hipJ, knee);
      place(l.shin, knee, ankle);
      place(l.foot, ankle, toe);
      pts[`thigh${i}`] = [hipJ, knee];
      pts[`shin${i}`] = [knee, ankle];
    });

    // Barra: en las manos (press, remo…) o sobre la espalda (sentadilla), según el ejercicio.
    const props = motionFor(codeRef)?.props ?? [];
    const plate = props.find((x) => x.kind === 'plate');
    const barProp = props.some((x) => x.kind === 'bar');
    gear.visible = !!plate || barProp;
    if (plate && plate.kind === 'plate') {
      const at = torsoOffset(frame, jointOf(frame, plate.at), plate.off, plate.shift);
      gear.position.copy(v(at));
    } else if (barProp) {
      gear.position.copy(v(frame.arms[0].end));
    }

    // Bultos de músculo: orientados con su segmento, hacia delante o atrás del cuerpo.
    for (const { def, mesh, limb } of blobs) {
      const [a, b] = pts[`${def.seg}${def.seg === 'torso' ? 0 : limb}`];
      const d = b.clone().sub(a);
      const len = d.length();
      const along = d.clone().normalize();
      // «Delante» del segmento: el delante del cuerpo sin la parte que va a lo largo del segmento.
      const front = FRONT.clone().addScaledVector(along, -FRONT.dot(along)).normalize();
      const side = SIDE.clone().addScaledVector(along, -SIDE.dot(along)).normalize();
      // De perfil, cada pierna y brazo va a un lado del cuerpo.
      const limbSide = def.seg === 'torso' || view === 'front' ? 0 : (limb === 0 ? 1 : -1) * ((def.seg === 'thigh' || def.seg === 'shin' ? BODY.hipW * hipScale : BODY.shoulderW * shoulderScale) / S);
      mesh.position
        .copy(a)
        .addScaledVector(d, def.along)
        .addScaledVector(front, def.front * (def.seg === 'torso' ? 1 : 0.9))
        .addScaledVector(side, def.side + limbSide);
      const basis = new Matrix4().makeBasis(front, along, side);
      mesh.quaternion.setFromRotationMatrix(basis);
      mesh.scale.set(def.size[0], def.size[1] * len, def.size[2]);
    }

    // Cámara: gira alrededor del cuerpo mirando a su altura.
    const r = 8.4;
    camera.position.set(Math.sin(azimuth) * r, 2.4, Math.cos(azimuth) * r);
    camera.lookAt(target);
    renderer.render(scene, camera);
  };

  return {
    scene,
    render,
    resize,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      renderer.dispose();
    },
  };
}

/**
 * Prueba: el ejercicio en 3D con un maniquí que se mueve con las poses de
 * siempre. Se puede girar la cámara arrastrando; sola, se balancea para
 * enseñar el movimiento desde varios lados.
 */
export default function Exercise3D({ code, muscles, name, female, at, azimuth }: { code: string | null; muscles: { muscle: string; weight: number }[]; name: string; female?: boolean; at?: number; azimuth?: number }) {
  const motion = motionFor(code);
  const reduced = usePrefersReducedMotion();
  const t = useLoop(motion, !reduced && at === undefined);
  const canvas = useRef<HTMLCanvasElement>(null);
  const rig = useRef<Rig | null>(null);
  const [ok, setOk] = useState(true);
  const drag = useRef({ on: false, x: 0, az: 0.7, manual: false });
  const tRef = useRef(0);
  const current = at ?? (reduced ? 1 : t);
  useEffect(() => {
    tRef.current = current;
  }, [current]);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !motion) return;
    let r: Rig;
    try {
      r = buildRig(el, weightsOf(muscles), !!female, code);
    } catch {
      setOk(false);
      return;
    }
    rig.current = r;
    const fit = () => r.resize(el.clientWidth || 300, el.clientHeight || 320);
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    let raf = 0;
    const loop = (now: number) => {
      const d = drag.current;
      // Sin tocar, la cámara se balancea alrededor del perfil.
      const az = azimuth ?? (d.manual ? d.az : 0.75 + Math.sin(now / 3200) * 0.5);
      r.render(solvePose(poseAt(motion, phaseOf(tRef.current)), motion.view ?? 'side'), motion.view ?? 'side', az);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      r.dispose();
      rig.current = null;
    };
  }, [motion, muscles, female, azimuth, code]);

  if (!motion || !ok) return null;
  return (
    <div className="ex3d" role="img" aria-label={`Animación en 3D de cómo se hace: ${name}`}>
      <canvas
        ref={canvas}
        className="ex3d__canvas"
        onPointerDown={(e) => {
          drag.current = { ...drag.current, on: true, x: e.clientX, manual: true };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d.on) return;
          d.az -= (e.clientX - d.x) * 0.012;
          d.x = e.clientX;
        }}
        onPointerUp={() => (drag.current.on = false)}
      />
      <span className="ex3d__hint">Arrastra para girar</span>
    </div>
  );
}

/** `useLoop` ya devuelve la fase; con `at` fijo se usa tal cual. */
const phaseOf = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
