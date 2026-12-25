import { ArrowUp, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Input } from '@/components/ui/input';
import type { SaveAgent } from '@/features/ai/hooks';
import { getApiErrorMessage } from '@/lib/api-error';
import { useWeddings } from '../api';
import { RichText } from '../assistant/RichText';
import { selectClass } from '../catering/dialogs';
import { fieldClass, Panel } from '../components/kit';
import { formatDay } from '../format';
import { useTestAgent, type Catalog, type TestResult } from './api';

/** Una pregunta típica por cada cosa que puede hacer, para probar sin escribir. */
const QUESTIONS: Record<string, string | Record<string, string>> = {
  precios_buscar: '¿Cuánto cuestan las flores?',
  agenda_proponer_cita: {
    COUPLE: 'Queremos hacer la prueba de menú',
    PUBLIC: 'Queremos ir a ver una finca',
    CATERER: '¿Qué huecos tenemos para una prueba de menú?',
    VENUE: '¿Qué huecos tenemos para enseñar la finca?',
  },
  precios_pedir_presupuesto: 'Quiero pedir otro presupuesto de música',
  cocina_bodas: '¿Cuántas alergias hay en las próximas bodas?',
  fincas_buscar: 'Somos 120. ¿Qué fincas tenéis?',
  interesados_proponer_contacto: '¿Podéis llamarnos y nos lo contáis?',
  bodas_resumen: '¿Qué queda pendiente para la próxima boda?',
  bodas_mensajes: 'Resúmeme los mensajes sin leer',
  bodas_proponer_recordatorio: 'Recuérdame el lunes llamar a la floristería',
  instagram_pasar_a_persona: '¿Me hacéis precio para 40 bodas al año?',
  instagram_no_contestar: '¡Qué bonito todo! 😍',
};

const NEEDS_WEDDING = new Set(['COUPLE', 'VENUE', 'CATERER']);
const AS: Record<string, string> = {
  COUPLE: 'Escribe como si fueras la pareja',
  VENUE: 'Escribe como si fueras la finca',
  CATERER: 'Escribe como si fueras el catering',
  PUBLIC: 'Escribe como alguien que llega a la web',
  INSTAGRAM: 'Escribe como alguien de Instagram',
};

interface Turn {
  question: string;
  result?: TestResult;
  error?: string;
}

/** Hablar con el agente tal como está en pantalla. No deja rastro. */
export function TestPanel({
  agentId,
  form,
  catalog,
  blocked,
}: {
  agentId: string | null;
  form: SaveAgent;
  catalog: Catalog;
  blocked: string | null;
}) {
  const audience = form.audience ?? '';
  const needs = NEEDS_WEDDING.has(audience);
  const weddings = useWeddings(
    { page: 1, limit: 50, from: new Date().toISOString().slice(0, 10) },
    needs,
  );
  const options = weddings.data?.data ?? [];
  const [chosen, setChosen] = useState<string | null>(null);
  const sample =
    options.find((w) => w.id === chosen) ??
    options.find((w) => w.venue) ??
    options[0] ??
    null;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const test = useTestAgent();
  const labels = new Map(
    catalog.connectors.flatMap((c) => c.actions.map((a) => [a.code, c.label])),
  );
  const questions = Object.entries(QUESTIONS)
    .filter(([tool]) => form.tools.includes(tool))
    .map(([, q]) => (typeof q === 'string' ? q : q[audience]))
    .filter(Boolean)
    .slice(0, 3);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || test.isPending || blocked) return;
    const before = turns;
    setText('');
    setTurns([...before, { question: q }]);
    const finish = (t: Omit<Turn, 'question'>) =>
      setTurns([...before, { question: q, ...t }]);
    try {
      finish({
        result: await test.mutateAsync({
          agent: {
            ...form,
            code: form.code || 'prueba',
            description: form.description || null,
          },
          agentId,
          sampleId: needs ? (sample?.id ?? null) : null,
          history: before
            .filter((t) => t.result)
            .slice(-10)
            .flatMap((t) => [
              { role: 'USER' as const, content: t.question },
              {
                role: 'ASSISTANT' as const,
                content: t.result!.reply.slice(0, 8000),
              },
            ]),
          message: q,
        }),
      });
    } catch (e) {
      const msg = getApiErrorMessage(e, '');
      finish({
        error:
          !msg || msg === 'AI_PROVIDER_ERROR'
            ? 'El modelo no ha contestado. Comprueba que la clave de OpenAI está puesta y funciona.'
            : msg,
      });
    }
  }

  return (
    <aside aria-label="Probar el agente" className="lg:sticky lg:top-[132px]">
      <Panel className="p-5">
        <div>
          <h2 className="text-lg font-extrabold tracking-[-0.02em]">Probar</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            {needs
              ? sample
                ? `Con la boda de ${sample.title}. `
                : 'Hace falta una boda con fecha para probarlo. '
              : ''}
            Nada de lo que hagas aquí se guarda ni se envía.
          </p>
        </div>
        {needs && options.length > 1 && (
          <select
            aria-label="Boda de ejemplo"
            className={selectClass}
            value={sample?.id ?? ''}
            onChange={(e) => {
              setChosen(e.target.value);
              setTurns([]);
            }}
          >
            {options.map((w) => (
              <option key={w.id} value={w.id}>
                {w.title} · {formatDay(w.date)}
              </option>
            ))}
          </select>
        )}
        {questions.length > 0 && (
          <div className="flex flex-col gap-2">
            {questions.map((q) => (
              <button
                key={q}
                type="button"
                disabled={test.isPending || !!blocked}
                onClick={() => void ask(q)}
                className="bg-card hover:border-primary min-h-11 rounded-[10px] border px-3.5 py-2 text-left text-[15px] font-medium disabled:opacity-60"
              >
                {q}
              </button>
            ))}
          </div>
        )}
        <div
          aria-live="polite"
          className="bg-background flex max-h-[520px] min-h-[200px] flex-col gap-3 overflow-y-auto rounded-xl p-4 text-[15px] leading-normal"
        >
          {!turns.length && (
            <p className="text-muted-foreground m-auto max-w-60 text-center text-sm">
              {blocked ??
                'Pregúntale algo y verás qué contesta, sin tener que guardar.'}
            </p>
          )}
          {turns.map((t, i) => (
            <div key={i} className="flex flex-col gap-3">
              <div className="bg-primary max-w-[85%] self-end rounded-[14px] rounded-br-[4px] px-3.5 py-2.5 whitespace-pre-wrap text-white">
                {t.question}
              </div>
              {t.result ? (
                <Answer
                  result={t.result}
                  labels={labels}
                  confirms={audience !== 'INSTAGRAM'}
                />
              ) : t.error ? (
                <p className="text-destructive text-sm font-semibold">
                  {t.error}
                </p>
              ) : (
                <p className="text-muted-foreground flex items-center gap-2 text-sm">
                  <Loader2 size={15} className="animate-spin" /> Pensando…
                </p>
              )}
            </div>
          ))}
        </div>
        {turns.length > 0 && !test.isPending && (
          <button
            type="button"
            onClick={() => setTurns([])}
            className="text-primary self-start text-sm font-bold"
          >
            Empezar de nuevo
          </button>
        )}
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void ask(text);
          }}
          className="flex flex-col gap-1.5 text-sm font-semibold"
        >
          <label htmlFor="otra-pregunta">Otra pregunta</label>
          <span className="flex gap-2">
            <Input
              id="otra-pregunta"
              className={fieldClass}
              value={text}
              maxLength={4000}
              placeholder={AS[audience] ?? 'Escribe una pregunta'}
              onChange={(e) => setText(e.target.value)}
            />
            <button
              type="submit"
              aria-label="Preguntar"
              disabled={!text.trim() || test.isPending || !!blocked}
              className="bg-primary flex size-11 flex-none items-center justify-center rounded-[10px] text-white disabled:opacity-40"
            >
              <ArrowUp size={18} />
            </button>
          </span>
        </form>
      </Panel>
    </aside>
  );
}

function Answer({
  result,
  labels,
  confirms,
}: {
  result: TestResult;
  labels: Map<string, string>;
  /** Lo que propone lo confirma quien habla con él. */
  confirms: boolean;
}) {
  const used = [
    ...new Set(result.toolsUsed.map((t) => labels.get(t)).filter(Boolean)),
  ].join(', ');
  return (
    <>
      {(confirms || !result.previews.length) && (
        <RichText text={result.reply} />
      )}
      {result.previews.map((p, i) => (
        <div
          key={i}
          className="bg-card flex flex-col gap-1 rounded-xl border px-3.5 py-3 text-sm"
        >
          <strong>{p.title}</strong>
          {p.lines.map((l) => (
            <span key={l} className="whitespace-pre-wrap">
              {l}
            </span>
          ))}
          {confirms && (
            <span className="text-muted-foreground mt-1">
              Aquí le saldría el botón para confirmarlo.
            </span>
          )}
        </div>
      ))}
      <p className="text-muted-foreground text-[13px]">
        {used ? `Ha usado: ${used}` : 'No ha consultado datos'}
      </p>
    </>
  );
}
