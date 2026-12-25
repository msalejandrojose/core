import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  WeddingDayLinkNotFoundError,
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  applyChange,
  canRunDay,
  dayWindow,
  expectedEnd,
  expectedStart,
  isOpen,
  planAction,
  stateOf,
  trustedTime,
  type DayActionType,
  type DayState,
} from '../../domain/services/day';
import {
  canEditTimeline,
  canSeeTimelineItem,
  type WeddingRef,
} from '../../domain/services/planning';
import {
  canSeeWedding,
  plannerCan,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_DAY_REPOSITORY,
  type DayEvent,
  type DayItem,
  type DayLink,
  type WeddingDayRepositoryPort,
} from '../ports/wedding-day-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import { supplierDayUrl } from './day.links';
import { MusicUseCases, type SupplierMusic } from './music.use-cases';

const EVENTS_SHOWN = 20;
/** El enlace del proveedor deja de valer dos días después de la boda. */
const LINK_GRACE_MS = 3 * 86_400_000;

export interface DayItemView extends DayItem {
  state: DayState;
  expectedStartsAt: Date;
  expectedEndsAt: Date | null;
}

export interface DaySupplierView {
  id: string;
  name: string;
  /** Solo para el equipo organizador. */
  phone: string | null;
  arrivedAt: Date | null;
  /** Enlace para compartir; `null` si no se ha creado o no puede verlo. */
  url: string | null;
}

export interface DayView {
  now: Date;
  /** Dentro del día (con un margen de 24 h): se puede marcar. */
  open: boolean;
  opensAt: Date | null;
  canRun: boolean;
  canDelay: boolean;
  canShare: boolean;
  items: DayItemView[];
  suppliers: DaySupplierView[];
  events: DayEvent[];
}

export interface DayActionInput {
  /** Lo genera el dispositivo; reenviarlo no repite la acción. */
  id: string;
  type: DayActionType;
  itemId: string;
  minutes?: number | null;
  at: string;
}

export interface DayActionsResult {
  day: DayView;
  rejected: { id: string; reason: string }[];
}

export interface SupplierDayView {
  now: Date;
  open: boolean;
  supplierName: string;
  arrivedAt: Date | null;
  wedding: {
    title: string;
    date: Date | null;
    venueName: string | null;
    venueCity: string | null;
  };
  items: {
    id: string;
    title: string;
    /** Solo de los suyos. */
    description: string | null;
    place: string | null;
    mine: boolean;
    state: DayState;
    plannedStartsAt: Date;
    expectedStartsAt: Date;
    expectedEndsAt: Date | null;
  }[];
  /** `null` si no pone música. */
  music: SupplierMusic | null;
}

/** El día de la boda en directo, para el equipo, la finca, los novios y los proveedores. */
@Injectable()
export class DayUseCases {
  constructor(
    @Inject(WEDDING_DAY_REPOSITORY)
    private readonly day: WeddingDayRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    private readonly music: MusicUseCases,
    private readonly config: ConfigService,
  ) {}

  async view(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<DayView> {
    const ref = await this.visible(actor, weddingId);
    return this.build(actor, ref, now);
  }

  /**
   * Aplica en orden lo que ha marcado un dispositivo (puede llegar de golpe al
   * recuperar la cobertura). Lo que ya no encaja se devuelve en `rejected` sin
   * parar el resto.
   */
  async act(
    actor: WeddingActor,
    weddingId: string,
    actions: DayActionInput[],
    now = new Date(),
  ): Promise<DayActionsResult> {
    const ref = await this.visible(actor, weddingId);
    if (!canRunDay(actor, ref)) throw new WeddingForbiddenError('day.run');
    const canDelay = canEditTimeline(actor, ref);
    let items = await this.day.items(weddingId);
    const rejected: DayActionsResult['rejected'] = [];
    for (const a of actions) {
      const at = trustedTime(new Date(a.at), now);
      if (a.type === 'DELAY' && !canDelay) {
        rejected.push({
          id: a.id,
          reason: 'Solo la organización o la gerencia mueven las horas.',
        });
        continue;
      }
      if (!isOpen(items, at)) {
        rejected.push({
          id: a.id,
          reason: 'El directo se abre un día antes de la boda.',
        });
        continue;
      }
      const plan = planAction(items, { ...a, at });
      if (!plan.ok) {
        rejected.push({ id: a.id, reason: plan.reason });
        continue;
      }
      if (!plan.change) continue;
      const applied = await this.day.record(
        weddingId,
        {
          id: a.id,
          type: a.type,
          itemId: a.itemId,
          supplierId: null,
          userId: actor.userId,
          label: items.find((i) => i.id === a.itemId)!.title,
          minutes: a.type === 'DELAY' ? (a.minutes ?? null) : null,
          at,
        },
        plan.change,
      );
      if (applied) items = applyChange(items, plan.change);
    }
    return { day: await this.build(actor, ref, now), rejected };
  }

  /** Crea el enlace de un proveedor, o uno nuevo que anula el anterior. */
  async createLink(
    actor: WeddingActor,
    weddingId: string,
    supplierId: string,
    now = new Date(),
  ): Promise<DayView> {
    const ref = await this.visible(actor, weddingId);
    if (!canEditTimeline(actor, ref))
      throw new WeddingForbiddenError('day.share');
    const items = await this.day.items(weddingId);
    if (!items.some((i) => i.supplier?.id === supplierId))
      throw new WeddingInvalidError(
        'Ese proveedor no sale en el cronograma. Asígnale antes un momento.',
      );
    await this.day.setLink(
      weddingId,
      supplierId,
      randomBytes(24).toString('base64url'),
    );
    return this.build(actor, ref, now);
  }

  // ── Proveedor, con su enlace ───────────────────────────────────────────

  /** Con `peek` lo mira la organización: no cuenta como que lo ha abierto. */
  async supplierView(
    token: string,
    opts: { peek?: boolean } = {},
    now = new Date(),
  ): Promise<SupplierDayView> {
    const link = await this.link(token, now);
    if (!opts.peek && !link.openedAt) await this.day.markOpened(link.id, now);
    return this.supplierDay(link, now);
  }

  /** El DJ marca si una canción ya ha sonado. */
  async supplierPlayed(
    token: string,
    input: { songId: string; played: boolean },
    now = new Date(),
  ): Promise<SupplierDayView> {
    const link = await this.link(token, now);
    await this.music.played(
      link.weddingId,
      link.supplier.id,
      input.songId,
      input.played,
      now,
    );
    return this.supplierDay(link, now);
  }

  async supplierArrived(
    token: string,
    input: { id: string; at: string },
    now = new Date(),
  ): Promise<SupplierDayView> {
    const link = await this.link(token, now);
    if (!link.arrivedAt) {
      const at = trustedTime(new Date(input.at), now);
      if (!isOpen(await this.day.items(link.weddingId), at))
        throw new WeddingInvalidError(
          'Podrás avisar de tu llegada el día de la boda.',
        );
      await this.day.markArrived(link, input.id, at);
    }
    return this.supplierDay(await this.link(token, now), now);
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private async link(token: string, now: Date): Promise<DayLink> {
    const link = token ? await this.day.findLink(token) : null;
    if (!link || link.wedding.cancelled)
      throw new WeddingDayLinkNotFoundError();
    const { date } = link.wedding;
    if (date && now.getTime() > date.getTime() + LINK_GRACE_MS)
      throw new WeddingDayLinkNotFoundError();
    return link;
  }

  private async supplierDay(
    link: DayLink,
    now: Date,
  ): Promise<SupplierDayView> {
    const [all, music] = await Promise.all([
      this.day.items(link.weddingId),
      this.music.forSupplier(link.weddingId, link.supplier.id),
    ]);
    const { title, date, venue } = link.wedding;
    return {
      now,
      open: isOpen(all, now),
      supplierName: link.supplier.name,
      arrivedAt: link.arrivedAt,
      wedding: {
        title,
        date,
        venueName: venue?.name ?? null,
        venueCity: venue?.city ?? null,
      },
      // Los momentos ocultos a los novios (sorpresas) solo los ve quien los hace.
      items: byExpected(
        all.filter(
          (i) => i.visibleToCouple || i.supplier?.id === link.supplier.id,
        ),
      ).map((i) => {
        const mine = i.supplier?.id === link.supplier.id;
        return {
          id: i.id,
          title: i.title,
          description: mine ? i.description : null,
          place: i.space?.name ?? i.location,
          mine,
          state: stateOf(i, now),
          plannedStartsAt: i.startsAt,
          expectedStartsAt: expectedStart(i),
          expectedEndsAt: expectedEnd(i),
        };
      }),
      music,
    };
  }

  private async build(
    actor: WeddingActor,
    ref: WeddingRef,
    now: Date,
  ): Promise<DayView> {
    const team =
      canRunDay(actor, ref) || plannerCan(actor, 'weddings', 'READ', ref.id);
    const [all, suppliers, events] = await Promise.all([
      this.day.items(ref.id),
      team ? this.day.suppliers(ref.id) : Promise.resolve([]),
      team ? this.day.events(ref.id, EVENTS_SHOWN) : Promise.resolve([]),
    ]);
    const canEdit = canEditTimeline(actor, ref);
    const planner = plannerCan(actor, 'weddings', 'READ', ref.id);
    return {
      now,
      open: isOpen(all, now),
      opensAt: dayWindow(all)?.from ?? null,
      canRun: canRunDay(actor, ref),
      canDelay: canEdit,
      canShare: canEdit,
      items: byExpected(
        all.filter((i) => canSeeTimelineItem(actor, ref, i)),
      ).map((i) => ({
        ...i,
        state: stateOf(i, now),
        expectedStartsAt: expectedStart(i),
        expectedEndsAt: expectedEnd(i),
      })),
      suppliers: suppliers.map((s) => ({
        id: s.id,
        name: s.name,
        phone: planner ? s.phone : null,
        arrivedAt: s.arrivedAt,
        url: canEdit && s.token ? supplierDayUrl(this.config, s.token) : null,
      })),
      events,
    };
  }

  private async visible(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<WeddingRef> {
    const wedding = await this.weddings.findById(weddingId);
    const ref = { id: weddingId, venueId: wedding?.venue?.id ?? null };
    if (!wedding || !canSeeWedding(actor, ref))
      throw new WeddingNotFoundError(weddingId);
    return ref;
  }
}

/** Por hora prevista. No usa la hora real: la lista no salta al marcar un inicio. */
function byExpected<T extends DayItem>(items: T[]): T[] {
  const at = (i: T) => i.startsAt.getTime() + i.delayMin * 60_000;
  return [...items].sort((a, b) => at(a) - at(b));
}
