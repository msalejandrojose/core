import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  WeddingForbiddenError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  catererHistoryScope,
  changeRoleOf,
  csvCell,
  historyScope,
  ROLE_LABEL,
  SECTION_LABEL,
  type ChangeEntry,
  type ChangeRole,
  type ChangeSection,
} from '../../domain/services/history';
import { catererCanOpen } from '../../domain/services/caterer';
import { DEFAULT_TIME_ZONE } from '../../domain/services/reminders';
import { personName } from '../../domain/services/team';
import {
  plannerCovers,
  plannerMay,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_HISTORY_REPOSITORY,
  type ChangeAuthor,
  type ChangeFilter,
  type ChangeRow,
  type ChangeTotals,
  type WeddingHistoryRepositoryPort,
} from '../ports/wedding-history-repository.port';
import {
  WEDDING_DELIVERY_REPOSITORY,
  type WeddingDeliveryRepositoryPort,
} from '../ports/wedding-delivery-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import { NoticesUseCases } from './notices.use-cases';
import { WeddingActorResolver } from './wedding-actor.resolver';

/**
 * Quién hace el cambio: alguien con cuenta (`caterer` si lo hace como catering)
 * o un invitado desde su enlace.
 */
export type ChangeSource =
  | { actor: WeddingActor; caterer?: boolean }
  | { guest: string };

const PAGE = 50;
const EXPORT_PAGE = 1000;
const SUMMARY_DAYS = 30;

/** Lo que puede cambiar algo ya entregado a la finca. */
const DELIVERABLE = new Set<ChangeSection>([
  'GUESTS',
  'DIET',
  'MENUS',
  'SEATING',
]);

export interface HistoryView {
  sections: ChangeSection[];
  roles: ChangeRole[];
  /** Últimos 30 días. */
  totals: ChangeTotals;
}

/** Historial de cambios de cada boda. */
@Injectable()
export class HistoryUseCases {
  private readonly logger = new Logger(HistoryUseCases.name);

  constructor(
    @Inject(WEDDING_HISTORY_REPOSITORY)
    private readonly history: WeddingHistoryRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_DELIVERY_REPOSITORY)
    private readonly deliveries: WeddingDeliveryRepositoryPort,
    private readonly actors: WeddingActorResolver,
    private readonly notices: NoticesUseCases,
  ) {}

  /**
   * Apunta lo que se acaba de cambiar y avisa si toca algo ya entregado. El
   * cambio ya está hecho, así que un fallo aquí no lo hace fallar.
   */
  async record(
    source: ChangeSource,
    weddingId: string,
    entries: ChangeEntry[],
    now = new Date(),
  ): Promise<void> {
    if (!entries.length) return;
    try {
      await this.history.add(
        weddingId,
        await this.author(source, weddingId),
        entries,
        now,
      );
    } catch (err) {
      this.logger.error(
        `No se pudo guardar el historial de ${weddingId}: ${String(err)}`,
      );
    }
    if (entries.some((e) => DELIVERABLE.has(e.section)))
      await this.notices.changed(source, weddingId, now);
  }

  async view(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<HistoryView> {
    const { filter } = await this.readable(actor, weddingId, {}, now);
    return {
      sections: filter.sections,
      roles: filter.roles,
      totals: await this.history.totals(
        filter,
        new Date(now.getTime() - SUMMARY_DAYS * 86_400_000),
      ),
    };
  }

  async list(
    actor: WeddingActor,
    weddingId: string,
    query: {
      role?: ChangeRole;
      section?: ChangeSection;
      cursor?: string;
      limit?: number;
    },
  ): Promise<{ items: ChangeRow[]; nextCursor: string | null }> {
    const { filter } = await this.readable(actor, weddingId, query);
    const limit = query.limit ?? PAGE;
    const rows = await this.history.list(filter, {
      cursor: query.cursor ?? null,
      limit: limit + 1,
    });
    const items = rows.slice(0, limit);
    return {
      items,
      nextCursor: rows.length > limit ? items[items.length - 1].id : null,
    };
  }

  /** Todo el historial que ve quien lo pide, para abrirlo en Excel. */
  async exportCsv(actor: WeddingActor, weddingId: string): Promise<string> {
    const { filter, caterer } = await this.readable(actor, weddingId, {});
    const rows: ChangeRow[] = [];
    let cursor: string | null = null;
    do {
      const page: ChangeRow[] = await this.history.list(filter, {
        cursor,
        limit: EXPORT_PAGE,
      });
      rows.push(...page);
      cursor = page.length === EXPORT_PAGE ? page[page.length - 1].id : null;
    } while (cursor);
    await this.record({ actor, caterer }, weddingId, [
      {
        section: 'ACCESS',
        kind: 'DOWNLOAD',
        action: 'descargó el historial de cambios',
      },
    ]);
    const when = new Intl.DateTimeFormat('es-ES', {
      timeZone: DEFAULT_TIME_ZONE,
      dateStyle: 'short',
      timeStyle: 'medium',
    });
    const lines = [
      ['Fecha', 'Quién', 'Perfil', 'Sección', 'Cambio', 'Antes', 'Después'],
      ...rows.map((r) => [
        when.format(r.createdAt),
        r.actorName,
        ROLE_LABEL[r.role],
        SECTION_LABEL[r.section],
        r.action,
        r.before,
        r.after,
      ]),
    ];
    return lines.map((l) => l.map(csvCell).join(';')).join('\r\n');
  }

  /** El Excel de cocina se genera en el navegador, que avisa al descargarlo. */
  async kitchenDownloaded(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<void> {
    const { filter, caterer } = await this.visible(actor, weddingId, {});
    if (!filter.sections.includes('DIET'))
      throw new WeddingForbiddenError('history.download');
    await this.record({ actor, caterer }, weddingId, [
      {
        section: 'DIET',
        kind: 'DOWNLOAD',
        action: 'descargó el Excel de cocina, con menús y alergias',
      },
    ]);
  }

  // ── Ayudas ────────────────────────────────────────────────────────────

  private async author(
    source: ChangeSource,
    weddingId: string,
  ): Promise<ChangeAuthor> {
    if ('guest' in source)
      return { userId: null, name: source.guest, role: 'GUEST' };
    const user = await this.actors.findUser(source.actor.userId);
    return {
      userId: source.actor.userId,
      name: user ? personName(user) : 'Alguien',
      role: source.caterer ? 'CATERING' : changeRoleOf(source.actor, weddingId),
    };
  }

  /** Como `visible`, para leer el historial: a la organización se le puede quitar. */
  private async readable(
    ...args: Parameters<HistoryUseCases['visible']>
  ): ReturnType<HistoryUseCases['visible']> {
    const [actor, weddingId] = args;
    const out = await this.visible(...args);
    if (
      plannerCovers(actor, weddingId) &&
      !plannerMay(actor, 'history', weddingId) &&
      !actor.coupleWeddingIds.includes(weddingId)
    )
      throw new WeddingForbiddenError('history.read');
    return out;
  }

  /** Lo que ve de esta boda, con el filtro pedido encima. */
  private async visible(
    actor: WeddingActor,
    weddingId: string,
    only: { role?: ChangeRole; section?: ChangeSection },
    now = new Date(),
  ): Promise<{ filter: ChangeFilter; caterer: boolean }> {
    const wedding = await this.weddings.findById(weddingId);
    if (!wedding) throw new WeddingNotFoundError(weddingId);
    const own = historyScope(actor, {
      id: weddingId,
      venueId: wedding.venue?.id ?? null,
    });
    if (!own && !catererCanOpen(actor, wedding, now))
      throw new WeddingNotFoundError(weddingId);
    const scope =
      own ?? catererHistoryScope(await this.deliveries.rows([weddingId]));
    const filter: ChangeFilter = {
      weddingId,
      roles: scope.roles.filter((r) => !only.role || r === only.role),
      sections: scope.sections.filter(
        (s) => !only.section || s === only.section,
      ),
      since: scope.since,
    };
    return { filter, caterer: !own };
  }
}
