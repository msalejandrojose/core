import { useEffect, useMemo, useState } from 'react';
import type { SeasonCode } from '../api';
import { burstLength, particlesFor, type Particle, type ParticleShape } from './season-themes';
import './season.css';

/** Dibujo de cada partícula (viewBox 24×24): relleno, salvo nieve y burbujas, que son trazo. */
function Shape({ shape, color }: { shape: ParticleShape; color: string }) {
  switch (shape) {
    case 'snow':
      return (
        <g fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round">
          <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
          <path d="M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5" />
        </g>
      );
    case 'star':
      return <path fill={color} d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3l-6.1 3.3 1.4-6.8-5.1-4.7 6.9-.8z" />;
    case 'heart':
      return <path fill={color} d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z" />;
    case 'confetti':
      return <rect x={8} y={3} width={8} height={18} rx={1.5} fill={color} />;
    case 'leaf':
      return (
        <g>
          <path fill={color} d="M4 20C4 10 10 4 20 4c0 10-6 16-16 16z" />
          <path d="M5 19 14 10" stroke="rgba(0,0,0,.18)" strokeWidth={1.4} strokeLinecap="round" />
        </g>
      );
    case 'petal':
      return <path fill={color} d="M12 3c4.5 4 4.5 14 0 18-4.5-4-4.5-14 0-18z" />;
    case 'bat':
      return (
        <path
          fill={color}
          d="M12 9.5c.6-1.6 1.4-1.6 2 0 2.4-2 5.6-2.4 9-.5-1.8.4-2.6 1.5-2.6 3.2-1.6-.9-3.4-.5-4.4 1.2-.8-.9-1.6-1.2-2.4-1.2h-3.2c-.8 0-1.6.3-2.4 1.2-1-1.7-2.8-2.1-4.4-1.2 0-1.7-.8-2.8-2.6-3.2 3.4-1.9 6.6-1.5 9 .5.6-1.6 1.4-1.6 2 0z"
        />
      );
    case 'spark':
      return <circle cx={12} cy={12} r={6} fill={color} />;
    case 'bubble':
      return <circle cx={12} cy={12} r={8} fill="none" stroke={color} strokeWidth={2} />;
  }
}

function ParticleView({ p }: { p: Particle }) {
  return (
    <span
      className={`sfx__p sfx__p--${p.motion}`}
      style={
        {
          left: `${p.x}%`,
          width: p.size,
          '--sfx-d': `${p.duration}s`,
          '--sfx-delay': `${p.delay}s`,
          '--sfx-sway': `${p.sway}px`,
          opacity: p.opacity,
          color: p.color,
        } as React.CSSProperties
      }
    >
      <span className={`sfx__i${p.spin ? ' is-spin' : ''}${p.shape === 'spark' ? ' is-glow' : ''}`}>
        <svg width={p.size} height={p.size} viewBox="0 0 24 24">
          <Shape shape={p.shape} color={p.color} />
        </svg>
      </span>
    </span>
  );
}

/**
 * Las partículas de una temporada sobre su contenedor (que debe ser
 * `position: relative`). Decorativo: sin eventos ni lector de pantalla, y
 * apagado con «reducir movimiento».
 */
export function SeasonFx({ code, mode = 'ambient' }: { code: SeasonCode; mode?: 'ambient' | 'burst' }) {
  const particles = useMemo(() => particlesFor(code, mode), [code, mode]);
  return (
    <span className={`sfx sfx--${mode}`} aria-hidden="true">
      {particles.map((p) => (
        <ParticleView key={p.key} p={p} />
      ))}
    </span>
  );
}

/** Temporadas cuya ráfaga ya se vio en esta sesión de la app: solo sale una vez. */
const burstSeen = new Set<SeasonCode>();

/**
 * Ráfaga a pantalla completa (nieve, confeti, corazones…) la primera vez que
 * se entra en Comida en una temporada. Pasa una vez y se quita sola.
 */
export function SeasonBurst({ code }: { code: SeasonCode }) {
  const [on, setOn] = useState(() => !burstSeen.has(code));
  useEffect(() => {
    if (!on) return;
    burstSeen.add(code);
    const ms = burstLength(particlesFor(code, 'burst')) * 1000 + 300;
    const timer = window.setTimeout(() => setOn(false), ms);
    return () => window.clearTimeout(timer);
  }, [on, code]);
  return on ? <SeasonFx code={code} mode="burst" /> : null;
}
