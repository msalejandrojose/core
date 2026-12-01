import type { WeekDot } from '../today/today-visuals';
import { activityLook } from '../ui/activity-look';

/**
 * La tarjeta del mes para compartir (formato historia de Instagram, 1080×1920),
 * dibujada en un canvas: así sale idéntica en cualquier móvil y no depende de
 * capturar la pantalla.
 */

export const CARD_W = 1080;
export const CARD_H = 1920;

export interface CardStat {
  label: string;
  value: string;
}

export interface CardData {
  /** «Diciembre 2026». */
  title: string;
  /** Una línea bajo el título («12 entrenos · 9 h 20 min»). */
  subtitle: string;
  /** Cada semana con el número de día y el punto de cada día; `null` = día de otro mes. */
  weeks: { label: string; days: ({ n: number; dot: WeekDot } | null)[] }[];
  stats: CardStat[];
}

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const GREEN = '#34c759';

/** Resuelve `var(--brio-heart)` al color real del tema. */
export function cssColor(value: string, root: HTMLElement = document.documentElement): string {
  const m = /^var\((--[\w-]+)\)$/.exec(value.trim());
  if (!m) return value;
  return getComputedStyle(root).getPropertyValue(m[1]).trim() || '#8e8e93';
}

function icon(ctx: CanvasRenderingContext2D, d: string, cx: number, cy: number, size: number, color: string, width = 2.3) {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(d));
  ctx.restore();
}

function dayDot(ctx: CanvasRenderingContext2D, dot: WeekDot, cx: number, cy: number, r: number) {
  const look = dot.sport ? activityLook(dot.sport) : null;
  const color = look ? cssColor(look.color) : '#8e8e93';
  const done = dot.state === 'done';
  if (done) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    if (look) icon(ctx, look.path, cx, cy, r * 1.0, '#ffffff', 2.4);
    // Check verde, abajo a la derecha.
    const br = r * 0.36;
    const bx = cx + r * 0.72;
    const by = cy + r * 0.72;
    ctx.fillStyle = GREEN;
    ctx.strokeStyle = '#1c1c1e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(bx - br * 0.45, by + br * 0.02);
    ctx.lineTo(bx - br * 0.1, by + br * 0.38);
    ctx.lineTo(bx + br * 0.48, by - br * 0.32);
    ctx.stroke();
    return;
  }
  // Sin hacer: un aro suave y, si había algo planificado, su icono apagado.
  ctx.strokeStyle = dot.state === 'missed' ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 6;
  if (dot.state === 'missed') ctx.setLineDash([10, 9]);
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (look && dot.state !== 'rest') icon(ctx, look.path, cx, cy, r * 0.95, 'rgba(255,255,255,0.28)', 2.2);
}

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif';

/** Dibuja la tarjeta en un canvas de `CARD_W × CARD_H`. */
export function drawMonthCard(ctx: CanvasRenderingContext2D, data: CardData): void {
  // Fondo.
  const g = ctx.createLinearGradient(0, 0, 0, CARD_H);
  g.addColorStop(0, '#1c1c1e');
  g.addColorStop(1, '#10241a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const pad = 84;
  // Marca y título.
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(pad + 22, 150, 22, -Math.PI / 2, Math.PI * 1.45);
  ctx.stroke();
  text(ctx, 'Brío', pad + 64, 164, `700 44px ${FONT}`, '#ffffff');
  text(ctx, data.title, pad, 330, `800 92px ${FONT}`, '#ffffff');
  text(ctx, data.subtitle, pad, 402, `500 40px ${FONT}`, 'rgba(255,255,255,0.72)');

  // Semanas.
  const gridTop = 520;
  const col = (CARD_W - pad * 2) / 7;
  const r = Math.min(52, col / 2 - 8);
  LETTERS.forEach((l, i) => text(ctx, l, pad + col * i + col / 2, gridTop, `700 32px ${FONT}`, 'rgba(255,255,255,0.5)', 'center'));
  const rowH = Math.min(150, (1130 - gridTop) / Math.max(data.weeks.length, 1));
  data.weeks.forEach((w, row) => {
    const cy = gridTop + 40 + rowH * row + rowH / 2;
    w.days.forEach((d, i) => {
      if (!d) return;
      const cx = pad + col * i + col / 2;
      dayDot(ctx, d.dot, cx, cy, r);
    });
  });

  // Cifras.
  const statsTop = 1190;
  const cols = 2;
  const cellW = (CARD_W - pad * 2) / cols;
  data.stats.slice(0, 6).forEach((s, i) => {
    const x = pad + cellW * (i % cols);
    const y = statsTop + Math.floor(i / cols) * 190;
    text(ctx, s.value, x, y + 80, `800 84px ${FONT}`, '#ffffff');
    text(ctx, s.label, x, y + 128, `500 36px ${FONT}`, 'rgba(255,255,255,0.62)');
  });

  text(ctx, 'brio', CARD_W / 2, CARD_H - 84, `600 34px ${FONT}`, 'rgba(255,255,255,0.4)', 'center');
}

/** La tarjeta como imagen PNG. */
export function renderMonthCard(data: CardData): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('Sin canvas'));
  drawMonthCard(ctx, data);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo crear la imagen'))), 'image/png'));
}
