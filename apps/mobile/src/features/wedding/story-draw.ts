import type { StoryKind } from './story';

/** Tamaño de una historia de Instagram. */
export const STORY_W = 1080;
export const STORY_H = 1920;

export interface Story {
  kind: StoryKind;
  names: string;
  /** "12 de diciembre" */
  day: string | null;
  days: number | null;
  /** Solo si quieren decir dónde es. */
  place: string | null;
  /** Dominio de la firma; `null` sin firma. */
  sign: string | null;
  photos: CanvasImageSource[];
}

const FONT = '"Nunito Variable", system-ui, sans-serif';
const CREAM = '#FBF6F1';
const GOLD = '#E2B66D';
const PLUM = '#8C3B55';

/** Fondo, letra, y cuadro, letra y anillo del logo. */
const LOOKS = {
  plum: ['#7A3049', CREAM, CREAM, '#7A3049', '#B0721E'],
  pink: ['#F4CDBD', '#3A1522', PLUM, CREAM, GOLD],
  dark: ['#231318', CREAM, PLUM, CREAM, GOLD],
} as const;

/** Letra del logo (apps/web/public/brand/unaly-logo.svg). */
const WORDMARK =
  'M2.75 12.75V20.5A6.75 6.75 0 0 0 16.25 20.5M16.25 12.75V27.25M24.25 27.25V12.75M24.25 19.5A6.75 6.75 0 0 1 37.75 19.5V27.25M59.75 12.75V27.25M68 2.75V27.25M76.25 12.75V20.5A6.75 6.75 0 0 0 89.75 20.5M89.75 12.75V30.5A6.75 6.75 0 0 1 83 37.25H80M59.75 20A7.25 7.25 0 1 1 45.25 20A7.25 7.25 0 1 1 59.75 20';

/** Sin esto, la primera se dibujaría con la letra del sistema. */
export async function loadStoryFont(): Promise<void> {
  try {
    await Promise.all(
      [700, 900].map((w) =>
        document.fonts.load(`${w} 40px "Nunito Variable"`, 'añÁő'),
      ),
    );
  } catch {
    // Se dibuja con la del sistema.
  }
}

/** Ancho y alto de una foto ya cargada. */
function sizeOf(img: CanvasImageSource): [number, number] {
  if ('naturalWidth' in img) return [img.naturalWidth, img.naturalHeight];
  const { width, height } = img as { width: number; height: number };
  return [width, height];
}

/**
 * Dibuja la historia a lo que mida el lienzo. Todo va en centésimas del ancho
 * (100 × 177,8), y el texto se queda fuera de lo que tapa Instagram arriba y
 * abajo.
 */
export function drawStory(canvas: HTMLCanvasElement, story: Story): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const u = canvas.width / 100;
  ctx.setTransform(u, 0, 0, u, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.textBaseline = 'alphabetic';
  const H = (100 * STORY_H) / STORY_W;

  const { kind, photos } = story;
  const look =
    LOOKS[
      kind === 'COUNTDOWN'
        ? 'pink'
        : kind !== 'ANNOUNCE' && photos.length
          ? 'dark'
          : 'plum'
    ];
  const [bg, ink] = look;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 100, H);

  const setFont = (size: number, weight: number) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
  };
  /** Escribe una línea; si no cabe, encoge y, si aún así no, la corta. */
  const line = (
    text: string,
    y: number,
    size: number,
    weight: number,
    min = size * 0.6,
  ) => {
    setFont(size, weight);
    const width = ctx.measureText(text).width;
    if (width > 84) setFont(Math.max(min, (size * 84) / width), weight);
    let shown = text;
    while (shown.length > 1 && ctx.measureText(shown).width > 84)
      shown = `${shown.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
    ctx.fillText(shown, 8, y);
  };
  /** Título en varias líneas del mismo tamaño, con las «o» como anillos. */
  const title = (
    lines: string[],
    firstY: number,
    size: number,
    step: number,
    rings = true,
  ) => {
    setFont(size, 900);
    const track = -0.045 * size;
    const widthOf = (t: string) =>
      [...t].reduce((n, c) => n + ctx.measureText(c).width + track, 0);
    const scale = Math.min(1, 85 / Math.max(...lines.map(widthOf)));
    setFont(size * scale, 900);
    lines.forEach((text, i) => {
      let x = 8 - size * scale * 0.05;
      for (const c of text) {
        ctx.fillStyle = rings && c === 'o' ? GOLD : ink;
        ctx.fillText(c, x, firstY + i * step);
        x += ctx.measureText(c).width + track * scale;
      }
    });
    ctx.fillStyle = ink;
  };
  const photo = (
    img: CanvasImageSource,
    x: number,
    y: number,
    w: number,
    h: number,
  ) => {
    const [iw, ih] = sizeOf(img);
    if (!iw || !ih) return;
    const s = Math.min(iw / w, ih / h);
    // Al recortar por arriba y por abajo, las caras suelen estar en lo alto.
    ctx.drawImage(
      img,
      (iw - w * s) / 2,
      (ih - h * s) * 0.3,
      w * s,
      h * s,
      x,
      y,
      w,
      h,
    );
  };
  const small = [story.day, story.place].filter((t): t is string => !!t);

  ctx.fillStyle = ink;
  if (kind === 'ANNOUNCE' || (kind === 'COUNTDOWN' && !story.days)) {
    if (kind === 'ANNOUNCE') title(['Nos', 'casa', 'mos'], 49.6, 39, 29.6);
    else title(['Es', 'hoy'], 60, 44, 36, false);
    line(story.names, 125.3, 9.6, 900, 4);
    small.forEach((t, i) => line(t, 134.2 + i * 7.1, 5.8, 700));
  } else if (kind === 'COUNTDOWN') {
    const days = story.days ?? 0;
    line(days === 1 ? 'Falta' : 'Faltan', 37.8, 19, 900);
    if (days === 100) hundred(ctx);
    else {
      ctx.fillStyle = PLUM;
      line(String(days), 93, 66, 900);
      ctx.fillStyle = ink;
    }
    line(days === 1 ? 'día' : 'días', 116.8, 19, 900);
    line(story.names, 130.7, 5.8, 800);
    small.slice(0, 1).forEach((t) => line(t, 138.2, 5.8, 800));
  } else if (kind === 'MARRIED') {
    if (photos[0]) {
      photo(photos[0], 0, 0, 100, H);
      const shade = ctx.createLinearGradient(0, H * 0.42, 0, H);
      shade.addColorStop(0, 'rgba(25,14,14,0)');
      shade.addColorStop(0.5, 'rgba(25,14,14,0.8)');
      shade.addColorStop(1, 'rgba(25,14,14,0.9)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, 100, H);
      ctx.fillStyle = ink;
      const top = 139.8 - (small.length + 1) * 7.5;
      title(['Nos hemos', 'casado'], top - 21.8, 17.5, 15.3, false);
      [story.names, ...small].forEach((t, i) =>
        line(t, top + 5.7 + i * 7.5, 5.8, 700),
      );
    } else {
      title(['Nos', 'hemos', 'casado'], 49.6, 34, 27);
      line(story.names, 121, 9.6, 900, 4);
      small.forEach((t, i) => line(t, 130.4 + i * 7.5, 5.8, 700));
    }
  } else if (photos.length) {
    const gap = 1.2;
    const [a, b, c] = photos;
    if (c) {
      photo(a, 0, 0, 100, 66);
      photo(b, 0, 66 + gap, 50 - gap / 2, 36.8);
      photo(c, 50 + gap / 2, 66 + gap, 50 - gap / 2, 36.8);
    } else if (b) {
      photo(a, 0, 0, 100, 51.4);
      photo(b, 0, 51.4 + gap, 100, 51.4);
    } else photo(a, 0, 0, 100, 104);
    title(['Gracias'], 125.9, 24, 0, false);
    line(story.names, 135.7, 5.8, 700);
  } else {
    title(['Gra', 'cias'], 60, 44, 34, false);
    line(story.names, 125.3, 9.6, 900, 4);
  }

  if (story.sign) sign(ctx, look, story.sign);
}

/** El 100 de los cien días: los dos ceros son dos anillos enlazados. */
function hundred(ctx: CanvasRenderingContext2D) {
  const gold = '#B0721E';
  ctx.save();
  ctx.translate(8, 45);
  ctx.lineWidth = 8.5;
  ctx.lineCap = ctx.lineJoin = 'round';
  const ring = (x: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(x, 27, 20, 0, Math.PI * 2);
    ctx.stroke();
  };
  ctx.strokeStyle = PLUM;
  ctx.stroke(new Path2D('M5 13L13 6V48'));
  ring(59.5, gold);
  ring(41.5, PLUM);
  // Por arriba, el dorado vuelve a pasar por delante.
  ctx.lineCap = 'butt';
  ctx.strokeStyle = gold;
  ctx.stroke(new Path2D('M42.41 16.61A20 20 0 0 1 61.35 7.09'));
  ctx.restore();
}

/** Logo a la izquierda y dominio a la derecha. */
function sign(
  ctx: CanvasRenderingContext2D,
  [, ink, tile, tileInk, ringColor]: readonly string[],
  host: string,
) {
  ctx.save();
  ctx.translate(8, 148);
  ctx.scale(27 / 144.5, 27 / 144.5);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.fillStyle = tile;
  ctx.beginPath();
  // `roundRect` no está en iOS 15.
  ctx.arc(9, 9, 9, Math.PI, Math.PI * 1.5);
  ctx.arc(31, 9, 9, Math.PI * 1.5, 0);
  ctx.arc(31, 31, 9, 0, Math.PI / 2);
  ctx.arc(9, 31, 9, Math.PI / 2, Math.PI);
  ctx.fill();
  ctx.save();
  ctx.translate(-1, -1);
  ctx.scale(1.75, 1.75);
  ctx.strokeStyle = tileInk;
  ctx.lineWidth = 2.6;
  ctx.stroke(new Path2D('M7 6.5V12.5A5 5 0 0 0 17 12.5V6.5'));
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(12, 11.9, 1.75, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.translate(52, 1);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.8;
  ctx.stroke(new Path2D(WORDMARK));
  ctx.restore();

  ctx.save();
  ctx.fillStyle = ink;
  ctx.textAlign = 'right';
  ctx.font = `700 4.6px ${FONT}`;
  ctx.fillText(host, 92, 153.3, 54);
  ctx.restore();
}
