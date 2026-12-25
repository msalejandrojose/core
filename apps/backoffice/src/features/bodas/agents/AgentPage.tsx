import { Pencil, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  EFFORT_LABELS,
  useAiAgent,
  useAiModels,
  useAiSkills,
  useSaveAiAgent,
  type AiAgent,
  type AiModel,
  type AiSkill,
  type SaveAgent,
} from '@/features/ai/hooks';
import { cn } from '@/lib/utils';
import { selectClass } from '../catering/dialogs';
import { EmptyState, fieldClass, PageTitle, Panel } from '../components/kit';
import { Field } from '../pages/NewWeddingPage';
import {
  codeFrom,
  EFFORT_NOTE,
  modelNote,
  toSave,
  useAgentCatalog,
  useToggleAgent,
  type Catalog,
  type Connector,
} from './api';
import { SkillDialog } from './SkillDialog';
import { TestPanel } from './TestPanel';

/** Ficha de un agente: qué hace, con qué modelo, qué puede tocar y probarlo. */
export function AgentPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id;
  const agent = useAiAgent(id);
  const models = useAiModels();
  const catalog = useAgentCatalog();

  if (
    agent.isError ||
    models.isError ||
    catalog.isError ||
    models.data?.length === 0
  )
    return (
      <Panel>
        <EmptyState
          title={
            models.data?.length === 0
              ? 'Aún no hay modelos de IA'
              : 'No encontramos este agente'
          }
          action={
            <Button asChild variant="outline">
              <Link to="/agentes">Volver a agentes</Link>
            </Button>
          }
        />
      </Panel>
    );
  if (!models.data || !catalog.data || (!isNew && !agent.data))
    return <Skeleton className="h-[600px] w-full rounded-[18px]" />;

  const first = catalog.data.audiences[0];
  return (
    <Editor
      key={id ?? 'new'}
      agent={agent.data}
      models={models.data}
      catalog={catalog.data}
      initial={
        agent.data
          ? toSave(agent.data)
          : {
              code: '',
              name: '',
              description: null,
              instructions: '',
              modelId: (models.data.find((m) => m.enabled) ?? models.data[0])
                .id,
              reasoningEffort: 'low',
              maxOutputTokens: 1500,
              tools: [],
              skillIds: [],
              audience: first?.code ?? null,
              placements: first?.placements.slice(0, 1).map((p) => p.code),
              enabled: false,
            }
      }
    />
  );
}

function Editor({
  agent,
  initial,
  models,
  catalog,
}: {
  agent?: AiAgent;
  initial: SaveAgent;
  models: AiModel[];
  catalog: Catalog;
}) {
  const navigate = useNavigate();
  const [form, setForm] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const save = useSaveAiAgent((a) => {
    const next = toSave(a);
    setForm(next);
    setSaved(next);
    if (!agent) navigate(`/agentes/${a.id}`, { replace: true });
  });
  const toggle = useToggleAgent();
  const skills = useAiSkills().data ?? [];
  const set = (patch: Partial<SaveAgent>) => setForm({ ...form, ...patch });
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  const audience = catalog.audiences.find((a) => a.code === form.audience);
  const model = models.find((m) => m.id === form.modelId);
  const on = saved.enabled && !!agent;
  const placements = form.placements ?? [];
  const missing =
    form.name.trim().length < 2
      ? 'Ponle un nombre.'
      : !form.instructions.trim()
        ? 'Escribe sus instrucciones.'
        : null;

  function submit(enabled: boolean) {
    const name = form.name.trim();
    save.mutate({
      id: agent?.id,
      body: {
        ...form,
        name,
        description: form.description?.trim() || null,
        code: form.code || codeFrom(name),
        enabled,
      },
    });
  }

  /** Al cambiar quién lo usa se quita lo que esa persona no puede ver. */
  function changeAudience(code: string) {
    const next = catalog.audiences.find((a) => a.code === code);
    const allowed = new Set(
      catalog.connectors.flatMap((c) =>
        c.actions.filter((a) => accessOf(a, code)?.allowed).map((a) => a.code),
      ),
    );
    set({
      audience: code,
      placements: next?.placements.slice(0, 1).map((p) => p.code) ?? [],
      tools: form.tools.filter((t) => allowed.has(t)),
    });
  }

  function changeModel(id: string) {
    const next = models.find((m) => m.id === id);
    set({
      modelId: id,
      reasoningEffort:
        !next || next.efforts.includes(form.reasoningEffort)
          ? form.reasoningEffort
          : (next.efforts[0] ?? 'low'),
    });
  }

  return (
    <>
      <PageTitle
        title={agent ? saved.name : 'Nuevo agente'}
        crumbs={[
          { label: 'Agentes', to: '/agentes' },
          { label: agent ? saved.name : 'Nuevo agente' },
        ]}
        subtitle={
          on
            ? 'Activo. Lo que guardes se nota en la app en el momento.'
            : 'Apagado. Pruébalo aquí y actívalo cuando te convenza.'
        }
        actions={
          <>
            {on && (
              <Button
                variant="outline"
                className="h-11 rounded-[10px]"
                disabled={toggle.isPending || save.isPending}
                onClick={() =>
                  toggle.mutate(
                    { id: agent.id, name: saved.name, enabled: false },
                    {
                      onSuccess: () => {
                        setSaved({ ...saved, enabled: false });
                        setForm({ ...form, enabled: false });
                      },
                    },
                  )
                }
              >
                Apagar
              </Button>
            )}
            <Button
              variant={on ? 'default' : 'outline'}
              className="h-11 rounded-[10px]"
              disabled={!!missing || save.isPending || (!!agent && !dirty)}
              onClick={() => submit(on)}
            >
              Guardar
            </Button>
            {!on && (
              <Button
                className="h-11 rounded-[10px]"
                disabled={!!missing || save.isPending}
                onClick={() => submit(true)}
              >
                {dirty ? 'Guardar y activar' : 'Activar'}
              </Button>
            )}
            {(missing || (agent && dirty)) && (
              <span
                role="status"
                className="text-muted-foreground w-full text-sm sm:text-right"
              >
                {missing ?? 'Hay cambios sin guardar.'}
              </span>
            )}
          </>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.75fr)_minmax(340px,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="De qué se encarga">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre">
                <Input
                  className={fieldClass}
                  value={form.name}
                  maxLength={120}
                  onChange={(e) => set({ name: e.target.value })}
                />
              </Field>
              <Field label="Quién lo usa">
                <select
                  className={selectClass}
                  value={form.audience ?? ''}
                  onChange={(e) => changeAudience(e.target.value)}
                >
                  {!audience && <option value="">Sin asignar</option>}
                  {catalog.audiences.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field
              label="Para qué sirve"
              hint="Una frase. La ve quien lo usa al abrirlo."
            >
              <Input
                className={fieldClass}
                value={form.description ?? ''}
                maxLength={500}
                onChange={(e) => set({ description: e.target.value })}
              />
            </Field>
            <Field label="Instrucciones">
              <Textarea
                rows={7}
                className="bg-card rounded-[10px] px-3.5 text-base leading-normal md:text-[15px]"
                value={form.instructions}
                maxLength={30000}
                onChange={(e) => set({ instructions: e.target.value })}
              />
            </Field>
            {audience && (
              <fieldset>
                <legend className="mb-1 text-sm font-semibold">
                  Dónde aparece
                </legend>
                <div className="flex flex-wrap gap-x-6">
                  {audience.placements.map((p) => (
                    <Check
                      key={p.code}
                      checked={placements.includes(p.code)}
                      onChange={(v) =>
                        set({ placements: flip(placements, p.code, v) })
                      }
                    >
                      {p.label}
                    </Check>
                  ))}
                </div>
                {!placements.length && (
                  <p className="text-warning text-sm font-semibold">
                    Sin marcar ninguno, nadie lo encontrará en la app.
                  </p>
                )}
              </fieldset>
            )}
          </Panel>

          <Panel title="Modelo y esfuerzo">
            <Field label="Modelo" hint={model && modelNote(model, models)}>
              <select
                className={cn(selectClass, 'sm:max-w-sm')}
                value={form.modelId}
                onChange={(e) => changeModel(e.target.value)}
              >
                {models
                  .filter((m) => m.enabled || m.id === form.modelId)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
              </select>
            </Field>
            <div className="flex flex-col gap-1.5 text-sm font-semibold">
              <span id="esfuerzo">Esfuerzo</span>
              <div
                role="group"
                aria-labelledby="esfuerzo"
                className="bg-secondary flex flex-wrap gap-1 self-start rounded-xl p-1"
              >
                {(model?.efforts ?? []).map((e) => (
                  <button
                    key={e}
                    type="button"
                    aria-pressed={form.reasoningEffort === e}
                    onClick={() => set({ reasoningEffort: e })}
                    className={cn(
                      'min-h-11 rounded-[9px] px-3.5 text-sm',
                      form.reasoningEffort === e
                        ? 'bg-card font-bold shadow-[0_1px_2px_rgba(31,27,26,.08)]'
                        : 'text-body font-medium',
                    )}
                  >
                    {EFFORT_LABELS[e] ?? e}
                  </button>
                ))}
              </div>
              <span className="text-muted-foreground text-[13px] font-normal">
                {EFFORT_NOTE[form.reasoningEffort]}
              </span>
            </div>
          </Panel>

          <Panel>
            <Head
              title="Skills"
              text="Lo que sabe hacer. Una misma skill sirve para varios agentes."
            />
            <div className="grid gap-x-6 sm:grid-cols-2">
              {skills.map((s) => (
                <SkillRow
                  key={s.id}
                  skill={s}
                  checked={form.skillIds.includes(s.id)}
                  onChange={(v) =>
                    set({ skillIds: flip(form.skillIds, s.id, v) })
                  }
                />
              ))}
            </div>
            <SkillDialog
              onCreated={(s) =>
                setForm((f) => ({ ...f, skillIds: [...f.skillIds, s.id] }))
              }
              trigger={
                <Button variant="outline" className="h-11 self-start">
                  <Plus /> Nueva skill
                </Button>
              }
            />
          </Panel>

          <Panel>
            <Head
              title="Conectores"
              text="Lo que puede consultar y hacer en la app. Antes de cambiar algo siempre pide confirmación."
            />
            {form.audience ? (
              catalog.connectors.map((c) => (
                <ConnectorBox
                  key={c.code}
                  connector={c}
                  audience={form.audience!}
                  tools={form.tools}
                  onChange={(code, v) =>
                    set({ tools: flip(form.tools, code, v) })
                  }
                />
              ))
            ) : (
              <p className="text-muted-foreground text-sm">
                Elige antes quién lo usa.
              </p>
            )}
            <Link
              to="/agentes/conectores"
              className="text-primary self-start text-sm font-bold hover:underline"
            >
              Ver todos los conectores
            </Link>
          </Panel>
        </div>
        <TestPanel
          key={form.audience ?? ''}
          agentId={agent?.id ?? null}
          form={form}
          catalog={catalog}
          blocked={missing}
        />
      </div>
    </>
  );
}

const accessOf = (a: Connector['actions'][number], audience: string) =>
  a.access.find((x) => x.audience === audience);

const flip = (list: string[], v: string, on: boolean) =>
  on ? [...new Set([...list, v])] : list.filter((x) => x !== v);

function Head({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h2 className="text-lg font-extrabold tracking-[-0.02em]">{title}</h2>
      <p className="text-muted-foreground mt-1 text-sm">{text}</p>
    </div>
  );
}

function Check({
  checked,
  disabled,
  onChange,
  children,
  className,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label
      className={cn(
        'flex min-w-0 items-start gap-2.5 py-2.5 text-[15px]',
        disabled ? 'text-muted-foreground' : 'cursor-pointer',
        className,
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-primary mt-px size-5 flex-none"
      />
      {children}
    </label>
  );
}

function SkillRow({
  skill,
  checked,
  onChange,
}: {
  skill: AiSkill;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-1">
      <Check checked={checked} onChange={onChange}>
        <span className="min-w-0">
          <span className="block font-bold">
            {skill.name}
            {!skill.enabled && (
              <span className="text-muted-foreground font-normal">
                {' '}
                (apagada)
              </span>
            )}
          </span>
          {skill.description && (
            <span className="text-muted-foreground block text-sm">
              {skill.description}
            </span>
          )}
        </span>
      </Check>
      <SkillDialog
        skill={skill}
        trigger={
          <button
            type="button"
            aria-label={`Editar la skill ${skill.name}`}
            className="text-muted-foreground hover:text-foreground flex size-11 flex-none items-center justify-center"
          >
            <Pencil size={15} />
          </button>
        }
      />
    </div>
  );
}

function ConnectorBox({
  connector,
  audience,
  tools,
  onChange,
}: {
  connector: Connector;
  audience: string;
  tools: string[];
  onChange: (code: string, on: boolean) => void;
}) {
  const actions = connector.actions.map((a) => ({
    ...a,
    mine: accessOf(a, audience),
  }));
  const locked = actions.every((a) => !a.mine?.allowed)
    ? (actions.find((a) => a.mine?.reason)?.mine?.reason ?? 'No disponible')
    : null;
  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="bg-background flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3">
        <h3 className="text-[15.5px] font-extrabold">{connector.label}</h3>
        {locked && (
          <span className="text-warning text-sm font-semibold">{locked}</span>
        )}
      </div>
      {actions.map((a) => {
        const off = !a.mine?.allowed;
        return (
          <div
            key={a.code}
            className="flex flex-wrap items-center justify-between gap-x-3 border-t px-4 py-0.5"
          >
            <Check
              checked={!off && tools.includes(a.code)}
              disabled={off}
              onChange={(v) => onChange(a.code, v)}
              className="flex-1 basis-56"
            >
              {a.label}
            </Check>
            <span
              className={cn(
                'pb-2.5 pl-8 text-[13.5px] font-bold sm:pb-0 sm:pl-0',
                off
                  ? 'text-muted-foreground'
                  : a.mine?.confirms
                    ? 'text-primary'
                    : 'text-success',
              )}
            >
              {off
                ? locked
                  ? 'No disponible'
                  : (a.mine?.reason ?? 'No disponible')
                : a.mine?.confirms
                  ? `Confirma ${a.mine.confirms}`
                  : 'Solo consulta'}
            </span>
          </div>
        );
      })}
    </div>
  );
}
