import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

vi.mock('@/api/client', () => ({ apiClient: {} }));
// Ionic en jsdom: contenedores simples; la hoja solo se pinta abierta.
vi.mock('@ionic/react', () => ({
  IonPage: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  IonContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  IonModal: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) => (isOpen ? <div data-testid="sheet">{children}</div> : null),
}));

const session = {
  id: 's1',
  day: '2026-12-03',
  kind: 'TEAM_SPORT',
  templateCode: 'football_7',
  title: 'Fútbol 7',
  load: 'MEDIUM',
  startTime: '22:30',
  plannedDurationMin: 60,
  plannedDistanceM: null,
  targetPaceSecPerKm: null,
  structure: null,
  notes: null,
  completedAt: null,
  completedSessionId: null,
  actualNotes: null,
  skipped: false,
  status: 'TODAY',
  actual: null,
  autoCompleted: false,
};

vi.mock('./plan.api', () => ({
  usePlanWeekData: () => ({
    data: { today: '2026-12-03', days: [{ day: '2026-12-03', planned: session, sessions: [session], status: 'TODAY', actual: null, autoCompleted: false }], diet: [] },
    error: false,
    reload: () => undefined,
  }),
  planApi: {
    favorites: () =>
      Promise.resolve([
        { key: 'r:r1', routineId: 'r1', templateCode: null, title: 'Pecho tríceps', kind: 'STRENGTH', load: 'MEDIUM', times: 3, durationMin: 60, distanceM: null },
        { key: 't:football_7', routineId: null, templateCode: 'football_7', title: 'Fútbol 7', kind: 'TEAM_SPORT', load: 'MEDIUM', times: 1, durationMin: 60, distanceM: null },
      ]),
  },
}));
vi.mock('./usePlanTemplates', () => ({ usePlanTemplates: () => [] }));
vi.mock('../profile/hevy.api', () => ({ useHevyStatus: () => ({ status: null }), hevyApi: {}, hevyErrorText: () => '' }));
vi.mock('../routines/routines.api', () => ({
  useRoutines: () => ({
    routines: [
      {
        id: 'r1',
        name: 'Pecho tríceps',
        kind: 'STRENGTH',
        plannedDurationMin: 60,
        plannedDistanceM: null,
        targetPaceSecPerKm: null,
        exercises: [{ exerciseId: 'e1', name: 'Press de banca', sets: 4, reps: 8, weightKg: 80, setPlan: null, measure: 'REPS', muscles: [] }],
      },
    ],
    reload: () => undefined,
  }),
}));

import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import EditSessionPage from './EditSessionPage';

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/tabs/entrenos/plan/sesion/2026-12-03?s=s1']}>
      <Route path="/tabs/entrenos/plan/sesion/:day" component={EditSessionPage} />
    </MemoryRouter>,
  );
}

describe('sesión de un día', () => {
  it('enseña lo elegido en una tarjeta, sin la lista de opciones ni «Guardar» hasta que cambias algo', async () => {
    renderPage();
    const card = screen.getByRole('button', { name: /Fútbol 7.*Cambiar/s });
    expect(card).toHaveTextContent('22:30 · 1 h · Carga media');
    expect(screen.queryByTestId('sheet')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue('Fútbol 7'), { target: { value: 'Fútbol 7 con los del curro' } });
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
  });

  it('«Cambiar» abre la hoja; elegir una rutina la cierra y la tarjeta enseña sus series', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Cambiar/ }));
    const option = await screen.findByRole('button', { name: /Pecho tríceps.*3 veces/s });
    fireEvent.click(option);
    expect(screen.queryByTestId('sheet')).toBeNull();
    expect(screen.getByRole('button', { name: /Pecho tríceps.*Cambiar/s })).toBeInTheDocument();
    expect(screen.getByText('Press de banca')).toBeInTheDocument();
    expect(screen.getByText('4 × 8 · 80 kg')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeInTheDocument();
  });

  it('«Cómo fue»: marcar como hecha a la vista y la nota solo al pedirla', () => {
    renderPage();
    expect(screen.getByRole('button', { name: 'Marcar como hecha' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Notas de cómo salió')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Añadir nota' }));
    expect(screen.getByLabelText('Notas de cómo salió')).toBeInTheDocument();
  });
});
