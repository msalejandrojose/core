import { crc32 } from 'node:zlib';

// ZIP sin comprimir (las fotos ya lo están) que se va escribiendo según se
// leen los ficheros: solo hay una foto en memoria. Sin ZIP64: quien llama
// reparte lo que pase de 4 GB en varios.

export interface ZipFile {
  name: string;
  at: Date;
  data: Buffer;
}

/** Nombres en UTF-8. */
const UTF8 = 0x0800;

function dosTime(at: Date): { time: number; date: number } {
  const year = Math.max(at.getUTCFullYear(), 1980);
  return {
    time:
      (at.getUTCHours() << 11) |
      (at.getUTCMinutes() << 5) |
      (at.getUTCSeconds() >> 1),
    date:
      ((year - 1980) << 9) | ((at.getUTCMonth() + 1) << 5) | at.getUTCDate(),
  };
}

/** Lo que comparten la cabecera de cada fichero y su línea en el índice. */
function common(f: ZipFile, name: Buffer): Buffer {
  const { time, date } = dosTime(f.at);
  const b = Buffer.alloc(26);
  b.writeUInt16LE(20, 0); // versión necesaria
  b.writeUInt16LE(UTF8, 2);
  b.writeUInt16LE(0, 4); // sin comprimir
  b.writeUInt16LE(time, 6);
  b.writeUInt16LE(date, 8);
  b.writeUInt32LE(crc32(f.data), 10);
  b.writeUInt32LE(f.data.length, 14);
  b.writeUInt32LE(f.data.length, 18);
  b.writeUInt16LE(name.length, 22);
  return b;
}

export async function* zipStream(
  files: AsyncIterable<ZipFile>,
): AsyncGenerator<Buffer> {
  const index: Buffer[] = [];
  let offset = 0;
  let count = 0;
  for await (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const info = common(f, name);
    const signature = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
    const head = Buffer.concat([signature, info, name]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    index.push(Buffer.from([0x50, 0x4b, 0x01, 0x02, 20, 0]), info, tail, name);
    yield head;
    yield f.data;
    offset += head.length + f.data.length;
    count++;
  }
  const directory = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  yield directory;
  yield end;
}
