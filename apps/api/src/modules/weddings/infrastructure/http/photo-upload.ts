import { UseInterceptors } from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { WeddingInvalidError } from '../../domain/errors/wedding.errors';
import { MAX_PHOTO_BYTES } from '../../domain/services/site';

// Una foto ya reducida en el móvil, con su miniatura.

export type PhotoFiles = Partial<
  Record<'photo' | 'thumb', Express.Multer.File[]>
>;

export const PhotoUpload = () =>
  UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'photo', maxCount: 1 },
        { name: 'thumb', maxCount: 1 },
      ],
      { limits: { fileSize: MAX_PHOTO_BYTES, files: 2, fields: 0 } },
    ),
  );

export const PHOTO_BODY = {
  schema: {
    type: 'object',
    required: ['photo', 'thumb'],
    properties: {
      photo: { type: 'string', format: 'binary' },
      thumb: { type: 'string', format: 'binary' },
    },
  },
};

export function photoOf(files: PhotoFiles) {
  const [photo, thumb] = [files.photo?.[0], files.thumb?.[0]];
  if (!photo || !thumb) throw new WeddingInvalidError('Falta la foto.');
  return { photo: photo.buffer, thumb: thumb.buffer };
}
