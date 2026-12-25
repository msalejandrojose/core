import PDFDocument from 'pdfkit';
import type {
  Offer,
  OfferSignature,
} from '../../application/ports/wedding-offer-repository.port';
import { euros, lineMath, longDay } from '../../domain/services/offers';

// Con su fichero de letra: las que trae el PDF no tienen todos los acentos
// (Łucja, Šárka…) y un nombre en un contrato tiene que salir bien.
const REGULAR =
  require.resolve('@expo-google-fonts/nunito/400Regular/Nunito_400Regular.ttf');
const BOLD =
  require.resolve('@expo-google-fonts/nunito/800ExtraBold/Nunito_800ExtraBold.ttf');

const INK = '#1F1B1A';
const MUTED = '#6B635E';
const BLUE = '#2F5A8C';
const LINE = '#E7E2DC';
const MARGIN = 56;

const moment = new Intl.DateTimeFormat('es-ES', {
  dateStyle: 'long',
  timeStyle: 'medium',
  timeZone: 'Europe/Madrid',
});

/**
 * El presupuesto en PDF. Con `signature` es el contrato: lo mismo que ha visto
 * la pareja y, al final, quién lo firmó, cuándo y cómo.
 */
export function renderOfferPdf(
  offer: Offer,
  signature: OfferSignature | null,
): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGIN,
    bufferPages: true,
    lang: 'es-ES',
    info: {
      Title: `Presupuesto de ${offer.venue.name} para ${offer.coupleNames}`,
      Author: offer.venue.name,
    },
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
  const right = MARGIN + width;
  const text = (value: string, size = 10.5, font = 'regular', color = INK) =>
    doc
      .font(font)
      .fontSize(size)
      .fillColor(color)
      .text(value, MARGIN, doc.y, { width, lineGap: 2 });
  const room = (height: number) => {
    if (doc.y + height > doc.page.height - MARGIN) doc.addPage();
  };
  const rule = () => {
    doc
      .moveTo(MARGIN, doc.y)
      .lineTo(right, doc.y)
      .lineWidth(0.7)
      .strokeColor(LINE)
      .stroke();
  };
  const heading = (value: string) => {
    room(70);
    doc.moveDown(1.2);
    text(value, 13, 'bold');
    doc.moveDown(0.3);
  };
  /** Concepto, cálculo e importe en una fila. */
  const row = (
    name: string,
    math: string,
    amount: string,
    strong: boolean,
    size = 10.5,
  ) => {
    const nameWidth = width * 0.5;
    doc.font(strong ? 'bold' : 'regular').fontSize(size);
    const height = doc.heightOfString(name, { width: nameWidth }) + 14;
    room(height);
    rule();
    const y = doc.y + 7;
    doc.fillColor(INK).text(name, MARGIN, y, { width: nameWidth });
    doc
      .font('regular')
      .fontSize(9.5)
      .fillColor(MUTED)
      .text(math, MARGIN + nameWidth, y + 1, { width: width * 0.27 });
    doc
      .font('bold')
      .fontSize(size)
      .fillColor(INK)
      .text(amount, MARGIN + width * 0.77, y, {
        width: width * 0.23,
        align: 'right',
      });
    doc.x = MARGIN;
    doc.y = y - 7 + height;
  };

  text(offer.venue.name, 12, 'bold', BLUE);
  doc.moveDown(0.8);
  text(`Presupuesto para ${offer.coupleNames}`, 23, 'bold');
  doc.moveDown(0.2);
  const when = offer.date ? longDay(offer.date) : 'Fecha por decidir';
  text(
    `${when.charAt(0).toUpperCase()}${when.slice(1)} · ${offer.guests} invitados`,
    11.5,
    'regular',
    MUTED,
  );
  doc.moveDown(1.2);

  for (const l of offer.lines)
    row(
      l.name,
      lineMath(l),
      l.totalCents ? euros(l.totalCents) : 'Incluido',
      false,
    );
  if (offer.discountCents)
    row('Descuento', '', euros(-offer.discountCents), false);
  row(
    'Total, IVA incluido',
    `${euros(Math.round(offer.totalCents / offer.guests))} por invitado`,
    euros(offer.totalCents),
    true,
    13,
  );
  rule();
  doc.moveDown(0.8);
  if (offer.depositCents && offer.asksSignature)
    text(`Señal para reservar la fecha: ${euros(offer.depositCents)}.`);
  if (!signature) text(`Válido hasta el ${longDay(offer.validUntil)}.`, 10.5);

  for (const l of offer.lines)
    if (l.detail) {
      heading(
        l.kind === 'FREE' ? `Qué incluye: ${l.name}` : `Qué lleva: ${l.name}`,
      );
      text(l.detail);
    }
  if (offer.cancellationText) {
    heading('Cancelación y cambios de fecha');
    text(offer.cancellationText);
  }
  if (offer.paymentText) {
    heading('Pagos');
    text(offer.paymentText);
  }

  heading('La finca');
  const v = offer.venue;
  text(
    [
      [v.legalName ?? v.name, v.taxId && `NIF ${v.taxId}`],
      [v.address, v.city],
      [v.phone, v.email],
    ]
      .map((parts) => parts.filter(Boolean).join(', '))
      .filter(Boolean)
      .join('\n'),
  );

  if (signature) {
    room(210);
    heading('Firma');
    text(
      `${signature.name} acepta este presupuesto y sus condiciones, reserva la fecha y se obliga a los pagos que indica.`,
    );
    doc.moveDown(0.6);
    const evidence: [string, string][] = [
      ['Firmante', signature.name],
      ['DNI, NIE o pasaporte', signature.idNumber],
      ['Correo', `${signature.email}, confirmado con un código`],
      ['Fecha y hora', `${moment.format(signature.at)} (hora de Madrid)`],
      ['Dirección IP', signature.ip ?? 'No consta'],
      ['Navegador', signature.userAgent ?? 'No consta'],
      ['Referencia', `${offer.id}, versión ${offer.revision}`],
    ];
    for (const [label, value] of evidence) {
      const valueWidth = width - 150;
      doc.font('regular').fontSize(9.5);
      const height = doc.heightOfString(value, { width: valueWidth }) + 5;
      room(height);
      const y = doc.y;
      doc.fillColor(MUTED).text(label, MARGIN, y, { width: 145 });
      doc.fillColor(INK).text(value, MARGIN + 150, y, { width: valueWidth });
      doc.x = MARGIN;
      doc.y = y + height;
    }
  } else {
    doc.moveDown(1.2);
    text(
      'Este documento es informativo. No reserva la fecha ni compromete a nadie.',
      9.5,
      'regular',
      MUTED,
    );
  }

  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    doc.switchToPage(i);
    // Fuera del margen, pdfkit abriría otra página.
    doc.page.margins.bottom = 0;
    doc
      .font('regular')
      .fontSize(8.5)
      .fillColor(MUTED)
      .text(`${i + 1} de ${count}`, MARGIN, doc.page.height - 36, {
        width,
        align: 'right',
        lineBreak: false,
      });
  }
  doc.end();
  return done;
}
