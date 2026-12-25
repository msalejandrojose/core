// Limpieza de los JPEG que suben los invitados. El móvil ya quita la ubicación
// al reducir la foto; aquí se vuelve a hacer por si alguien sube por su cuenta.

export interface CleanJpeg {
  data: Buffer;
  width: number;
  height: number;
}

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const ICC = 'ICC_PROFILE\0';

/** SOF0…SOF15, menos DHT (C4), JPG (C8) y DAC (CC). */
const isFrame = (m: number) =>
  m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;

/** Metadatos: EXIF, XMP, IPTC, vistas previas… Queda lo que afecta al color. */
function keep(marker: number, body: Buffer): boolean {
  if (marker === 0xfe) return false; // comentario
  if (marker < 0xe0 || marker > 0xef) return true;
  if (marker === 0xe0) return body.toString('latin1', 0, 4) === 'JFIF';
  if (marker === 0xe2) return body.toString('latin1', 0, ICC.length) === ICC;
  return marker === 0xee; // Adobe: dice cómo van los colores
}

/**
 * El mismo JPEG sin metadatos y sin nada detrás del final de la imagen (hay
 * móviles que pegan ahí un vídeo). `null` si no es un JPEG entero.
 */
export function cleanJpeg(input: Buffer): CleanJpeg | null {
  if (input.length < 4 || input[0] !== 0xff || input[1] !== SOI) return null;
  const parts: Buffer[] = [input.subarray(0, 2)];
  let size: { width: number; height: number } | null = null;
  let scans = 0;
  let i = 2;
  while (i + 1 < input.length) {
    if (input[i] !== 0xff) return null;
    // Puede haber relleno (FF FF …) antes del marcador.
    while (input[i + 1] === 0xff) i++;
    const marker = input[i + 1];
    if (marker === EOI) {
      if (!size || !scans) return null;
      parts.push(Buffer.from([0xff, EOI]));
      return { data: Buffer.concat(parts), ...size };
    }
    if (i + 4 > input.length) return null;
    const end = i + 2 + input.readUInt16BE(i + 2);
    if (end < i + 4 || end > input.length) return null;
    const body = input.subarray(i + 4, end);
    if (isFrame(marker)) {
      if (body.length < 5) return null;
      size = { height: body.readUInt16BE(1), width: body.readUInt16BE(3) };
      if (!size.width || !size.height) return null;
    }
    if (keep(marker, body)) parts.push(input.subarray(i, end));
    i = end;
    if (marker !== SOS) continue;
    // Datos de la imagen: hasta un FF que no sea relleno (00) ni reinicio (D0-D7).
    scans++;
    const start = i;
    while (
      i + 1 < input.length &&
      !(
        input[i] === 0xff &&
        input[i + 1] !== 0x00 &&
        !(input[i + 1] >= 0xd0 && input[i + 1] <= 0xd7)
      )
    )
      i++;
    parts.push(input.subarray(start, i));
  }
  return null;
}
