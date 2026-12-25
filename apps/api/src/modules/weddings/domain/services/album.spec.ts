import {
  albumChanges,
  albumToken,
  canSeeAlbum,
  canSeeAlbumPhotos,
  canUpload,
  deletionDate,
  nextStep,
  plannedDeletion,
  zipEntryName,
  zipParts,
} from './album';
import type { WeddingActor } from './wedding-actor';

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const at = (s: string) => new Date(s);
const actor = (a: Partial<WeddingActor>): WeddingActor => ({
  userId: 'u',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: [],
  ...a,
});

describe('álbum: plazos', () => {
  it('se borra a los seis meses, también si ese día no existe', () => {
    expect(deletionDate(d('2026-12-12'))).toEqual(d('2027-06-12'));
    expect(deletionDate(d('2026-08-31'))).toEqual(d('2027-02-28'));
    expect(deletionDate(null)).toBeNull();
  });

  it('admite fotos hasta 30 días después, en hora de Madrid', () => {
    const open = { acceptsPhotos: true, purgedAt: null };
    const wedding = d('2026-12-12');
    expect(canUpload(open, wedding, at('2026-06-01T10:00:00Z'))).toBe(true);
    expect(canUpload(open, wedding, at('2027-01-11T22:59:00Z'))).toBe(true);
    expect(canUpload(open, wedding, at('2027-01-11T23:01:00Z'))).toBe(false);
    expect(canUpload(open, null, at('2030-01-01T00:00:00Z'))).toBe(true);
    expect(
      canUpload({ ...open, acceptsPhotos: false }, wedding, d('2026-12-12')),
    ).toBe(false);
  });

  it('avisa un mes y una semana antes, y borra después', () => {
    const w = d('2026-12-12'); // se borra el 12 de junio
    const none = { monthNoticeAt: null, weekNoticeAt: null, purgedAt: null };
    const month = { ...none, monthNoticeAt: d('2027-05-13') };
    const week = { ...month, weekNoticeAt: d('2027-06-05') };
    expect(nextStep(none, w, d('2027-05-10'))).toBeNull();
    expect(nextStep(none, w, d('2027-05-13'))).toBe('MONTH_NOTICE');
    expect(nextStep(month, w, d('2027-05-20'))).toBeNull();
    expect(nextStep(month, w, d('2027-06-05'))).toBe('WEEK_NOTICE');
    expect(nextStep(week, w, d('2027-06-11'))).toBeNull();
    expect(nextStep(week, w, d('2027-06-12'))).toBe('PURGE');
    expect(
      nextStep({ ...week, purgedAt: d('2027-06-12') }, w, d('2027-07-01')),
    ).toBeNull();
  });

  it('nunca borra sin una semana de aviso, aunque ya toque', () => {
    const w = d('2025-01-01');
    const none = { monthNoticeAt: null, weekNoticeAt: null, purgedAt: null };
    expect(nextStep(none, w, d('2026-12-01'))).toBe('WEEK_NOTICE');
    const warned = { ...none, weekNoticeAt: d('2026-12-01') };
    expect(nextStep(warned, w, d('2026-12-07'))).toBeNull();
    expect(nextStep(warned, w, d('2026-12-08'))).toBe('PURGE');
    expect(plannedDeletion(w, warned.weekNoticeAt)).toEqual(d('2026-12-08'));
  });

  it('si se retrasa la boda, los avisos vuelven a empezar', () => {
    const week = {
      monthNoticeAt: d('2027-05-13'),
      weekNoticeAt: d('2027-06-05'),
      purgedAt: null,
    };
    expect(nextStep(week, d('2027-09-01'), d('2027-06-12'))).toBe('RESET');
    expect(nextStep(week, d('2027-01-05'), d('2027-06-12'))).toBe('RESET');
    expect(nextStep(week, null, d('2027-06-12'))).toBe('RESET');
  });
});

describe('álbum: quién ve qué', () => {
  const planner = actor({ planner: { read: true, write: true } });
  const couple = actor({ coupleWeddingIds: ['w'] });
  const venue = actor({ venues: [{ venueId: 'v', role: 'MANAGER' }] });
  const closed = { weddingId: 'w', plannerAccessAt: null };
  const allowed = { weddingId: 'w', plannerAccessAt: d('2026-12-12') };

  it('la organización ve el estado, y las fotos solo con permiso', () => {
    expect(canSeeAlbum(planner, 'w')).toBe(true);
    expect(canSeeAlbumPhotos(planner, closed)).toBe(false);
    expect(canSeeAlbumPhotos(planner, allowed)).toBe(true);
  });

  it('los novios todo lo suyo, y nada de otra boda', () => {
    expect(canSeeAlbumPhotos(couple, closed)).toBe(true);
    expect(canSeeAlbum(couple, 'otra')).toBe(false);
  });

  it('la finca, nada, ni con el permiso para la organización', () => {
    expect(canSeeAlbum(venue, 'w')).toBe(false);
    expect(canSeeAlbumPhotos(venue, allowed)).toBe(false);
  });
});

describe('álbum: enlace y ZIP', () => {
  it('el token se puede copiar a mano', () => {
    let n = 0;
    expect(albumToken((max) => n++ % max)).toMatch(
      /^[2-9a-hjkmnp-z]{5}-[2-9a-hjkmnp-z]{5}-[2-9a-hjkmnp-z]{4}$/,
    );
  });

  it('nombres de fichero sin sorpresas', () => {
    expect(zipEntryName(7, 'Teresa Lozano')).toBe('0007 Teresa Lozano.jpg');
    expect(zipEntryName(1, '../../etc/passwd')).toBe('0001 etc passwd.jpg');
    expect(zipEntryName(1, ' / ')).toBe('0001 Invitado.jpg');
  });

  it('reparte las fotos sin pasarse ni dejarse ninguna', () => {
    const p = (id: string, sizeBytes: number) => ({ id, sizeBytes });
    expect(
      zipParts([p('a', 4), p('b', 5), p('c', 2), p('d', 99), p('e', 1)], 10),
    ).toEqual([
      { start: 1, count: 2, from: 'a', to: 'b' },
      { start: 3, count: 1, from: 'c', to: 'c' },
      { start: 4, count: 1, from: 'd', to: 'd' },
      { start: 5, count: 1, from: 'e', to: 'e' },
    ]);
    expect(zipParts([])).toEqual([]);
  });
});

describe('historial del álbum', () => {
  const rules = {
    acceptsPhotos: true,
    reviewFirst: false,
    guestsSeeAll: true,
    plannerAccessAt: null,
  };

  it('no apunta nada si no cambia nada', () => {
    expect(albumChanges(rules, { ...rules })).toEqual([]);
  });

  it('apunta el ajuste con lo de antes, y el permiso como acceso', () => {
    expect(
      albumChanges(rules, {
        ...rules,
        reviewFirst: true,
        plannerAccessAt: new Date(),
      }),
    ).toEqual([
      {
        section: 'WEDDING',
        action: 'cambió si revisan las fotos del álbum antes de publicarlas',
        before: 'No',
        after: 'Sí',
      },
      {
        section: 'ACCESS',
        action: 'dejó que la organización vea las fotos del álbum',
      },
    ]);
  });
});
