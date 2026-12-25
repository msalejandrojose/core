import { useNavigate } from 'react-router-dom';
import type { BodasView } from '../layout/view-store';
import { useChangeGuide, useGuideStore, type Guide } from './api';
import { STEPS } from './steps';

/** Abre un paso desde la guía y, si basta con verlo, lo da por hecho. */
export function useOpenStep(view: BodasView) {
  const navigate = useNavigate();
  const change = useChangeGuide(view);
  const setOpen = useGuideStore((s) => s.setOpen);
  return (guide: Guide, key: string) => {
    const text = STEPS[view][key];
    setOpen({ view, key });
    if (text.bySeeing) change.mutate({ scopeId: guide.scopeId, seen: key });
    navigate(text.to(guide));
  };
}
