import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('@/api/client', () => ({ apiClient: {} }));
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { routinesApi } from '../routines/routines.api';
import { useLiveStore } from '../live/live.store';
import { useRegisterStore } from '../register.store';
import type { PlanDay, PlannedSession } from '../plan/plan.api';
import { PlannedWorkoutDialog } from './PlannedWorkoutDialog';
import { TodayWorkoutCard } from './TodayVisuals';

const session = (id: string, title: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id,
  day: '2026-12-01',
  kind: 'STRENGTH',
  templateCode: null,
  title,
  load: 'MEDIUM',
  startTime: null,
  plannedDurationMin: 60,
  plannedDistanceM: null,
  targetPaceSecPerKm: null,
  structure: null,
  notes: null,
  completedAt: null,
  completedSessionId: null,
  actualNotes: null,
  skipped: false,
  ...over,
});

const routine = {
  id: 'r1',
  name: 'Pierna',
  kind: 'STRENGTH',
  exercises: [
    { exerciseId: 'e1', name: 'Sentadilla', sets: 4, reps: 8, weightKg: 100, setPlan: null, restSec: 120, measure: 'REPS', muscles: [] },
    { exerciseId: 'e2', name: 'Prensa', sets: 3, reps: 12, weightKg: null, setPlan: null, restSec: 90, measure: 'REPS', muscles: [] },
  ],
  muscles: [],
} as never;

beforeEach(() => {
  useLiveStore.setState({ workout: null });
  useRegisterStore.setState({ sheet: null });
  vi.restoreAllMocks();
});

describe('entreno planificado', () => {
  it('se pinta en body, fuera del contenido que hace scroll, para salir centrada', () => {
    const { container } = render(
      <MemoryRouter>
        <PlannedWorkoutDialog session={session('s1', 'Rodaje', { kind: 'RUN' as never })} isToday onClose={() => undefined} />
      </MemoryRouter>,
    );
    const dialog = screen.getByRole('dialog');
    expect(container.contains(dialog)).toBe(false);
    expect(dialog.parentElement).toBe(document.body);
  });

  it('enseña la rutina y se puede cancelar sin empezar nada', async () => {
    vi.spyOn(routinesApi, 'get').mockResolvedValue(routine);
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <PlannedWorkoutDialog session={session('s1', 'Pierna', { structure: { routineId: 'r1' } })} isToday onClose={onClose} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(await screen.findByText('Sentadilla')).toBeInTheDocument();
    expect(screen.getByText('4 × 8 · 100 kg')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalled();
    expect(useLiveStore.getState().workout).toBeNull();
    expect(useRegisterStore.getState().sheet).toBeNull();
  });

  it('gimnasio sin rutina empieza un entreno en directo con su nombre, no el registro genérico', async () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <PlannedWorkoutDialog session={session('s1', 'Pierna')} isToday onClose={onClose} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Empezar entreno' }));
    await waitFor(() => expect(useLiveStore.getState().workout?.name).toBe('Pierna'));
    expect(useRegisterStore.getState().sheet).toBeNull();
  });

  it('un deporte que no es de gimnasio se registra a mano', () => {
    render(
      <MemoryRouter>
        <PlannedWorkoutDialog session={session('s1', 'Rodaje', { kind: 'RUN' })} isToday onClose={vi.fn()} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Registrar entreno' }));
    expect(useRegisterStore.getState().sheet).toBe('activity');
  });
});

describe('tarjeta de hoy con varios entrenos', () => {
  const day = (sessions: PlanDay['sessions']): PlanDay =>
    ({ day: '2026-12-01', planned: sessions![0], sessions, status: 'TODAY', actual: null, autoCompleted: false, workouts: [] }) as never;

  it('cada sesión pendiente tiene su tarjeta y al tocarla avisa cuál es', () => {
    const a = { ...session('a', 'Pierna'), status: 'TODAY', actual: null, autoCompleted: false } as never;
    const b = { ...session('b', 'Rodaje', { kind: 'RUN' }), status: 'TODAY', actual: null, autoCompleted: false } as never;
    const onPlanned = vi.fn();
    render(
      <MemoryRouter>
        <TodayWorkoutCard day={day([a, b])} doneMinutes={0} onStart={vi.fn()} onPlanned={onPlanned} />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText('Pierna')).toBeInTheDocument();
    expect(screen.getByLabelText('Rodaje')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /entreno$/ })[0]);
    expect(onPlanned).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
  });
});
