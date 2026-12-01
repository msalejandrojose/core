import { GetDaySummaryUseCase } from './get-day-summary.use-case';

const log = (kcalTarget: number | null) => ({
  userId: 'u',
  logDate: '',
  kcalIn: 500,
  kcalBurned: 0,
  kcalTarget,
  proteinG: 0,
  carbsG: 0,
  fatG: 0,
  steps: null,
  waterMl: null,
  weightKg: null,
});

function build(
  stored: ReturnType<typeof log> | null,
  profileTarget: number | null,
) {
  const diary = {
    findDailyLog: jest.fn().mockResolvedValue(stored),
    listMealEntriesByDay: jest.fn().mockResolvedValue([]),
  };
  const activity = { listSessionsByDay: jest.fn().mockResolvedValue([]) };
  const profiles = {
    findByUserId: jest.fn().mockResolvedValue({
      timezone: 'Europe/Madrid',
      dailyKcalTarget: profileTarget,
    }),
  };
  const prefs = {
    get: jest.fn().mockResolvedValue({ exerciseKcalSharePct: 0 }),
  };
  return new GetDaySummaryUseCase(
    diary as never,
    activity as never,
    profiles as never,
    prefs as never,
  );
}

/** Día de Madrid (la zona del perfil de prueba) con un desfase en días. */
const iso = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(
    new Date(Date.now() + offset * 86_400_000),
  );

describe('objetivo de kcal del día', () => {
  it('hoy usa el objetivo vigente aunque el diario guardara otro antes de cambiar de objetivo', async () => {
    const uc = build(log(2500), 2000);
    const s = await uc.execute('u', iso(0));
    expect(s.log.kcalTarget).toBe(2000);
    expect(s.log.kcalIn).toBe(500);
  });

  it('un día futuro también usa el vigente', async () => {
    const s = await build(null, 2000).execute('u', iso(3));
    expect(s.log.kcalTarget).toBe(2000);
  });

  it('un día pasado conserva el objetivo con el que se vivió', async () => {
    const s = await build(log(2500), 2000).execute('u', iso(-5));
    expect(s.log.kcalTarget).toBe(2500);
  });

  it('sin objetivo en el perfil, se deja lo guardado', async () => {
    const s = await build(log(2500), null).execute('u', iso(0));
    expect(s.log.kcalTarget).toBe(2500);
  });
});
