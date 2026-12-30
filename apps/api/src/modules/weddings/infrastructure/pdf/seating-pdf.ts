import PDFDocument from 'pdfkit';
import type {
  SeatGuest,
  Table,
} from '../../application/ports/wedding-catering-repository.port';
import { dietText, hasNeeds } from '../../domain/services/diet';
import {
  chairs,
  seatPositions,
  tableSize,
} from '../../domain/services/floor-plan';
import { guestName } from '../../domain/services/history';

const REGULAR =
  require.resolve('@expo-google-fonts/nunito/400Regular/Nunito_400Regular.ttf');
const BOLD =
  require.resolve('@expo-google-fonts/nunito/800ExtraBold/Nunito_800ExtraBold.ttf');

const INK = '#1F1B1A';
const MUTED = '#6B635E';
const PLUM = '#8C3B55';
const LINE = '#D9D2CB';
const LOOSE = '#D7B5C0';
const FILL = '#F7F1EE';
// Los mismos colores que en pantalla. En blanco y negro no se distinguen, así
// que lo que importa va siempre escrito.
const DIET = '#E8A33D';
const SEVERE = '#C3281E';
const MARGIN = 36;
const FOOTER = 26;

const moment = new Intl.DateTimeFormat('es-ES', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Europe/Madrid',
});
const day = new Intl.DateTimeFormat('es-ES', {
  dateStyle: 'full',
  timeZone: 'UTC',
});

export interface SeatingPrint {
  title: string;
  date: Date | null;
  venueName: string | null;
  tables: Table[];
  /** Sin quien ha dicho que no. */
  guests: SeatGuest[];
  /** Con alergias y dietas, para la finca; sin ellas, para enseñarlo. */
  needs: boolean;
  printedAt: Date;
}

/** Orden de sala: la presidencial primero y luego por número. */
const inOrder = (tables: Table[]) =>
  [...tables].sort(
    (a, b) =>
      Number(b.isHeadTable) - Number(a.isHeadTable) ||
      (a.number ?? 999) - (b.number ?? 999) ||
      a.name.localeCompare(b.name, 'es', { numeric: true }),
  );

/** El plano en la primera hoja y, detrás, quién va en cada mesa. */
export function renderSeatingPdf(p: SeatingPrint): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: MARGIN,
    bufferPages: true,
    lang: 'es-ES',
    info: { Title: `Mesas de ${p.title}` },
  });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  doc.registerFont('regular', REGULAR);
  doc.registerFont('bold', BOLD);
  const width = doc.page.width - MARGIN * 2;
  const bottom = doc.page.height - MARGIN - FOOTER;

  const tables = inOrder(p.tables);
  const at = new Map<string, SeatGuest[]>(tables.map((t) => [t.id, []]));
  const loose: SeatGuest[] = [];
  for (const g of p.guests) (at.get(g.tableId ?? '') ?? loose).push(g);

  const heading = (title: string) => {
    doc.font('bold').fontSize(18).fillColor(INK);
    doc.text(title, MARGIN, MARGIN, { width, lineBreak: false });
    doc.y = MARGIN + 27;
  };

  // ── Plano ──────────────────────────────────────────────────────────────
  heading(p.title);
  const seated = p.guests.length - loose.length;
  doc
    .font('regular')
    .fontSize(11)
    .fillColor(MUTED)
    .text(
      [
        p.date && day.format(p.date).replace(/^./, (c) => c.toUpperCase()),
        p.venueName,
        `${tables.length} ${tables.length === 1 ? 'mesa' : 'mesas'}`,
        `${seated} ${seated === 1 ? 'sentado' : 'sentados'}${loose.length ? `, ${loose.length} sin mesa` : ''}`,
      ]
        .filter(Boolean)
        .join(' · '),
      MARGIN,
      doc.y,
      { width },
    );
  const top = doc.y + 12;
  drawPlan(doc, tables, at, p.needs, {
    x: MARGIN,
    y: top,
    w: width,
    h: bottom - top - (p.needs ? 20 : 0),
  });
  if (p.needs) {
    let x = MARGIN;
    doc.font('regular').fontSize(10);
    for (const [color, label] of [
      [DIET, 'Alergia, dieta o indicación'],
      [SEVERE, 'Alergia grave'],
      [LOOSE, 'Sin silla elegida: mirar la lista'],
    ]) {
      doc.circle(x + 5, bottom - 3, 4.5).fill(color);
      doc.fillColor(INK).text(label, x + 14, bottom - 10, { lineBreak: false });
      x += 14 + doc.widthOfString(label) + 24;
    }
  }

  // ── Quién va en cada mesa ──────────────────────────────────────────────
  const columns = 3;
  const gap = 20;
  const columnWidth = (width - gap * (columns - 1)) / columns;
  let column = 0;
  let y = 0;
  const listPage = () => {
    doc.addPage();
    heading('Quién va en cada mesa');
    column = 0;
    y = doc.y + 6;
  };
  const listTop = MARGIN + 33;
  listPage();
  const left = () => MARGIN + column * (columnWidth + gap);
  const next = () => {
    if (column < columns - 1) {
      column++;
      y = listTop;
    } else listPage();
  };

  const block = (
    name: string,
    detail: string,
    guests: SeatGuest[],
    numbers: boolean,
  ) => {
    const rows = guests.map((g) => {
      const label = `${guestName(g)}${g.ageGroup === 'CHILD' ? ' (niño/a)' : g.ageGroup === 'BABY' ? ' (bebé)' : ''}${g.rsvpStatus === 'PENDING' ? ' · sin confirmar' : ''}`;
      const needs = p.needs && hasNeeds(g) ? dietText(g) : null;
      const inset = numbers ? 20 : 0;
      const w = columnWidth - inset;
      doc.font('regular').fontSize(11);
      const h = doc.heightOfString(label, { width: w });
      doc.font('bold').fontSize(11);
      const extra = needs
        ? doc.heightOfString(needs, { width: w - 10 }) + 4
        : 0;
      return { g, label, needs, inset, w, h, height: h + extra + 3 };
    });
    const header = (more: boolean) => {
      doc
        .font('bold')
        .fontSize(13)
        .fillColor(PLUM)
        .text(more ? `${name} (sigue)` : name, left(), y, {
          width: columnWidth - 60,
          height: 17,
          ellipsis: true,
        });
      doc
        .font('regular')
        .fontSize(10)
        .fillColor(MUTED)
        .text(detail, left() + columnWidth - 60, y + 3, {
          width: 60,
          align: 'right',
          lineBreak: false,
        });
      y += 19;
      doc
        .moveTo(left(), y)
        .lineTo(left() + columnWidth, y)
        .lineWidth(0.7)
        .strokeColor(LINE)
        .stroke();
      y += 5;
    };
    // Una mesa no se parte entre columnas, salvo que no quepa en ninguna.
    const total = 24 + rows.reduce((n, r) => n + r.height, 0);
    if (y + Math.min(total, bottom - listTop) > bottom && y > listTop) next();
    header(false);
    if (!rows.length) {
      doc
        .font('regular')
        .fontSize(11)
        .fillColor(MUTED)
        .text('Vacía', left(), y, { lineBreak: false });
      y += 17;
    }
    for (const r of rows) {
      if (y + r.height > bottom) {
        next();
        header(true);
      }
      const x = left() + r.inset;
      if (numbers && r.g.seatNumber)
        doc
          .font('regular')
          .fontSize(11)
          .fillColor(MUTED)
          .text(String(r.g.seatNumber), left(), y, { lineBreak: false });
      doc
        .font('regular')
        .fontSize(11)
        .fillColor(INK)
        .text(r.label, x, y, { width: r.w });
      if (r.needs) {
        const color = r.g.severeAllergy ? SEVERE : DIET;
        doc.rect(x, y + r.h + 1, 3, r.height - r.h - 5).fill(color);
        doc
          .font('bold')
          .fontSize(11)
          .fillColor(r.g.severeAllergy ? SEVERE : INK)
          .text(r.needs, x + 10, y + r.h + 1, { width: r.w - 10 });
      }
      y += r.height;
    }
    y += 14;
  };

  for (const t of tables) {
    const guests = (at.get(t.id) ?? []).sort(
      (a, b) =>
        (a.seatNumber ?? 99) - (b.seatNumber ?? 99) ||
        guestName(a).localeCompare(guestName(b), 'es'),
    );
    block(t.name, `${guests.length} de ${t.seats}`, guests, !t.freeSeating);
  }
  if (loose.length) block('Sin mesa', String(loose.length), loose, false);

  // ── Pie ────────────────────────────────────────────────────────────────
  // Con la hora: así se ve si el papel es el último.
  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0;
    const footerY = doc.page.height - MARGIN - 8;
    doc.font('bold').fontSize(9.5).fillColor(INK);
    const version = `Versión del ${moment.format(p.printedAt)}`;
    doc.text(version, MARGIN, footerY, { lineBreak: false });
    const used = doc.widthOfString(version);
    doc
      .font('regular')
      .fillColor(MUTED)
      .text(
        p.needs
          ? 'Lleva datos de salud: solo para la cocina y la sala.'
          : 'Sin las alergias: no sirve para la cocina.',
        MARGIN + used + 14,
        footerY,
        { lineBreak: false },
      );
    doc.text(`${i + 1} de ${count}`, MARGIN, footerY, {
      width,
      align: 'right',
      lineBreak: false,
    });
  }
  doc.end();
  return done;
}

function drawPlan(
  doc: PDFKit.PDFDocument,
  tables: Table[],
  at: Map<string, SeatGuest[]>,
  needs: boolean,
  box: { x: number; y: number; w: number; h: number },
) {
  if (!tables.length) return;
  // Se ajusta a lo que ocupan las mesas, para que salgan lo más grandes posible.
  const reach = (t: Table) => {
    const { w, h } = tableSize(t);
    return (t.shape === 'ROUND' ? w / 2 : Math.hypot(w, h) / 2) + 0.65;
  };
  const x0 = Math.min(...tables.map((t) => t.posX - reach(t)));
  const x1 = Math.max(...tables.map((t) => t.posX + reach(t)));
  const y0 = Math.min(...tables.map((t) => t.posY - reach(t)));
  const y1 = Math.max(...tables.map((t) => t.posY + reach(t)));
  // Con una o dos mesas no hace falta que llenen la hoja.
  const scale = Math.min(box.w / (x1 - x0), box.h / (y1 - y0), 60);
  const ox = box.x + (box.w - (x1 - x0) * scale) / 2;
  const oy = box.y + (box.h - (y1 - y0) * scale) / 2;

  for (const t of tables) {
    const cx = ox + (t.posX - x0) * scale;
    const cy = oy + (t.posY - y0) * scale;
    const { w, h } = tableSize(t);
    const guests = at.get(t.id) ?? [];
    const turn = (t.rotation * Math.PI) / 180;
    const sitting = chairs(t.seats, guests);
    const radius = 0.21 * scale;

    doc.save();
    doc.rotate(t.rotation, { origin: [cx, cy] });
    doc.lineWidth(1).strokeColor(PLUM).fillColor(FILL);
    if (t.shape === 'ROUND') doc.circle(cx, cy, (w / 2) * scale);
    else
      doc.roundedRect(
        cx - (w / 2) * scale,
        cy - (h / 2) * scale,
        w * scale,
        h * scale,
        3,
      );
    if (t.freeSeating) doc.dash(4, { space: 3 });
    doc.fillAndStroke(FILL, PLUM).undash();
    doc.restore();

    seatPositions(t).forEach((s, i) => {
      const g = sitting[i];
      const x = cx + (s.x * Math.cos(turn) - s.y * Math.sin(turn)) * scale;
      const y = cy + (s.x * Math.sin(turn) + s.y * Math.cos(turn)) * scale;
      // Sin asiento elegido no se sabe en qué silla estará: ahí ni número ni
      // alergia, que en cocina lo tomarían por bueno.
      const fixed = !!g?.seatNumber && !t.freeSeating;
      const color = !g
        ? null
        : !fixed
          ? LOOSE
          : needs && g.severeAllergy
            ? SEVERE
            : needs && hasNeeds(g)
              ? DIET
              : PLUM;
      doc.lineWidth(0.8).circle(x, y, radius);
      if (color) doc.fillAndStroke(color, color);
      else doc.fillAndStroke('#FFFFFF', LINE);
      const size = radius * 1.15;
      if (fixed && size >= 4) {
        doc.font('bold').fontSize(size);
        doc
          .fillColor(color === DIET ? INK : '#FFFFFF')
          .text(
            String(g.seatNumber),
            x - radius * 2,
            y - doc.currentLineHeight() / 2,
            { width: radius * 4, align: 'center', lineBreak: false },
          );
      }
    });

    const allergic = needs ? guests.filter(hasNeeds).length : 0;
    drawLabel(doc, t, cx, cy, w * scale, h * scale, [
      `${guests.length} de ${t.seats}`,
      ...(allergic ? [`${allergic} alergia/dieta`] : []),
    ]);
  }
}

/** Nombre y cuántos son, dentro de la mesa y lo más grande que quepa. */
function drawLabel(
  doc: PDFKit.PDFDocument,
  t: Table,
  cx: number,
  cy: number,
  w: number,
  h: number,
  detail: string[],
) {
  const long = t.shape === 'RECTANGULAR' || t.shape === 'IMPERIAL';
  // En una mesa larga, a lo largo y sin quedar boca abajo; en las demás, derecho.
  const along = ((t.rotation % 180) + 180) % 180;
  const angle = !long ? 0 : along > 90 ? along - 180 : along;
  const room = t.shape === 'ROUND' ? w * 0.86 : w - 6;
  const tall = t.shape === 'ROUND' ? h * 0.72 : h - 3;
  const lines = long ? [detail.join(' · ')] : detail;
  const fits = (size: number) => {
    doc.font('bold').fontSize(size);
    const name = doc.heightOfString(t.name, { width: room });
    const word = Math.max(
      ...t.name.split(/\s+/).map((x) => doc.widthOfString(x)),
    );
    doc.font('regular').fontSize(size * 0.8);
    const rest = lines.map((l) => doc.heightOfString(l, { width: room }));
    const height = rest.reduce((n, x) => n + x, name);
    return { ok: word <= room && height <= tall, name, height };
  };
  let size = 13;
  while (size > 4.5 && !fits(size).ok) size -= 0.5;
  const { name, height } = fits(size);

  doc.save();
  doc.rotate(angle, { origin: [cx, cy] });
  const x = cx - room / 2;
  let y = cy - Math.min(height, tall) / 2;
  const line = { width: room, align: 'center' as const, ellipsis: true };
  doc.font('bold').fontSize(size).fillColor(INK);
  doc.text(t.name, x, y, { ...line, height: Math.min(name, tall) });
  y += name;
  doc
    .font('regular')
    .fontSize(size * 0.8)
    .fillColor(MUTED);
  for (const l of lines) {
    const lh = doc.heightOfString(l, { width: room });
    if (y + lh > cy + h / 2) break;
    doc.text(l, x, y, { ...line, height: lh });
    y += lh;
  }
  doc.restore();
}
