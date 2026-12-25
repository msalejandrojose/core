import { Inject, Injectable } from '@nestjs/common';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  daysUntil,
  euros,
  longDay,
  viewOfAgent,
} from '../../domain/services/assistant';
import {
  canSeeThread,
  normalizeNewThread,
} from '../../domain/services/operations';
import {
  actorForView,
  canCreateReminder,
  DEFAULT_TIME_ZONE,
  localDate,
  zonedToUtc,
  type ReminderAudience,
} from '../../domain/services/reminders';
import {
  canSeeWedding,
  plannerCan,
  weddingScopeOf,
  type WeddingActor,
  type AssistantView,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_ASSISTANT_REPOSITORY,
  type DraftRow,
  type MessageDraftPayload,
  type ReminderDraftPayload,
  type WeddingAssistantRepositoryPort,
} from '../ports/wedding-assistant-repository.port';
import {
  WEDDING_OPS_REPOSITORY,
  type Person,
  type WeddingOpsRepositoryPort,
} from '../ports/wedding-ops-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import { MessagesUseCases } from './messages.use-cases';
import { RemindersUseCases } from './reminders.use-cases';
import { WeddingActorResolver } from './wedding-actor.resolver';

/** Lo que llega de la herramienta del agente. */
export interface ToolCall {
  userId: string;
  agentCode?: string;
  conversationId?: string;
  timeZone?: string;
  args: Record<string, unknown>;
}

interface Scoped {
  actor: WeddingActor;
  full: WeddingActor;
  view: AssistantView;
  tz: string;
  today: string;
}

export interface DraftEdits {
  body?: string;
  title?: string;
  dueAt?: Date;
}

const name = (p: Person | null) =>
  p ? [p.firstName, p.lastName].filter(Boolean).join(' ') || p.email : null;

/**
 * Lo que puede consultar y proponer el asistente de cada vista. Las
 * consultas filtran con el mismo actor que usaría esa pantalla (la finca no
 * ve importes, los novios solo su boda). Lo que cambia algo queda como
 * borrador hasta que la persona lo confirma.
 */
@Injectable()
export class AssistantUseCases {
  constructor(
    @Inject(WEDDING_ASSISTANT_REPOSITORY)
    private readonly repo: WeddingAssistantRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_OPS_REPOSITORY)
    private readonly ops: WeddingOpsRepositoryPort,
    private readonly actors: WeddingActorResolver,
    private readonly messages: MessagesUseCases,
    private readonly reminders: RemindersUseCases,
  ) {}

  // ── Consultas ──────────────────────────────────────────────────────────

  async searchWeddings(call: ToolCall) {
    const s = await this.scope(call);
    const from = optDate(call.args.desde);
    const to = optDate(call.args.hasta);
    const rows = await this.repo.weddings(weddingScopeOf(s.actor), {
      q: optStr(call.args.texto),
      from: from ?? (to ? undefined : new Date(`${s.today}T00:00:00Z`)),
      to,
      limit: Math.min(Number(call.args.limite) || 20, 50),
    });
    return {
      hoy: s.today,
      bodas: rows.map((w) => ({
        bodaId: w.id,
        pareja: w.title,
        fecha: longDay(w.date),
        diasQueFaltan: daysUntil(w.date, s.today),
        estado: w.status,
        finca: w.venue?.name ?? null,
        invitadosPrevistos: w.estimatedGuests,
        invitados: w.guests,
      })),
    };
  }

  async weddingSummary(call: ToolCall) {
    const s = await this.scope(call);
    const id = str(call.args.bodaId, 'bodaId');
    const w = await this.repo.weddingDetail(id);
    if (!w || !canSeeWedding(s.actor, { id, venueId: w.venue?.id ?? null }))
      throw new WeddingNotFoundError(id);
    // En la vista de organizador, cada área según su rol.
    const amounts =
      s.view === 'COUPLE' ||
      (s.view === 'PLANNER' && plannerCan(s.actor, 'finance', 'READ', id));
    const guestDetail =
      s.view !== 'PLANNER' || plannerCan(s.actor, 'guests', 'READ', id);
    const tasks = w.tasks.filter((t) =>
      s.view === 'PLANNER'
        ? true
        : s.view === 'COUPLE'
          ? t.visibleToCouple
          : t.responsible === 'VENUE',
    );
    return {
      hoy: s.today,
      pareja: w.title,
      fecha: longDay(w.date),
      diasQueFaltan: daysUntil(w.date, s.today),
      estado: w.status,
      finca: w.venue?.name ?? null,
      coordinador: name(w.coordinator),
      fechaLimiteRsvp: longDay(w.rsvpDeadline),
      invitados: {
        ...w.guests,
        noVienen: w.guestsDeclined,
        ninosYBebes: w.children,
      },
      menus: w.menus,
      ...(guestDetail
        ? { alergias: w.allergens, invitadosConNotasDeDieta: w.dietaryNotes }
        : {}),
      tareasAbiertas: tasks.map((t) => ({
        tarea: t.title,
        responsable: t.responsible,
        estado: t.status,
        vence: longDay(t.dueDate),
      })),
      cronograma: w.timeline
        .filter((i) => s.view !== 'COUPLE' || i.visibleToCouple)
        .map((i) => ({
          momento: i.title,
          hora: new Intl.DateTimeFormat('es-ES', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: s.tz,
          }).format(i.startsAt),
        })),
      ...(amounts
        ? {
            pagosPendientes: w.payments.map((p) => ({
              concepto: p.concept,
              importe: euros(p.amountCents),
              vence: longDay(p.dueDate),
              estado: p.status,
              paga: p.payer,
            })),
          }
        : {}),
      ...(s.view !== 'VENUE'
        ? {
            firmasPendientes: w.pendingSignatures.map((f) => ({
              documento: f.document,
              falta: name(f.signer),
            })),
          }
        : {}),
    };
  }

  async pendingPayments(call: ToolCall) {
    const s = await this.scope(call);
    if (s.view === 'VENUE')
      return {
        error:
          'La finca no ve pagos ni importes de las parejas. Eso lo lleva la organización.',
      };
    const to =
      optDate(call.args.hasta) ?? new Date(endOfMonth(s.today) + 'T00:00:00Z');
    const rows = (
      await this.repo.payments(weddingScopeOf(s.actor), {
        from: optDate(call.args.desde),
        to,
        weddingId: optStr(call.args.bodaId),
      })
    ).filter(
      (p) =>
        s.view !== 'PLANNER' ||
        plannerCan(s.actor, 'finance', 'READ', p.wedding.id),
    );
    const total = rows.reduce((acc, p) => acc + p.amountCents, 0);
    return {
      hoy: s.today,
      hasta: to.toISOString().slice(0, 10),
      total: euros(total),
      pagos: rows.map((p) => ({
        pareja: p.wedding.title,
        bodaId: p.wedding.id,
        concepto: p.concept,
        importe: euros(p.amountCents),
        vence: longDay(p.dueDate),
        vencido:
          p.status === 'OVERDUE' ||
          (p.dueDate !== null &&
            p.dueDate.toISOString().slice(0, 10) < s.today),
        paga: p.payer,
      })),
    };
  }

  async availability(call: ToolCall) {
    const s = await this.scope(call);
    if (s.view === 'COUPLE')
      return { error: 'Los novios no consultan la disponibilidad de fincas.' };
    const date = optDate(call.args.fecha);
    if (!date) throw new WeddingInvalidError('Falta la fecha (AAAA-MM-DD).');
    const guests = Number(call.args.invitados) || null;
    const days = await this.repo.venueDays(
      s.view === 'PLANNER' ? null : s.actor.venues.map((v) => v.venueId),
      date,
    );
    return {
      fecha: longDay(date),
      fincas: days.map((d) => {
        const busy = d.wedding
          ? `Boda de ${d.wedding.title} (${d.wedding.status})`
          : d.manual?.status === 'BLOCKED'
            ? 'Bloqueada'
            : d.manual?.status === 'HOLD'
              ? 'Reserva provisional'
              : null;
        return {
          finca: d.venue.name,
          localidad: d.venue.city,
          aforoMaximo: d.venue.maxCapacity,
          libre: !busy,
          ocupacion: busy,
          caben:
            guests && d.venue.maxCapacity
              ? d.venue.maxCapacity >= guests
              : null,
        };
      }),
    };
  }

  async unreadMessages(call: ToolCall) {
    const s = await this.scope(call);
    const threads = await this.messages.list(s.actor, {
      weddingId: optStr(call.args.bodaId),
    });
    const onlyUnread = call.args.soloSinLeer !== false;
    return {
      conversaciones: threads
        .filter((t) => !onlyUnread || t.unread > 0)
        .slice(0, 20)
        .map((t) => ({
          hiloId: t.id,
          boda: t.wedding?.title ?? null,
          bodaId: t.wedding?.id ?? null,
          finca: t.venue?.name ?? null,
          asunto: t.subject,
          sinLeer: t.unread,
          conNovios: t.includesCouple,
          conFinca: t.includesVenue,
          ultimoMensaje: t.lastMessage
            ? {
                de:
                  name(t.lastMessage.author) ??
                  ROLE_LABEL[t.lastMessage.authorRole],
                papel: t.lastMessage.authorRole,
                texto: t.lastMessage.body.slice(0, 500),
              }
            : null,
        })),
    };
  }

  async myReminders(call: ToolCall) {
    const s = await this.scope(call);
    const list = await this.reminders.list(s.full, s.view, new Date(), s.tz);
    const fmt = new Intl.DateTimeFormat('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: s.tz,
    });
    return {
      recordatorios: list.reminders
        .filter((r) => !r.doneAt)
        .slice(0, 40)
        .map((r) => ({
          que: r.title,
          cuando: fmt.format(r.dueAt),
          grupo: r.group,
          boda: r.wedding?.title ?? null,
          para: r.audience,
        })),
      avisosAutomaticos: list.auto.slice(0, 30).map((a) => ({
        que: a.title,
        cuando: fmt.format(a.dueAt),
        boda: a.wedding.title,
      })),
    };
  }

  // ── Propuestas (borradores) ────────────────────────────────────────────

  async proposeMessage(call: ToolCall) {
    const s = await this.scope(call);
    const body = str(call.args.texto, 'texto').trim();
    if (body.length > 5000)
      throw new WeddingInvalidError('El mensaje es demasiado largo.');
    const threadId = optStr(call.args.hiloId);
    let payload: MessageDraftPayload;

    if (threadId) {
      const t = await this.ops.findThread(threadId, s.actor.userId);
      if (!t || !canSeeThread(s.actor, t))
        throw new WeddingInvalidError('No encuentro esa conversación.');
      payload = {
        threadId,
        weddingId: t.weddingId,
        subject: t.subject,
        includesCouple: t.includesCouple,
        includesVenue: t.includesVenue,
        toLabel: this.toLabel(
          s.view,
          t.wedding?.title ?? null,
          t.venue?.name ?? null,
          t.includesCouple,
          t.includesVenue,
        ),
        body,
      };
    } else {
      const weddingId = str(call.args.bodaId, 'bodaId o hiloId');
      const w = await this.weddings.findById(weddingId);
      const ref = w ? { id: w.id, venueId: w.venue?.id ?? null } : null;
      if (!w || !ref || !canSeeWedding(s.actor, ref))
        throw new WeddingNotFoundError(weddingId);
      const para = (optStr(call.args.para) ?? '').toUpperCase();
      const result = normalizeNewThread(s.actor, {
        wedding: ref,
        venueId: null,
        includesCouple: para === 'NOVIOS' || para === 'NOVIOS_Y_FINCA',
        includesVenue: para === 'FINCA' || para === 'NOVIOS_Y_FINCA',
      });
      if (!result.ok) throw new WeddingInvalidError(result.reason);
      payload = {
        threadId: null,
        weddingId: w.id,
        subject: optStr(call.args.asunto)?.slice(0, 200) ?? null,
        includesCouple: result.thread.includesCouple,
        includesVenue: result.thread.includesVenue,
        toLabel: this.toLabel(
          s.view,
          w.title,
          w.venue?.name ?? null,
          result.thread.includesCouple,
          result.thread.includesVenue,
        ),
        body,
      };
    }
    const draft = await this.repo.createDraft({
      userId: s.actor.userId,
      conversationId: call.conversationId ?? null,
      agentCode: call.agentCode!,
      kind: 'MESSAGE',
      payload,
    });
    return {
      borradorId: draft.id,
      estado: 'PENDIENTE_DE_CONFIRMAR',
      para: payload.toLabel,
      nota: 'La persona ve una tarjeta con este mensaje y decide si lo envía, lo edita o lo descarta. No está enviado: no digas que lo has enviado.',
    };
  }

  async proposeReminder(call: ToolCall) {
    const s = await this.scope(call);
    const title = str(call.args.titulo, 'titulo').trim().slice(0, 200);
    const when = str(call.args.cuando, 'cuando');
    const m = when.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{1,2}):(\d{2}))?/);
    if (!m)
      throw new WeddingInvalidError(
        'La fecha va como AAAA-MM-DDTHH:mm en hora local.',
      );
    const dueAt = zonedToUtc(
      m[1],
      m[2] ? Number(m[2]) : 9,
      m[3] ? Number(m[3]) : 0,
      s.tz,
    );
    const para = (optStr(call.args.para) ?? '').toUpperCase();
    const audience: ReminderAudience =
      para === 'NOVIOS'
        ? 'COUPLE'
        : para === 'FINCA'
          ? 'VENUE'
          : s.view === 'COUPLE'
            ? 'COUPLE'
            : 'ME';
    let weddingId = optStr(call.args.bodaId) ?? null;
    if (!weddingId && s.view === 'COUPLE')
      weddingId = s.actor.coupleWeddingIds[0] ?? null;
    let weddingTitle: string | null = null;
    let ref: { id: string; venueId: string | null } | null = null;
    if (weddingId) {
      const w = await this.weddings.findById(weddingId);
      ref = w ? { id: w.id, venueId: w.venue?.id ?? null } : null;
      if (!w || !ref || !canSeeWedding(s.actor, ref))
        throw new WeddingNotFoundError(weddingId);
      weddingTitle = w.title;
    }
    const why = canCreateReminder(s.actor, audience, ref);
    if (why) throw new WeddingInvalidError(why);
    const payload: ReminderDraftPayload = {
      title,
      dueAt: dueAt.toISOString(),
      weddingId,
      weddingTitle,
      audience,
    };
    const draft = await this.repo.createDraft({
      userId: s.actor.userId,
      conversationId: call.conversationId ?? null,
      agentCode: call.agentCode!,
      kind: 'REMINDER',
      payload,
    });
    return {
      borradorId: draft.id,
      estado: 'PENDIENTE_DE_CONFIRMAR',
      nota: 'La persona ve una tarjeta y lo guarda ella si quiere. No digas que está guardado.',
    };
  }

  // ── Borradores desde la pantalla ───────────────────────────────────────

  listDrafts(actor: WeddingActor, conversationId: string): Promise<DraftRow[]> {
    return this.repo.listDrafts(actor.userId, conversationId);
  }

  async confirmDraft(
    full: WeddingActor,
    id: string,
    edits: DraftEdits,
  ): Promise<DraftRow> {
    const draft = await this.pending(full, id);
    const view = viewOfAgent(draft.agentCode);
    const actor = view ? actorForView(full, view) : null;
    if (!view || !actor) throw new WeddingForbiddenError('assistant:confirm');

    if (draft.kind === 'MESSAGE') {
      const p = draft.payload as MessageDraftPayload;
      const body = (edits.body ?? p.body).trim();
      const result = p.threadId
        ? await this.messages.post(actor, p.threadId, { body })
        : await this.messages.create(actor, {
            weddingId: p.weddingId,
            subject: p.subject,
            includesCouple: p.includesCouple,
            includesVenue: p.includesVenue,
            body,
          });
      return this.repo.resolveDraft(id, 'DONE', result.thread.id, {
        ...p,
        body,
      });
    }
    const p = draft.payload as ReminderDraftPayload;
    const title = (edits.title ?? p.title).trim();
    const dueAt = edits.dueAt ?? new Date(p.dueAt);
    const r = await this.reminders.create(
      full,
      view,
      { title, dueAt, weddingId: p.weddingId, audience: p.audience },
      'ASSISTANT',
    );
    return this.repo.resolveDraft(id, 'DONE', r.id, {
      ...p,
      title,
      dueAt: dueAt.toISOString(),
    });
  }

  async discardDraft(full: WeddingActor, id: string): Promise<DraftRow> {
    await this.pending(full, id);
    return this.repo.resolveDraft(id, 'DISCARDED', null);
  }

  // ── Apoyo ──────────────────────────────────────────────────────────────

  private async pending(full: WeddingActor, id: string) {
    const draft = await this.repo.findDraft(id);
    if (!draft || draft.userId !== full.userId)
      throw new WeddingInvalidError('Ese borrador no existe.');
    if (draft.status !== 'PENDING')
      throw new WeddingInvalidError(
        draft.status === 'DONE'
          ? 'Ese borrador ya está confirmado.'
          : 'Ese borrador está descartado.',
      );
    return draft;
  }

  private async scope(call: ToolCall): Promise<Scoped> {
    const view = viewOfAgent(call.agentCode);
    if (!view) throw new Error('Este agente no es un asistente de bodas.');
    const full = await this.actors.resolve(call.userId);
    const actor = actorForView(full, view);
    if (!actor)
      throw new Error(
        'Tu cuenta no tiene acceso a esta vista de Unaly. No puedes consultar sus datos.',
      );
    const tz = call.timeZone || DEFAULT_TIME_ZONE;
    return { actor, full, view, tz, today: localDate(new Date(), tz) };
  }

  private toLabel(
    view: AssistantView,
    wedding: string | null,
    venue: string | null,
    couple: boolean,
    withVenue: boolean,
  ): string {
    const parts: string[] = [];
    if (view !== 'PLANNER') parts.push('Organización');
    if (couple && view !== 'COUPLE' && wedding) parts.push(wedding);
    if (withVenue && view !== 'VENUE' && venue) parts.push(venue);
    if (!parts.length) parts.push('Organización');
    return parts.join(' y ');
  }
}

const ROLE_LABEL = {
  PLANNER: 'Organización',
  VENUE: 'Finca',
  COUPLE: 'Novios',
  CATERER: 'Catering',
} as const;

function str(v: unknown, field: string): string {
  if (typeof v !== 'string' || !v.trim())
    throw new WeddingInvalidError(`Falta ${field}.`);
  return v;
}

function optStr(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

function optDate(v: unknown): Date | undefined {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(v)) return undefined;
  const d = new Date(`${v.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function endOfMonth(today: string): string {
  const [y, m] = today.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
