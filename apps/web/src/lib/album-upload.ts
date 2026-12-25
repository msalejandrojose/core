// Preparar las fotos en el móvil y subirlas de una en una sin perder ninguna.
// Lo que aún no ha subido se guarda en IndexedDB: si se va la cobertura o se
// cierra la página, sigue al volver a abrir el álbum.
import { AlbumError, type AlbumApi } from './album';

const PHOTO_SIDE = 2560;
const THUMB_SIDE = 480;

export interface Pending {
  id: string;
  albumId: string;
  at: number;
  photo: Blob;
  thumb: Blob;
}

// ── Reducir ──────────────────────────────────────────────────────────────

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // Safari abre por aquí lo que `createImageBitmap` no sabe (HEIC).
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

async function draw(
  source: ImageBitmap | HTMLImageElement,
  side: number,
  quality: number,
): Promise<Blob> {
  const w = 'naturalWidth' in source ? source.naturalWidth : source.width;
  const h = 'naturalHeight' in source ? source.naturalHeight : source.height;
  const scale = Math.min(1, side / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  // Un PNG con transparencia saldría en negro.
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, 'image/jpeg', quality),
  );
  // Safari no suelta la memoria del lienzo hasta que lo achicas.
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error('toBlob');
  return blob;
}

/**
 * La foto a 2560 px (alrededor de 1 MB) y su miniatura. Al volver a dibujarla
 * se quedan fuera la ubicación y los demás datos que guarda el móvil.
 */
export async function shrink(
  file: Blob,
): Promise<{ photo: Blob; thumb: Blob }> {
  const source = await decode(file);
  try {
    const photo = await draw(source, PHOTO_SIDE, 0.82);
    const thumb = await draw(source, THUMB_SIDE, 0.75);
    return { photo, thumb };
  } finally {
    if ('close' in source) source.close();
  }
}

// ── Cola ─────────────────────────────────────────────────────────────────

const STORE = 'fotos';
/** Lo que no se haya podido guardar (modo privado) vive aquí. */
const memory = new Map<string, Pending>();

function open(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const req = indexedDB.open('unaly-album', 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, fail) => {
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      tx.oncomplete = () => ok(req.result);
      tx.onerror = tx.onabort = () => fail(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function enqueue(p: Pending): Promise<void> {
  try {
    await withStore('readwrite', (s) => s.put(p));
  } catch {
    memory.set(p.id, p);
  }
}

async function dequeue(id: string): Promise<void> {
  memory.delete(id);
  await withStore('readwrite', (s) => s.delete(id)).catch(() => undefined);
}

export async function pendingOf(albumId: string): Promise<Pending[]> {
  const stored = await withStore<Pending[]>('readonly', (s) =>
    s.getAll(),
  ).catch(() => []);
  return [...stored, ...memory.values()]
    .filter((p) => p.albumId === albumId)
    .sort((a, b) => a.at - b.at);
}

export interface DrainResult {
  sent: number;
  /** Siguen en la cola: falta conexión, o volver a entrar. */
  left: number;
  /** El servidor no las quiere, y por qué. */
  rejected: number;
  reason: string | null;
}

/** Dos a la vez: con mala cobertura, más se estorban. */
const LANES = 2;

/** Sube lo que haya en la cola. Para en cuanto falla la conexión. */
export async function drain(
  albumId: string,
  api: Pick<AlbumApi, 'upload'>,
  onSent: () => void,
): Promise<DrainResult> {
  const queue = await pendingOf(albumId);
  const out: DrainResult = { sent: 0, left: 0, rejected: 0, reason: null };
  let next = 0;
  let stop = false;
  const lane = async () => {
    while (!stop && next < queue.length) {
      const p = queue[next++];
      try {
        await api.upload(p);
        out.sent++;
      } catch (e) {
        const known = e instanceof AlbumError ? e : null;
        out.reason = known?.message ?? null;
        if (!known || known.retry || known.status === 401) {
          stop = true;
          return;
        }
        out.rejected++;
      }
      await dequeue(p.id);
      onSent();
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  out.left = queue.length - out.sent - out.rejected;
  return out;
}
