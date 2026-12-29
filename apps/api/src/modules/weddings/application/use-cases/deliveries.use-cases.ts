import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import { renderActionEmail } from '../../../iam/domain/services/action-email';
import {
  WeddingDeliveryOutdatedError,
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  canAcknowledge,
  canDeliver,
  canSetDeadlines,
  DELIVERY_KINDS,
  changesOf,
  dueDateOf,
  factsOf,
  progressOf,
  statusOf,
  type DeliveryChange,
  type DeliveryData,
  type DeliveryFact,
  type DeliveryKind,
  type DeliveryProgress,
  type DeliveryStatus,
} from '../../domain/services/deliveries';
import { people } from '../../domain/services/history';
import { DELIVERY_NAME } from '../../domain/services/notices';
import {
  canSeeDiets,
  canSeeGuests,
  MAX_MESSAGE,
  messageAroundLink,
  whatsappNumber,
} from '../../domain/services/guests';
import { actorForView, localDate } from '../../domain/services/reminders';
import {
  canSeeWedding,
  plannerCan,
  weddingScopeOf,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import type { AutoItem } from '../ports/wedding-assistant-repository.port';
import {
  WEDDING_DELIVERY_REPOSITORY,
  type DeliveryRow,
  type DeliveryWedding,
  type WeddingDeliveryRepositoryPort,
} from '../ports/wedding-delivery-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingDetail,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import {
  WEDDING_VENUE_REPOSITORY,
  type WeddingVenueRepositoryPort,
} from '../ports/wedding-venue-repository.port';
import { HistoryUseCases } from './history.use-cases';
import { NoticesUseCases } from './notices.use-cases';

/** Bodas del panel: las de los próximos cuatro meses. */
const OVERVIEW_DAYS = 120;
const OVERVIEW_LIMIT = 30;
/** Entre dos avisos de la misma boda, para no llenar el correo de la finca. */
const NOTICE_GAP_MS = 3600_000;

export interface DeliveryView {
  kind: DeliveryKind;
  status: DeliveryStatus;
  dueDate: string | null;
  /** La fecha la puso alguien; si no, sale de la fecha de la boda. */
  customDueDate: boolean;
  /** La que tocaría por la fecha de la boda. */
  defaultDueDate: string | null;
  progress: DeliveryProgress;
  deliveredAt: Date | null;
  deliveredBy: string | null;
  acknowledgedAt: Date | null;
  acknowledgedBy: string | null;
  /** Ya se entregó una vez, y la han reabierto para cambiar algo. */
  reopened: boolean;
  /** Cambios que la finca aún no ha dado por vistos, también si se reabre. */
  changes: DeliveryChange[];
  /** Huella de lo que se está viendo, para dar por visto solo eso. */
  revision: string;
}

export interface DeliveriesView {
  weddingDate: Date | null;
  venueName: string | null;
  canDeliver: boolean;
  canSetDeadlines: boolean;
  canAcknowledge: boolean;
  /** No puede ver las alergias: los cambios de alergias no vienen. */
  dietsHidden: boolean;
  items: DeliveryView[];
}

export interface DeliveriesOverviewItem {
  wedding: DeliveryWedding;
  items: {
    kind: DeliveryKind;
    status: DeliveryStatus;
    dueDate: string | null;
    reopened: boolean;
    changes: number;
    /** Personas de las que aún no se sabe. */
    missing: number;
  }[];
}

/** Mensaje para los novios con lo que les falta por entregar. */
export interface DeliveryReminder {
  /** Qué falta. Vacío si ya está todo entregado. */
  pending: DeliveryKind[];
  text: string;
  people: {
    name: string;
    email: string | null;
    /** Móvil listo para `wa.me`. */
    whatsapp: string | null;
  }[];
}

export const KIND_NAME: Record<DeliveryKind, string> = {
  GUESTS: 'invitados',
  MENUS: 'menús',
  ALLERGIES: 'alergias',
  TABLES: 'mesas',
};

export const KIND_WITH_ARTICLE: Record<DeliveryKind, string> = {
  GUESTS: 'la lista de invitados',
  MENUS: 'el reparto de menús',
  ALLERGIES: 'la lista de alergias y dietas',
  TABLES: 'el plano de mesas',
};

export const revisionOf = (facts: DeliveryFact[]) =>
  createHash('sha256')
    .update(JSON.stringify(facts.map((f) => [f.key, f.label, f.value])))
    .digest('hex')
    .slice(0, 16);

/** "2026-12-05" → "5 dic 2026". */
const shortDate = (date: string | null) =>
  date
    ? new Date(date).toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'Sin plazo';

/** "2026-12-05" → "5 de diciembre". */
const dayMonth = (date: string) =>
  new Date(date).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });

/** Lo que los novios cierran para la finca, y qué cambia después. */
@Injectable()
export class DeliveriesUseCases {
  private readonly logger = new Logger(DeliveriesUseCases.name);

  constructor(
    @Inject(WEDDING_DELIVERY_REPOSITORY)
    private readonly deliveries: WeddingDeliveryRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_VENUE_REPOSITORY)
    private readonly venues: WeddingVenueRepositoryPort,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    private readonly config: ConfigService,
    private readonly history: HistoryUseCases,
    private readonly notices: NoticesUseCases,
  ) {}

  async view(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<DeliveriesView> {
    return this.build(actor, await this.visible(actor, weddingId), now);
  }

  /** Cómo van las próximas bodas, para la organización o para la finca. */
  async overview(
    fullActor: WeddingActor,
    view: 'PLANNER' | 'VENUE',
    now = new Date(),
  ): Promise<DeliveriesOverviewItem[]> {
    const actor = actorForView(fullActor, view);
    if (!actor || (view === 'PLANNER' && !plannerCan(actor, 'guests', 'READ')))
      throw new WeddingForbiddenError('deliveries.read');
    return this.upcoming(actor, now);
  }

  /** Para los recordatorios: por boda, uno con lo atrasado y otro con lo que vence. */
  async dueSoon(
    actor: WeddingActor,
    until: Date,
    now = new Date(),
  ): Promise<AutoItem[]> {
    const limit = localDate(until);
    const out: AutoItem[] = [];
    for (const { wedding, items } of await this.upcoming(actor, now)) {
      if (!canDeliver(actor, wedding.id)) continue;
      const due = items
        .filter((i) => i.status === 'TODO' || i.status === 'LATE')
        .filter((i) => i.dueDate !== null && i.dueDate <= limit)
        .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
      for (const status of ['LATE', 'TODO'] as const) {
        const some = due.filter((i) => i.status === status);
        if (!some.length) continue;
        const names = some.map((i) => KIND_NAME[i.kind]);
        const last = names.pop()!;
        out.push({
          key: `delivery:${status}:${wedding.id}`,
          kind: 'DELIVERY',
          title: `Entregar a la finca: ${names.length ? `${names.join(', ')} y ${last}` : last}`,
          dueAt: new Date(new Date(some[0].dueDate!).getTime() + 9 * 3600_000),
          wedding: { id: wedding.id, title: wedding.title },
        });
      }
    }
    return out;
  }

  private async upcoming(
    actor: WeddingActor,
    now: Date,
  ): Promise<DeliveriesOverviewItem[]> {
    const from = new Date(localDate(now));
    const weddings = await this.deliveries.upcoming(
      weddingScopeOf(actor),
      from,
      new Date(from.getTime() + OVERVIEW_DAYS * 86_400_000),
      OVERVIEW_LIMIT,
    );
    if (!weddings.length) return [];
    const ids = weddings.map((w) => w.id);
    const [rows, data] = await Promise.all([
      this.deliveries.rows(ids),
      this.deliveries.data(ids),
    ]);
    return weddings.map((wedding) => ({
      wedding,
      items: DELIVERY_KINDS.map((kind) => {
        const d = this.present(
          kind,
          rows.find((r) => r.weddingId === wedding.id && r.kind === kind),
          data.get(wedding.id)!,
          wedding.date,
          now,
        );
        return {
          kind,
          status: d.status,
          dueDate: d.dueDate,
          reopened: d.reopened,
          changes: d.changes.length,
          missing: d.progress.missing,
        };
      }),
    }));
  }

  async setDueDate(
    actor: WeddingActor,
    weddingId: string,
    kind: DeliveryKind,
    dueDate: Date | null,
    now = new Date(),
  ): Promise<DeliveriesView> {
    const wedding = await this.visible(actor, weddingId);
    if (!canSetDeadlines(actor, this.ref(wedding)))
      throw new WeddingForbiddenError('deliveries.deadline');
    if (dueDate && wedding.date && dueDate > wedding.date)
      throw new WeddingInvalidError(
        'La fecha límite tiene que ser antes de la boda.',
      );
    if (dueDate && dueDate.toISOString().slice(0, 10) < localDate(now))
      throw new WeddingInvalidError('Esa fecha ya ha pasado.');
    const previous = (await this.deliveries.rows([weddingId])).find(
      (r) => r.kind === kind,
    );
    const dueText = (custom: Date | null) =>
      shortDate(dueDateOf(kind, custom, wedding.date));
    await this.deliveries.setDueDate(weddingId, kind, dueDate);
    const [was, is] = [dueText(previous?.dueDate ?? null), dueText(dueDate)];
    if (was !== is)
      await this.history.record({ actor }, weddingId, [
        {
          section: 'DELIVERIES',
          action: `cambió el plazo de ${DELIVERY_NAME[kind]}`,
          before: was,
          after: is,
        },
      ]);
    return this.build(actor, wedding, now);
  }

  /** Lo que se les diría a los novios, para verlo y cambiarlo antes. */
  async reminder(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<DeliveryReminder> {
    const wedding = await this.remindable(actor, weddingId);
    const { items } = await this.build(actor, wedding, now);
    const pending = items.filter((i) => !i.deliveredAt);
    const today = localDate(now);
    const list = pending.map((i) => {
      const when = i.dueDate && dayMonth(i.dueDate);
      return `· ${KIND_WITH_ARTICLE[i.kind]}${
        !when
          ? ''
          : i.dueDate! < today
            ? ` (era para el ${when})`
            : `, hasta el ${when}`
      }`;
    });
    return {
      pending: pending.map((i) => i.kind),
      text: `¡Hola, ${wedding.partnerAName} y ${wedding.partnerBName}! ¿Cómo vais con los preparativos?

Para tenerlo todo listo${wedding.venue ? ` en ${wedding.venue.name}` : ''} nos falta que nos paséis:
${list.join('\n')}

Lo podéis hacer desde vuestra app, en Entregas:
${this.appUrl('/tabs/home/entregas')}

Si os atascáis con algo, decídnoslo y lo vemos juntos.`,
      people: [
        {
          name: wedding.partnerAName,
          email: wedding.contactEmail,
          whatsapp: whatsappNumber(wedding.contactPhone),
        },
        {
          name: wedding.partnerBName,
          email: wedding.partnerBEmail,
          whatsapp: whatsappNumber(wedding.partnerBPhone),
        },
      ],
    };
  }

  /** Les manda el mensaje por email, tal como lo han dejado. */
  async remind(
    actor: WeddingActor,
    weddingId: string,
    message: string,
  ): Promise<void> {
    const wedding = await this.remindable(actor, weddingId);
    const text = message.trim();
    if (!text)
      throw new WeddingInvalidError('Escribe el mensaje antes de enviarlo.');
    if (text.length > MAX_MESSAGE)
      throw new WeddingInvalidError(
        `El mensaje es muy largo: como mucho, ${MAX_MESSAGE} caracteres.`,
      );
    const to = new Set(
      [wedding.contactEmail, wedding.partnerBEmail].flatMap((e) =>
        e ? [e.toLowerCase()] : [],
      ),
    );
    if (!to.size)
      throw new WeddingInvalidError(
        'La boda no tiene el email de ninguno de los dos.',
      );
    const url = this.appUrl('/tabs/home/entregas');
    const { before, after } = messageAroundLink(text, url);
    for (const email of to)
      await this.mailer.send({
        to: email,
        subject: 'Lo que nos falta para vuestra boda',
        html: renderActionEmail({
          title: 'Lo que nos falta para vuestra boda',
          intro: before,
          outro: after,
          cta: 'Abrir las entregas',
          url,
        }),
        text,
      });
    await this.history.record({ actor }, weddingId, [
      {
        section: 'DELIVERIES',
        action: 'recordó a los novios lo que falta por entregar',
      },
    ]);
  }

  /** Se puede entregar con cosas sin resolver: la finca verá cuántas faltan. */
  async deliver(
    actor: WeddingActor,
    weddingId: string,
    kind: DeliveryKind,
    now = new Date(),
  ): Promise<DeliveriesView> {
    const wedding = await this.deliverable(actor, weddingId);
    const [rows, data] = await Promise.all([
      this.deliveries.rows([weddingId]),
      this.dataOf(weddingId),
    ]);
    const before = rows.find((r) => r.kind === kind);
    const { done, total, missing } = progressOf(kind, data);
    if (total === 0)
      throw new WeddingInvalidError(
        'Todavía no hay invitados. Añadidlos antes de entregar.',
      );
    const facts = factsOf(kind, data);
    // Sin alergias también es una respuesta; sin menús ni mesas, no.
    if (done === 0 && (kind === 'MENUS' || kind === 'TABLES'))
      throw new WeddingInvalidError(
        kind === 'MENUS'
          ? 'Nadie tiene menú todavía.'
          : 'Nadie tiene mesa todavía.',
      );
    await this.deliveries.deliver(weddingId, kind, actor.userId, facts, now);
    // Si ya estaba entregado (doble clic), la finca ya tiene su aviso.
    if (!before?.deliveredAt) {
      await this.history.record({ actor }, weddingId, [
        {
          section: 'DELIVERIES',
          kind: 'DELIVERY',
          action: `entregó ${DELIVERY_NAME[kind]}`,
          before: before?.snapshot ? 'Reabierto' : 'Pendiente',
          after: missing
            ? `Entregado, con ${people(missing)} por resolver`
            : 'Entregado',
        },
      ]);
      await this.notifyDelivered(
        wedding,
        kind,
        missing,
        !!before?.snapshot,
        now,
      );
      await this.notices.delivered(actor, weddingId, kind, missing, now);
    }
    return this.build(actor, wedding, now);
  }

  async reopen(
    actor: WeddingActor,
    weddingId: string,
    kind: DeliveryKind,
  ): Promise<DeliveriesView> {
    const wedding = await this.deliverable(actor, weddingId);
    const open = !(await this.deliveries.rows([weddingId])).find(
      (r) => r.kind === kind,
    )?.deliveredAt;
    await this.deliveries.reopen(weddingId, kind);
    if (!open)
      await this.history.record({ actor }, weddingId, [
        {
          section: 'DELIVERIES',
          action: `reabrió ${DELIVERY_NAME[kind]}`,
          before: 'Entregado',
          after: 'Reabierto',
        },
      ]);
    return this.build(actor, wedding, new Date());
  }

  /**
   * La finca da por vistos los cambios que tiene delante. Si mientras tanto ha
   * cambiado algo más, no se marca: tiene que verlo antes.
   */
  async acknowledge(
    actor: WeddingActor,
    weddingId: string,
    kind: DeliveryKind,
    revision: string,
    now = new Date(),
  ): Promise<DeliveriesView> {
    const wedding = await this.visible(actor, weddingId);
    if (!canAcknowledge(actor, this.ref(wedding)))
      throw new WeddingForbiddenError('deliveries.acknowledge');
    const facts = factsOf(kind, await this.dataOf(weddingId));
    if (revisionOf(facts) !== revision)
      throw new WeddingDeliveryOutdatedError();
    await this.deliveries.acknowledge(
      weddingId,
      kind,
      actor.userId,
      facts,
      now,
    );
    await this.history.record({ actor }, weddingId, [
      {
        section: 'DELIVERIES',
        action: `dio por vistos los cambios en ${DELIVERY_NAME[kind]}`,
      },
    ]);
    await this.notices.acknowledged(weddingId, now);
    return this.build(actor, wedding, now);
  }

  /**
   * Tras tocar invitados: si las alergias ya se entregaron alguna vez y han
   * cambiado, un email a la finca, sin nombres ni alergias. Si luego cambia
   * algo más, otro, como mucho uno por hora: lo que quede dentro de esa hora lo
   * recoge `notifyPending`. Nunca hace fallar lo que lo ha provocado.
   */
  async guestsChanged(weddingId: string, now = new Date()): Promise<void> {
    const kind = 'ALLERGIES';
    try {
      const row = (await this.deliveries.rows([weddingId])).find(
        (r) => r.kind === kind,
      );
      if (!row?.snapshot) return;
      const last = row.changeNotifiedAt;
      if (last && now.getTime() - last.getTime() < NOTICE_GAP_MS) return;
      const data = await this.dataOf(weddingId);
      const revision = revisionOf(factsOf(kind, data));
      if (row.notifiedRevision === revision) return;
      if (!changesOf(kind, row.snapshot, data).length) return;
      const wedding = await this.weddings.findById(weddingId);
      if (!wedding?.venue || wedding.status === 'CANCELLED') return;
      if (wedding.date && localDate(now) > localDate(wedding.date)) return;
      const venue = await this.venues.findById(wedding.venue.id);
      if (!venue?.email) return;
      const claimed = await this.deliveries.claimChangeNotice(
        weddingId,
        kind,
        last,
        { at: now, revision },
      );
      if (!claimed) return;
      const intro = `Han cambiado las alergias de ${wedding.title} después de entregarlas. Entra para ver qué ha cambiado y avisar a cocina.`;
      const url = this.backofficeUrl(`/bodas/${weddingId}/entregas`);
      try {
        await this.mailer.send({
          to: venue.email,
          subject: `Cambios en las alergias: ${wedding.title}`,
          html: renderActionEmail({
            title: 'Han cambiado las alergias',
            intro,
            cta: 'Ver los cambios',
            url,
          }),
          text: `${intro}\n${url}`,
        });
      } catch (err) {
        await this.deliveries.setChangeNotice(weddingId, kind, {
          at: last,
          revision: row.notifiedRevision,
        });
        throw err;
      }
    } catch (err) {
      this.logger.error(
        `No se pudo avisar de cambios en las alergias de ${weddingId}: ${String(err)}`,
      );
    }
  }

  /**
   * Email a la finca al entregar, sin nombres ni datos de salud. Si no se puede
   * mandar, la entrega vale igual: la finca la ve en su panel.
   */
  private async notifyDelivered(
    wedding: WeddingDetail,
    kind: DeliveryKind,
    missing: number,
    again: boolean,
    now: Date,
  ): Promise<void> {
    try {
      if (!wedding.venue) return;
      if (wedding.date && localDate(now) > localDate(wedding.date)) return;
      const venue = await this.venues.findById(wedding.venue.id);
      if (!venue?.email) return;
      const what = KIND_WITH_ARTICLE[kind];
      const intro = [
        again
          ? `Se ha vuelto a entregar ${what} de ${wedding.title}. En las entregas veréis lo que haya cambiado.`
          : `Ya tenéis ${what} de ${wedding.title}.`,
        missing === 1
          ? 'Falta 1 persona por resolver.'
          : missing > 1
            ? `Faltan ${missing} personas por resolver.`
            : null,
      ]
        .filter(Boolean)
        .join(' ');
      const url = this.backofficeUrl(`/bodas/${wedding.id}/entregas`);
      await this.mailer.send({
        to: venue.email,
        subject: `${again ? 'Actualización' : 'Entrega'} de ${KIND_NAME[kind]}: ${wedding.title}`,
        html: renderActionEmail({
          title: again ? 'Entrega actualizada' : 'Nueva entrega',
          intro,
          cta: 'Ver la entrega',
          url,
        }),
        text: `${intro}\n${url}`,
      });
    } catch (err) {
      this.logger.error(
        `No se pudo avisar de la entrega ${kind} de ${wedding.id}: ${String(err)}`,
      );
    }
  }

  /** Repaso periódico: avisos que quedaron en espera o que fallaron. */
  async notifyPending(now = new Date()): Promise<void> {
    const ids = await this.deliveries.watched(
      'ALLERGIES',
      new Date(localDate(now)),
    );
    for (const id of ids) await this.guestsChanged(id, now);
  }

  // ── Helpers ───────────────────────────────────────────────────────────

  private async build(
    actor: WeddingActor,
    wedding: WeddingDetail,
    now: Date,
  ): Promise<DeliveriesView> {
    const [rows, data] = await Promise.all([
      this.deliveries.rows([wedding.id]),
      this.dataOf(wedding.id),
    ]);
    const ref = this.ref(wedding);
    const active = wedding.status !== 'CANCELLED';
    const diets = canSeeDiets(actor, ref);
    return {
      weddingDate: wedding.date,
      venueName: wedding.venue?.name ?? null,
      canDeliver: active && canDeliver(actor, wedding.id),
      canSetDeadlines: active && canSetDeadlines(actor, ref),
      canAcknowledge: canAcknowledge(actor, ref),
      dietsHidden: !diets,
      items: DELIVERY_KINDS.map((kind) => {
        const item = this.present(
          kind,
          rows.find((r) => r.kind === kind),
          data,
          wedding.date,
          now,
        );
        if (diets) return item;
        return {
          ...item,
          changes:
            kind === 'ALLERGIES'
              ? []
              : item.changes.map((c) => ({ ...c, diet: null })),
        };
      }),
    };
  }

  private present(
    kind: DeliveryKind,
    row: DeliveryRow | undefined,
    data: DeliveryData,
    weddingDate: Date | null,
    now: Date,
  ): DeliveryView {
    const facts = factsOf(kind, data);
    const deliveredAt = row?.deliveredAt ?? null;
    const changes = row?.snapshot ? changesOf(kind, row.snapshot, data) : [];
    const dueDate = dueDateOf(kind, row?.dueDate ?? null, weddingDate);
    // Pasada la boda ya no hay nada que reclamar.
    const over =
      weddingDate !== null &&
      localDate(now) > weddingDate.toISOString().slice(0, 10);
    return {
      kind,
      status: statusOf(
        {
          deliveredAt,
          dueDate: over ? null : dueDate,
          changes: changes.length,
        },
        now,
      ),
      dueDate,
      customDueDate: !!row?.dueDate,
      defaultDueDate: dueDateOf(kind, null, weddingDate),
      progress: progressOf(kind, data),
      deliveredAt,
      deliveredBy: row?.deliveredBy ?? null,
      acknowledgedAt: row?.acknowledgedAt ?? null,
      acknowledgedBy: row?.acknowledgedBy ?? null,
      reopened: !deliveredAt && !!row?.snapshot,
      changes,
      revision: revisionOf(facts),
    };
  }

  private async dataOf(weddingId: string): Promise<DeliveryData> {
    return (await this.deliveries.data([weddingId])).get(weddingId)!;
  }

  private ref(w: WeddingDetail) {
    return { id: w.id, venueId: w.venue?.id ?? null };
  }

  /** `MAGIC_LINK_BACKOFFICE_URL` apunta a la página de acceso: vale su origen. */
  private backofficeUrl(path: string): string {
    const base =
      this.config.get<string>('MAGIC_LINK_BACKOFFICE_URL') ??
      this.config.get<string>('APP_URL') ??
      'http://localhost:3000';
    return new URL(path, base).toString();
  }

  private appUrl(path: string): string {
    const base =
      this.config.get<string>('MAGIC_LINK_APP_URL') ??
      this.config.get<string>('APP_URL') ??
      'http://localhost:3000';
    return new URL(path, base).toString();
  }

  /** La organización o la gerencia de la finca, las que ponen los plazos. */
  private async remindable(actor: WeddingActor, weddingId: string) {
    const wedding = await this.visible(actor, weddingId);
    if (!canSetDeadlines(actor, this.ref(wedding)))
      throw new WeddingForbiddenError('deliveries.remind');
    if (wedding.status === 'CANCELLED')
      throw new WeddingInvalidError('Esta boda está cancelada.');
    return wedding;
  }

  private async deliverable(actor: WeddingActor, weddingId: string) {
    const wedding = await this.visible(actor, weddingId);
    if (!canDeliver(actor, weddingId))
      throw new WeddingForbiddenError('deliveries.deliver');
    if (wedding.status === 'CANCELLED')
      throw new WeddingInvalidError('Esta boda está cancelada.');
    return wedding;
  }

  private async visible(actor: WeddingActor, weddingId: string) {
    const wedding = await this.weddings.findById(weddingId);
    if (!wedding || !canSeeWedding(actor, this.ref(wedding)))
      throw new WeddingNotFoundError(weddingId);
    if (!canSeeGuests(actor, this.ref(wedding)))
      throw new WeddingForbiddenError('deliveries.read');
    return wedding;
  }
}
