import { calm } from './motion';

// Pétalos sobre la página. Caen mientras se ve la portada, se apartan del
// puntero y salen a puñados con `burst`. Se mueven con la página, así que se
// quedan atrás al bajar, y se apagan al pasar por encima de lo que se lee.

interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  turn: number;
  spin: number;
  flip: number;
  /** Segundos en los que aún no se apaga sobre el texto. */
  bright: number;
  alpha: number;
  sprite: HTMLCanvasElement;
}

const COLORS = [
  ['#fff6f4', '#f3cdd0'],
  ['#fbdfe0', '#e59fae'],
  ['#f6c3ca', '#cf7288'],
];
const MAX = 220;

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let sprites: HTMLCanvasElement[] = [];
let petals: Petal[] = [];
let raining = false;
let frame = 0;
let last = 0;
let scrolled = 0;
let quiet: Element | null = null;
const pointer = { x: -999, y: -999, vx: 0, vy: 0 };

function sprite([light, dark]: string[]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const fill = g.createLinearGradient(12, 6, 48, 60);
  fill.addColorStop(0, light);
  fill.addColorStop(1, dark);
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(32, 60);
  g.bezierCurveTo(4, 44, 6, 10, 24, 6);
  g.quadraticCurveTo(31, 5, 33, 12);
  g.quadraticCurveTo(38, 4, 46, 9);
  g.bezierCurveTo(62, 22, 56, 48, 32, 60);
  g.fill();
  return c;
}

function fit(): void {
  if (!canvas || !ctx) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = window.innerWidth * ratio;
  canvas.height = window.innerHeight * ratio;
}

function add(x: number, y: number, vx: number, vy: number, bright = 0): void {
  if (petals.length >= MAX) return;
  petals.push({
    x,
    y,
    vx,
    vy,
    size: 9 + Math.random() ** 2 * 26,
    turn: Math.random() * 6.3,
    spin: (Math.random() - 0.5) * 2.4,
    flip: Math.random() * 6.3,
    bright,
    alpha: bright ? 1 : 0,
    sprite: sprites[Math.floor(Math.random() * sprites.length)],
  });
}

function draw(now: number): void {
  if (!ctx || !canvas) return;
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (raining && petals.length < w / 26 && Math.random() < dt * 9) {
    add(Math.random() * w * 1.2, -30, -20 - Math.random() * 30, 40);
  }
  const ratio = canvas.width / w;
  const moved = window.scrollY - scrolled;
  scrolled = window.scrollY;
  const text = quiet?.getBoundingClientRect();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  petals = petals.filter(
    (p) => p.y < h + 40 && p.y > -400 && p.x > -60 && p.x < w * 1.3,
  );
  for (const p of petals) {
    const dx = p.x - pointer.x;
    const dy = p.y - pointer.y;
    const near = 1 - Math.hypot(dx, dy) / 150;
    if (near > 0) {
      p.vx += pointer.vx * near * 0.35 + dx * near * dt * 6;
      p.vy += pointer.vy * near * 0.35 + dy * near * dt * 6;
    }
    // Cada uno tiende a su propia caída, según lo grande que es.
    const fall = 34 + p.size * 2.2;
    p.vx += (-16 + Math.sin(p.flip) * 34 - p.vx) * dt * 1.4;
    p.vy += (fall - p.vy) * dt * 1.4;
    p.x += p.vx * dt;
    p.y += p.vy * dt - moved;
    p.bright -= dt;
    const over =
      p.bright <= 0 &&
      !!text &&
      p.x < text.right + 20 &&
      p.x > text.left - 20 &&
      p.y > text.top - 20 &&
      p.y < text.bottom + 20;
    p.alpha += ((over ? 0 : 1) - p.alpha) * Math.min(1, dt * 4);
    ctx.globalAlpha = p.alpha;
    p.turn += p.spin * dt;
    p.flip += dt * 1.9;
    const c = Math.cos(p.turn) * ratio;
    const s = Math.sin(p.turn) * ratio;
    const squash = 0.35 + Math.abs(Math.cos(p.flip)) * 0.65;
    ctx.setTransform(c, s, -s * squash, c * squash, p.x * ratio, p.y * ratio);
    ctx.drawImage(p.sprite, -p.size / 2, -p.size / 2, p.size, p.size);
  }
  pointer.vx *= 0.85;
  pointer.vy *= 0.85;
  frame = raining || petals.length ? requestAnimationFrame(draw) : 0;
}

function wake(): void {
  if (frame || !canvas) return;
  last = performance.now();
  scrolled = window.scrollY;
  frame = requestAnimationFrame(draw);
}

/** Un puñado de pétalos lanzado desde un punto de la ventana. */
export function burst(x: number, y: number, count = 60): void {
  if (calm.matches || !canvas) return;
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
    const v = 260 + Math.random() * 620;
    add(x, y, Math.cos(a) * v, Math.sin(a) * v, 1.6);
  }
  wake();
}

export function burstFrom(el: Element, count?: number): void {
  const box = el.getBoundingClientRect();
  burst(box.left + box.width / 2, box.top + box.height / 2, count);
}

/** `text`: lo que hay que poder leer en la portada. */
export function startPetals(
  target: HTMLCanvasElement,
  hero: Element,
  text: Element,
): void {
  if (calm.matches) return;
  canvas = target;
  quiet = text;
  ctx = target.getContext('2d');
  sprites = COLORS.map(sprite);
  fit();
  window.addEventListener('resize', fit);
  for (let i = 0; i < window.innerWidth / 45; i++) {
    add(
      Math.random() * window.innerWidth,
      Math.random() * window.innerHeight * 0.9,
      -20,
      50,
    );
  }
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.vx = e.movementX * 4;
      pointer.vy = e.movementY * 4;
    },
    { passive: true },
  );
  new IntersectionObserver(
    ([entry]) => {
      raining = entry.isIntersecting;
      if (raining) wake();
    },
    { threshold: 0.25 },
  ).observe(hero);
}
