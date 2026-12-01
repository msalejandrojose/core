import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { ActivitySession } from '../../domain/entities/activity-session.entity';
import { BrioActivitySessionNotFoundError } from '../../domain/errors/brio-activity-session-not-found.error';
import {
  MERGEABLE_FIELDS,
  findDuplicateGroups,
  type DuplicateGroup,
} from '../../domain/services/duplicates';
import {
  BRIO_ACTIVITY_REPOSITORY,
  type BrioActivityRepositoryPort,
} from '../ports/brio-activity-repository.port';
import { RefreshDailyLogUseCase } from './refresh-daily-log.use-case';

/** Cuántos entrenos recientes se revisan buscando repetidos. */
const SCAN_LIMIT = 1000;

/** Entrenos que parecen repetidos (p. ej. el apuntado a mano y el del reloj). */
@Injectable()
export class ListDuplicateSessionsUseCase {
  constructor(
    @Inject(BRIO_ACTIVITY_REPOSITORY)
    private readonly activity: BrioActivityRepositoryPort,
  ) {}

  async execute(userId: string): Promise<DuplicateGroup[]> {
    const sessions = await this.activity.listSessions(userId, {
      before: null,
      limit: SCAN_LIMIT,
    });
    return findDuplicateGroups(sessions);
  }
}

/**
 * Junta entrenos repetidos en uno: la sesión que se conserva recoge los datos
 * que le falten (pulsaciones, distancia…) de las que se quitan, y estas se
 * borran. Solo se aceptan sesiones que de verdad parecen la misma.
 */
@Injectable()
export class MergeDuplicateSessionsUseCase {
  constructor(
    @Inject(BRIO_ACTIVITY_REPOSITORY)
    private readonly activity: BrioActivityRepositoryPort,
    private readonly refreshDailyLog: RefreshDailyLogUseCase,
  ) {}

  async execute(
    userId: string,
    keepId: string,
    removeIds: string[],
  ): Promise<void> {
    const ids = [...new Set(removeIds)].filter((id) => id !== keepId);
    if (!ids.length) throw new BadRequestException('BRIO_DUPLICATE_EMPTY');
    const keep = await this.activity.findSession(keepId, userId);
    if (!keep) throw new BrioActivitySessionNotFoundError(keepId);
    const removed: ActivitySession[] = [];
    for (const id of ids) {
      const s = await this.activity.findSession(id, userId);
      if (!s) throw new BrioActivitySessionNotFoundError(id);
      removed.push(s);
    }
    const groups = findDuplicateGroups([keep, ...removed]);
    if (groups.length !== 1 || groups[0].sessions.length !== ids.length + 1)
      throw new BadRequestException('BRIO_NOT_DUPLICATES');

    const fill: Record<string, unknown> = {};
    for (const field of MERGEABLE_FIELDS) {
      if (keep[field] != null) continue;
      const donor = removed.find((r) => r[field] != null);
      if (donor) fill[field] = donor[field];
    }
    if (Object.keys(fill).length)
      await this.activity.updateSession(keepId, userId, fill);

    for (const s of removed) await this.activity.deleteSession(s.id, userId);
    const days = new Set([keep.loggedOn, ...removed.map((r) => r.loggedOn)]);
    for (const day of days) await this.refreshDailyLog.execute(userId, day);
  }
}
