import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { renderActionEmail } from '../../../iam/domain/services/action-email';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import { CATERER_ACCOUNTS } from '../../domain/services/active-roles';
import { euros } from '../../domain/services/assistant';
import {
  APPOINTMENT_NAME,
  slotText,
  type AppointmentStatus,
} from '../../domain/services/appointments';
import { inCatererWindow } from '../../domain/services/caterer';
import {
  changesOf,
  DELIVERY_KINDS,
  dueDateOf,
  type DeliveryData,
  type DeliveryFact,
  type DeliveryKind,
} from '../../domain/services/deliveries';
import {
  capital,
  clip,
  DAILY_HOUR,
  DELIVERY_NAME,
  dueText,
  joinNames,
  leadFor,
  noticeEmail,
  rsvpKey,
  taskKey,
  TOPIC_AREA,
  topicsFor,
  withDefaults,
  type DeadlineLead,
  type EmailMode,
  type NoticePreferences,
  type NoticeTopic,
} from '../../domain/services/notices';
import type { PartyRole } from '../../domain/services/operations';
import {
  addDays,
  localDate,
  zonedToUtc,
} from '../../domain/services/reminders';
import { personName } from '../../domain/services/team';
import { giftKey } from '../../domain/services/gifts';
import {
  canSeeWedding,
  plannerCan,
  plannerMay,
  venueRoleOf,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_CATERER_REPOSITORY,
  type WeddingCatererRepositoryPort,
} from '../ports/wedding-caterer-repository.port';
import {
  WEDDING_DELIVERY_REPOSITORY,
  type DeliveryRow,
  type WeddingDeliveryRepositoryPort,
} from '../ports/wedding-delivery-repository.port';
import {
  WEDDING_NOTICE_REPOSITORY,
  type NoticeContent,
  type NoticeRow,
  type PendingEmail,
  type VenueNote,
  type WeddingNoticeRepositoryPort,
  type WeddingParties,
} from '../ports/wedding-notice-repository.port';
import type { AppointmentRow } from '../ports/wedding-appointment-repository.port';
import type { ThreadRow } from '../ports/wedding-ops-repository.port';
import { WeddingActorResolver } from './wedding-actor.resolver';

const PAGE = 30;
const DAY_MS = 86_400_000;
/** Entre dos emails a la misma persona: lo que pase entre medias va junto. */
const EMAIL_GAP_MS = 10 * 60_000;
/** Un email que no se ha podido enviar en este tiempo ya no se manda. */
const EMAIL_MAX_AGE_MS = 3 * DAY_MS;
/** Pagos vencidos hace más que esto no avisan (al estrenar los avisos). */
const PAYMENT_WINDOW_DAYS = 30;
const DEADLINE_WEDDINGS = 1000;
const MAX_NOTE = 1000;

interface Recipient {
  userId: string;
  audience: PartyRole;
}

/** Quién recibe el mismo aviso por otro email, y no hace falta mandarle dos. */
type EmailedApart = (r: Recipient, prefs: NoticePreferences) => boolean;

/** Lo que se ha entregado de una boda y cómo está ahora. */
interface Delivered {
  rows: DeliveryRow[];
  data: DeliveryData;
}

export interface PreferencesView extends NoticePreferences {
  /** Los temas que le pueden llegar. */
  available: NoticeTopic[];
}

export interface PreferencesInput {
  topics: { topic: NoticeTopic; inApp: boolean; email: boolean }[];
  deadlineLead: DeadlineLead;
  emailMode: EmailMode;
}

export interface VenueNoteView {
  note: VenueNote | null;
  venueName: string | null;
  canEdit: boolean;
}

/**
 * Avisos por persona: en la aplicación y, si lo quiere, por email. Avisar
 * nunca hace fallar lo que lo ha provocado.
 */
@Injectable()
export class NoticesUseCases {
  private readonly logger = new Logger(NoticesUseCases.name);
  /** Último día en que este proceso repasó plazos y pagos. */
  private dailyDone: string | null = null;

  constructor(
    @Inject(WEDDING_NOTICE_REPOSITORY)
    private readonly notices: WeddingNoticeRepositoryPort,
    @Inject(WEDDING_DELIVERY_REPOSITORY)
    private readonly deliveries: WeddingDeliveryRepositoryPort,
    @Inject(WEDDING_CATERER_REPOSITORY)
    private readonly caterers: WeddingCatererRepositoryPort,
    private readonly actors: WeddingActorResolver,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    private readonly config: ConfigService,
  ) {}

  // ── Bandeja y preferencias ────────────────────────────────────────────

  async list(
    userId: string,
    query: { unreadOnly?: boolean; cursor?: string; limit?: number },
  ): Promise<{ items: NoticeRow[]; nextCursor: string | null }> {
    const limit = query.limit ?? PAGE;
    const rows = await this.notices.list(userId, {
      unreadOnly: query.unreadOnly ?? false,
      cursor: query.cursor ?? null,
      limit: limit + 1,
    });
    const items = rows.slice(0, limit);
    return {
      items,
      nextCursor: rows.length > limit ? items[items.length - 1].id : null,
    };
  }

  unread(userId: string): Promise<number> {
    return this.notices.unread(userId);
  }

  markRead(userId: string, id: string, now = new Date()): Promise<void> {
    return this.notices.markRead(userId, id, now);
  }

  markAllRead(userId: string, now = new Date()): Promise<void> {
    return this.notices.markAllRead(userId, now);
  }

  async preferences(actor: WeddingActor): Promise<PreferencesView> {
    return {
      ...(await this.prefsOf([actor.userId])).get(actor.userId)!,
      available: topicsFor(actor),
    };
  }

  async savePreferences(
    actor: WeddingActor,
    input: PreferencesInput,
  ): Promise<PreferencesView> {
    const current = (await this.prefsOf([actor.userId])).get(actor.userId)!;
    const topics = { ...current.topics };
    for (const { topic, inApp, email } of input.topics)
      topics[topic] = { inApp, email };
    await this.notices.savePreferences(actor.userId, {
      topics,
      deadlineLead: input.deadlineLead,
      emailMode: input.emailMode,
    });
    return this.preferences(actor);
  }

  // ── Lo que pasa en la boda ────────────────────────────────────────────

  /** Se ha entregado una sección: a la finca, al catering y a la organización. */
  async delivered(
    actor: WeddingActor,
    weddingId: string,
    kind: DeliveryKind,
    missing: number,
    now = new Date(),
  ): Promise<void> {
    await this.safely('entrega', async () => {
      const w = await this.notices.parties(weddingId);
      if (!w) return;
      const byCouple = actor.coupleWeddingIds.includes(weddingId);
      const what = DELIVERY_NAME[kind];
      const title = byCouple
        ? `${w.title} entregaron ${what}`
        : `${await this.nameOf(actor.userId)} entregó ${what}`;
      const to = await this.recipients(w, 'DELIVERED', {
        // Si lo entrega uno de los novios, no hace falta avisar al otro.
        audiences: byCouple
          ? ['PLANNER', 'VENUE', 'CATERER']
          : ['PLANNER', 'VENUE', 'COUPLE', 'CATERER'],
        except: actor.userId,
        now,
      });
      await this.send(
        to,
        {
          topic: 'DELIVERED',
          weddingId,
          key: deliveredKey(weddingId, kind),
          title,
          body: `${w.title} · ${missing ? `${missing === 1 ? 'falta 1 persona' : `faltan ${missing} personas`} por resolver` : 'todo completo'}.`,
          important: false,
          revision: null,
        },
        deliveriesPath(weddingId),
        now,
        this.emailedApart(w),
      );
    });
  }

  /**
   * Tras cualquier cambio en invitados, menús o mesas: si toca algo que ya se
   * entregó, aviso a todos menos a quien lo ha hecho. Uno por boda, que se va
   * actualizando mientras no se lee.
   */
  async changed(
    source: { actor: WeddingActor } | { guest: string },
    weddingId: string,
    now = new Date(),
  ): Promise<void> {
    await this.safely('cambio tras entregar', async () => {
      const state = await this.deliveredState(weddingId);
      if (!state) return;
      const w = await this.notices.parties(weddingId);
      if (!w || w.status === 'CANCELLED') return;
      if (w.date && localDate(now) > day(w.date)) return;
      const actor = 'actor' in source ? source.actor : null;
      const byCouple = !!actor?.coupleWeddingIds.includes(weddingId);
      const to = await this.recipients(w, 'CHANGED', {
        audiences: byCouple
          ? ['PLANNER', 'VENUE', 'CATERER']
          : ['PLANNER', 'VENUE', 'COUPLE', 'CATERER'],
        except: actor?.userId,
        now,
      });
      // Lo que ha visto la finca no es lo que ha visto el catering.
      const isCaterer = (r: Recipient) => r.audience === 'CATERER';
      await this.sendChanges(
        w,
        to.filter((r) => !isCaterer(r)),
        pendingChanges(state),
        now,
      );
      const caterers = to.filter(isCaterer);
      if (caterers.length)
        await this.sendChanges(
          w,
          caterers,
          await this.catererPending(state, w.caterer!.id),
          now,
        );
    });
  }

  private async sendChanges(
    w: WeddingParties,
    to: Recipient[],
    pending: PendingChange[],
    now: Date,
  ): Promise<void> {
    if (!pending.length) return;
    const diet = pending.some((p) => p.kind === 'ALLERGIES');
    const count = (n: number) => (n === 1 ? '1 cambio' : `${n} cambios`);
    await this.send(
      to,
      {
        topic: 'CHANGED',
        weddingId: w.id,
        key: changedKey(w.id),
        title: diet
          ? 'Alergias cambiadas tras entregar'
          : 'Cambios después de entregar',
        body: `${w.title} · ${capital(joinNames(pending.map((p) => `${DELIVERY_NAME[p.kind]} (${count(p.changes)})`)))}.`,
        important: diet,
        revision: hash(pending.map((p) => [p.kind, p.revision])),
      },
      deliveriesPath(w.id),
      now,
      // Los cambios de alergias ya van en el email a la finca y al catering.
      diet ? this.emailedApart(w) : undefined,
    );
  }

  /** La finca ha dado por vistos los cambios: si no queda ninguno, fuera. */
  async acknowledged(weddingId: string, now = new Date()): Promise<void> {
    await this.safely('cambios vistos', async () => {
      const state = await this.deliveredState(weddingId);
      if (state && pendingChanges(state).length) return;
      for (const audience of ['VENUE', 'PLANNER', 'COUPLE'] as const)
        await this.notices.markKeyRead(
          changedKey(weddingId),
          { audience },
          now,
        );
    });
  }

  /** El catering ha visto una entrega: lo suyo va aparte de lo de la finca. */
  async catererAcknowledged(
    weddingId: string,
    catererId: string,
    kind: DeliveryKind,
    now = new Date(),
  ): Promise<void> {
    await this.safely('visto por el catering', async () => {
      const who = { audience: 'CATERER' } as const;
      await this.notices.markKeyRead(deliveredKey(weddingId, kind), who, now);
      const state = await this.deliveredState(weddingId);
      if (state && (await this.catererPending(state, catererId)).length) return;
      await this.notices.markKeyRead(changedKey(weddingId), who, now);
    });
  }

  /** La boda pasa a un catering: lo que ya estaba entregado, lo tiene ya. */
  async catererAssigned(weddingId: string, now = new Date()): Promise<void> {
    await this.safely('catering nuevo', async () => {
      const state = await this.deliveredState(weddingId);
      const w = state && (await this.notices.parties(weddingId));
      if (!w) return;
      const to = await this.recipients(w, 'DELIVERED', {
        audiences: ['CATERER'],
        now,
      });
      for (const { kind } of state.rows)
        await this.push(
          to,
          {
            topic: 'DELIVERED',
            weddingId,
            key: deliveredKey(weddingId, kind),
            title: `Ya tienes ${DELIVERY_NAME[kind]}`,
            body: `${w.title}.`,
            important: false,
            revision: null,
          },
          deliveriesPath(weddingId),
          now,
          this.emailedApart(w),
        );
    });
  }

  /**
   * A quién del catering mandarle al momento el email de una entrega o de un
   * cambio de alergias. Quien lo prefiere una vez al día lo lleva en su
   * resumen, y quien además es de la finca o la organización ya tiene el suyo.
   */
  async catererEmails(
    weddingId: string,
    topic: 'DELIVERED' | 'CHANGED',
    now = new Date(),
  ): Promise<string[]> {
    const w = await this.notices.parties(weddingId);
    if (!w?.caterer) return [];
    const to = await this.recipients(w, topic, {
      audiences: ['PLANNER', 'VENUE', 'COUPLE', 'CATERER'],
      now,
    });
    const ids = to.filter((r) => r.audience === 'CATERER').map((r) => r.userId);
    const prefs = await this.prefsOf(ids);
    return w.caterer.members
      .filter(({ id }) => {
        const p = prefs.get(id);
        return p?.emailMode === 'NOW' && p.topics[topic].email;
      })
      .map((m) => m.email);
  }

  async message(
    thread: ThreadRow,
    authorId: string,
    body: string,
    now = new Date(),
  ): Promise<void> {
    await this.safely('mensaje', async () => {
      const audiences: PartyRole[] = ['PLANNER'];
      if (thread.includesVenue) audiences.push('VENUE');
      if (thread.includesCouple) audiences.push('COUPLE');
      if (thread.catererId) audiences.push('CATERER');
      const w = thread.weddingId
        ? await this.notices.parties(thread.weddingId)
        : null;
      // Un hilo con una finca, sin boda.
      const to = w
        ? await this.recipients(w, 'MESSAGE', {
            audiences,
            except: authorId,
            now,
          })
        : await this.venueThread(thread, authorId);
      const about = thread.wedding?.title ?? thread.venue?.name;
      await this.send(
        to,
        {
          topic: 'MESSAGE',
          weddingId: thread.weddingId,
          key: messageKey(thread.id),
          title: `Mensaje de ${await this.nameOf(authorId)}`,
          body: clip(`${about ? `${about} · ` : ''}"${body}"`, 200),
          important: false,
          revision: null,
        },
        (audience) =>
          audience === 'COUPLE'
            ? `/tabs/mensajes/${thread.id}`
            : `/mensajes?t=${thread.id}`,
        now,
      );
    });
  }

  /** Al abrir la conversación, su aviso ya no hace falta. */
  async threadRead(
    userId: string,
    threadId: string,
    now = new Date(),
  ): Promise<void> {
    await this.safely('mensaje leído', () =>
      this.notices.markKeyRead(messageKey(threadId), { userId }, now),
    );
  }

  /** Un grupo ha respondido a la invitación: a los novios. */
  async rsvp(
    weddingId: string,
    group: { id: string; name: string },
    coming: number,
    total: number,
    now = new Date(),
  ): Promise<void> {
    await this.safely('respuesta', async () => {
      const w = await this.notices.parties(weddingId);
      if (!w) return;
      await this.send(
        await this.recipients(w, 'RSVP', { audiences: ['COUPLE'] }),
        {
          topic: 'RSVP',
          weddingId,
          key: rsvpKey(group.id),
          title: `${group.name}: respuesta recibida`,
          body: coming
            ? coming === total
              ? total === 1
                ? 'Viene.'
                : `Vienen los ${total}.`
              : `${coming === 1 ? 'Viene' : 'Vienen'} ${coming} de ${total}.`
            : total === 1
              ? 'No puede venir.'
              : 'No pueden venir.',
          important: false,
          revision: null,
        },
        () => '/tabs/invitados',
        now,
      );
    });
  }

  /** Le han pasado una tarea a uno de los novios: solo a esa persona. */
  async taskAssigned(
    actorId: string,
    weddingId: string,
    task: { id: string; title: string; dueDate: Date | null },
    assigneeId: string,
    now = new Date(),
  ): Promise<void> {
    await this.safely('tarea asignada', async () => {
      if (assigneeId === actorId) return;
      const w = await this.notices.parties(weddingId);
      if (!w?.couple.includes(assigneeId)) return;
      const due = task.dueDate
        ? ` Antes del ${task.dueDate.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' })}.`
        : '';
      await this.send(
        [{ userId: assigneeId, audience: 'COUPLE' }],
        {
          topic: 'TASK',
          weddingId,
          key: taskKey(task.id),
          title: `${await this.nameOf(actorId)} te ha pasado una tarea`,
          body: `${task.title}.${due}`,
          important: false,
          revision: null,
        },
        () => '/tabs/tareas',
        now,
      );
    });
  }

  /** Ya está hecha o la lleva otra persona: su aviso sobra. */
  async taskSettled(
    taskId: string,
    userId: string,
    now = new Date(),
  ): Promise<void> {
    await this.safely('tarea resuelta', () =>
      this.notices.markKeyRead(taskKey(taskId), { userId }, now),
    );
  }

  /** Un invitado ha hecho un regalo: solo a los novios, y sin la cantidad. */
  async gift(
    weddingId: string,
    gift: { id: string; fromName: string; name: string; money: boolean },
    now = new Date(),
  ): Promise<void> {
    await this.safely('regalo', async () => {
      const w = await this.notices.parties(weddingId);
      if (!w) return;
      await this.send(
        await this.recipients(w, 'GIFT', { audiences: ['COUPLE'] }),
        {
          topic: 'GIFT',
          weddingId,
          key: giftKey(gift.id),
          title: `Un regalo de ${gift.fromName}`,
          body: gift.money
            ? `Para «${gift.name}». Mirad en vuestro banco si ha llegado.`
            : `Se encargan de «${gift.name}».`,
          important: false,
          revision: null,
        },
        () => '/tabs/home/regalos',
        now,
      );
    });
  }

  /**
   * Faltan canciones para algún momento o hay peticiones sin mirar: lo
   * recuerda la organización.
   */
  async music(
    weddingId: string,
    moments: string[],
    waiting: number,
    now = new Date(),
  ): Promise<void> {
    await this.safely('música', async () => {
      const w = await this.notices.parties(weddingId);
      if (!w) return;
      await this.send(
        await this.recipients(w, 'MUSIC', { audiences: ['COUPLE'] }),
        {
          topic: 'MUSIC',
          weddingId,
          key: `music:${weddingId}`,
          title: moments.length
            ? 'Faltan canciones por elegir'
            : 'Tenéis canciones por mirar',
          body: [
            moments.length &&
              `${capital(joinNames(moments.map((m) => m.toLowerCase())))}. Elegidlas y le llegan al DJ.`,
            waiting &&
              `Los invitados han pedido ${waiting === 1 ? 'una canción que aún no habéis mirado' : `${waiting} canciones que aún no habéis mirado`}.`,
          ]
            .filter(Boolean)
            .join(' '),
          important: false,
          revision: null,
        },
        () => '/tabs/home/musica',
        now,
      );
    });
  }

  /**
   * Una cita pedida, cambiada o contestada: a quien la recibe, a los novios y
   * a la organización, menos a quien lo ha hecho.
   */
  async appointment(
    a: AppointmentRow,
    authorId: string | null,
    now = new Date(),
  ): Promise<void> {
    await this.safely('cita', async () => {
      const w = a.wedding ? await this.notices.parties(a.wedding.id) : null;
      if (a.wedding && !w) return;
      const except = authorId ?? undefined;
      const to = w
        ? await this.recipients(w, 'APPOINTMENT', {
            audiences: ['PLANNER', a.supplier ? 'CATERER' : 'VENUE', 'COUPLE'],
            except,
            now,
          })
        : await this.venueTeam(a.venue!.id, except);
      const what = APPOINTMENT_NAME[a.kind];
      const where = a.supplier?.name ?? a.venue?.name;
      await this.send(
        to,
        {
          topic: 'APPOINTMENT',
          weddingId: a.wedding?.id ?? null,
          key: `appointment:${a.id}`,
          title: `${capital(what)} ${APPOINTMENT_STATE[a.status]}`,
          body: `${a.wedding ? `${a.wedding.title} · ` : ''}${where}, ${slotText(a.startsAt)}`,
          important: a.status === 'REQUESTED',
          revision: null,
        },
        (audience) => (audience === 'COUPLE' ? '/tabs/home' : '/citas'),
        now,
      );
    });
  }

  /**
   * La pareja ha respondido a un presupuesto: a la gerencia de la finca. Si es
   * la finca quien pide que se dé de alta la boda, a los administradores.
   */
  async offer(
    offer: { id: string; coupleNames: string; venueName: string },
    what:
      'INTERESTED' | 'ACCEPTED' | 'DECLINED' | 'MESSAGE' | 'SIGNED' | 'TOLD',
    managers: string[],
    now = new Date(),
  ): Promise<void> {
    await this.safely('presupuesto', async () => {
      const told = what === 'TOLD';
      const venue = told ? [] : managers;
      const ids = venue.length ? venue : await this.notices.admins();
      const title = {
        INTERESTED: `A ${offer.coupleNames} les interesa el presupuesto`,
        ACCEPTED: `${offer.coupleNames} han aceptado el presupuesto`,
        DECLINED: `${offer.coupleNames} no siguen con el presupuesto`,
        MESSAGE: `Mensaje de ${offer.coupleNames}`,
        SIGNED: `${offer.coupleNames} han firmado`,
        TOLD: 'Hay una boda por dar de alta',
      }[what];
      await this.send(
        ids.map((userId) => ({
          userId,
          audience: venue.length ? 'VENUE' : 'PLANNER',
        })),
        {
          topic: 'OFFER',
          weddingId: null,
          key: `offer:${offer.id}`,
          title,
          body: told
            ? `${offer.coupleNames} · ${offer.venueName}`
            : `Presupuesto de ${offer.venueName}`,
          important: what === 'SIGNED' || what === 'ACCEPTED' || told,
          revision: null,
        },
        () => `/presupuestos/${offer.id}`,
        now,
      );
    });
  }

  /** La finca ha cambiado un presupuesto que la pareja tiene guardado. */
  async offerChanged(
    saved: { weddingId: string; quoteId: string },
    venueName: string,
    now = new Date(),
  ): Promise<void> {
    await this.safely('presupuesto cambiado', async () => {
      const w = await this.notices.parties(saved.weddingId);
      if (!w) return;
      await this.send(
        await this.recipients(w, 'OFFER', { audiences: ['COUPLE'] }),
        {
          topic: 'OFFER',
          weddingId: saved.weddingId,
          key: `offer-changed:${saved.quoteId}`,
          title: `${venueName} ha cambiado su presupuesto`,
          body: 'Lo tenéis al día en Dinero. Si ya habíais contestado, hacedlo otra vez.',
          important: true,
          revision: null,
        },
        () => `/tabs/pagos/finca/${saved.quoteId}`,
        now,
      );
    });
  }

  /** La finca o un proveedor ha contestado a lo acordado: solo a los novios. */
  async agreementAnswered(
    agreement: { id: string; weddingId: string; name: string },
    confirmed: boolean,
    now = new Date(),
  ): Promise<void> {
    await this.safely('acuerdo contestado', async () => {
      const w = await this.notices.parties(agreement.weddingId);
      if (!w) return;
      await this.send(
        await this.recipients(w, 'OFFER', { audiences: ['COUPLE'] }),
        {
          topic: 'OFFER',
          weddingId: agreement.weddingId,
          key: `agreement:${agreement.id}`,
          title: confirmed
            ? `${agreement.name} ha confirmado lo acordado`
            : `${agreement.name} pide cambiar algo de lo acordado`,
          body: confirmed
            ? 'Tenéis por escrito lo que incluye, con su nombre y la fecha.'
            : 'Miradlo y mandádselo otra vez cuando os parezca bien.',
          important: true,
          revision: null,
        },
        () => `/tabs/pagos/acuerdos/${agreement.id}`,
        now,
      );
    });
  }

  /** Ya están leídos los presupuestos que subieron. */
  async quotesRead(
    item: { id: string; name: string; weddingId: string },
    now = new Date(),
  ): Promise<void> {
    await this.safely('presupuestos leídos', async () => {
      const w = await this.notices.parties(item.weddingId);
      if (!w) return;
      await this.send(
        await this.recipients(w, 'OFFER', { audiences: ['COUPLE'] }),
        {
          topic: 'OFFER',
          weddingId: item.weddingId,
          key: `quotes-read:${item.id}`,
          title: 'Ya hemos leído vuestros presupuestos',
          body: `${item.name}. Revisadlos antes de guardarlos.`,
          important: false,
          revision: null,
        },
        () => `/tabs/pagos/gasto/${item.id}/leer`,
        now,
      );
    });
  }

  /** Alguien espera a una persona en el Instagram de Unaly. */
  async instagram(
    conversation: { id: string; who: string; reason: string },
    now = new Date(),
  ): Promise<void> {
    await this.safely('Instagram', async () => {
      const admins = await this.notices.admins();
      const able = await Promise.all(
        admins.map((id) => this.actors.managesAgents(id)),
      );
      await this.send(
        admins
          .filter((_, i) => able[i])
          .map((userId) => ({ userId, audience: 'PLANNER' })),
        {
          topic: 'INSTAGRAM',
          weddingId: null,
          key: `instagram:${conversation.id}`,
          title: `${conversation.who} espera respuesta en Instagram`,
          body: conversation.reason,
          important: true,
          revision: null,
        },
        () => `/instagram?c=${conversation.id}`,
        now,
      );
    });
  }

  // ── Aviso fijado de la finca ──────────────────────────────────────────

  async venueNote(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<VenueNoteView> {
    const w = await this.visible(actor, weddingId);
    return {
      note: await this.notices.venueNote(weddingId),
      venueName: w.venue?.name ?? null,
      canEdit: canPublish(actor, w),
    };
  }

  /** Lo publica la gerencia de la finca, que es quien firma el aviso. */
  async publishVenueNote(
    actor: WeddingActor,
    weddingId: string,
    text: string,
    now = new Date(),
  ): Promise<VenueNoteView> {
    const w = await this.visible(actor, weddingId);
    if (!canPublish(actor, w))
      throw new WeddingForbiddenError('venue-note.write');
    const body = text.trim();
    if (!body) throw new WeddingInvalidError('Escribe el aviso.');
    if (body.length > MAX_NOTE)
      throw new WeddingInvalidError('El aviso es demasiado largo.');
    await this.notices.saveVenueNote(weddingId, actor.userId, body, now);
    await this.safely('aviso de la finca', async () =>
      this.send(
        await this.recipients(w, 'VENUE_NOTE', {
          audiences: ['PLANNER', 'COUPLE'],
          except: actor.userId,
        }),
        {
          topic: 'VENUE_NOTE',
          weddingId,
          key: `venue-note:${weddingId}`,
          title: `Aviso de ${w.venue!.name}`,
          body: clip(`${w.title} · ${body}`, 300),
          important: true,
          revision: null,
        },
        (audience) =>
          audience === 'COUPLE'
            ? '/tabs/home/avisos'
            : `/bodas/${weddingId}/operativa`,
        now,
      ),
    );
    return this.venueNote(actor, weddingId);
  }

  async removeVenueNote(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<VenueNoteView> {
    const w = await this.visible(actor, weddingId);
    if (!canPublish(actor, w))
      throw new WeddingForbiddenError('venue-note.write');
    await this.notices.removeVenueNote(weddingId);
    return this.venueNote(actor, weddingId);
  }

  /** La boda ha cambiado de finca: el aviso de la anterior ya no vale. */
  async venueChanged(weddingId: string): Promise<void> {
    await this.safely('cambio de finca', () =>
      this.notices.removeVenueNote(weddingId),
    );
  }

  // ── Repaso periódico ──────────────────────────────────────────────────

  /**
   * Cada pocos minutos: desde las 8:00, plazos y pagos vencidos del día (si el
   * servidor estaba parado a esa hora, en cuanto arranca), y los emails que
   * quedan por mandar.
   */
  async tick(now = new Date()): Promise<void> {
    const today = localDate(now);
    const morning = zonedToUtc(today, DAILY_HOUR, 0);
    if (now >= morning && this.dailyDone !== today) {
      // Con la hora de las 8:00, para que entren en el resumen de hoy.
      try {
        await this.deadlines(today, morning);
        await this.payments(today, morning);
        this.dailyDone = today;
      } catch (err) {
        this.logger.error(`Repaso de plazos y pagos fallido: ${String(err)}`);
      }
    }
    await this.flush(now);
  }

  private async deadlines(today: string, at: Date): Promise<void> {
    const from = new Date(today);
    const weddings = await this.deliveries.upcoming(
      { all: true },
      from,
      new Date(from.getTime() + 400 * DAY_MS),
      DEADLINE_WEDDINGS,
    );
    const rows = await this.deliveries.rows(weddings.map((w) => w.id));
    for (const w of weddings) {
      // Por fecha: lo que vence el mismo día va en un solo aviso.
      const byDate = new Map<string, DeliveryKind[]>();
      for (const kind of DELIVERY_KINDS) {
        const row = rows.find((r) => r.weddingId === w.id && r.kind === kind);
        if (row?.deliveredAt) continue;
        const due = dueDateOf(kind, row?.dueDate ?? null, w.date);
        if (!due || due < today || due > addDays(today, 7)) continue;
        byDate.set(due, [...(byDate.get(due) ?? []), kind]);
      }
      if (!byDate.size) continue;
      const parties = await this.notices.parties(w.id);
      if (!parties) continue;
      const to = await this.recipients(parties, 'DEADLINE', {
        audiences: ['PLANNER', 'COUPLE'],
      });
      const prefs = await this.prefsOf(to.map((r) => r.userId));
      for (const [due, kinds] of byDate) {
        const days = Math.round(
          (new Date(due).getTime() - from.getTime()) / DAY_MS,
        );
        const names = joinNames(kinds.map((k) => DELIVERY_NAME[k]));
        for (const r of to) {
          const lead = leadFor(prefs.get(r.userId)!.deadlineLead, days);
          if (lead === null) continue;
          await this.push(
            [r],
            {
              topic: 'DEADLINE',
              weddingId: w.id,
              key: `deadline:${w.id}:${due}`,
              title: `Entrega a la finca: ${dueText(days)}`,
              body: `${w.title} · ${capital(names)}.`,
              important: days === 0,
              revision: String(lead),
            },
            deliveriesPath(w.id),
            at,
          );
        }
      }
    }
  }

  private async payments(today: string, at: Date): Promise<void> {
    const overdue = await this.notices.overduePayments(
      new Date(addDays(today, -PAYMENT_WINDOW_DAYS)),
      new Date(today),
    );
    for (const p of overdue) {
      const w = await this.notices.parties(p.weddingId);
      if (!w) continue;
      await this.push(
        await this.recipients(w, 'PAYMENT', { audiences: ['PLANNER'] }),
        {
          topic: 'PAYMENT',
          weddingId: w.id,
          key: `payment:${p.id}`,
          title: 'Pago vencido',
          body: `${w.title} · ${p.concept}, ${euros(p.amountCents)}.`,
          important: true,
          // Si cambian la fecha y vuelve a vencer, otro aviso.
          revision: day(p.dueDate),
        },
        () => `/bodas/${w.id}/presupuesto`,
        at,
      );
    }
  }

  /** Manda los emails pendientes: uno por persona con todo lo suyo. */
  async flush(now = new Date(), userIds?: string[]): Promise<void> {
    if (userIds && !userIds.length) return;
    const pending = await this.notices.pendingEmails(
      new Date(now.getTime() - EMAIL_MAX_AGE_MS),
      userIds,
    );
    if (!pending.length) return;
    const byUser = new Map<string, PendingEmail[]>();
    for (const p of pending)
      byUser.set(p.userId, [...(byUser.get(p.userId) ?? []), p]);
    const ids = [...byUser.keys()];
    const [prefs, last] = await Promise.all([
      this.prefsOf(ids),
      this.notices.lastEmailedAt(ids),
    ]);
    const digest = zonedToUtc(localDate(now), DAILY_HOUR, 0);
    await Promise.all(
      [...byUser].map(async ([userId, all]) => {
        let batch = all;
        if (prefs.get(userId)!.emailMode === 'DAILY') {
          // El de cada mañana lleva lo que haya pasado hasta las 8:00.
          if (now < digest) return;
          batch = all.filter((p) => p.happenedAt <= digest);
        } else {
          const before = last.get(userId);
          if (before && now.getTime() - before.getTime() < EMAIL_GAP_MS) return;
        }
        if (batch.length) await this.email(batch, now);
      }),
    );
  }

  private async email(batch: PendingEmail[], now: Date): Promise<void> {
    const ids = batch.map((p) => p.id);
    if (!(await this.notices.claimEmails(ids, now))) return;
    const { subject, title, intro } = noticeEmail([
      ...new Set(batch.flatMap((p) => p.weddingTitle ?? [])),
    ]);
    const [first] = batch;
    const url = this.url(
      first.audience,
      batch.length === 1
        ? first.path
        : first.audience === 'COUPLE'
          ? '/tabs/home/avisos'
          : '/avisos',
    );
    try {
      await this.mailer.send({
        to: first.email,
        subject,
        html: renderActionEmail({ title, intro, cta: 'Ver el aviso', url }),
        text: `${intro}\n${url}`,
      });
    } catch (err) {
      await this.notices.releaseEmails(ids);
      this.logger.error(
        `No se pudo mandar el email de avisos a ${first.userId}: ${String(err)}`,
      );
    }
  }

  // ── Ayudas ────────────────────────────────────────────────────────────

  private async send(
    to: Recipient[],
    notice: NoticeContent,
    path: (audience: PartyRole) => string,
    now: Date,
    apart?: EmailedApart,
  ): Promise<void> {
    await this.push(to, notice, path, now, apart);
    await this.flush(
      now,
      to.map((r) => r.userId),
    );
  }

  /** Guarda el aviso de cada persona según sus preferencias, sin enviar emails. */
  private async push(
    to: Recipient[],
    notice: NoticeContent,
    path: (audience: PartyRole) => string,
    at: Date,
    apart?: EmailedApart,
  ): Promise<void> {
    if (!to.length) return;
    const prefs = await this.prefsOf(to.map((r) => r.userId));
    const rows = to
      .map((r) => {
        const own = prefs.get(r.userId)!;
        const { inApp, email } = own.topics[notice.topic];
        return {
          ...notice,
          title: clip(notice.title, 200),
          body: clip(notice.body, 500),
          userId: r.userId,
          audience: r.audience,
          path: path(r.audience),
          inApp,
          email: email && !apart?.(r, own),
        };
      })
      .filter((r) => r.inApp || r.email);
    if (rows.length) await this.notices.push(rows, at);
  }

  /**
   * A quién avisar, una vez por persona aunque tenga varios perfiles. De la
   * organización, quien lleva la boda y puede ver el tema; si no hay nadie,
   * los administradores.
   */
  private async recipients(
    w: WeddingParties,
    topic: NoticeTopic,
    opts: { audiences: PartyRole[]; except?: string; now?: Date },
  ): Promise<Recipient[]> {
    const out = new Map<string, PartyRole>();
    const add = (ids: string[], audience: PartyRole) => {
      for (const id of ids)
        if (id !== opts.except && !out.has(id)) out.set(id, audience);
    };
    if (opts.audiences.includes('PLANNER')) {
      const actors = await Promise.all(
        w.planners.map((id) => this.actors.resolve(id)),
      );
      const able = actors
        .filter(
          (a) =>
            plannerCan(a, TOPIC_AREA[topic], 'READ', w.id) &&
            (topic !== 'PAYMENT' || plannerMay(a, 'payments', w.id)),
        )
        .map((a) => a.userId);
      add(able.length ? able : await this.notices.admins(), 'PLANNER');
    }
    if (opts.audiences.includes('VENUE'))
      add(
        w.venueMembers.map((m) => m.id),
        'VENUE',
      );
    if (opts.audiences.includes('COUPLE')) add(w.couple, 'COUPLE');
    if (
      CATERER_ACCOUNTS &&
      opts.audiences.includes('CATERER') &&
      w.caterer &&
      inCatererWindow(w, opts.now ?? new Date())
    )
      add(
        w.caterer.members.map((m) => m.id),
        'CATERER',
      );
    return [...out].map(([userId, audience]) => ({ userId, audience }));
  }

  private async venueThread(
    thread: ThreadRow,
    authorId: string,
  ): Promise<Recipient[]> {
    return this.venueTeam(
      thread.includesVenue ? thread.venueId : null,
      authorId,
    );
  }

  /** Sin boda de por medio: los administradores y el equipo de la finca. */
  private async venueTeam(
    venueId: string | null,
    except?: string,
  ): Promise<Recipient[]> {
    const members = venueId ? await this.notices.venueMembers(venueId) : [];
    const out = new Map<string, PartyRole>();
    for (const id of await this.notices.admins()) out.set(id, 'PLANNER');
    for (const id of members) if (!out.has(id)) out.set(id, 'VENUE');
    if (except) out.delete(except);
    return [...out].map(([userId, audience]) => ({ userId, audience }));
  }

  /** `null` si aún no se ha entregado nada. */
  private async deliveredState(weddingId: string): Promise<Delivered | null> {
    const rows = (await this.deliveries.rows([weddingId])).filter(
      (r) => r.snapshot,
    );
    if (!rows.length) return null;
    const data = (await this.deliveries.data([weddingId])).get(weddingId)!;
    return { rows, data };
  }

  /** Lo que ha cambiado desde que lo vio el catering o, si no, la finca. */
  private async catererPending(
    state: Delivered,
    catererId: string,
  ): Promise<PendingChange[]> {
    const receipts = await this.caterers.receipts([state.rows[0].weddingId]);
    return pendingChanges(
      state,
      (kind) =>
        receipts.find((r) => r.supplierId === catererId && r.kind === kind)
          ?.snapshot,
    );
  }

  /**
   * De las entregas y de los cambios de alergias ya sale otro email: a la
   * dirección de contacto de la finca y, a cada persona del catering que los
   * quiere al momento, el de `CatererUseCases.notifyPending`.
   */
  private emailedApart(w: WeddingParties): EmailedApart {
    const contact = w.venue?.email?.trim().toLowerCase();
    const inbox = new Set(
      w.venueMembers
        .filter((m) => m.email.toLowerCase() === contact)
        .map((m) => m.id),
    );
    return (r, prefs) =>
      r.audience === 'CATERER'
        ? prefs.emailMode === 'NOW'
        : inbox.has(r.userId);
  }

  private async prefsOf(
    userIds: string[],
  ): Promise<Map<string, NoticePreferences>> {
    const saved = await this.notices.preferences(userIds);
    return new Map(
      userIds.map((id) => [id, saved.get(id) ?? withDefaults()] as const),
    );
  }

  private async nameOf(userId: string): Promise<string> {
    const user = await this.actors.findUser(userId);
    return user ? personName(user) : 'Alguien';
  }

  private async visible(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<WeddingParties> {
    const w = await this.notices.parties(weddingId);
    if (
      !w ||
      !canSeeWedding(actor, { id: weddingId, venueId: w.venue?.id ?? null })
    )
      throw new WeddingNotFoundError(weddingId);
    return w;
  }

  /** `MAGIC_LINK_*_URL` apuntan a la página de acceso: vale su origen. */
  private url(audience: PartyRole, path: string): string {
    const base =
      this.config.get<string>(
        audience === 'COUPLE'
          ? 'MAGIC_LINK_APP_URL'
          : 'MAGIC_LINK_BACKOFFICE_URL',
      ) ??
      this.config.get<string>('APP_URL') ??
      'http://localhost:3000';
    return new URL(path, base).toString();
  }

  private async safely(what: string, fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch (err) {
      this.logger.error(`No se pudo avisar (${what}): ${String(err)}`);
    }
  }
}

const day = (d: Date) => d.toISOString().slice(0, 10);

interface PendingChange {
  kind: DeliveryKind;
  changes: number;
  revision: string;
}

/**
 * Lo entregado que ha cambiado sin que lo hayan visto. `seen` es lo último que
 * vio quien pregunta; sin él, lo que sabe la finca.
 */
function pendingChanges(
  { rows, data }: Delivered,
  seen: (kind: DeliveryKind) => DeliveryFact[] | null | undefined = () => null,
): PendingChange[] {
  return DELIVERY_KINDS.flatMap((kind) => {
    const delivered = rows.find((r) => r.kind === kind)?.snapshot;
    if (!delivered) return [];
    const changes = changesOf(kind, seen(kind) ?? delivered, data);
    if (!changes.length) return [];
    const revision = hash(changes.map((c) => [c.guestId, c.before, c.after]));
    return [{ kind, changes: changes.length, revision }];
  });
}

const APPOINTMENT_STATE: Record<AppointmentStatus, string> = {
  REQUESTED: 'por confirmar',
  CONFIRMED: 'confirmada',
  DECLINED: 'rechazada',
  CANCELLED: 'cancelada',
};

const hash = (v: unknown) =>
  createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);

const deliveredKey = (weddingId: string, kind: DeliveryKind) =>
  `delivered:${weddingId}:${kind}`;
const changedKey = (weddingId: string) => `changed:${weddingId}`;
const messageKey = (threadId: string) => `message:${threadId}`;

const deliveriesPath = (weddingId: string) => (audience: PartyRole) =>
  audience === 'COUPLE'
    ? '/tabs/home/entregas'
    : audience === 'CATERER'
      ? `/catering/bodas/${weddingId}`
      : `/bodas/${weddingId}/entregas`;

const canPublish = (actor: WeddingActor, w: WeddingParties) =>
  w.venue !== null && venueRoleOf(actor, w.venue.id) === 'MANAGER';
