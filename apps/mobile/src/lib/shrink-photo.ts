const PHOTO_SIDE = 2560;
const THUMB_SIDE = 480;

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
export async function shrinkPhoto(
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
