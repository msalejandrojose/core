import { describe, expect, it, vi } from 'vitest';

vi.mock('@/api/client', () => ({ apiClient: {} }));
import { render, screen, waitFor } from '@testing-library/react';
import { useBrioStore } from '../brio.store';
import { ExerciseMuscles } from './ExerciseMuscles';

const bench = [
  { muscle: 'CHEST', weight: 1 },
  { muscle: 'TRICEPS', weight: 0.5 },
];

describe('silueta de músculos de un ejercicio', () => {
  it('ilumina lo que trabaja y lo describe para lectores de pantalla', async () => {
    useBrioStore.setState({ profile: { sex: 'MALE' } as never, profileStatus: 'ready' } as never);
    const { container } = render(<ExerciseMuscles code="bench_press" muscles={bench} name="Press banca" />);
    expect(screen.getByRole('img', { name: 'Músculos que trabaja Press banca: Pectoral. También: Tríceps' })).toBeInTheDocument();
    await waitFor(() => expect(container.querySelectorAll('.exmus__zone.is-working').length).toBeGreaterThan(0));
    expect(container.querySelectorAll('.exmus__zone.is-primary').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.exmus__zone.is-secondary').length).toBeGreaterThan(0);
  });

  it('usa la figura de mujer si el perfil lo dice', async () => {
    const paths = async (sex: 'MALE' | 'FEMALE') => {
      useBrioStore.setState({ profile: { sex } as never, profileStatus: 'ready' } as never);
      const { container, unmount } = render(<ExerciseMuscles code={null} muscles={bench} name="X" />);
      await waitFor(() => expect(container.querySelector('.exmus__outline')).not.toBeNull());
      const d = container.querySelector('.exmus__outline')!.getAttribute('d');
      unmount();
      return d;
    };
    const male = await paths('MALE');
    const female = await paths('FEMALE');
    expect(male).not.toEqual(female);
  });
});
