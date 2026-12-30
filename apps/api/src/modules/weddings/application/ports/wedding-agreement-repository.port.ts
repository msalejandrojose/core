import type {
  AgreementAnswer,
  AgreementEventKind,
  AgreementItemContent,
  AgreementSnapshot,
} from '../../domain/services/agreements';

export const WEDDING_AGREEMENT_REPOSITORY = Symbol(
  'WEDDING_AGREEMENT_REPOSITORY',
);

export interface AgreementItem extends AgreementItemContent {
  id: string;
  answer: AgreementAnswer | null;
  answerNote: string | null;
}

export interface AgreementEvent {
  id: string;
  kind: AgreementEventKind;
  revision: number;
  who: string;
  detail: string | null;
  snapshot: AgreementSnapshot | null;
  createdAt: Date;
}

export interface Agreement {
  id: string;
  weddingId: string;
  quoteId: string | null;
  name: string;
  phone: string | null;
  totalCents: number | null;
  token: string;
  revision: number;
  sentRevision: number | null;
  openedAt: Date | null;
  confirmedRevision: number | null;
  confirmedAt: Date | null;
  confirmedBy: string | null;
  supplierNote: string | null;
  items: AgreementItem[];
  /** Del más reciente al más antiguo. */
  events: AgreementEvent[];
}

export interface NewAgreementEvent {
  kind: AgreementEventKind;
  who: string;
  detail?: string | null;
  snapshot?: AgreementSnapshot | null;
}

export interface AgreementData {
  name: string;
  phone: string | null;
  totalCents: number | null;
}

/**
 * Lo que cambia el contenido lleva `out`: si el proveedor ya lo tenía, sube la
 * revisión y queda apuntado quién lo cambió, todo en la misma transacción.
 */
export type OutChange = { who: string; detail: string } | null;

export interface WeddingAgreementRepositoryPort {
  list(weddingId: string): Promise<Agreement[]>;
  find(id: string): Promise<Agreement | null>;
  /** Solo de bodas que no estén en la papelera. */
  findByToken(token: string): Promise<Agreement | null>;
  findByQuote(quoteId: string): Promise<Agreement | null>;
  create(
    weddingId: string,
    data: AgreementData & {
      quoteId: string | null;
      token: string;
      items: AgreementItemContent[];
    },
  ): Promise<string>;
  save(id: string, data: Partial<AgreementData>, out: OutChange): Promise<void>;
  remove(id: string): Promise<void>;
  addItem(
    id: string,
    item: AgreementItemContent,
    out: OutChange,
  ): Promise<void>;
  /** Al cambiarla, lo que el proveedor contestó de ella ya no vale. */
  saveItem(
    id: string,
    itemId: string,
    item: AgreementItemContent,
    out: OutChange,
  ): Promise<void>;
  removeItem(id: string, itemId: string, out: OutChange): Promise<void>;
  send(
    id: string,
    revision: number,
    event: NewAgreementEvent,
  ): Promise<boolean>;
  markOpened(id: string, at: Date): Promise<void>;
  /** `false` si mientras tanto ha cambiado o ya estaba confirmado. */
  answer(
    id: string,
    input: {
      revision: number;
      answers: {
        itemId: string;
        answer: AgreementAnswer;
        note: string | null;
      }[];
      supplierNote: string | null;
      confirmed: { by: string; at: Date } | null;
      event: NewAgreementEvent;
    },
  ): Promise<boolean>;
}
