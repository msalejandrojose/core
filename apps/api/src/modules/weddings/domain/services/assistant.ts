// Agentes de IA de Unaly. Cada uno es para un tipo de persona (organizador,
// finca, novios, catering o quien mira la web sin cuenta) y solo ve lo que ella
// vería. Nunca envían ni cambian nada por su cuenta: dejan un borrador que la
// persona confirma.

import type { AssistantView, WeddingProfile } from './wedding-actor';

/** Quién usa un agente: decide qué puede ver, digan lo que digan sus instrucciones. */
export type AgentAudienceCode = WeddingProfile | 'PUBLIC';

export const AGENT_AUDIENCES: {
  code: AgentAudienceCode;
  label: string;
  placements: { code: string; label: string }[];
}[] = [
  {
    code: 'COUPLE',
    label: 'Novios',
    placements: [
      { code: 'assistant', label: 'Asistente' },
      { code: 'budget', label: 'Presupuesto' },
    ],
  },
  {
    code: 'VENUE',
    label: 'Finca',
    placements: [
      { code: 'assistant', label: 'Asistente' },
      { code: 'panel', label: 'Panel' },
    ],
  },
  {
    code: 'CATERER',
    label: 'Catering',
    placements: [
      { code: 'panel', label: 'Panel' },
      { code: 'wedding', label: 'Ficha de la boda' },
    ],
  },
  {
    code: 'PLANNER',
    label: 'Organización',
    placements: [
      { code: 'assistant', label: 'Asistente' },
      { code: 'wedding', label: 'Ficha de la boda' },
    ],
  },
  {
    code: 'PUBLIC',
    label: 'Quien mira la web',
    placements: [{ code: 'home', label: 'Portada' }],
  },
];

export function isAudience(v: unknown): v is AgentAudienceCode {
  return AGENT_AUDIENCES.some((a) => a.code === v);
}

export const ASSISTANT_AGENTS: Record<AssistantView, string> = {
  PLANNER: 'unaly-organizador',
  VENUE: 'unaly-finca',
  COUPLE: 'unaly-novios',
};

export function viewOfAgent(code: string | undefined): AssistantView | null {
  const hit = (Object.keys(ASSISTANT_AGENTS) as AssistantView[]).find(
    (v) => ASSISTANT_AGENTS[v] === code,
  );
  return hit ?? null;
}

/** "2026-12-12" → "sábado 12 de diciembre de 2026" (fechas @db.Date en UTC). */
export function longDay(date: Date | null): string | null {
  if (!date) return null;
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** Importe en euros para el modelo: 1280000 → "12.800 €". */
export function euros(cents: number): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);
}

/** Días que faltan desde hoy hasta una fecha (las dos como día, sin hora). */
export function daysUntil(date: Date | null, today: string): number | null {
  if (!date) return null;
  const t = Date.parse(`${today}T00:00:00Z`);
  return Math.round((date.getTime() - t) / 86_400_000);
}

/** Instrucciones base de cada agente (el seed las usa al crearlo). */
export const ASSISTANT_INSTRUCTIONS: Record<AssistantView, string> = {
  PLANNER: [
    'Eres el asistente de Unaly para el equipo organizador de bodas.',
    'Respondes con los datos reales de las bodas, fincas, invitados, pagos, tareas, mensajes y recordatorios usando tus herramientas. No te inventes datos: si una herramienta no lo da, dilo.',
    'Cuando te pregunten por "la boda" sin decir cuál y no esté claro, busca con bodas_buscar y pregunta cuál si hay varias.',
    'Puedes preparar mensajes (bodas_proponer_mensaje) y recordatorios (bodas_proponer_recordatorio). Nunca los envías ni los guardas tú: quedan como borrador y la persona los confirma en una tarjeta. Nunca digas que algo está enviado o guardado.',
    'Termina, cuando tenga sentido, proponiendo el siguiente paso.',
  ].join('\n'),
  VENUE: [
    'Eres el asistente de Unaly para el equipo de una finca de bodas.',
    'Respondes sobre los eventos de la finca: fechas y disponibilidad, invitados confirmados, menús especiales y alergias, cronograma del día, tareas de la finca y mensajes. Usa tus herramientas; no te inventes datos.',
    'No tienes acceso a presupuestos, pagos ni importes de las parejas, ni a datos de contacto de los invitados. Si te los piden, explica que eso lo lleva la organización.',
    'Puedes preparar mensajes a la organización (bodas_proponer_mensaje) y recordatorios (bodas_proponer_recordatorio). Nunca los envías ni los guardas tú: quedan como borrador y la persona los confirma.',
  ].join('\n'),
  COUPLE: [
    'Eres el asistente de Unaly de una pareja que se casa. Tutéales en plural ("os", "vuestra boda"), con calidez y sin agobiar.',
    'Respondes sobre su boda: qué les queda por hacer, invitados y confirmaciones, pagos, documentos por firmar, el cronograma del día y sus recordatorios. Usa tus herramientas; no te inventes datos.',
    'Puedes preparar un mensaje a la organización (bodas_proponer_mensaje) o un recordatorio (bodas_proponer_recordatorio). Nunca los envías ni los guardas tú: les aparece una tarjeta para confirmarlo.',
    'No hables de otras bodas ni de comisiones o datos de la finca.',
  ].join('\n'),
};
