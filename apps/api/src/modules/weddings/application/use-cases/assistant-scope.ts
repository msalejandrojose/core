import type { ActionPreview } from '../../../agents/application/tool-registry';
import { WeddingInvalidError } from '../../domain/errors/wedding.errors';
import { slotText } from '../../domain/services/appointments';
import {
  isAudience,
  viewOfAgent,
  type AgentAudienceCode,
} from '../../domain/services/assistant';
import {
  actorForView,
  DEFAULT_TIME_ZONE,
  localDate,
} from '../../domain/services/reminders';
import {
  plannerCan,
  plannerSeesAll,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import type {
  DraftKind,
  DraftPayloads,
  WeddingAssistantRepositoryPort,
} from '../ports/wedding-assistant-repository.port';
import type { WeddingRepositoryPort } from '../ports/wedding-repository.port';
import type { WeddingActorResolver } from './wedding-actor.resolver';

/** Lo que llega de la herramienta del agente. */
export interface ToolCall {
  /** `null` si pregunta alguien sin cuenta. */
  userId: string | null;
  agentCode?: string;
  audience?: string | null;
  conversationId?: string;
  timeZone?: string;
  /** Prueba desde el panel, con una boda de ejemplo: nada se guarda. */
  test?: { sampleId: string | null; previews: ActionPreview[] };
  args: Record<string, unknown>;
}

export interface Scoped {
  /** Con los permisos de quien usa el agente, y ninguno más. */
  actor: WeddingActor;
  audience: AgentAudienceCode;
  tz: string;
  today: string;
}

/** Quién usa el agente: lo que tiene puesto o, en los de siempre, su código. */
export function audienceOf(from: {
  audience?: string | null;
  agentCode?: string;
}): AgentAudienceCode | null {
  return isAudience(from.audience)
    ? from.audience
    : viewOfAgent(from.agentCode);
}

const NOBODY: WeddingActor = {
  userId: '',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: [],
  catererIds: [],
};

export async function scopeOf(
  call: ToolCall,
  actors: Pick<WeddingActorResolver, 'resolve'>,
  weddings: Pick<WeddingRepositoryPort, 'findById'>,
): Promise<Scoped> {
  const audience = audienceOf(call);
  if (!audience) throw new Error('Este agente no es un asistente de bodas.');
  const tz = call.timeZone || DEFAULT_TIME_ZONE;
  const base = { audience, tz, today: localDate(new Date(), tz) };
  if (audience === 'PUBLIC') return { ...base, actor: NOBODY };
  if (!call.userId)
    throw new Error('Hace falta una cuenta para consultar esto.');
  const full = await actors.resolve(call.userId);
  const actor =
    call.test && audience !== 'PLANNER'
      ? await sampleActor(full, audience, call.test.sampleId, weddings)
      : actorForView(full, audience);
  if (!actor)
    throw new Error(
      'Tu cuenta no tiene acceso a esta vista de Unaly. No puedes consultar sus datos.',
    );
  return { ...base, actor };
}

/**
 * Quien prueba un agente ve la boda de ejemplo como la vería su público. Solo
 * vale para quien ya ve todo lo de todas las bodas.
 */
async function sampleActor(
  full: WeddingActor,
  audience: Exclude<AgentAudienceCode, 'PUBLIC' | 'PLANNER'>,
  sampleId: string | null,
  weddings: Pick<WeddingRepositoryPort, 'findById'>,
): Promise<WeddingActor> {
  const all = (['weddings', 'guests', 'finance', 'messages'] as const).every(
    (area) => plannerCan(full, area, 'READ'),
  );
  if (!plannerSeesAll(full) || !all)
    throw new Error('Tu cuenta no puede probar con datos de una boda.');
  const w = sampleId ? await weddings.findById(sampleId) : null;
  if (!w) throw new Error('Elige una boda de ejemplo para probar esto.');
  const as = { ...NOBODY, userId: full.userId };
  if (audience === 'COUPLE') return { ...as, coupleWeddingIds: [w.id] };
  if (audience === 'VENUE') {
    if (!w.venue) throw new Error('La boda de ejemplo no tiene finca.');
    return { ...as, venues: [{ venueId: w.venue.id, role: 'MANAGER' }] };
  }
  if (!w.caterer) throw new Error('La boda de ejemplo no tiene catering.');
  return { ...as, catererIds: [w.caterer.id] };
}

/** Deja el borrador para que la persona lo confirme; en una prueba, lo enseña. */
export async function propose<K extends DraftKind>(
  repo: Pick<WeddingAssistantRepositoryPort, 'createDraft'>,
  call: ToolCall,
  s: Scoped,
  kind: K,
  payload: DraftPayloads[K],
): Promise<{ borradorId: string; estado: 'PENDIENTE_DE_CONFIRMAR' }> {
  const estado = 'PENDIENTE_DE_CONFIRMAR' as const;
  if (call.test) {
    call.test.previews.push(PREVIEW[kind](payload));
    return { borradorId: 'prueba', estado };
  }
  const draft = await repo.createDraft({
    userId: s.audience === 'PUBLIC' ? null : s.actor.userId,
    conversationId: call.conversationId ?? null,
    agentCode: call.agentCode!,
    audience: s.audience,
    kind,
    payload,
  });
  return { borradorId: draft.id, estado };
}

const PREVIEW: {
  [K in DraftKind]: (p: DraftPayloads[K]) => ActionPreview;
} = {
  MESSAGE: (p) => ({ title: `Mensaje para ${p.toLabel}`, lines: [p.body] }),
  REMINDER: (p) => ({
    title: 'Recordatorio',
    lines: [p.title, slotText(new Date(p.dueAt))],
  }),
  APPOINTMENT: (p) => ({
    title: `${p.kind === 'TASTING' ? 'Prueba de menú' : 'Visita'} en ${p.placeName}`,
    lines: p.options.map((o) => slotText(new Date(o))),
  }),
  QUOTE: (p) => ({
    title: `Petición de presupuesto a ${p.supplierName}`,
    lines: [p.body],
  }),
  CONTACT: (p) => ({
    title: 'Datos de una pareja interesada',
    lines: contactLines(p),
  }),
};

export function contactLines(p: DraftPayloads['CONTACT']): string[] {
  return [
    p.name && `Nombre: ${p.name}`,
    p.date && `Fecha: ${p.date}`,
    p.guests && `Invitados: ${p.guests}`,
    p.area && `Zona: ${p.area}`,
    p.notes,
  ].filter((l): l is string => !!l);
}

// ── Argumentos que manda el modelo ───────────────────────────────────────

export function str(v: unknown, field: string): string {
  if (typeof v !== 'string' || !v.trim())
    throw new WeddingInvalidError(`Falta ${field}.`);
  return v;
}

export function optStr(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

/** Entero positivo, o `null` si no viene o no vale. */
export function optCount(v: unknown): number | null {
  const n = Math.round(Number(v));
  return n > 0 && n <= 5000 ? n : null;
}

export function optDate(v: unknown): Date | undefined {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(v)) return undefined;
  const d = new Date(`${v.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/** "AAAA-MM-DDTHH:mm" en trozos, o `null`. */
export function localTime(
  v: unknown,
): { date: string; hour: number | null; minute: number } | null {
  const m = String(v).match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  return {
    date: m[1],
    hour: m[2] ? Number(m[2]) : null,
    minute: m[3] ? Number(m[3]) : 0,
  };
}
