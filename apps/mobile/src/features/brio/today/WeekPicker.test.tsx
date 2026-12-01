import { describe, expect, it, vi } from 'vitest';

vi.mock('@/api/client', () => ({ apiClient: {} }));
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { planApi, type PlanDay, type PlanWeek } from '../plan/plan.api';
import { WeekPicker } from './WeekPicker';

const TODAY = '2026-12-02'; // miércoles

const week = (from: string, status: PlanDay['status'] = 'FREE'): PlanWeek => {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${from}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return { day: d.toISOString().slice(0, 10), planned: null, status, actual: null, autoCompleted: false, workouts: [] } as PlanDay;
  });
  return { from, to: days[6].day, isoWeek: 49, today: TODAY, days, summary: { planned: 0, done: 0, missed: 0, plannedMinutes: 0 }, plan: null, diet: null, baseKcal: null };
};

const renderPicker = (onSelect = vi.fn(), selected = TODAY) =>
  render(
    <MemoryRouter>
      <WeekPicker week={week('2026-11-30')} today={TODAY} selected={selected} onSelect={onSelect} />
    </MemoryRouter>,
  );

describe('semana y mes de Hoy', () => {
  it('las flechas cambian de semana; la siguiente no deja pasar de hoy', () => {
    const onSelect = vi.fn();
    renderPicker(onSelect);
    fireEvent.click(screen.getByRole('button', { name: 'Semana anterior' }));
    expect(onSelect).toHaveBeenCalledWith('2026-11-25');
    expect(screen.getByRole('button', { name: 'Semana siguiente' })).toBeDisabled();
  });

  it('en una semana pasada se puede avanzar y volver a hoy', () => {
    const onSelect = vi.fn();
    render(
      <MemoryRouter>
        <WeekPicker week={week('2026-11-23')} today={TODAY} selected="2026-11-25" onSelect={onSelect} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }));
    expect(onSelect).toHaveBeenCalledWith('2026-12-02');
    fireEvent.click(screen.getByRole('button', { name: /Volver a hoy/ }));
    expect(onSelect).toHaveBeenLastCalledWith(TODAY);
  });

  it('la vista del mes enseña todos los días y deja elegir uno', async () => {
    const spy = vi.spyOn(planApi, 'week').mockImplementation(async (d) => week(d ?? '2026-11-30', 'DONE'));
    const onSelect = vi.fn();
    renderPicker(onSelect);
    fireEvent.click(screen.getByRole('button', { name: 'Ver mes' }));
    expect(await screen.findByText('Diciembre 2026')).toBeInTheDocument();
    await waitFor(() => expect(spy).toHaveBeenCalled());
    await screen.findAllByRole('button', { name: /martes: .*hecho/ });
    // El primer martes del mes es el 1.
    fireEvent.click(screen.getAllByRole('button', { name: /martes: .*hecho/ })[0]);
    expect(onSelect).toHaveBeenCalledWith('2026-12-01');
    // Lo que aún no ha llegado no se puede abrir.
    expect(screen.getByRole('button', { name: /^15\b/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }));
    expect(onSelect).toHaveBeenLastCalledWith('2026-11-02');
    spy.mockRestore();
  });
});
