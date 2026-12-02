import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('@/api/client', () => ({ apiClient: {} }));
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { brioApi } from '../api';
import { useBrioStore } from '../brio.store';
import { planApi, type PlanDay, type PlanWeek } from '../plan/plan.api';
import EstadisticasPage from './EstadisticasPage';

const TODAY = '2026-12-10';

const week = (from: string): PlanWeek => {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${from}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    const day = d.toISOString().slice(0, 10);
    const trained = day === '2026-12-01' || day === '2026-12-03';
    return {
      day,
      planned: null,
      status: trained ? 'DONE' : 'FREE',
      actual: null,
      autoCompleted: false,
      workouts: trained ? [{ id: `w-${day}`, kind: 'STRENGTH', title: 'Gimnasio', durationSec: 3600, distanceM: null }] : [],
    } as PlanDay;
  });
  return {
    from,
    to: days[6].day,
    isoWeek: 49,
    today: TODAY,
    days,
    summary: { planned: 0, done: 0, missed: 0, plannedMinutes: 0 },
    plan: null,
    diet: null,
    baseKcal: null,
  };
};

beforeEach(() => {
  vi.restoreAllMocks();
  useBrioStore.setState({ profile: { timezone: 'Europe/Madrid' } as never, profileStatus: 'ready' } as never);
  vi.spyOn(planApi, 'week').mockImplementation(async (d) => week(d ?? '2026-11-30'));
  vi.spyOn(brioApi, 'getProgressUntil').mockResolvedValue({
    from: '',
    to: '',
    weights: [
      { day: '2026-12-02', weightKg: 80 },
      { day: '2026-12-09', weightKg: 79.4 },
    ],
    days: [],
  } as never);
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <EstadisticasPage />
    </MemoryRouter>,
  );

describe('estadísticas', () => {
  it('enseña el mes en un calendario y sus cifras', async () => {
    renderPage();
    // El mes entero en un solo calendario: los 31 días de diciembre.
    expect(await screen.findByRole('group', { name: 'Diciembre 2026' })).toBeInTheDocument();
    expect(screen.getAllByLabelText(/^\d+, /)).toHaveLength(31);
    expect(await screen.findByText('El mes en cifras')).toBeInTheDocument();
    // Dos entrenos de una hora.
    expect(screen.getAllByText('entrenos').length).toBeGreaterThan(0);
    expect(screen.getByText('79,4 kg')).toBeInTheDocument();
    expect(screen.getByText(/−0,6 kg en el mes/)).toBeInTheDocument();
  });

  it('se puede ir a otro mes, y no más allá del actual', async () => {
    renderPage();
    await screen.findByText('El mes en cifras');
    expect(screen.getByRole('button', { name: 'Mes siguiente' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }));
    expect(await screen.findByText('Noviembre 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mes siguiente' })).not.toBeDisabled();
    // La tira va de los meses viejos (izquierda) al actual (derecha): el último «oct» es el de 2026.
    fireEvent.click(screen.getAllByRole('tab', { name: /oct/i }).at(-1)!);
    expect(await screen.findByText('Octubre 2026')).toBeInTheDocument();
  });

  it('con un mes sin entrenos lo dice', async () => {
    renderPage();
    await screen.findByText('El mes en cifras');
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }));
    expect(await screen.findByText(/No hay entrenos registrados en noviembre 2026/)).toBeInTheDocument();
  });

  it('la tira de meses va del más antiguo (izquierda) al actual (derecha)', async () => {
    renderPage();
    await screen.findByText('El mes en cifras');
    const tabs = screen.getAllByRole('tab');
    expect(tabs[tabs.length - 1]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'false');
  });
});
