import { Check } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { BodasView } from '../layout/view-store';
import {
  useChangeGuide,
  useGuide,
  useGuideStore,
  type Guide,
  type GuideStep,
} from './api';
import { END, nextStep, progressText, STEPS } from './steps';
import { useOpenStep } from './use-open-step';

const primary = 'h-12 rounded-xl px-5 text-[15px] font-extrabold';
const quiet =
  'text-primary hover:text-primary h-12 rounded-xl px-2.5 text-[15px] font-bold';

/** Primeros pasos en el inicio de cada perfil. */
export function StepsGuide({ view }: { view: BodasView }) {
  const { data: guide } = useGuide(view);
  const change = useChangeGuide(view);
  const { expanded, setExpanded } = useGuideStore();
  const [justHidden, setJustHidden] = useState(false);

  if (!guide) return null;

  const setHidden = (hidden: boolean) => {
    setJustHidden(hidden);
    if (!hidden) setExpanded(true);
    change.mutate({ scopeId: guide.scopeId, hidden });
  };

  if (guide.hidden)
    return justHidden ? (
      <div
        role="status"
        className="text-body flex flex-wrap items-center gap-x-3.5 text-[14.5px]"
      >
        Ocultos. Los tienes arriba, en «Primeros pasos», hasta que los termines.
        <Button
          variant="ghost"
          className={quiet}
          onClick={() => setHidden(false)}
        >
          Volver a mostrarlos
        </Button>
      </div>
    ) : null;

  if (guide.compact && !expanded && !guide.finished)
    return (
      <Strip view={view} guide={guide} onExpand={() => setExpanded(true)} />
    );
  return <Full view={view} guide={guide} onHide={() => setHidden(true)} />;
}

function Bars({ guide, className }: { guide: Guide; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('flex gap-[5px]', className)}>
      {guide.steps
        .filter((s) => s.status !== 'LATER')
        .map((s) => (
          <span
            key={s.key}
            className={cn(
              'h-[7px] flex-1 rounded-full',
              s.status === 'DONE' ? 'bg-primary' : 'bg-border',
            )}
          />
        ))}
    </span>
  );
}

function Strip({
  view,
  guide,
  onExpand,
}: {
  view: BodasView;
  guide: Guide;
  onExpand: () => void;
}) {
  const open = useOpenStep(view);
  const next = nextStep(guide.steps);
  if (!next) return null;
  const text = STEPS[view][next.key];
  return (
    <section
      aria-label="Primeros pasos"
      className="bg-card flex flex-wrap items-center gap-x-5.5 gap-y-3 rounded-[18px] border px-5.5 py-4"
    >
      <div className="min-w-0 flex-[1_1_320px]">
        <div className="text-muted-foreground text-[13px]">
          Primeros pasos · {progressText(guide)}
        </div>
        <h2 className="mt-0.5 text-[17px] font-extrabold">{text.title}</h2>
        {next.status === 'WAITING' && (
          <p className="text-body text-sm">{text.wait}</p>
        )}
      </div>
      <Bars guide={guide} className="flex-[0_1_170px]" />
      <div className="flex flex-wrap gap-x-2.5">
        {next.status === 'TODO' && (
          <Button className={primary} onClick={() => open(guide, next.key)}>
            {text.cta}
          </Button>
        )}
        <Button variant="ghost" className={quiet} onClick={onExpand}>
          Ver todos
        </Button>
      </div>
    </section>
  );
}

function Full({
  view,
  guide,
  onHide,
}: {
  view: BodasView;
  guide: Guide;
  onHide: () => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const current =
    guide.steps.find((s) => s.key === picked) ?? nextStep(guide.steps);

  return (
    <section
      aria-label="Primeros pasos"
      className="bg-card overflow-hidden rounded-[18px] border"
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b px-4.5 py-3 sm:px-7">
        <h2 className="text-[19px] font-extrabold">Primeros pasos</h2>
        <span className="text-body text-sm font-semibold">
          {progressText(guide)}
        </span>
        <Bars guide={guide} className="max-w-[260px] flex-[1_1_120px]" />
        {!guide.finished && (
          <button
            type="button"
            onClick={onHide}
            className="text-body hover:text-foreground min-h-11 px-1.5 text-sm font-semibold sm:ml-auto"
          >
            Ocultar por ahora
          </button>
        )}
      </div>
      <div className="flex flex-col md:flex-row">
        <ol className="order-2 flex flex-1 flex-col gap-1 px-2.5 pt-4 pb-5 sm:px-4 md:order-1">
          {guide.steps.map((s, i) => (
            <li key={s.key}>
              <StepRow
                view={view}
                step={s}
                n={i + 1}
                current={s.key === current?.key}
                onPick={() => setPicked(s.key)}
              />
            </li>
          ))}
        </ol>
        <div className="order-1 flex flex-[1.7] flex-col gap-4.5 border-b px-4.5 py-6 sm:px-8 md:order-2 md:border-b-0 md:border-l md:py-7">
          {current ? (
            <StepDetail
              key={current.key}
              view={view}
              guide={guide}
              step={current}
              onSkipped={() => setPicked(null)}
            />
          ) : (
            <Finished view={view} guide={guide} />
          )}
        </div>
      </div>
    </section>
  );
}

function StepRow({
  view,
  step,
  n,
  current,
  onPick,
}: {
  view: BodasView;
  step: GuideStep;
  n: number;
  current: boolean;
  onPick: () => void;
}) {
  const text = STEPS[view][step.key];
  const done = step.status === 'DONE';
  return (
    <button
      type="button"
      onClick={onPick}
      aria-current={current ? 'step' : undefined}
      className={cn(
        'flex min-h-[58px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left',
        current ? 'bg-primary-soft' : 'hover:bg-background',
      )}
    >
      <span
        className={cn(
          'flex size-[30px] flex-none items-center justify-center rounded-full border-[1.5px] text-sm font-extrabold',
          done
            ? 'bg-primary border-primary text-primary-foreground'
            : current
              ? 'border-primary text-primary bg-card'
              : 'text-body bg-card border-[#8B827C]',
        )}
      >
        {done ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : n}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block text-[15px] leading-tight',
            current ? 'font-extrabold' : 'font-semibold',
          )}
        >
          {text.title}
        </span>
        <span
          className={cn(
            'mt-0.5 block text-[13px]',
            current ? 'text-body' : 'text-muted-foreground',
          )}
        >
          {step.skipped ? 'No hace falta' : done ? 'Hecho' : text.time}
        </span>
      </span>
    </button>
  );
}

function StepDetail({
  view,
  guide,
  step,
  onSkipped,
}: {
  view: BodasView;
  guide: Guide;
  step: GuideStep;
  onSkipped: () => void;
}) {
  const text = STEPS[view][step.key];
  const open = useOpenStep(view);
  const change = useChangeGuide(view);
  return (
    <>
      <div>
        <h3 className="text-[25px] leading-tight font-extrabold tracking-[-0.02em]">
          {text.title}
        </h3>
        <p className="text-body mt-2 max-w-[60ch] text-[15.5px] leading-relaxed">
          {text.why}
        </p>
      </div>
      <div className="bg-background rounded-[14px] border px-4.5 pt-1.5 pb-2">
        <div className="text-muted-foreground pt-2 pb-1.5 text-[13px]">
          {text.exampleLabel ?? 'Por ejemplo'}
        </div>
        {text.example.map(([a, b]) => (
          <div
            key={a}
            className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 border-t py-2.5 text-[14.5px]"
          >
            <span className="font-bold">{a}</span>
            <span className="text-body">{b}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        {step.status === 'TODO' && (
          <>
            <Button className={primary} onClick={() => open(guide, step.key)}>
              {text.cta}
            </Button>
            {step.canSkip && text.skip && (
              <Button
                variant="ghost"
                className={quiet}
                disabled={change.isPending}
                onClick={() =>
                  change.mutate(
                    { scopeId: guide.scopeId, skip: step.key },
                    { onSuccess: onSkipped },
                  )
                }
              >
                {text.skip}
              </Button>
            )}
          </>
        )}
        {step.status === 'DONE' && (
          <span className="text-success inline-flex min-h-12 items-center gap-2 text-[15px] font-bold">
            <Check size={16} strokeWidth={3} aria-hidden="true" />
            {step.skipped
              ? 'No te hace falta. Puedes hacerlo cuando quieras.'
              : 'Hecho. Puedes cambiarlo cuando quieras.'}
          </span>
        )}
        {(step.status === 'WAITING' || step.status === 'LATER') && (
          <span className="text-warning inline-flex min-h-12 items-center text-[15px] font-bold">
            {text.wait}
          </span>
        )}
      </div>
    </>
  );
}

function Finished({ view, guide }: { view: BodasView; guide: Guide }) {
  const change = useChangeGuide(view);
  return (
    <div className="my-auto flex flex-col items-start gap-3.5">
      <span
        aria-hidden="true"
        className="bg-success-soft text-success flex size-13 items-center justify-center rounded-full"
      >
        <Check size={26} strokeWidth={2.6} />
      </span>
      <h3 className="text-[25px] leading-tight font-extrabold tracking-[-0.02em]">
        {END[view].title}
      </h3>
      <p className="text-body max-w-[56ch] text-[15.5px] leading-relaxed">
        {END[view].text}
      </p>
      <Button
        className={primary}
        disabled={change.isPending}
        onClick={() => change.mutate({ scopeId: guide.scopeId, closed: true })}
      >
        Cerrar
      </Button>
    </div>
  );
}
