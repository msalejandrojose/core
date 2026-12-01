import { describe, expect, it, vi } from 'vitest';

vi.mock('@/api/client', () => ({ apiClient: {} }));
vi.mock('../reminders/reminders.native', () => ({ scheduleRestEnd: vi.fn(), cancelRestEnd: vi.fn() }));
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LiveWorkoutPage from './LiveWorkoutPage';
import { useLiveStore } from './live.store';
import type { LiveExercise, LiveWorkout } from './live-workout';

const ex = (name: string, group: number | null): LiveExercise => ({
  exerciseId: name,
  name,
  bodyweight: false,
  measure: 'REPS',
  muscles: '',
  restSec: 90,
  group,
  previous: null,
  sets: [
    { weight: '60', reps: '10', distance: '', time: '', cal: '', done: false },
    { weight: '60', reps: '10', distance: '', time: '', cal: '', done: false },
  ],
});

const workout = (exercises: LiveExercise[]): LiveWorkout => ({ routineId: null, name: 'Pierna', startedAt: 0, restUntil: null, restFor: null, exercises });

function renderPage(w: LiveWorkout) {
  useLiveStore.setState({ workout: w });
  return render(
    <MemoryRouter>
      <LiveWorkoutPage />
    </MemoryRouter>,
  );
}

describe('entreno en directo', () => {
  it('solo el ejercicio activo va desplegado; el resto, plegado con su resumen', () => {
    renderPage(workout([ex('Sentadilla', null), ex('Prensa', null), ex('Curl femoral', null)]));
    expect(screen.getAllByLabelText(/Serie 1, peso|Sentadilla, Serie 1, kg/i).length).toBeGreaterThan(0);
    // Prensa y Curl femoral solo como filas plegadas.
    expect(screen.getByRole('button', { name: /Prensa, pendiente: 2 series · 60 kg × 10/ })).toBeInTheDocument();
    expect(screen.queryByLabelText('Prensa, Serie 1, kg')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Prensa, pendiente/ }));
    expect(screen.getByLabelText('Prensa, Serie 1, kg')).toBeInTheDocument();
  });

  it('una superserie va por rondas: una serie de cada ejercicio, con su letra y el nombre solo arriba', () => {
    renderPage(workout([ex('Press banca', 1), ex('Remo', 1)]));
    expect(screen.getByRole('group', { name: 'Ronda 1' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Ronda 2' })).toBeInTheDocument();
    const ronda1 = screen.getByRole('group', { name: 'Ronda 1' });
    expect(ronda1.textContent).toContain('A1');
    expect(ronda1.textContent).toContain('A2');
    // El nombre sale una vez en la cabecera, no en cada fila.
    expect(screen.getAllByText('Press banca')).toHaveLength(1);
    expect(screen.getAllByText('Remo')).toHaveLength(1);
  });

  it('terminar abre una ventana centrada (diálogo) y se puede cerrar', () => {
    renderPage(workout([ex('Sentadilla', null)]));
    fireEvent.click(screen.getByRole('button', { name: 'Terminar' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('live__modal');
    fireEvent.click(screen.getByRole('button', { name: 'Seguir entrenando' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('al entrar en un campo de peso se selecciona todo', () => {
    renderPage(workout([ex('Sentadilla', null)]));
    const input = screen.getByLabelText('Sentadilla, Serie 1, kg') as HTMLInputElement;
    const select = vi.spyOn(input, 'select');
    fireEvent.focus(input);
    expect(select).toHaveBeenCalled();
  });
});

describe('medalla y RIR en directo', () => {
  it('al marcar una serie que bate tu marca sale la medalla en la serie y el aviso', async () => {
    const { perfApi } = await import('../performance/perf.api');
    vi.spyOn(perfApi, 'exerciseHistory').mockResolvedValue({
      exerciseId: 'Sentadilla',
      analysis: { sessions: 5, heaviestKg: 50, bestSet: { weightKg: 50, reps: 8 }, history: [{ maxReps: 10 }] } as never,
    });
    renderPage(workout([ex('Sentadilla', null)]));
    // 60 kg > 50 kg de tu mejor marca.
    await waitFor(() => expect(perfApi.exerciseHistory).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    fireEvent.click(screen.getByRole('button', { name: /Marcar Sentadilla, serie 1 como hecha/i }));
    expect(await screen.findByText('¡Nuevo récord!')).toBeInTheDocument();
    expect(screen.getByText(/60 kg × 10 · peso máximo/)).toBeInTheDocument();
    expect(screen.getAllByText('🏅').length).toBeGreaterThan(0);
  });

  it('ya no hay columna de RIR: solo peso y repeticiones', () => {
    renderPage(workout([ex('Sentadilla', null)]));
    expect(screen.queryByText('RIR ?')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/repeticiones en reserva/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Sentadilla, Serie 1, kg')).toBeInTheDocument();
    expect(screen.getByLabelText('Sentadilla, Serie 1, Reps')).toBeInTheDocument();
  });

});
