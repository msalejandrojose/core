import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import { renderActionEmail } from '../../../iam/domain/services/action-email';
import { MagicLinkUseCase } from '../../../iam/application/use-cases/magic-link.use-case';
import {
  WeddingDeliveryOutdatedError,
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import { CATERER_ACCOUNTS } from '../../domain/services/active-roles';
import {
  catererCanOpen,
  catererSection,
  type CatererSectionStatus,
} from '../../domain/services/caterer';
import {
  changesOf,
  DELIVERY_KINDS,
  dueDateOf,
  factsOf,
  progressOf,
  type DeliveryChange,
  type DeliveryData,
  type DeliveryKind,
} from '../../domain/services/deliveries';
import { DELIVERY_NAME } from '../../domain/services/notices';
import { localDate } from '../../domain/services/reminders';
import {
  plannerCan,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_CATERER_REPOSITORY,
  type Caterer,
  type CatererMember,
  type CatererReceipt,
  type CatererRef,
  type CatererWedding,
  type WeddingCatererRepositoryPort,
} from '../ports/wedding-caterer-repository.port';
import {
  WEDDING_CATERING_REPOSITORY,
  type WeddingCateringRepositoryPort,
} from '../ports/wedding-catering-repository.port';
import {
  WEDDING_DELIVERY_REPOSITORY,
  type DeliveryRow,
  type WeddingDeliveryRepositoryPort,
} from '../ports/wedding-delivery-repository.port';
import {
  WEDDING_PLANNING_REPOSITORY,
  type WeddingPlanningRepositoryPort,
} from '../ports/wedding-planning-repository.port';
import {
  WEDDING_TEAM_REPOSITORY,
  type WeddingTeamRepositoryPort,
} from '../ports/wedding-team-repository.port';
import { isTeamRole } from '../../domain/services/team';
import { CateringUseCases, type KitchenSheet } from './catering.use-cases';
import { HistoryUseCases } from './history.use-cases';
import { NoticesUseCases } from './notices.use-cases';
import {
  KIND_NAME,
  KIND_WITH_ARTICLE,
  revisionOf,
} from './deliveries.use-cases';
import type { SeatingView } from './seating.use-cases';
import { WeddingActorResolver } from './wedding-actor.resolver';

const OVERVIEW_LIMIT = 60;
/** Entre dos avisos de la misma boda, para no llenar el correo del catering. */
const NOTICE_GAP_MS = 3600_000;

export interface CatererMemberInput {
  email: string;
  firstName: string | null;
  lastName: string | null;
}

export interface Headcount {
  attending: number;
  pending: number;
  children: number;
  babies: number;
}

export interface CatererSectionView {
  kind: DeliveryKind;
  status: CatererSectionStatus;
  /** Entregada, y los novios la están cambiando. */
  reopened: boolean;
  /** Para cuándo tiene que llegar, si aún no ha llegado. */
  dueDate: string | null;
  deliveredAt: Date | null;
  seenAt: Date | null;
  seenBy: string | null;
  /** Personas de las que aún no se sabe. */
  missing: number;
  /** Lo que ha cambiado desde que lo vio. */
  changes: DeliveryChange[];
  /** Huella de lo que se está viendo, para dar por visto solo eso. */
  revision: string;
}

export interface CatererOverviewItem {
  wedding: CatererWedding;
  headcount: Headcount;
  sections: CatererSectionView[];
  /** Personas con alergias o dieta; `null` si aún no las han entregado. */
  dietGuests: number | null;
  /** De ellas, con alguna alergia grave. */
  severeGuests: number | null;
}

export interface CatererWeddingView extends CatererOverviewItem {
  /** `null` hasta que entreguen los menús o las alergias. */
  kitchen: KitchenSheet | null;
  /** Sin entregar no se sabe: no es lo mismo que no haya ninguna. */
  allergiesReady: boolean;
  /** Cuántos en cada mesa; `null` hasta que entreguen mesas o alergias. */
  tables: { id: string; name: string; seats: number; guests: number }[] | null;
  /** Para el Excel por mesas; `null` hasta que entreguen las alergias. */
  seating: SeatingView | null;
  timeline: {
    id: string;
    title: string;
    startsAt: Date;
    endsAt: Date | null;
    place: string | null;
    /** Lo hace este catering. */
    mine: boolean;
  }[];
}

type AssignedWedding = CatererWedding & { caterer: CatererRef };

/** Un aviso por mandar, y el anterior por si hay que dejarlo como estaba. */
interface Notice {
  kind: DeliveryKind;
  last: Date | null;
  lastRevision: string | null;
  revision: string;
}

/**
 * El catering con cuenta propia: quién entra, qué ve de sus bodas y los
 * avisos de alergias. No pasa por los permisos de la finca ni por los de la
 * organización; lo que devuelve es todo lo que un catering puede ver.
 */
@Injectable()
export class CatererUseCases {
  private readonly logger = new Logger(CatererUseCases.name);

  constructor(
    @Inject(WEDDING_CATERER_REPOSITORY)
    private readonly caterers: WeddingCatererRepositoryPort,
    @Inject(WEDDING_DELIVERY_REPOSITORY)
    private readonly deliveries: WeddingDeliveryRepositoryPort,
    @Inject(WEDDING_CATERING_REPOSITORY)
    private readonly catering: WeddingCateringRepositoryPort,
    @Inject(WEDDING_PLANNING_REPOSITORY)
    private readonly planning: WeddingPlanningRepositoryPort,
    @Inject(WEDDING_TEAM_REPOSITORY)
    private readonly team: WeddingTeamRepositoryPort,
    private readonly kitchen: CateringUseCases,
    private readonly actors: WeddingActorResolver,
    private readonly magicLink: MagicLinkUseCase,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    private readonly config: ConfigService,
    private readonly history: HistoryUseCases,
    private readonly notices: NoticesUseCases,
  ) {}

  // ── Quién entra (lo lleva la organización) ────────────────────────────

  async members(
    actor: WeddingActor,
    supplierId: string,
  ): Promise<CatererMember[]> {
    await this.managed(actor, supplierId);
    return this.caterers.listMembers(supplierId);
  }

  /** Da acceso y manda el enlace. Repetirlo con la misma persona lo reenvía. */
  async invite(
    actor: WeddingActor,
    supplierId: string,
    input: CatererMemberInput,
  ): Promise<CatererMember[]> {
    const caterer = await this.managed(actor, supplierId);
    if (!CATERER_ACCOUNTS)
      throw new WeddingInvalidError(
        'El catering ya no entra con su propia cuenta: sus menús y alergias los lleva la finca.',
      );
    if (!caterer.isActive)
      throw new WeddingInvalidError(
        'Este catering está desactivado. Actívalo antes de dar acceso.',
      );
    const user = await this.actors.findOrCreateUser({
      email: input.email,
      userType: 'BACKOFFICE',
      firstName: input.firstName?.trim() || null,
      lastName: input.lastName?.trim() || null,
    });
    if (!user.isActive)
      throw new WeddingInvalidError(
        'Esa cuenta está desactivada. Reactívala en Ajustes avanzados › Usuarios.',
      );
    const row = await this.team.findMember(user.id);
    if (row?.roleCodes.some(isTeamRole))
      throw new WeddingInvalidError(
        'Ese email es del equipo organizador. Usa otro para el catering.',
      );
    await this.caterers.addMember(supplierId, user.id);
    await this.magicLink.send(user, {
      subject: `Acceso de ${caterer.name} a Unaly`,
      title: `Ya tienes acceso como ${caterer.name}`,
      intro: `Te han dado acceso a las bodas que lleva ${caterer.name}: comensales, menús, alergias y mesas, según los entreguen los novios. Entra con este enlace; después podrás pedir otro desde la pantalla de acceso cuando lo necesites.`,
      cta: 'Ver mis bodas',
    });
    return this.caterers.listMembers(supplierId);
  }

  async removeMember(
    actor: WeddingActor,
    supplierId: string,
    userId: string,
  ): Promise<void> {
    await this.managed(actor, supplierId);
    await this.caterers.removeMember(supplierId, userId);
  }

  // ── Lo que ve el catering ─────────────────────────────────────────────

  async overview(
    actor: WeddingActor,
    now = new Date(),
  ): Promise<CatererOverviewItem[]> {
    const ids = actor.catererIds ?? [];
    if (!ids.length) throw new WeddingForbiddenError('caterer.read');
    const weddings = await this.caterers.weddings(
      ids,
      new Date(localDate(now)),
      OVERVIEW_LIMIT,
    );
    if (!weddings.length) return [];
    const weddingIds = weddings.map((w) => w.id);
    const [rows, data, receipts] = await Promise.all([
      this.deliveries.rows(weddingIds),
      this.deliveries.data(weddingIds),
      this.caterers.receipts(weddingIds),
    ]);
    return weddings.map((w) =>
      this.present(w, rows, receipts, data.get(w.id)!),
    );
  }

  async wedding(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<CatererWeddingView> {
    const wedding = await this.visible(actor, weddingId, now);
    const [rows, data, receipts, sheet, tables, guests, timeline] =
      await Promise.all([
        this.deliveries.rows([weddingId]),
        this.deliveries.data([weddingId]),
        this.caterers.receipts([weddingId]),
        this.kitchen.buildKitchen(wedding),
        this.catering.listTables(weddingId),
        this.catering.listSeatGuests(weddingId),
        this.planning.listTimeline(weddingId),
      ]);
    const base = this.present(wedding, rows, receipts, data.get(weddingId)!);
    const ready = (kind: DeliveryKind) =>
      base.sections.find((s) => s.kind === kind)!.status !== 'DRAFT';
    const allergiesReady = ready('ALLERGIES');
    const coming = guests.filter((g) => g.rsvpStatus !== 'DECLINED');
    return {
      ...base,
      allergiesReady,
      kitchen: allergiesReady
        ? sheet
        : ready('MENUS')
          ? withoutAllergies(sheet)
          : null,
      tables:
        ready('TABLES') || allergiesReady
          ? tables.map((t) => ({
              id: t.id,
              name: t.name,
              seats: t.seats,
              guests: coming.filter((g) => g.tableId === t.id).length,
            }))
          : null,
      seating: allergiesReady
        ? {
            canEdit: false,
            canSeeDiets: true,
            tables,
            guests: coming,
            spaces: [],
          }
        : null,
      timeline: timeline.map((i) => ({
        id: i.id,
        title: i.title,
        startsAt: i.startsAt,
        endsAt: i.endsAt,
        place: i.space?.name ?? i.location,
        mine: i.supplier?.id === wedding.caterer.id,
      })),
    };
  }

  /**
   * Da por visto lo que tiene delante. Si mientras tanto ha cambiado algo
   * más, no se marca: tiene que verlo antes.
   */
  async acknowledge(
    actor: WeddingActor,
    weddingId: string,
    kind: DeliveryKind,
    revision: string,
    now = new Date(),
  ): Promise<CatererWeddingView> {
    const wedding = await this.visible(actor, weddingId, now);
    const [rows, data] = await Promise.all([
      this.deliveries.rows([weddingId]),
      this.deliveries.data([weddingId]),
    ]);
    if (!rows.find((r) => r.kind === kind)?.snapshot)
      throw new WeddingInvalidError('Todavía no lo han entregado.');
    const facts = factsOf(kind, data.get(weddingId)!);
    if (revisionOf(facts) !== revision)
      throw new WeddingDeliveryOutdatedError();
    await this.caterers.acknowledge(
      weddingId,
      wedding.caterer.id,
      kind,
      actor.userId,
      facts,
      now,
    );
    await this.history.record({ actor, caterer: true }, weddingId, [
      {
        section: 'DELIVERIES',
        action: `marcó como visto: ${DELIVERY_NAME[kind]}`,
      },
    ]);
    await this.notices.catererAcknowledged(
      weddingId,
      wedding.caterer.id,
      kind,
      now,
    );
    return this.wedding(actor, weddingId, now);
  }

  // ── Avisos por email ──────────────────────────────────────────────────

  /**
   * Repaso periódico: un email a cada catering cuando le entregan algo y otro
   * cuando cambian las alergias después, sin nombres ni datos de salud. Solo a
   * quien los quiere al momento: en la aplicación avisa `NoticesUseCases`.
   */
  async notifyPending(now = new Date()): Promise<void> {
    if (!CATERER_ACCOUNTS) return;
    const weddings = await this.caterers.watched(new Date(localDate(now)));
    for (const w of weddings) {
      if (!w.caterer) continue;
      try {
        await this.notifyWedding({ ...w, caterer: w.caterer }, now);
      } catch (err) {
        this.logger.error(
          `No se pudo avisar al catering de ${w.id}: ${String(err)}`,
        );
      }
    }
  }

  private async notifyWedding(w: AssignedWedding, now: Date): Promise<void> {
    const [rows, dataById, all] = await Promise.all([
      this.deliveries.rows([w.id]),
      this.deliveries.data([w.id]),
      this.caterers.receipts([w.id]),
    ]);
    const data = dataById.get(w.id)!;
    const receiptOf = (kind: DeliveryKind) =>
      all.find((r) => r.kind === kind && r.supplierId === w.caterer.id);
    const notice = (kind: DeliveryKind): Notice => ({
      kind,
      last: receiptOf(kind)?.notifiedAt ?? null,
      lastRevision: receiptOf(kind)?.notifiedRevision ?? null,
      revision: revisionOf(factsOf(kind, data)),
    });

    const fresh = DELIVERY_KINDS.filter((kind) => {
      const r = receiptOf(kind);
      return (
        rows.some((d) => d.kind === kind && d.snapshot) &&
        !r?.snapshot &&
        !r?.notifiedRevision
      );
    });
    if (fresh.length) {
      const list = (names: Record<DeliveryKind, string>) =>
        new Intl.ListFormat('es').format(fresh.map((k) => names[k]));
      await this.send(w, 'DELIVERED', fresh.map(notice), now, {
        subject: `Entrega de ${list(KIND_NAME)}: ${w.title}`,
        title: 'Nueva entrega',
        intro: `Ya tienes ${list(KIND_WITH_ARTICLE)} de ${w.title}.`,
        cta: 'Ver la entrega',
      });
    }

    // De lo demás no se avisa: se ve en el panel, y no corre el mismo peligro.
    const seen = receiptOf('ALLERGIES');
    const n = notice('ALLERGIES');
    if (
      fresh.includes('ALLERGIES') ||
      !(seen?.snapshot || seen?.notifiedRevision) ||
      n.revision === n.lastRevision ||
      (n.last && now.getTime() - n.last.getTime() < NOTICE_GAP_MS) ||
      (seen.snapshot && !changesOf('ALLERGIES', seen.snapshot, data).length)
    )
      return;
    await this.send(w, 'CHANGED', [n], now, {
      subject: `Cambios en las alergias: ${w.title}`,
      title: 'Han cambiado las alergias',
      intro: `Han cambiado las alergias de ${w.title} después de entregarlas. Entra para ver qué ha cambiado y avisar a cocina.`,
      cta: 'Ver los cambios',
    });
  }

  /** Si no le llega a nadie, se intenta otra vez en el próximo repaso. */
  private async send(
    w: AssignedWedding,
    topic: 'DELIVERED' | 'CHANGED',
    notices: Notice[],
    now: Date,
    mail: { subject: string; title: string; intro: string; cta: string },
  ): Promise<void> {
    const supplierId = w.caterer.id;
    if (!(await this.caterers.memberEmails(supplierId)).length) return;
    const to = await this.notices.catererEmails(w.id, topic, now);
    const claimed: Notice[] = [];
    for (const n of notices)
      if (
        await this.caterers.claimNotice(w.id, supplierId, n.kind, n.last, {
          at: now,
          revision: n.revision,
        })
      )
        claimed.push(n);
    // Sin nadie que lo quiera por email también queda avisado: si luego cambia de
    // idea no le llega lo de antes.
    if (!claimed.length || !to.length) return;

    const url = this.backofficeUrl(`/catering/bodas/${w.id}`);
    const { subject, ...content } = mail;
    const failed = (
      await Promise.allSettled(
        to.map((email) =>
          this.mailer.send({
            to: email,
            subject,
            html: renderActionEmail({ ...content, url }),
            text: `${mail.intro}\n${url}`,
          }),
        ),
      )
    ).filter((s) => s.status === 'rejected');
    if (failed.length === to.length)
      for (const n of claimed)
        await this.caterers.setNotice(w.id, supplierId, n.kind, {
          at: n.last,
          revision: n.lastRevision,
        });
    if (failed.length) throw failed[0].reason;
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private present(
    wedding: CatererWedding,
    rows: DeliveryRow[],
    receipts: CatererReceipt[],
    data: DeliveryData,
  ): CatererOverviewItem {
    const row = (kind: DeliveryKind) =>
      rows.find((r) => r.weddingId === wedding.id && r.kind === kind);
    const allergiesReady = !!row('ALLERGIES')?.snapshot;
    const coming = data.guests.filter((g) => g.rsvpStatus !== 'DECLINED');
    const count = (f: (g: (typeof coming)[number]) => boolean) =>
      coming.filter(f).length;
    return {
      wedding,
      headcount: {
        attending: count((g) => g.rsvpStatus === 'ATTENDING'),
        pending: count((g) => g.rsvpStatus === 'PENDING'),
        children: count((g) => g.ageGroup === 'CHILD'),
        babies: count((g) => g.ageGroup === 'BABY'),
      },
      dietGuests: allergiesReady ? factsOf('ALLERGIES', data).length : null,
      severeGuests: allergiesReady ? count((g) => g.severeAllergy) : null,
      sections: DELIVERY_KINDS.map((kind) => {
        const delivery = row(kind);
        const receipt = receipts.find(
          (r) =>
            r.weddingId === wedding.id &&
            r.supplierId === wedding.caterer?.id &&
            r.kind === kind,
        );
        const { status, reopened, changes } = catererSection(
          kind,
          delivery ?? null,
          receipt?.snapshot ?? null,
          data,
        );
        return {
          kind,
          status,
          reopened,
          dueDate: dueDateOf(kind, delivery?.dueDate ?? null, wedding.date),
          deliveredAt: delivery?.deliveredAt ?? null,
          seenAt: receipt?.seenAt ?? null,
          seenBy: receipt?.seenBy ?? null,
          missing: progressOf(kind, data).missing,
          // Las alergias de quien cambia de mesa o de menú también esperan a
          // que las entreguen.
          changes: allergiesReady
            ? changes
            : changes.map((c) => ({ ...c, diet: null })),
          revision: revisionOf(factsOf(kind, data)),
        };
      }),
    };
  }

  private async managed(
    actor: WeddingActor,
    supplierId: string,
  ): Promise<Caterer> {
    if (!plannerCan(actor, 'venues', 'WRITE'))
      throw new WeddingForbiddenError('caterer.members');
    const caterer = await this.caterers.find(supplierId);
    if (!caterer) throw new WeddingInvalidError('No existe ese proveedor.');
    if (!caterer.isCatering)
      throw new WeddingInvalidError(
        'Solo los proveedores de catering pueden tener cuenta.',
      );
    return caterer;
  }

  private async visible(
    actor: WeddingActor,
    weddingId: string,
    now: Date,
  ): Promise<AssignedWedding> {
    const w = await this.caterers.findWedding(weddingId);
    if (!w?.caterer || !catererCanOpen(actor, w, now))
      throw new WeddingNotFoundError(weddingId);
    return { ...w, caterer: w.caterer };
  }

  /** `MAGIC_LINK_BACKOFFICE_URL` apunta a la página de acceso: vale su origen. */
  private backofficeUrl(path: string): string {
    const base =
      this.config.get<string>('MAGIC_LINK_BACKOFFICE_URL') ??
      this.config.get<string>('APP_URL') ??
      'http://localhost:3000';
    return new URL(path, base).toString();
  }
}

/** Menús sin nada de alergias de las personas: aún no las han entregado. */
function withoutAllergies(s: KitchenSheet): KitchenSheet {
  return {
    ...s,
    totals: { ...s.totals, conflicts: 0 },
    adaptations: [],
    notes: [],
  };
}
