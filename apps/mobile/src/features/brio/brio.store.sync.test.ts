import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/api/client', () => ({ apiClient: {} }));
import { brioApi, type BrioProfile, type DaySummary } from './api';
import { useBrioStore } from './brio.store';
import { useRegisterStore } from './register.store';

const profile = { timezone: 'Europe/Madrid' } as BrioProfile;
const summaryOf = (day: string) =>
  ({
    day,
    meals: [],
    sessions: [],
    totals: { kcalIn: 0, kcalBurned: 0, kcalBurnedCounted: 0, kcalTarget: 2000, kcalRemaining: 2000, proteinG: 0, carbsG: 0, fatG: 0, weightKg: null },
  }) as unknown as DaySummary;

beforeEach(() => {
  vi.useFakeTimers();
  // 4 de diciembre, 12:00 en Madrid.
  vi.setSystemTime(new Date('2026-12-04T11:00:00Z'));
  vi.spyOn(brioApi, 'getProfile').mockResolvedValue(profile);
  vi.spyOn(brioApi, 'getDay').mockImplementation(async (day?: string) => summaryOf(day ?? '2026-12-04'));
  useBrioStore.setState({ profile, profileStatus: 'ready', day: '2026-12-04', summary: summaryOf('2026-12-04'), dayStatus: 'ready', followsToday: true, version: 0 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Hoy, Entrenos y Comida cuentan lo mismo', () => {
  it('refrescar el día avisa a las demás pantallas (sube la versión)', async () => {
    await useBrioStore.getState().refreshDay();
    expect(useBrioStore.getState().version).toBe(1);
  });

  it('recargar el perfil no te saca del día que mirabas ni deja el resumen de otro día', async () => {
    await useBrioStore.getState().loadDay('2026-12-02');
    await useBrioStore.getState().loadProfile();
    const s = useBrioStore.getState();
    expect(s.day).toBe('2026-12-02');
    expect(s.summary?.day).toBe('2026-12-02');
  });

  it('mirando hoy, recargar el perfil tras la medianoche pasa al nuevo hoy con su resumen', async () => {
    vi.setSystemTime(new Date('2026-12-05T08:00:00Z'));
    await useBrioStore.getState().loadProfile();
    await vi.waitFor(() => expect(useBrioStore.getState().summary?.day).toBe('2026-12-05'));
    expect(useBrioStore.getState().day).toBe('2026-12-05');
  });

  it('al volver a la app tras la medianoche, Hoy pasa al nuevo día', async () => {
    vi.setSystemTime(new Date('2026-12-05T08:00:00Z'));
    await useBrioStore.getState().sync();
    const s = useBrioStore.getState();
    expect(s.day).toBe('2026-12-05');
    expect(s.summary?.day).toBe('2026-12-05');
    expect(s.version).toBeGreaterThan(0);
  });

  it('si mirabas otro día, volver a la app lo refresca sin moverte', async () => {
    await useBrioStore.getState().loadDay('2026-12-01');
    vi.setSystemTime(new Date('2026-12-05T08:00:00Z'));
    await useBrioStore.getState().sync();
    expect(useBrioStore.getState().day).toBe('2026-12-01');
    expect(brioApi.getDay).toHaveBeenLastCalledWith('2026-12-01');
  });

  it('las hojas de registro apuntan en el día que fija la pantalla que las abre', () => {
    useRegisterStore.getState().open('meal', 'LUNCH', { day: '2026-12-02' });
    expect(useRegisterStore.getState().day).toBe('2026-12-02');
    useRegisterStore.getState().open('meal');
    expect(useRegisterStore.getState().day).toBeNull();
  });
});
