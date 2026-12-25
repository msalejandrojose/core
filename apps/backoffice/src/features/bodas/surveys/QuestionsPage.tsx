import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useOutletContext } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { selectClass } from '../catering/dialogs';
import { EmptyState, fieldClass, Panel } from '../components/kit';
import type { BodasOutletContext } from '../layout/BodasLayout';
import { canManageLegal } from '../legal/model';
import { Field } from '../pages/NewWeddingPage';
import {
  KIND_LABEL,
  useSavePlan,
  useSurveyPlans,
  type QuestionKind,
  type SurveyAudience,
  type SurveyPlan,
} from './api';
import { StarsShown } from './StarsShown';
import { SurveysHeader } from './SurveysHeader';

const AUDIENCES: Record<
  SurveyAudience,
  {
    label: string;
    who: string;
    title: string;
    first: number[];
    reminder: number[];
  }
> = {
  COUPLE: {
    label: 'A los novios',
    who: 'los novios',
    title: '¿Cómo fue todo?',
    first: [7, 10, 14],
    reminder: [20, 25],
  },
  GUESTS: {
    label: 'A los invitados',
    who: 'los invitados',
    title: '¿Qué tal la boda?',
    first: [2, 4, 7],
    reminder: [8, 14],
  },
};
const NEVER = 'never';

interface Question {
  /** Para la lista; las guardadas usan su clave. */
  id: string;
  key?: string;
  label: string;
  kind: QuestionKind;
  required: boolean;
  isMessage: boolean;
}

interface Draft {
  questions: Question[];
  firstDay: number;
  reminderDay: number | null;
}

const toDraft = (p: SurveyPlan): Draft => ({
  questions: p.questions.map((q) => ({ ...q, id: q.key })),
  firstDay: p.firstDay,
  reminderDay: p.reminderDay,
});

/** Preguntas y envíos: qué se pregunta en las dos encuestas y cuándo. */
export function SurveyQuestionsPage() {
  const { ctx, view } = useOutletContext<BodasOutletContext>();
  const allowed = view === 'PLANNER' && canManageLegal(ctx);
  const { data, isError } = useSurveyPlans(allowed);
  const [audience, setAudience] = useState<SurveyAudience>('COUPLE');
  // Lo que está a medias en cada encuesta, para no perderlo al cambiar.
  const [drafts, setDrafts] = useState<Partial<Record<SurveyAudience, Draft>>>(
    {},
  );

  if (!allowed) return <Navigate to="/encuestas" replace />;
  const plan = data?.find((p) => p.audience === audience);

  return (
    <>
      <SurveysHeader canManage>
        <div role="group" aria-label="Qué encuesta" className="flex gap-2">
          {(Object.keys(AUDIENCES) as SurveyAudience[]).map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={a === audience}
              onClick={() => setAudience(a)}
              className={cn(
                'min-h-11 rounded-full border px-4 text-sm',
                a === audience
                  ? 'border-primary bg-primary-soft text-primary font-bold'
                  : 'bg-card text-body font-medium',
              )}
            >
              {AUDIENCES[a].label}
            </button>
          ))}
        </div>
      </SurveysHeader>
      {isError ? (
        <Panel>
          <EmptyState title="No se han podido cargar las preguntas">
            Prueba a recargar la página.
          </EmptyState>
        </Panel>
      ) : !plan ? (
        <Skeleton className="h-96 w-full rounded-[18px]" />
      ) : (
        <Editor
          key={audience}
          audience={audience}
          draft={drafts[audience] ?? toDraft(plan)}
          isDirty={!!drafts[audience]}
          onChange={(d) => setDrafts((all) => ({ ...all, [audience]: d }))}
        />
      )}
    </>
  );
}

function Editor({
  audience,
  draft,
  isDirty,
  onChange,
}: {
  audience: SurveyAudience;
  draft: Draft;
  isDirty: boolean;
  /** `undefined` deja lo guardado. */
  onChange: (d: Draft | undefined) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const save = useSavePlan();
  const { questions, firstDay, reminderDay } = draft;
  const set = (list: Question[]) => onChange({ ...draft, questions: list });
  const incomplete = questions.some((q) => !q.label.trim());

  function move(i: number, step: 1 | -1) {
    const list = [...questions];
    [list[i], list[i + step]] = [list[i + step], list[i]];
    set(list);
  }

  function add() {
    const id = crypto.randomUUID();
    set([
      ...questions,
      {
        id,
        label: 'Nueva pregunta',
        kind: 'STARS',
        required: false,
        isMessage: false,
      },
    ]);
    setOpen(id);
  }

  return (
    <>
      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[3_1_min(560px,100%)] flex-col gap-5">
          <Panel title="Preguntas">
            <ol className="flex flex-col gap-2.5">
              {questions.map((q, i) => (
                <QuestionItem
                  key={q.id}
                  audience={audience}
                  question={q}
                  open={open === q.id}
                  onToggle={() => setOpen(open === q.id ? null : q.id)}
                  onChange={(next) =>
                    set(questions.map((x) => (x.id === q.id ? next : x)))
                  }
                  onRemove={
                    questions.length > 1
                      ? () => set(questions.filter((x) => x.id !== q.id))
                      : undefined
                  }
                  onUp={i > 0 ? () => move(i, -1) : undefined}
                  onDown={
                    i < questions.length - 1 ? () => move(i, 1) : undefined
                  }
                />
              ))}
            </ol>
            <Button variant="outline" className="self-start" onClick={add}>
              <Plus /> Añadir pregunta
            </Button>
          </Panel>
          <Schedule
            audience={audience}
            firstDay={firstDay}
            reminderDay={reminderDay}
            onChange={(days) => onChange({ ...draft, ...days })}
          />
        </div>
        <Preview audience={audience} questions={questions} />
      </div>
      {isDirty && (
        <div className="bg-card sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-[18px] border px-6 py-4 shadow-[0_10px_30px_rgba(31,27,26,.12)]">
          <p className="text-body text-[15px]">
            {incomplete
              ? 'Hay una pregunta sin texto.'
              : 'Hay cambios sin guardar. Lo ya contestado no se toca.'}
          </p>
          <div className="flex gap-2.5">
            <Button variant="outline" onClick={() => onChange(undefined)}>
              Descartar
            </Button>
            <Button
              disabled={save.isPending || incomplete}
              onClick={() =>
                save.mutate(
                  {
                    audience,
                    body: {
                      questions: questions.map(
                        ({ key, label, kind, required }) => ({
                          key,
                          label: label.trim(),
                          kind,
                          required,
                        }),
                      ),
                      firstDay,
                      reminderDay,
                    },
                  },
                  {
                    onSuccess: () => {
                      setOpen(null);
                      onChange(undefined);
                    },
                  },
                )
              }
            >
              Guardar
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

const icon =
  'text-body flex size-11 flex-none items-center justify-center rounded-[10px] disabled:opacity-30';

/** Quién lee lo que se escribe. */
function readers(audience: SurveyAudience, q: Question): string | undefined {
  if (q.isMessage)
    return 'Solo lo leen los novios, con el nombre del invitado.';
  if (q.kind !== 'TEXT') return undefined;
  if (audience === 'GUESTS') return 'Lo lee la organización, sin nombres.';
  return q.key === 'improve'
    ? 'Lo leen la organización y la finca. No se publica.'
    : 'Lo lee la organización. No se publica.';
}

function QuestionItem({
  audience,
  question: q,
  open,
  onToggle,
  onChange,
  onRemove,
  onUp,
  onDown,
}: {
  audience: SurveyAudience;
  question: Question;
  open: boolean;
  onToggle: () => void;
  onChange: (q: Question) => void;
  onRemove?: () => void;
  onUp?: () => void;
  onDown?: () => void;
}) {
  const hint = readers(audience, q);
  return (
    <li className={cn('rounded-xl border', open && 'border-primary')}>
      <div className="flex items-center gap-1 pr-1">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="min-h-[60px] min-w-0 flex-1 px-3.5 py-2 text-left"
        >
          <span className="block font-extrabold break-words">
            {q.label || 'Sin texto'}
          </span>
          <span className="text-muted-foreground block text-sm">
            {KIND_LABEL[q.kind]} · {q.required ? 'obligatoria' : 'opcional'}
          </span>
        </button>
        <button
          type="button"
          aria-label={`Subir ${q.label}`}
          disabled={!onUp}
          onClick={onUp}
          className={icon}
        >
          <ChevronUp size={18} />
        </button>
        <button
          type="button"
          aria-label={`Bajar ${q.label}`}
          disabled={!onDown}
          onClick={onDown}
          className={icon}
        >
          <ChevronDown size={18} />
        </button>
      </div>
      {open && (
        <div className="flex flex-col gap-3.5 px-3.5 pt-1.5 pb-4">
          <Field label="Pregunta" hint={hint}>
            <Input
              className={fieldClass}
              maxLength={200}
              value={q.label}
              onChange={(e) => onChange({ ...q, label: e.target.value })}
            />
          </Field>
          <div className="flex flex-wrap items-end gap-3.5">
            <div className="min-w-0 flex-[1_1_200px]">
              <Field label="Se responde con">
                <select
                  className={selectClass}
                  value={q.kind}
                  // El mensaje para los novios es siempre un texto.
                  disabled={q.isMessage}
                  onChange={(e) =>
                    onChange({ ...q, kind: e.target.value as QuestionKind })
                  }
                >
                  {Object.entries(KIND_LABEL).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <label className="flex min-h-11 items-center gap-2.5 text-[15px] font-semibold">
              <Checkbox
                className="size-5"
                checked={q.required}
                onCheckedChange={(v) =>
                  onChange({ ...q, required: v === true })
                }
              />
              Obligatoria
            </label>
            {onRemove && (
              <Button
                variant="outline"
                className="text-destructive ml-auto"
                onClick={onRemove}
              >
                Quitar
              </Button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/** Las opciones de siempre y, si es otra, la que esté guardada. */
const withDay = (days: number[], day: number | null) =>
  day === null || days.includes(day)
    ? days
    : [...days, day].sort((a, b) => a - b);

function Schedule({
  audience,
  firstDay,
  reminderDay,
  onChange,
}: {
  audience: SurveyAudience;
  firstDay: number;
  reminderDay: number | null;
  onChange: (days: Partial<Pick<Draft, 'firstDay' | 'reminderDay'>>) => void;
}) {
  const { first, reminder } = AUDIENCES[audience];
  const days = (n: number) => `${n} días después de la boda`;
  return (
    <Panel title="Cuándo se envía">
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Primer correo">
          <select
            className={selectClass}
            value={firstDay}
            onChange={(e) => onChange({ firstDay: Number(e.target.value) })}
          >
            {withDay(first, firstDay).map((n) => (
              <option key={n} value={n}>
                {days(n)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Un recordatorio, si no contestan">
          <select
            className={selectClass}
            value={reminderDay ?? NEVER}
            onChange={(e) =>
              onChange({
                reminderDay:
                  e.target.value === NEVER ? null : Number(e.target.value),
              })
            }
          >
            {withDay(reminder, reminderDay).map((n) => (
              <option key={n} value={n}>
                {days(n)}
              </option>
            ))}
            <option value={NEVER}>Sin recordatorio</option>
          </select>
        </Field>
      </div>
      <p className="text-body text-[15px] leading-relaxed">
        Se cierra 30 días después de la boda. La ley española solo admite
        reseñas de servicios usados en los 30 días anteriores.
      </p>
    </Panel>
  );
}

function Preview({
  audience,
  questions,
}: {
  audience: SurveyAudience;
  questions: Question[];
}) {
  const { who, title } = AUDIENCES[audience];
  return (
    <section
      aria-label="Vista previa"
      className="bg-card max-w-[420px] min-w-0 flex-[1_1_300px] rounded-[18px] border px-6 py-5"
    >
      <h2 className="text-muted-foreground mb-3.5 text-[15px] font-bold">
        Así lo verán {who}
      </h2>
      <div className="bg-background flex flex-col gap-4.5 rounded-[14px] px-4.5 py-5">
        <p className="text-[22px] font-black tracking-[-0.02em]">{title}</p>
        {questions.map((q) => (
          <div key={q.id}>
            <p className="leading-tight font-extrabold break-words">
              {q.label || 'Sin texto'}
              {!q.required && (
                <span className="text-muted-foreground font-medium">
                  {' '}
                  (opcional)
                </span>
              )}
            </p>
            {q.kind === 'STARS' && (
              <div className="mt-1.5">
                <StarsShown size={30} />
              </div>
            )}
            {q.kind === 'TEXT' && (
              <div className="bg-card mt-2 h-16 rounded-xl border" />
            )}
            {q.kind === 'YES_NO' && (
              <div className="mt-2 flex gap-2 text-[15px] font-bold">
                {['Sí', 'No'].map((t) => (
                  <span
                    key={t}
                    className="bg-card rounded-[10px] border px-5 py-2"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
