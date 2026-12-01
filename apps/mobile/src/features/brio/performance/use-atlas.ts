import { useEffect, useState } from 'react';
import { useBrioStore } from '../brio.store';
import type { AtlasView, Figure, Side } from './body-atlas';

export type Atlas = Record<Figure, Record<Side, AtlasView>>;

/**
 * El dibujo anatómico (pesa, así que se carga aparte) y la figura que toca: la
 * de hombre o la de mujer según el sexo del perfil (Ajustes › Tus datos).
 * Sin sexo indicado, la de hombre.
 */
export function useAtlas(): { atlas: Atlas | null; figure: Figure } {
  const sex = useBrioStore((s) => s.profile?.sex);
  const profileStatus = useBrioStore((s) => s.profileStatus);
  const loadProfile = useBrioStore((s) => s.loadProfile);
  const [atlas, setAtlas] = useState<Atlas | null>(null);

  useEffect(() => {
    if (profileStatus === 'idle') void loadProfile();
  }, [profileStatus, loadProfile]);

  useEffect(() => {
    let alive = true;
    void import('./body-atlas').then((m) => alive && setAtlas(m.ATLAS));
    return () => {
      alive = false;
    };
  }, []);

  return { atlas, figure: sex === 'FEMALE' ? 'female' : 'male' };
}
