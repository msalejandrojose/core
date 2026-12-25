import { Inject, Injectable } from '@nestjs/common';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  actorForView,
  addDays,
  canCreateReminder,
  canEditReminder,
  canSeeReminder,
  DEFAULT_TIME_ZONE,
  localDate,
  parseReminderText,
  reminderGroup,
  zonedToUtc,
  type ReminderAudience,
  type ReminderGroup,
  type ReminderOrigin,
} from '../../domain/services/reminders';
import {
  canSeeWedding,
  plannerMay,
  weddingScopeOf,
  type WeddingActor,
  type AssistantView,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_ASSISTANT_REPOSITORY,
  type AutoItem,
  type ReminderRow,
  type WeddingAssistantRepositoryPort,
} from '../ports/wedding-assistant-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import { DeliveriesUseCases } from './deliveries.use-cases';

export interface ReminderView extends ReminderRow {
  group: ReminderGroup;
  canEdit: boolean;
}

export interface ReminderList {
  reminders: ReminderView[];
  auto: (AutoItem & { group: ReminderGroup })[];
}

export interface NewReminderInput {
  title: string;
  dueAt: Date;
  weddingId?: string | null;
  audience?: ReminderAudience;
  assigneeId?: string | null;
}

export interface ParsedReminderView {
  title: string;
  dueAt: Date;
  hasTime: boolean;
  wedding: { id: string; title: string } | null;
}

/**
 * Recordatorios propios y para otros (novios, finca), más los avisos que
 * salen solos de los datos: pagos que vencen, firmas pendientes y RSVP.
 */
@Injectable()
export class RemindersUseCases {
  constructor(
    @Inject(WEDDING_ASSISTANT_REPOSITORY)
    private readonly repo: WeddingAssistantRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    private readonly deliveries: DeliveriesUseCases,
  ) {}

  /** Actor limitado a una vista; falla si no tiene ese perfil. */
  viewActor(actor: WeddingActor, view: AssistantView): WeddingActor {
    const v = actorForView(actor, view);
    if (!v) throw new WeddingForbiddenError(`view:${view}`);
    return v;
  }

  async list(
    fullActor: WeddingActor,
    view: AssistantView,
    now = new Date(),
    timeZone = DEFAULT_TIME_ZONE,
  ): Promise<ReminderList> {
    const actor = this.viewActor(fullActor, view);
    const rows = await this.repo.listReminders({
      userId: actor.userId,
      coupleWeddingIds: actor.coupleWeddingIds,
      venueIds: actor.venues.map((v) => v.venueId),
    });
    const reminders = rows
      .filter((r) => canSeeReminder(actor, this.ref(r)))
      .map((r) => ({
        ...r,
        group: reminderGroup(r.dueAt, !!r.doneAt, now, timeZone),
        canEdit: canEditReminder(actor, this.ref(r)),
      }));
    const until = zonedToUtc(
      addDays(localDate(now, timeZone), 7),
      23,
      59,
      timeZone,
    );
    const auto =
      view === 'VENUE'
        ? []
        : (
            await Promise.all([
              this.repo.autoItems(weddingScopeOf(actor), {
                amounts: view !== 'PLANNER' || plannerMay(actor, 'payments'),
                signerId: view === 'COUPLE' ? actor.userId : null,
                now,
                until,
              }),
              this.deliveries.dueSoon(actor, until, now),
            ])
          ).flat();
    return {
      reminders,
      auto: auto.map((a) => ({
        ...a,
        group: reminderGroup(a.dueAt, false, now, timeZone),
      })),
    };
  }

  /** Frase → recordatorio sin guardar (y la boda si se nombra a la pareja). */
  async parse(
    fullActor: WeddingActor,
    view: AssistantView,
    text: string,
    now = new Date(),
    timeZone = DEFAULT_TIME_ZONE,
  ): Promise<ParsedReminderView> {
    const actor = this.viewActor(fullActor, view);
    const t = text.trim();
    if (!t) throw new WeddingInvalidError('Escribe qué quieres recordar.');
    const p = parseReminderText(t, now, timeZone);
    const weddings = await this.repo.weddings(weddingScopeOf(actor), {
      limit: 300,
    });
    const folded = fold(t);
    let wedding: { id: string; title: string } | null = null;
    if (weddings.length === 1 && view === 'COUPLE') {
      wedding = { id: weddings[0].id, title: weddings[0].title };
    } else {
      const hit = weddings.find((w) =>
        w.title
          .split(/[^\p{L}]+/u)
          .map(fold)
          .filter((n) => n.length >= 3)
          .some((n) => new RegExp(`\\b${escape(n)}\\b`).test(folded)),
      );
      if (hit) wedding = { id: hit.id, title: hit.title };
    }
    return { title: p.title, dueAt: p.dueAt, hasTime: p.hasTime, wedding };
  }

  async create(
    fullActor: WeddingActor,
    view: AssistantView,
    input: NewReminderInput,
    origin: ReminderOrigin = 'MANUAL',
  ): Promise<ReminderView> {
    const actor = this.viewActor(fullActor, view);
    const title = input.title.trim().slice(0, 200);
    if (!title) throw new WeddingInvalidError('Escribe qué quieres recordar.');
    if (Number.isNaN(input.dueAt.getTime()))
      throw new WeddingInvalidError('La fecha no es válida.');
    const audience: ReminderAudience =
      input.audience ?? (view === 'COUPLE' ? 'COUPLE' : 'ME');

    let wedding: { id: string; venueId: string | null } | null = null;
    let couple: string[] = [];
    if (input.weddingId) {
      const w = await this.weddings.findById(input.weddingId);
      wedding = w ? { id: w.id, venueId: w.venue?.id ?? null } : null;
      if (!w || !wedding || !canSeeWedding(actor, wedding))
        throw new WeddingNotFoundError(input.weddingId);
      couple = w.couple.map((c) => c.id);
    }
    const why = canCreateReminder(actor, audience, wedding);
    if (why) throw new WeddingInvalidError(why);
    if (input.assigneeId) {
      if (audience !== 'COUPLE' || !couple.includes(input.assigneeId))
        throw new WeddingInvalidError(
          'Solo se elige persona en los recordatorios para los novios.',
        );
    }
    const id = await this.repo.createReminder({
      createdById: actor.userId,
      weddingId: wedding?.id ?? null,
      title,
      dueAt: input.dueAt,
      audience,
      assigneeId: input.assigneeId ?? null,
      origin,
    });
    return this.view(actor, (await this.repo.findReminder(id))!);
  }

  async setDone(
    fullActor: WeddingActor,
    view: AssistantView,
    id: string,
    done: boolean,
    now = new Date(),
  ): Promise<ReminderView> {
    const actor = this.viewActor(fullActor, view);
    const r = await this.visible(actor, id);
    await this.repo.setReminderDone(
      id,
      done ? now : null,
      done ? actor.userId : null,
    );
    return this.view(actor, (await this.repo.findReminder(r.id))!, now);
  }

  async update(
    fullActor: WeddingActor,
    view: AssistantView,
    id: string,
    input: { title?: string; dueAt?: Date },
  ): Promise<ReminderView> {
    const actor = this.viewActor(fullActor, view);
    const r = await this.visible(actor, id);
    if (!canEditReminder(actor, this.ref(r)))
      throw new WeddingForbiddenError('reminder:update');
    const title = input.title?.trim().slice(0, 200);
    if (input.title !== undefined && !title)
      throw new WeddingInvalidError('Escribe qué quieres recordar.');
    await this.repo.updateReminder(id, { title, dueAt: input.dueAt });
    return this.view(actor, (await this.repo.findReminder(id))!);
  }

  async remove(
    fullActor: WeddingActor,
    view: AssistantView,
    id: string,
  ): Promise<void> {
    const actor = this.viewActor(fullActor, view);
    const r = await this.visible(actor, id);
    if (!canEditReminder(actor, this.ref(r)))
      throw new WeddingForbiddenError('reminder:delete');
    await this.repo.deleteReminder(id);
  }

  private async visible(actor: WeddingActor, id: string) {
    const r = await this.repo.findReminder(id);
    if (!r || !canSeeReminder(actor, this.ref(r)))
      throw new WeddingInvalidError('Ese recordatorio no existe.');
    return r;
  }

  private view(
    actor: WeddingActor,
    r: ReminderRow,
    now = new Date(),
  ): ReminderView {
    return {
      ...r,
      group: reminderGroup(r.dueAt, !!r.doneAt, now),
      canEdit: canEditReminder(actor, this.ref(r)),
    };
  }

  private ref(r: ReminderRow) {
    return {
      createdById: r.createdById,
      audience: r.audience,
      assigneeId: r.assigneeId,
      wedding: r.wedding
        ? { id: r.wedding.id, venueId: r.wedding.venueId }
        : null,
    };
  }
}

function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
