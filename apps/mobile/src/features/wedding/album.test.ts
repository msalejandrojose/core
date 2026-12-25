import { describe, expect, it } from 'vitest';
import { albumHint, albumSummary, longDay, type Album } from './album';

const album = (over: Partial<Album>): Album =>
  ({ photos: 0, guests: 0, review: 0, purgedAt: null, ...over }) as Album;

describe('álbum de los invitados', () => {
  it('resume lo que hay', () => {
    expect(albumSummary(album({}))).toBe('Todavía no hay fotos');
    expect(albumSummary(album({ photos: 1, guests: 1 }))).toBe(
      '1 foto de 1 invitado',
    );
    expect(albumSummary(album({ photos: 1412, guests: 63 }))).toBe(
      '1.412 fotos de 63 invitados',
    );
  });

  it('en la portada, lo que os toca va antes que el número de fotos', () => {
    expect(albumHint(album({}))).toEqual({
      text: 'Vuestro QR ya está listo',
      hot: false,
    });
    expect(albumHint(album({ photos: 12, review: 2 }))).toEqual({
      text: '2 por revisar',
      hot: true,
    });
    expect(albumHint(album({ photos: 12 })).text).toBe('12 fotos');
    expect(albumHint(album({ purgedAt: '2027-06-12' })).text).toBe(
      'Ya se ha borrado',
    );
  });

  it('escribe las fechas enteras', () => {
    expect(longDay('2027-06-12')).toBe('12 de junio de 2027');
  });
});
