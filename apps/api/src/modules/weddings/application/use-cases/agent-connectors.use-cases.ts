import { Inject, Injectable } from '@nestjs/common';
import { renderActionEmail } from '../../../iam/domain/services/action-email';
import { CaptureLeadUseCase } from '../../../leads/application/use-cases/capture-lead.use-case';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  slotText,
  type AppointmentHost,
  type AppointmentKind,
} from '../../domain/services/appointments';
import { euros, longDay } from '../../domain/services/assistant';
import { DIET_LABEL } from '../../domain/services/diet';
import { canEditBudget } from '../../domain/services/finance';
import { zonedToUtc } from '../../domain/services/reminders';
import { personName } from '../../domain/services/team';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type { AppointmentRow } from '../ports/wedding-appointment-repository.port';
import {
  WEDDING_ASSISTANT_REPOSITORY,
  type AppointmentDraftPayload,
  type ContactDraftPayload,
  type DraftRow,
  type QuoteDraftPayload,
  type WeddingAssistantRepositoryPort,
} from '../ports/wedding-assistant-repository.port';
import type { Quote } from '../ports/wedding-finance-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import {
  WEDDING_VENUE_REPOSITORY,
  type WeddingVenueRepositoryPort,
} from '../ports/wedding-venue-repository.port';
import { AppointmentsUseCases, untilWedding } from './appointments.use-cases';
import {
  contactLines,
  localTime,
  optCount,
  optDate,
  optStr,
  propose,
  scopeOf,
  str,
  type Scoped,
  type ToolCall,
} from './assistant-scope';
import { BudgetUseCases, type BudgetItemView } from './budget.use-cases';
import { CatererUseCases } from './caterer.use-cases';
import { WeddingActorResolver } from './wedding-actor.resolver';

const MAX_SLOTS = 12;
const MAX_OPTIONS = 3;
const MAX_VENUES = 10;
const DRAFT_NOTE =
  'La persona ve una tarjeta y decide ella. No digas que está pedido ni enviado.';

/** Un borrador y, si es una cita ya pedida, cómo está. */
export interface DraftView extends DraftRow {
  appointment?: AppointmentRow | null;
}

/** Quien confirma desde la web, sin cuenta. */
export interface VisitorConfirm {
  email: string;
  /** Da permiso para que le escriban a ese email. */
  consent: boolean;
  startsAt?: Date;
}

export function assertPending(draft: DraftRow): void {
  if (draft.status !== 'PENDING')
    throw new WeddingInvalidError(
      draft.status === 'DONE'
        ? 'Ese borrador ya está confirmado.'
        : 'Ese borrador está descartado.',
    );
}

/**
 * Conectores de los agentes: precios, agenda, cocina e interesados. Consultan
 * con los permisos de quien usa el agente, y lo que cambia algo queda como
 * borrador hasta que la persona lo confirma.
 */
@Injectable()
export class AgentConnectorsUseCases {
  constructor(
    @Inject(WEDDING_ASSISTANT_REPOSITORY)
    private readonly repo: WeddingAssistantRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_VENUE_REPOSITORY)
    private readonly venues: WeddingVenueRepositoryPort,
    private readonly actors: WeddingActorResolver,
    private readonly budget: BudgetUseCases,
    private readonly appointments: AppointmentsUseCases,
    private readonly caterers: CatererUseCases,
    private readonly leads: CaptureLeadUseCase,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
  ) {}

  // ── Precios ───────────────────────────────────────────────────────────

  async searchPrices(call: ToolCall) {
    const s = await this.scope(call);
    const { items } = await this.budget.budget(s.actor, weddingOf(call, s));
    const q = plain(optStr(call.args.texto) ?? '');
    const matches = items.filter(
      (i) =>
        !q ||
        [i.name, i.category?.name, ...i.quotes.map(quoteName)].some((t) =>
          plain(t ?? '').includes(q),
        ),
    );
    return {
      partidas: matches.map((i) => ({
        partidaId: i.id,
        partida: i.name,
        previsto: euros(i.estimatedCents),
        presupuestos: priced(i).map((x) => priceOf(i, x)),
      })),
      ...(matches.length
        ? {}
        : { partidasQueHay: items.map((i) => i.name).slice(0, 40) }),
    };
  }

  async comparePrices(call: ToolCall) {
    const s = await this.scope(call);
    const { items } = await this.budget.budget(s.actor, weddingOf(call, s));
    const id = str(call.args.partidaId, 'partidaId');
    const item = items.find((i) => i.id === id);
    if (!item) throw new WeddingInvalidError('No existe esa partida.');
    const quotes = priced(item).sort((a, b) => a.amountCents - b.amountCents);
    if (!quotes.length)
      return { partida: item.name, nota: 'Aún no hay presupuestos.' };
    return {
      partida: item.name,
      previsto: euros(item.estimatedCents),
      delMasBaratoAlMasCaro: quotes.map((q) => ({
        ...priceOf(item, q),
        masQueElMasBarato: euros(q.amountCents - quotes[0].amountCents),
        frenteALoPrevisto: euros(q.amountCents - item.estimatedCents),
        incluye: q.highlights.map((h) => `${h.label}: ${h.value}`),
      })),
      ...(new Set(quotes.map((q) => q.includesVat)).size > 1
        ? { ojo: 'Unos llevan el IVA incluido y otros no.' }
        : {}),
    };
  }

  /** La organización pide precio a un proveedor de su agenda, por email. */
  async askQuote(call: ToolCall) {
    const s = await this.scope(call);
    const weddingId = weddingOf(call, s);
    if (!canEditBudget(s.actor, weddingId))
      throw new WeddingForbiddenError('budget.write');
    const wedding = await this.weddings.findById(weddingId);
    if (!wedding) throw new WeddingNotFoundError(weddingId);
    const q = str(call.args.proveedor, 'proveedor');
    const found = await this.budget.suppliers(s.actor, { q, isActive: true });
    const supplier =
      found.length === 1
        ? found[0]
        : found.find((x) => plain(x.name) === plain(q));
    if (!supplier)
      return {
        error: found.length
          ? 'Hay varios proveedores con ese nombre. Pregunta cuál.'
          : 'No hay ningún proveedor con ese nombre en la agenda.',
        proveedores: found.slice(0, 10).map((x) => x.name),
      };
    if (!supplier.email)
      return { error: `${supplier.name} no tiene email en su ficha.` };
    const body = str(call.args.texto, 'texto').trim().slice(0, 5000);
    return {
      ...(await propose(this.repo, call, s, 'QUOTE', {
        supplierId: supplier.id,
        supplierName: supplier.name,
        weddingId,
        weddingTitle: wedding.title,
        body,
      })),
      nota: DRAFT_NOTE,
    };
  }

  // ── Agenda ────────────────────────────────────────────────────────────

  async freeSlots(call: ToolCall) {
    const s = await this.scope(call);
    const kind = kindOf(call);
    const place = await this.placeOf(call, s, kind);
    const day = (v: unknown) => optDate(v)?.toISOString().slice(0, 10);
    const last = place.wedding && untilWedding(place.wedding).to;
    const to = day(call.args.hasta);
    const slots = await this.appointments.slots(place.host, {
      from: day(call.args.desde),
      to: last && (!to || to > last) ? last : to,
    });
    return {
      sitio: place.name,
      huecos: slots.slice(0, MAX_SLOTS).map((x) => ({
        opcion: localIso(x.startsAt),
        cuando: slotText(x.startsAt),
      })),
      ...(slots.length > MAX_SLOTS
        ? { hayMas: 'Pide otras fechas con desde y hasta.' }
        : {}),
      ...(slots.length
        ? {}
        : {
            nota: `${place.name} no tiene huecos en esas fechas. Ofrece escribir un mensaje.`,
          }),
    };
  }

  async proposeAppointment(call: ToolCall) {
    const s = await this.scope(call);
    const kind = kindOf(call);
    const place = await this.placeOf(call, s, kind);
    const wanted = Array.isArray(call.args.opciones) ? call.args.opciones : [];
    if (!wanted.length || wanted.length > MAX_OPTIONS)
      throw new WeddingInvalidError(
        `Propón entre una y ${MAX_OPTIONS} opciones de agenda_huecos.`,
      );
    const free = new Map(
      (
        await this.appointments.slots(
          place.host,
          place.wedding && untilWedding(place.wedding),
        )
      ).map((x) => [x.startsAt.getTime(), x]),
    );
    const options = [
      ...new Set(
        wanted.map((v) => {
          const t = localTime(v);
          const slot =
            t && t.hour !== null
              ? free.get(zonedToUtc(t.date, t.hour, t.minute).getTime())
              : undefined;
          if (!slot)
            throw new WeddingInvalidError(
              `«${String(v)}» no es un hueco libre. Usa los de agenda_huecos.`,
            );
          return slot.startsAt.toISOString();
        }),
      ),
    ].sort();
    return {
      ...(await propose(this.repo, call, s, 'APPOINTMENT', {
        kind,
        weddingId: place.wedding?.id ?? null,
        weddingTitle: place.wedding?.title ?? null,
        venueId: 'venueId' in place.host ? place.host.venueId : null,
        placeName: place.name,
        options,
        chosen: null,
        people: optCount(call.args.personas),
      })),
      nota: `${DRAFT_NOTE} Después la confirma ${place.name}.`,
    };
  }

  // ── Menús y alergias (catering) ───────────────────────────────────────

  async kitchenWeddings(call: ToolCall) {
    const s = await this.scope(call);
    const rows = await this.caterers.overview(s.actor);
    return {
      bodas: rows.map((r) => ({
        bodaId: r.wedding.id,
        pareja: r.wedding.title,
        fecha: longDay(r.wedding.date),
        finca: r.wedding.venue?.name ?? null,
        comensales: headcount(r.headcount),
        conAlergiasODieta: r.dietGuests ?? 'Sin entregar todavía',
        conAlergiaGrave: r.severeGuests ?? 'Sin entregar todavía',
        cambiosSinVer: r.sections.some((x) => x.status === 'CHANGED'),
      })),
    };
  }

  /** Solo recuentos: ni nombres de invitados ni lo que hayan escrito. */
  async kitchenSheet(call: ToolCall) {
    const s = await this.scope(call);
    const v = await this.caterers.wedding(
      s.actor,
      str(call.args.bodaId, 'bodaId'),
    );
    const people = v.allergiesReady ? (v.kitchen?.adaptations ?? []) : [];
    const tally = (of: typeof people) => {
      const out: Record<string, number> = {};
      const add = (k: string) => (out[k] = (out[k] ?? 0) + 1);
      for (const p of of) {
        p.allergens.forEach(add);
        if (p.diet) add(DIET_LABEL[p.diet]);
        if (p.severeAllergy) add('Alergia grave');
        if (p.isPregnant) add('Embarazo');
      }
      return out;
    };
    return {
      pareja: v.wedding.title,
      fecha: longDay(v.wedding.date),
      comensales: headcount(v.headcount),
      menus:
        v.kitchen?.menus.map((m) => ({
          menu: m.name,
          confirmados: m.attending,
          sinResponder: m.pending,
          platos: m.dishes.map((d) => ({
            plato: d.name,
            alergenos: d.allergens,
            alergenosRevisados: d.allergensReviewed,
          })),
        })) ?? 'Sin entregar todavía',
      alergiasYDietas: v.allergiesReady
        ? {
            total: tally(people),
            porMesa: [...new Set(people.map((p) => p.tableName))].map((t) => ({
              mesa: t ?? 'Sin mesa',
              ...tally(people.filter((p) => p.tableName === t)),
            })),
            conPlatosQueNoPuedenComer: people.filter((p) => p.conflicts.length)
              .length,
            hanEscritoIndicaciones: people.filter((p) => p.dietaryNotes).length,
          }
        : 'Sin entregar todavía',
      mesas:
        v.tables?.map((t) => ({ mesa: t.name, comensales: t.guests })) ??
        'Sin entregar todavía',
      horarios: v.timeline.map((i) => ({
        que: i.title,
        cuando: slotText(i.startsAt),
      })),
      nota: 'Los nombres están en la ficha de la boda. Antes de servir, hay que comprobar las alergias allí.',
    };
  }

  // ── Web pública ───────────────────────────────────────────────────────

  async searchVenues(call: ToolCall) {
    const q = optStr(call.args.zona);
    const guests = optCount(call.args.invitados);
    const date = optDate(call.args.fecha);
    const [venues, busy] = await Promise.all([
      this.venues.list({ q, isActive: true }),
      date ? this.venues.availabilityOn(date) : null,
    ]);
    const fit = venues.filter(
      (v) => !guests || !v.maxCapacity || v.maxCapacity >= guests,
    );
    return {
      fincas: fit.slice(0, MAX_VENUES).map((v) => ({
        fincaId: v.id,
        nombre: v.name,
        localidad: v.city,
        aforoMaximo: v.maxCapacity,
        ...(busy ? { libreEseDia: (busy.get(v.id) ?? 'FREE') === 'FREE' } : {}),
      })),
    };
  }

  async proposeContact(call: ToolCall) {
    const s = await this.scope(call);
    const payload: ContactDraftPayload = {
      name: optStr(call.args.nombre)?.slice(0, 120) ?? null,
      date: optStr(call.args.fecha)?.slice(0, 80) ?? null,
      guests: optCount(call.args.invitados),
      area: optStr(call.args.zona)?.slice(0, 120) ?? null,
      notes: optStr(call.args.notas)?.slice(0, 1000) ?? null,
    };
    return {
      ...(await propose(this.repo, call, s, 'CONTACT', payload)),
      nota: `${DRAFT_NOTE} El email lo escribe la persona en la tarjeta: no se lo pidas en el chat.`,
    };
  }

  // ── Confirmar ─────────────────────────────────────────────────────────

  async withAppointments(drafts: DraftRow[]): Promise<DraftView[]> {
    const ids = drafts.flatMap((d) =>
      d.kind === 'APPOINTMENT' && d.resultId ? [d.resultId] : [],
    );
    if (!ids.length) return drafts;
    const rows = await this.appointments.states(ids);
    return drafts.map((d) => ({
      ...d,
      appointment: rows.find((r) => r.id === d.resultId) ?? null,
    }));
  }

  /** Pide la cita a la hora elegida o, si ya estaba pedida, la cambia. */
  async confirmAppointment(
    actor: WeddingActor,
    draft: DraftRow,
    startsAt: Date | undefined,
  ): Promise<DraftView> {
    const p = draft.payload as AppointmentDraftPayload;
    const at = chosenAt(p, startsAt);
    if (draft.status === 'DONE' && draft.resultId)
      return this.done(
        draft,
        at,
        await this.appointments.reschedule(actor, draft.resultId, at),
      );
    assertPending(draft);
    if (!p.weddingId) throw new WeddingForbiddenError('assistant:confirm');
    return this.done(
      draft,
      at,
      await this.appointments.request(actor, {
        kind: p.kind,
        weddingId: p.weddingId,
        startsAt: at,
        people: p.people,
      }),
    );
  }

  /** El proveedor contesta a quien lo pide: no hay buzón de la boda. */
  async confirmQuote(
    actor: WeddingActor,
    draft: DraftRow,
    edited: string | undefined,
  ): Promise<DraftRow> {
    const p = draft.payload as QuoteDraftPayload;
    if (!canEditBudget(actor, p.weddingId))
      throw new WeddingForbiddenError('budget.write');
    const [{ supplier }, sender] = await Promise.all([
      this.budget.supplier(actor, p.supplierId),
      this.actors.findUser(actor.userId),
    ]);
    if (!supplier.email || !sender)
      throw new WeddingInvalidError(
        `${supplier.name} no tiene email en su ficha.`,
      );
    const body = (edited ?? p.body).trim();
    if (!body) throw new WeddingInvalidError('El mensaje está vacío.');
    const intro = `${body}\n\n${personName(sender)}`;
    await this.mailer.send({
      to: supplier.email,
      subject: `Petición de presupuesto de ${personName(sender)}`,
      html: renderActionEmail({
        title: 'Petición de presupuesto',
        intro,
        cta: 'Responder',
        url: `mailto:${sender.email}`,
      }),
      text: `${intro}\n${sender.email}`,
    });
    return this.repo.resolveDraft(draft.id, 'DONE', null, { ...p, body });
  }

  // ── Desde la web, sin cuenta ──────────────────────────────────────────

  async visitorDrafts(conversationId: string): Promise<DraftView[]> {
    return this.withAppointments(
      await this.repo.listDrafts(null, conversationId),
    );
  }

  async visitorConfirm(
    conversationId: string,
    id: string,
    input: VisitorConfirm,
  ): Promise<DraftView> {
    const draft = await this.repo.findDraft(id);
    if (
      !draft ||
      draft.userId !== null ||
      draft.conversationId !== conversationId
    )
      throw new WeddingInvalidError('Eso ya no está disponible.');
    if (!input.consent)
      throw new WeddingInvalidError(
        'Necesitamos vuestro permiso para escribiros.',
      );
    const email = input.email.trim().toLowerCase();
    if (draft.kind === 'APPOINTMENT') {
      const p = draft.payload as AppointmentDraftPayload;
      const at = chosenAt(p, input.startsAt);
      if (draft.status === 'DONE' && draft.resultId)
        return this.done(
          draft,
          at,
          await this.appointments.reschedule(null, draft.resultId, at),
        );
      assertPending(draft);
      if (!p.venueId) throw new WeddingForbiddenError('assistant:confirm');
      return this.done(
        draft,
        at,
        await this.appointments.requestVisit({
          venueId: p.venueId,
          startsAt: at,
          people: p.people,
          email,
        }),
      );
    }
    assertPending(draft);
    if (draft.kind !== 'CONTACT')
      throw new WeddingForbiddenError('assistant:confirm');
    const p = draft.payload as ContactDraftPayload;
    const lead = await this.leads.execute({
      email,
      firstName: p.name,
      source: 'WEB_FORM',
      customFields: { origen: 'Agente de la web', datos: contactLines(p) },
      consentGiven: true,
    });
    return this.repo.resolveDraft(id, 'DONE', lead.id);
  }

  // ── Ayudas ────────────────────────────────────────────────────────────

  private scope(call: ToolCall): Promise<Scoped> {
    return scopeOf(call, this.actors, this.weddings);
  }

  private async placeOf(
    call: ToolCall,
    s: Scoped,
    kind: AppointmentKind,
  ): Promise<{
    host: AppointmentHost;
    name: string;
    wedding?: { id: string; title: string; date: Date | null };
  }> {
    if (s.audience !== 'PUBLIC')
      return this.appointments.placeOf(s.actor, kind, weddingOf(call, s));
    if (kind !== 'VISIT')
      throw new WeddingInvalidError('Desde la web solo se piden visitas.');
    return this.appointments.publicPlace(str(call.args.fincaId, 'fincaId'));
  }

  private async done(
    draft: DraftRow,
    at: Date,
    appointment: AppointmentRow,
  ): Promise<DraftView> {
    const row = await this.repo.resolveDraft(draft.id, 'DONE', appointment.id, {
      ...(draft.payload as AppointmentDraftPayload),
      chosen: at.toISOString(),
    });
    return { ...row, appointment };
  }
}

/** La boda de la que se habla: a los novios no hace falta preguntarles cuál. */
function weddingOf(call: ToolCall, s: Scoped): string {
  const given = optStr(call.args.bodaId);
  if (!given && s.audience === 'COUPLE') return s.actor.coupleWeddingIds[0];
  return str(given, 'bodaId');
}

function kindOf(call: ToolCall): AppointmentKind {
  const v = optStr(call.args.tipo)?.toUpperCase();
  if (v === 'PRUEBA_DE_MENU') return 'TASTING';
  if (v === 'VISITA') return 'VISIT';
  throw new WeddingInvalidError('El tipo es PRUEBA_DE_MENU o VISITA.');
}

function chosenAt(p: AppointmentDraftPayload, startsAt?: Date): Date {
  if (startsAt) return startsAt;
  if (p.options.length === 1) return new Date(p.options[0]);
  throw new WeddingInvalidError('Elige una de las horas.');
}

/** Los que ya tienen precio: de los demás solo se ha pedido. */
const priced = (i: BudgetItemView): Quote[] =>
  i.quotes.filter((q) => q.status !== 'REQUESTED');

const quoteName = (q: Quote) => `${q.title} ${q.supplier?.name ?? ''}`;

const priceOf = (i: BudgetItemView, q: Quote) => ({
  proveedor: q.supplier?.name ?? q.title,
  concepto: q.title,
  precio: euros(q.amountCents),
  iva: q.includesVat ? 'incluido' : 'aparte',
  validoHasta: longDay(q.validUntil),
  elegido: q.id === i.acceptedQuoteId,
});

const headcount = (h: {
  attending: number;
  pending: number;
  children: number;
  babies: number;
}) => ({
  confirmados: h.attending,
  sinResponder: h.pending,
  ninos: h.children,
  bebes: h.babies,
});

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** "2027-01-10T12:00", hora de España: lo que se le devuelve al proponer. */
function localIso(at: Date): string {
  return new Intl.DateTimeFormat('sv-SE', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Madrid',
  })
    .format(at)
    .replace(' ', 'T');
}
