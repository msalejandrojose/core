import { describe, expect, it, vi } from 'vitest';

vi.mock('@/api/client', () => ({ apiClient: {} }));
import { render, screen, waitFor } from '@testing-library/react';
import { useBrioStore } from '../brio.store';
import { rigSuitable } from './atlas-rig';
import { ExerciseRig } from './ExerciseRig';
import { motionFor } from './motions';

const muscles = [{ muscle: 'SIDE_DELT', weight: 1 }];

describe('figura que hace el ejercicio', () => {
  it('se dibuja con el cuerpo en piezas y los músculos del ejercicio en verde', async () => {
    useBrioStore.setState({ profile: { sex: 'FEMALE' } as never, profileStatus: 'ready' } as never);
    const { container } = render(<ExerciseRig code="lateral_raise" muscles={muscles} name="Elevaciones laterales" at={1} />);
    expect(screen.getByRole('img', { name: 'Animación de cómo se hace: Elevaciones laterales' })).toBeInTheDocument();
    await waitFor(() => expect(container.querySelectorAll('.exrig__svg g[transform]').length).toBeGreaterThanOrEqual(10));
    expect(container.querySelectorAll('.exmus__zone.is-primary').length).toBeGreaterThan(0);
  });

  it('un ejercicio tumbado (banca) no se anima con la figura de frente', () => {
    expect(rigSuitable(motionFor('bench_press'))).toBe(false);
    expect(rigSuitable(motionFor('lateral_raise'))).toBe(true);
    expect(rigSuitable(null)).toBe(false);
    const { container } = render(<ExerciseRig code="bench_press" muscles={muscles} name="Banca" />);
    expect(container.firstChild).toBeNull();
  });
});
