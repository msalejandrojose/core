import { describe, expect, it } from 'vitest';
import { burstLength, particlesFor, SEASON_THEMES } from './season-themes';
import { seasonWhen } from './season';
import type { SeasonCode } from '../api';

const CODES = Object.keys(SEASON_THEMES) as SeasonCode[];

describe('temporadas', () => {
  it('cada temporada tiene partículas, siempre las mismas', () => {
    for (const code of CODES) {
      const a = particlesFor(code, 'ambient');
      expect(a.length).toBeGreaterThan(0);
      expect(particlesFor(code, 'ambient')).toEqual(a);
    }
  });

  it('el aviso arranca con las partículas ya repartidas y la ráfaga pasa una vez', () => {
    for (const code of CODES) {
      const ambient = particlesFor(code, 'ambient');
      const burst = particlesFor(code, 'burst');
      expect(ambient.every((p) => p.delay <= 0)).toBe(true);
      expect(burst.every((p) => p.delay >= 0)).toBe(true);
      expect(burst.length).toBe(ambient.length * 2);
      expect(burstLength(burst)).toBeGreaterThan(2);
      expect(burstLength(burst)).toBeLessThan(15);
      for (const p of [...ambient, ...burst]) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(100);
      }
    }
  });

  it('dice hasta cuándo dura una fiesta', () => {
    expect(seasonWhen({ kind: 'festivity', endsOn: '2027-01-06' }, '2026-12-03')).toBe('Hasta el 6 de enero');
    expect(seasonWhen({ kind: 'festivity', endsOn: '2026-02-14' }, '2026-02-14')).toBe('Solo hoy');
    expect(seasonWhen({ kind: 'season', endsOn: '2026-09-15' }, '2026-07-01')).toBe('De temporada');
  });
});
