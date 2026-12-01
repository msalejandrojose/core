import { describe, expect, it } from 'vitest';
import { rigPose, suitableForRig } from './atlas-rig';
import { poseAt, solvePose } from './motion';
import { motionFor } from './motions';
import { RIG } from './rig-data';

const frame = (code: string, t: number) => {
  const m = motionFor(code)!;
  return { m, f: solvePose(poseAt(m, t), m.view ?? 'side') };
};

describe('figura realista en movimiento', () => {
  it('cada figura tiene todos sus trozos y articulaciones', () => {
    for (const rig of Object.values(RIG)) {
      expect(Object.keys(rig.groups).sort()).toEqual(
        ['head', 'lowerArmL', 'lowerArmR', 'lowerLegL', 'lowerLegR', 'thighL', 'thighR', 'torso', 'upperArmL', 'upperArmR'].sort(),
      );
      expect(Object.keys(rig.pivots)).toHaveLength(12);
      // Nada queda sin asignar: los trazados de la silueta están repartidos entre los trozos.
      expect(Object.values(rig.groups).reduce((n, g) => n + g.length, 0)).toBeGreaterThan(60);
    }
  });

  it('en la sentadilla la cadera baja pero los pies se quedan en el suelo', () => {
    const top = frame('back_squat', 0);
    const bottom = frame('back_squat', 1);
    const a = rigPose('male-front', top.f, { view: 'side', ground: true });
    const b = rigPose('male-front', bottom.f, { view: 'side', ground: true });
    // Abajo, la cadera queda más baja que arriba (en coordenadas del atlas, y más grande = más abajo).
    expect(b.hip.y + b.all[5]).toBeGreaterThan(a.hip.y + a.all[5]);
    // Y la cadera acaba por debajo de donde estaba de pie.
    expect(b.groups.thighL[3]).toBeLessThan(a.groups.thighL[3]);
  });

  it('con las manos sobre la cabeza (press), los antebrazos apuntan hacia arriba', () => {
    const top = frame('dumbbell_shoulder_press', 1);
    const p = rigPose('male-front', top.f, { view: 'front', ground: true });
    const rest = RIG['male-front'].pivots;
    // La muñeca queda por encima del hombro.
    expect(p.wrists[0].y).toBeLessThan(rest.shoulderL.y);
  });

  it('un movimiento sin suelo (dominadas) no ancla los pies', () => {
    const f = frame('pull_up', 1);
    const p = rigPose('male-front', f.f, { view: 'front', ground: false });
    expect(p.all).toEqual([1, 0, 0, 1, 0, 0]);
  });

  it('solo se anima de frente lo que mantiene el tronco de pie: tumbado no', () => {
    expect(suitableForRig([-90, -90])).toBe(true);
    expect(suitableForRig([-90, -50])).toBe(true);
    expect(suitableForRig([180, 180])).toBe(false);
    expect(suitableForRig([-90, 0])).toBe(false);
  });
});
