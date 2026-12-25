import type {
  ChangeEntry,
  ChangeKind,
  ChangeRole,
  ChangeSection,
} from '../../domain/services/history';

export const WEDDING_HISTORY_REPOSITORY = Symbol('WEDDING_HISTORY_REPOSITORY');

export interface ChangeAuthor {
  userId: string | null;
  name: string;
  role: ChangeRole;
}

export interface ChangeRow {
  id: string;
  actorName: string;
  role: ChangeRole;
  section: ChangeSection;
  kind: ChangeKind;
  action: string;
  before: string | null;
  after: string | null;
  createdAt: Date;
}

export interface ChangeFilter {
  weddingId: string;
  roles: ChangeRole[];
  sections: ChangeSection[];
  since?: Partial<Record<ChangeSection, Date>>;
}

export interface ChangeTotals {
  changes: number;
  deliveries: number;
  downloads: number;
  people: number;
}

export interface WeddingHistoryRepositoryPort {
  add(
    weddingId: string,
    author: ChangeAuthor,
    entries: ChangeEntry[],
    at: Date,
  ): Promise<void>;
  /** De lo más reciente a lo más antiguo, a partir de `cursor` (un id). */
  list(
    filter: ChangeFilter,
    page: { cursor: string | null; limit: number },
  ): Promise<ChangeRow[]>;
  totals(filter: ChangeFilter, since: Date): Promise<ChangeTotals>;
}
