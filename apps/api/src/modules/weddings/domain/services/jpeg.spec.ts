import { cleanJpeg } from './jpeg';

const seg = (marker: number, body: Buffer | string) => {
  const b = Buffer.from(body as string, 'latin1');
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(b.length + 2, 2);
  return Buffer.concat([head, b]);
};
const SOI = Buffer.from([0xff, 0xd8]);
const EOI = Buffer.from([0xff, 0xd9]);
const JFIF = seg(0xe0, 'JFIF\0xxxxxxxxx');
const FRAME = seg(
  0xc0,
  Buffer.from([8, 0x07, 0x80, 0x0a, 0x00, 1, 1, 0x11, 0]),
);
const SCAN = Buffer.concat([
  seg(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
  // Con un FF de relleno y un marcador de reinicio dentro.
  Buffer.from([1, 2, 0xff, 0x00, 3, 0xff, 0xd3, 4]),
]);
const jpeg = (...extra: Buffer[]) =>
  Buffer.concat([SOI, JFIF, ...extra, FRAME, SCAN, EOI]);

describe('cleanJpeg', () => {
  it('quita ubicación y demás metadatos, y deja la imagen igual', () => {
    const dirty = jpeg(
      seg(0xe1, 'Exif\0\0GPS 40.4168,-3.7038'),
      seg(0xe2, 'ICC_PROFILE\0color'),
      seg(0xe2, 'MPF\0otra foto'),
      seg(0xed, 'Photoshop 3.0\0Toledo'),
      seg(0xfe, 'comentario'),
    );
    const out = cleanJpeg(dirty)!;
    expect(out).toMatchObject({ width: 2560, height: 1920 });
    expect(out.data).toEqual(jpeg(seg(0xe2, 'ICC_PROFILE\0color')));
  });

  it('quita lo que venga pegado detrás (vídeo de una foto en movimiento)', () => {
    const out = cleanJpeg(Buffer.concat([jpeg(), Buffer.from('ftypmp4 GPS')]))!;
    expect(out.data).toEqual(jpeg());
  });

  it('entiende los progresivos, con varios barridos', () => {
    const file = Buffer.concat([
      SOI,
      FRAME,
      SCAN,
      seg(0xc4, 'tabla'),
      seg(0xe1, 'Exif\0\0GPS'),
      SCAN,
      EOI,
    ]);
    const out = cleanJpeg(file)!;
    expect(out.data.includes('GPS')).toBe(false);
    expect(out.data.includes('tabla')).toBe(true);
  });

  it('no traga lo que no es un JPEG entero', () => {
    const whole = jpeg();
    for (const bad of [
      Buffer.alloc(0),
      Buffer.from('<svg onload=alert(1)>'),
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]),
      whole.subarray(0, whole.length - 2),
      whole.subarray(0, 20),
      Buffer.concat([SOI, EOI]),
      Buffer.concat([SOI, Buffer.from([0xff, 0xe1, 0xff, 0xff, 1])]),
    ])
      expect(cleanJpeg(bad)).toBeNull();
  });
});
