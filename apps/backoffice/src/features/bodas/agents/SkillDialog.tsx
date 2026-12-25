import { useState, type ReactNode } from 'react';
import { CreateDialog } from '@/components/dialogs/CreateDialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useSaveAiSkill, type AiSkill } from '@/features/ai/hooks';
import { fieldClass } from '../components/kit';
import { Field } from '../pages/NewWeddingPage';
import { codeFrom } from './api';

/** Crear o cambiar una skill: lo que se le explica a los agentes que la tengan. */
export function SkillDialog({
  skill,
  trigger,
  onCreated,
}: {
  skill?: AiSkill;
  trigger: ReactNode;
  onCreated?: (s: AiSkill) => void;
}) {
  const [open, setOpen] = useState(false);
  const initial = {
    name: skill?.name ?? '',
    description: skill?.description ?? '',
    instructions: skill?.instructions ?? '',
  };
  const [form, setForm] = useState(initial);
  const save = useSaveAiSkill();
  const ready = form.name.trim().length > 1 && !!form.instructions.trim();
  return (
    <CreateDialog
      trigger={trigger}
      title={skill ? `Editar «${skill.name}»` : 'Nueva skill'}
      description={
        skill
          ? 'El cambio vale para todos los agentes que la tienen.'
          : 'Explica cómo hacer una cosa. Podrás dársela a varios agentes.'
      }
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) setForm(initial);
      }}
      isPending={save.isPending || !ready}
      submitLabel="Guardar"
      onSubmit={() =>
        save.mutate(
          {
            id: skill?.id,
            body: {
              code: skill?.code ?? codeFrom(form.name.trim()),
              name: form.name.trim(),
              description: form.description.trim() || null,
              instructions: form.instructions,
              enabled: skill?.enabled ?? true,
            },
          },
          {
            onSuccess: (s) => {
              setOpen(false);
              if (!skill && s) onCreated?.(s);
            },
          },
        )
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Nombre">
          <Input
            className={fieldClass}
            value={form.name}
            maxLength={120}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </Field>
        <Field label="En una frase">
          <Input
            className={fieldClass}
            value={form.description}
            maxLength={500}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </Field>
        <Field label="Qué tiene que hacer">
          <Textarea
            rows={8}
            className="bg-card text-[15px]"
            value={form.instructions}
            maxLength={20000}
            onChange={(e) => setForm({ ...form, instructions: e.target.value })}
          />
        </Field>
      </div>
    </CreateDialog>
  );
}
