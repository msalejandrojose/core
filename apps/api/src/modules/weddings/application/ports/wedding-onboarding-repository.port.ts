import type {
  CatererFacts,
  CoupleFacts,
  OnboardingMarks,
  OnboardingView,
  PlannerFacts,
  VenueFacts,
} from '../../domain/services/onboarding';
import type { WeddingScope } from '../../domain/services/wedding-actor';

export const WEDDING_ONBOARDING_REPOSITORY = Symbol(
  'WEDDING_ONBOARDING_REPOSITORY',
);

export interface OnboardingKey {
  userId: string;
  view: OnboardingView;
  scopeId: string;
}

export interface OnboardingRow extends OnboardingMarks {
  startedAt: Date;
  hiddenAt: Date | null;
  closedAt: Date | null;
}

export interface WeddingOnboardingRepositoryPort {
  find(key: OnboardingKey): Promise<OnboardingRow | null>;
  /** Pasos que alguien del mismo equipo ha dicho que no hacen falta. */
  skippedIn(view: OnboardingView, scopeId: string): Promise<string[]>;
  save(
    key: OnboardingKey,
    data: Partial<Omit<OnboardingRow, 'startedAt'>>,
  ): Promise<OnboardingRow>;
  plannerFacts(teamRoleCodes: string[]): Promise<Omit<PlannerFacts, 'can'>>;
  /** Boda en curso más reciente que aún no tiene a los novios dentro. */
  weddingWithoutCouple(scope: WeddingScope): Promise<string | null>;
  venueFacts(venueId: string): Promise<VenueFacts>;
  /** `since`: primer día de boda que el catering todavía ve. */
  catererFacts(
    supplierId: string,
    userId: string,
    since: Date,
  ): Promise<CatererFacts & { firstWeddingId: string | null }>;
  coupleFacts(weddingId: string): Promise<CoupleFacts>;
}
