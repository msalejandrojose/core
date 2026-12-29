import { describe, expect, it } from 'vitest';
import { deadlines, djLine, musicHint, type Music } from './music';

const music = (m: Partial<Music>) =>
  ({ songs: [], waiting: [], moments: [], dj: null, ...m }) as Music;

describe('música', () => {
  it('la portada cuenta las peticiones y, si no hay, lo que falta', () => {
    expect(musicHint(null).text).toBe('Lo que tiene que sonar');
    expect(musicHint(music({ songs: [{}, {}] as Music['songs'] })).text).toBe(
      '2 canciones para el DJ',
    );
    expect(musicHint(music({ waiting: [{}] as Music['waiting'] }))).toEqual({
      text: '1 canción por mirar',
      hot: true,
    });
    expect(
      musicHint(
        music({ moments: [{ song: null }, { song: 'x' }] as Music['moments'] }),
      ).text,
    ).toBe('1 momento sin canción');
    expect(musicHint(music({})).text).toBe('Todo elegido');
  });

  it('el plazo dice el día y, sin fecha de boda, cuánto antes', () => {
    expect(deadlines('2026-12-12').map((d) => d.label)).toEqual([
      'sábado 28 de noviembre',
      'sábado 5 de diciembre',
      'martes 8 de diciembre',
      'jueves 10 de diciembre',
      'La víspera',
    ]);
    expect(deadlines(null).map((d) => d.label)).toEqual([
      'Dos semanas antes',
      'Una semana antes',
      '4 días antes',
      '2 días antes',
      'La víspera',
    ]);
  });

  it('avisa si no hay DJ', () => {
    expect(djLine(music({}))).toMatch(/^Aún no hay DJ/);
  });
});
