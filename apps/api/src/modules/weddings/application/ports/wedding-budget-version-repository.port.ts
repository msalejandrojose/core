import type { OfferContent } from './wedding-offer-repository.port';

export const WEDDING_BUDGET_VERSION_REPOSITORY = Symbol(
  'WEDDING_BUDGET_VERSION_REPOSITORY',
);

export interface BudgetVersion {
  id: string;
  weddingId: string;
  name: string;
  chosenAt: Date | null;
  /** Partida → opción, o `null` si van sin eso. */
  picks: Map<string, string | null>;
}

export interface WeddingBudgetVersionRepositoryPort {
  /** Por orden de creación. */
  list(weddingId: string): Promise<BudgetVersion[]>;
  find(id: string): Promise<BudgetVersion | null>;
  create(
    weddingId: string,
    data: {
      name: string;
      picks: Map<string, string | null>;
      chosenAt: Date | null;
    },
  ): Promise<string>;
  rename(id: string, name: string): Promise<void>;
  pick(id: string, budgetItemId: string, quoteId: string | null): Promise<void>;
  /** La suya es esta; las demás dejan de serlo. */
  choose(weddingId: string, id: string, at: Date): Promise<void>;
  remove(id: string): Promise<void>;
  setTarget(weddingId: string, cents: number | null): Promise<void>;
  /**
   * Guarda el presupuesto de una finca como una opción del lugar, creando la
   * partida si no la hay. `null` si ya lo tiene otra pareja.
   */
  saveOffer(
    weddingId: string,
    offer: { id: string; title: string } & OfferContent,
  ): Promise<string | null>;
}
