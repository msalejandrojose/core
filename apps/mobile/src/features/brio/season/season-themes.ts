import type { SeasonCode } from '../api';

/**
 * Tema visual de cada temporada: los colores de su aviso en Comida y las
 * partículas que caen (nieve, confeti, hojas…) o suben (corazones, chispas,
 * burbujas). La temporada del día la decide la API (`GET /brio/foods/season`);
 * aquí solo vive cómo se pinta.
 */

export type ParticleShape = 'snow' | 'star' | 'heart' | 'confetti' | 'leaf' | 'petal' | 'bat' | 'spark' | 'bubble';

/** `fall`: cae de arriba abajo. `rise`: sube desde abajo. Las dos se mecen. */
export type ParticleMotion = 'fall' | 'rise';

export interface ParticleLayer {
  shape: ParticleShape;
  colors: readonly string[];
  motion: ParticleMotion;
  /** Cuántas en el aviso; en la ráfaga de pantalla completa, el doble. */
  count: number;
  /** Tamaño en px, mínimo y máximo. */
  size: readonly [number, number];
  /** Segundos que tarda en cruzar, mínimo y máximo. */
  speed: readonly [number, number];
  /** Giran mientras caen (confeti, hojas). */
  spin?: boolean;
}

export interface SeasonTheme {
  /** Fondo del aviso, texto y acento (borde del dibujo, fecha). */
  bg: string;
  ink: string;
  accent: string;
  layers: readonly ParticleLayer[];
}

export const SEASON_THEMES: Record<SeasonCode, SeasonTheme> = {
  navidad: {
    bg: '#E8F3EC',
    ink: '#1E5B3A',
    accent: '#C0392B',
    layers: [
      { shape: 'snow', colors: ['#9FC3E0', '#B9D4EC', '#FFFFFF'], motion: 'fall', count: 14, size: [9, 16], speed: [6, 10] },
      { shape: 'star', colors: ['#E3B21C', '#F2C94C'], motion: 'fall', count: 4, size: [8, 12], speed: [7, 11], spin: true },
    ],
  },
  'san-valentin': {
    bg: '#FFE9EC',
    ink: '#A3123A',
    accent: '#E5484D',
    layers: [{ shape: 'heart', colors: ['#E5484D', '#FF8FA3', '#C4123B'], motion: 'rise', count: 12, size: [10, 18], speed: [5, 8] }],
  },
  carnaval: {
    bg: '#F3EAF5',
    ink: '#6B2E8A',
    accent: '#AF52DE',
    layers: [
      {
        shape: 'confetti',
        colors: ['#FF3B30', '#FFC21A', '#34C759', '#4B83C4', '#AF52DE', '#FF9500'],
        motion: 'fall',
        count: 22,
        size: [7, 11],
        speed: [4, 7],
        spin: true,
      },
    ],
  },
  'semana-santa': {
    bg: '#F1ECF7',
    ink: '#5B3E8C',
    accent: '#B07D2B',
    layers: [{ shape: 'petal', colors: ['#B79BD9', '#CDB6E6', '#E3B76A'], motion: 'fall', count: 12, size: [8, 13], speed: [7, 11], spin: true }],
  },
  'san-juan': {
    bg: '#FFEFE0',
    ink: '#9A3B0B',
    accent: '#FF5A1F',
    layers: [{ shape: 'spark', colors: ['#FF9500', '#FFC21A', '#FF5A1F'], motion: 'rise', count: 18, size: [4, 8], speed: [3, 6] }],
  },
  halloween: {
    bg: '#FFF0E0',
    ink: '#8A3B00',
    accent: '#FF8A1F',
    layers: [
      { shape: 'bat', colors: ['#3A2A3F', '#5B3E6B'], motion: 'rise', count: 7, size: [16, 24], speed: [6, 9] },
      { shape: 'leaf', colors: ['#FF8A1F', '#D9822B'], motion: 'fall', count: 5, size: [10, 14], speed: [7, 10], spin: true },
    ],
  },
  verano: {
    bg: '#FFF6D9',
    ink: '#7A5200',
    accent: '#FF9500',
    layers: [{ shape: 'bubble', colors: ['#4FB3E8', '#7FD0F2', '#FFC21A'], motion: 'rise', count: 12, size: [8, 16], speed: [5, 9] }],
  },
  otono: {
    bg: '#FBEBDD',
    ink: '#8A4A1A',
    accent: '#D9822B',
    layers: [
      { shape: 'leaf', colors: ['#D9822B', '#B8572A', '#E0A63A', '#8B5A2B'], motion: 'fall', count: 12, size: [11, 17], speed: [7, 11], spin: true },
    ],
  },
  invierno: {
    bg: '#EAF2FB',
    ink: '#2C5A85',
    accent: '#4B83C4',
    layers: [{ shape: 'snow', colors: ['#9FC3E0', '#BCD6EE'], motion: 'fall', count: 10, size: [8, 14], speed: [8, 12] }],
  },
  primavera: {
    bg: '#EEF7E6',
    ink: '#3E6B2A',
    accent: '#FF7A9A',
    layers: [{ shape: 'petal', colors: ['#FF9FB8', '#FFC2D1', '#F7E07A'], motion: 'fall', count: 12, size: [8, 13], speed: [7, 11], spin: true }],
  },
};

/** Una partícula ya colocada: dónde sale, cuánto tarda, cuánto se mece… */
export interface Particle {
  key: string;
  shape: ParticleShape;
  color: string;
  motion: ParticleMotion;
  spin: boolean;
  /** Posición horizontal, en % del ancho. */
  x: number;
  size: number;
  /** Duración y retraso, en segundos. */
  duration: number;
  delay: number;
  /** Cuánto se mece a cada lado, en px. */
  sway: number;
  opacity: number;
}

/** Generador pseudoaleatorio con semilla (mulberry32): mismas partículas en cada render. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Las partículas de una temporada. `ambient`: las del aviso, que no paran y
 * arrancan ya repartidas (retraso negativo). `burst`: una ráfaga a pantalla
 * completa al entrar en Comida, el doble de partículas, que pasa una vez.
 */
export function particlesFor(code: SeasonCode, mode: 'ambient' | 'burst'): Particle[] {
  const theme = SEASON_THEMES[code];
  const rnd = seeded(hash(`${code}:${mode}`));
  const between = ([min, max]: readonly [number, number]) => min + rnd() * (max - min);
  const out: Particle[] = [];
  theme.layers.forEach((layer, li) => {
    const count = mode === 'burst' ? layer.count * 2 : layer.count;
    for (let i = 0; i < count; i++) {
      const duration = between(layer.speed) * (mode === 'burst' ? 0.8 : 1);
      out.push({
        key: `${li}-${i}`,
        shape: layer.shape,
        color: layer.colors[i % layer.colors.length],
        motion: layer.motion,
        spin: !!layer.spin,
        // Repartidas a lo ancho con un poco de desorden, para que no se amontonen.
        x: ((i + rnd() * 0.9) / count) * 100,
        size: between(layer.size) * (mode === 'burst' ? 1.2 : 1),
        duration,
        delay: mode === 'burst' ? rnd() * 2.5 : -rnd() * duration,
        sway: 6 + rnd() * 14,
        // En el aviso, más suaves: van por detrás del texto.
        opacity: (0.65 + rnd() * 0.35) * (mode === 'ambient' ? 0.7 : 1),
      });
    }
  });
  return out;
}

/** Lo que dura la ráfaga: hasta que cae la última partícula. */
export function burstLength(particles: readonly Particle[]): number {
  return Math.max(0, ...particles.map((p) => p.delay + p.duration));
}
