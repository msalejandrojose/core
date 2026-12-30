import type {
  QuoteDetails,
  ReadingProblem,
  ReadingStatus,
} from '../../domain/services/quote-details';

export const WEDDING_QUOTE_READING_REPOSITORY = Symbol(
  'WEDDING_QUOTE_READING_REPOSITORY',
);

export interface QuoteReading {
  id: string;
  item: { id: string; name: string; weddingId: string };
  file: {
    id: string;
    originalName: string;
    mimeType: string;
    storageKey: string;
  };
  userId: string | null;
  status: ReadingStatus;
  attempts: number;
  problem: ReadingProblem | null;
  details: QuoteDetails | null;
}

export type ReadingResult =
  | { status: 'READ'; details: QuoteDetails }
  | { status: 'FAILED'; problem: ReadingProblem }
  /** Otra vez a la cola. */
  | { status: 'QUEUED' };

export interface WeddingQuoteReadingRepositoryPort {
  /** Las que siguen abiertas, por orden de subida. */
  list(budgetItemId: string): Promise<QuoteReading[]>;
  /** Si ya se guardó o se quitó, `null`. */
  find(id: string): Promise<QuoteReading | null>;
  create(
    budgetItemId: string,
    userId: string,
    fileIds: string[],
  ): Promise<void>;
  /** Cuántas lleva la boda desde entonces, también las ya guardadas. */
  countSince(weddingId: string, since: Date): Promise<number>;
  /** La siguiente en la cola, contando las que se cortaron. */
  next(stuckBefore: Date): Promise<string | null>;
  /** `false` si ya la está leyendo otro. */
  claim(id: string, now: Date, stuckBefore: Date): Promise<boolean>;
  finish(id: string, result: ReadingResult): Promise<void>;
  /** Empezar de cero una que falló. */
  reset(id: string): Promise<void>;
  /** `false` si ya se había guardado o quitado. */
  close(id: string): Promise<boolean>;
  /** Borra las cerradas y devuelve sus ficheros. */
  purge(before: Date): Promise<string[]>;
}
