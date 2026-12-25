import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { HOME, type BodasView } from '../layout/views';
import {
  useChangeGuide,
  useGuide,
  useGuideRefresh,
  useGuideStore,
} from './api';
import { nextStep, STEPS } from './steps';
import { useOpenStep } from './use-open-step';

/**
 * Acompaña el paso abierto desde la guía dentro de su pantalla: qué basta para
 * terminarlo y, una vez hecho, cuál es el siguiente.
 */
export function StepBanner({ view: current }: { view: BodasView }) {
  const { pathname } = useLocation();
  const { open, setOpen } = useGuideStore();
  // Con varios perfiles, la pantalla del paso puede abrirse con otra vista.
  const view = open?.view ?? current;
  const { data: guide } = useGuide(view);
  const openStep = useOpenStep(view);
  useGuideRefresh(view, !!guide);

  if (!guide || open?.view !== view) return null;
  const index = guide.steps.findIndex((s) => s.key === open.key);
  const step = guide.steps[index];
  const text = STEPS[view][open.key];
  if (!step || !text.on.test(pathname)) return null;

  const back = (
    <Link
      to={HOME[view]}
      onClick={() => setOpen(null)}
      className="text-primary inline-flex min-h-11 items-center text-[15px] font-bold hover:underline"
    >
      Volver a los pasos
    </Link>
  );

  if (step.status !== 'DONE' || text.bySeeing)
    return (
      <div className="bg-primary-soft flex flex-wrap items-center gap-x-4.5 gap-y-1 rounded-2xl px-5.5 py-3">
        <span className="flex-[1_1_320px] text-[15px] leading-normal">
          <strong className="font-extrabold">
            Paso {index + 1} de {guide.total}.
          </strong>{' '}
          {text.tip}
        </span>
        {back}
      </div>
    );

  const next = nextStep(guide.steps);
  const nextText = next && STEPS[view][next.key];
  return (
    <div
      role="status"
      className="bg-success-soft flex flex-wrap items-center gap-x-4.5 gap-y-2.5 rounded-2xl px-5.5 py-3"
    >
      <span className="flex-[1_1_320px] text-[15px] leading-normal">
        <strong className="text-success font-extrabold">
          Paso {index + 1} hecho.
        </strong>{' '}
        {nextText ? `Lo siguiente es ${nextText.next}.` : 'Era el último.'}
      </span>
      {next?.status === 'TODO' && nextText && (
        <Button
          className="h-12 rounded-xl px-5 text-[15px] font-extrabold"
          onClick={() => openStep(guide, next.key)}
        >
          {nextText.cta}
        </Button>
      )}
      {back}
    </div>
  );
}

/** En la cabecera mientras estén ocultos, para poder volver a ellos. */
export function StepsPill({ view }: { view: BodasView }) {
  const { data: guide } = useGuide(view);
  const change = useChangeGuide(view);
  const setExpanded = useGuideStore((s) => s.setExpanded);
  if (!guide?.hidden) return null;
  return (
    <Link
      to={HOME[view]}
      aria-label={`Primeros pasos, ${guide.done} de ${guide.total}`}
      onClick={() => {
        setExpanded(true);
        change.mutate({ scopeId: guide.scopeId, hidden: false });
      }}
      className="text-role inline-flex min-h-11 flex-none items-center gap-1.5 rounded-full bg-white px-2.5 text-sm font-semibold whitespace-nowrap sm:px-3.5"
    >
      <span className="hidden sm:inline">Primeros pasos</span>
      <span className="sm:hidden">Pasos</span>
      <span className="font-extrabold">
        <span className="hidden sm:inline">
          {guide.done} de {guide.total}
        </span>
        <span className="sm:hidden">
          {guide.done}/{guide.total}
        </span>
      </span>
    </Link>
  );
}
