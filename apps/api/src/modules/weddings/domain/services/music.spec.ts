import {
  askState,
  askUntil,
  djOf,
  djOrder,
  groupNames,
  isBanned,
  isMusicCategory,
  momentsFor,
  momentsOf,
  playersOf,
  sameSong,
  type ProgramItem,
  type SavedMoment,
} from './music';

const at = (hour: string) => new Date(`2026-12-12T${hour}:00Z`);
const BAND = { id: 'banda', name: 'Banda Cuarto Creciente', isMusic: true };
const DJ = { id: 'dj', name: 'DJ Noche Larga', isMusic: true };

const item = (
  title: string,
  from: string,
  to: string | null = null,
  supplier: ProgramItem['supplier'] = null,
): ProgramItem => ({
  id: title,
  title,
  startsAt: at(from),
  endsAt: to ? at(to) : null,
  startedAt: null,
  finishedAt: null,
  delayMin: 0,
  supplier,
});

const PROGRAM = [
  item('Ceremonia civil', '12:00', '12:45'),
  item('Aperitivo con música en directo', '13:00', '14:00', BAND),
  item('Banquete', '14:30', '17:30'),
  item('Corte de la tarta', '17:30'),
  item('Primer baile', '18:00', '18:10', BAND),
  item('Fiesta', '19:30', '22:30', DJ),
];

const saved = (over: Partial<SavedMoment>): SavedMoment => ({
  id: 'm1',
  code: null,
  name: null,
  timelineItemId: null,
  song: null,
  tip: null,
  hidden: false,
  ...over,
});

describe('la misma canción', () => {
  const songs = [
    { title: 'Bailar pegados', artist: 'Sergio Dalma' },
    { title: 'Hallelujah', artist: 'Leonard Cohen' },
    { title: 'Hallelujah', artist: 'Jeff Buckley' },
    { title: 'La Flaca', artist: null },
  ];

  it('se reconoce sin fijarse en acentos, mayúsculas ni signos', () => {
    expect(sameSong(songs, ' ¡bailar PEGADOS! ', 'sergio dalma')).toBe(
      songs[0],
    );
    expect(sameSong(songs, 'Hallelujah', 'Jeff Buckley')).toBe(songs[2]);
  });

  it('si uno no sabía el artista, basta el título', () => {
    expect(sameSong(songs, 'Bailar pegados', null)).toBe(songs[0]);
    expect(sameSong(songs, 'La flaca', 'Jarabe de Palo')).toBe(songs[3]);
  });

  it('la de otro artista es otra', () => {
    expect(sameSong(songs, 'Hallelujah', 'Pentatonix')).toBeUndefined();
    expect(sameSong(songs, 'Bailar', 'Sergio Dalma')).toBeUndefined();
  });
});

describe('«Que no suene»', () => {
  const song = { title: 'La Macarena', artist: 'Los del Río' };

  it('vale con el título, el artista o los dos', () => {
    for (const b of [
      'la macarena',
      'Los del Rio',
      'La Macarena, Los del Río',
      'Los del Río - La Macarena',
    ])
      expect(isBanned(song, [b])).toBe(true);
  });

  it('un trozo suelto o algo vacío no quita nada', () => {
    expect(isBanned(song, ['Río', 'La', ' ', '¡!'])).toBe(false);
    expect(
      isBanned({ title: 'Reggaeton lento', artist: null }, ['', '-']),
    ).toBe(false);
  });
});

describe('quién la pide', () => {
  const g = (firstName: string, isAdult = true, isComing = true) => ({
    firstName,
    lastName: 'Ruiz',
    isAdult,
    isComing,
  });

  it('son los adultos que vienen, no el nombre del grupo', () => {
    expect(groupNames([g('Carmen'), g('Antonio'), g('Leo', false)])).toBe(
      'Carmen y Antonio',
    );
    expect(groupNames([g('Carmen'), g('Antonio', true, false)])).toBe(
      'Carmen Ruiz',
    );
    expect(groupNames(['A', 'B', 'C', 'D', 'E'].map((n) => g(n)))).toBe(
      'A, B, C y 2 más',
    );
  });

  it('si solo hay niños, son ellos', () => {
    expect(groupNames([g('Leo', false)])).toBe('Leo Ruiz');
  });
});

describe('hasta cuándo se puede pedir', () => {
  const date = new Date('2026-12-12T00:00:00Z');
  const rules = { deadlineDays: 4, guestsCanAsk: true, openAtParty: false };

  it('cuenta el último día entero, en hora de aquí', () => {
    expect(askUntil(date, 4)).toBe('2026-12-08');
    expect(askState(rules, date, new Date('2026-12-08T22:59:00Z'))).toBe(
      'OPEN',
    );
    expect(askState(rules, date, new Date('2026-12-08T23:01:00Z'))).toBe(
      'CLOSED',
    );
  });

  it('en la fiesta, solo si los novios quieren, y hasta la madrugada', () => {
    const party = { ...rules, openAtParty: true };
    const state = (iso: string) => askState(party, date, new Date(iso));
    expect(state('2026-12-11T12:00:00Z')).toBe('CLOSED');
    expect(state('2026-12-12T20:00:00Z')).toBe('PARTY');
    expect(state('2026-12-13T03:00:00Z')).toBe('PARTY');
    expect(state('2026-12-13T09:00:00Z')).toBe('CLOSED');
    expect(askState(rules, date, new Date('2026-12-12T20:00:00Z'))).toBe(
      'CLOSED',
    );
  });

  it('sin fecha de boda está abierto; apagado, nunca', () => {
    expect(askState(rules, null)).toBe('OPEN');
    expect(askState({ ...rules, guestsCanAsk: false }, null)).toBe('OFF');
  });
});

describe('quién pone la música', () => {
  it('sale de la categoría del proveedor', () => {
    expect(isMusicCategory({ code: 'music', name: 'Música' })).toBe(true);
    expect(isMusicCategory({ code: 'x', name: 'DJ y sonido' })).toBe(true);
    expect(isMusicCategory({ code: 'photo', name: 'Fotografía' })).toBe(false);
  });

  it('el último que entra lleva la fiesta', () => {
    const players = playersOf(PROGRAM);
    expect(players).toEqual([
      { id: 'banda', name: BAND.name, from: at('13:00'), to: at('18:10') },
      { id: 'dj', name: DJ.name, from: at('19:30'), to: at('22:30') },
    ]);
    expect(djOf(players)?.id).toBe('dj');
    expect(djOf(playersOf([PROGRAM[0]]))).toBeNull();
  });

  it('un retraso mueve sus horas', () => {
    const late = PROGRAM.map((i) => ({ ...i, delayMin: 15 }));
    expect(djOf(playersOf(late))?.from).toEqual(at('19:45'));
  });
});

describe('los momentos', () => {
  it('toman la hora del programa y van en orden', () => {
    expect(momentsOf([], PROGRAM).map((m) => [m.key, m.at])).toEqual([
      ['CEREMONY', at('12:00')],
      ['BANQUET', at('14:30')],
      ['CAKE', at('17:30')],
      ['FIRST_DANCE', at('18:00')],
      ['LAST_SONG', at('22:30')],
    ]);
  });

  it('sin programa salen igual, sin hora', () => {
    const moments = momentsOf([], []);
    expect(moments).toHaveLength(5);
    expect(moments.every((m) => m.at === null)).toBe(true);
  });

  it('guardan su canción, los quitados no salen y los suyos se suman', () => {
    const moments = momentsOf(
      [
        saved({ code: 'CAKE', hidden: true }),
        saved({ code: 'FIRST_DANCE', song: 'Perfect, Ed Sheeran' }),
        saved({ id: 'ramo', name: 'Ramo', timelineItemId: 'Banquete' }),
        saved({ id: 'suelto', name: 'Vídeo', timelineItemId: 'borrado' }),
      ],
      PROGRAM,
    );
    expect(moments.map((m) => m.key)).toEqual([
      'CEREMONY',
      'BANQUET',
      'ramo',
      'FIRST_DANCE',
      'LAST_SONG',
      'suelto',
    ]);
    expect(moments[3].song).toBe('Perfect, Ed Sheeran');
    expect(moments[5]).toMatchObject({ at: null, itemId: null });
  });

  it('cada músico recibe los de sus horas; el resto, el DJ', () => {
    const players = playersOf(PROGRAM);
    const moments = momentsOf([], PROGRAM);
    const keys = (id: string) =>
      momentsFor(moments, players, id).map((m) => m.key);
    expect(keys('banda')).toEqual(['BANQUET', 'CAKE', 'FIRST_DANCE']);
    expect(keys('dj')).toEqual(['CEREMONY', 'LAST_SONG']);
    expect(momentsFor(moments, [players[1]], 'dj')).toHaveLength(5);
  });
});

it('el DJ ve antes lo recién pedido y al final lo que ya ha sonado', () => {
  const s = (id: string, over: object) => ({
    id,
    votes: 1,
    mustPlay: false,
    playedAt: null,
    liveAt: null,
    ...over,
  });
  const order = [
    s('sonada', { votes: 9, mustPlay: true, playedAt: at('20:00') }),
    s('dos', { votes: 2 }),
    s('cinco', { votes: 5 }),
    s('fija', { mustPlay: true }),
    s('ahora', { liveAt: at('21:00') }),
  ]
    .sort(djOrder)
    .map((x) => x.id);
  expect(order).toEqual(['ahora', 'fija', 'cinco', 'dos', 'sonada']);
});
