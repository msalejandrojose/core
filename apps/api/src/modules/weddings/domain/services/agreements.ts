// Lo acordado con la finca y con cada proveedor. Un acuerdo vale cuando los dos
// han dicho que sí a lo mismo: por eso se mira la revisión, no solo la fecha.

export const AGREEMENT_SECTIONS = [
  'INCLUDED',
  'EXTRA',
  'DEADLINE',
  'OTHER',
] as const;
export type AgreementSection = (typeof AGREEMENT_SECTIONS)[number];

export const AGREEMENT_ANSWERS = ['OK', 'CHANGE'] as const;
export type AgreementAnswer = (typeof AGREEMENT_ANSWERS)[number];

export type AgreementEventKind = 'SENT' | 'CONFIRMED' | 'ASKED' | 'CHANGED';

export const AGREEMENT_STATES = [
  /** Aún no se le ha mandado. */
  'DRAFT',
  /** Mandado: falta su sí. */
  'SENT',
  /** Pide cambiar algo. */
  'ASKED',
  /** Los novios lo han cambiado después de mandarlo. */
  'CHANGED',
  /** Los dos han dicho que sí a lo mismo. */
  'AGREED',
] as const;
export type AgreementState = (typeof AGREEMENT_STATES)[number];

export const MAX_AGREEMENTS = 60;
export const MAX_AGREEMENT_ITEMS = 60;
export const MAX_ITEM_TEXT = 1000;

export interface AgreementItemContent {
  section: AgreementSection;
  text: string;
  amountCents: number | null;
  dueDate: Date | null;
  source: string | null;
  unclear: boolean;
}

/** Lo que decía al mandarlo o confirmarlo. Las fechas, YYYY-MM-DD. */
export interface AgreementSnapshot {
  totalCents: number | null;
  items: {
    id: string;
    section: AgreementSection;
    text: string;
    amountCents: number | null;
    dueDate: string | null;
    source: string | null;
    unclear: boolean;
  }[];
}

interface Status {
  revision: number;
  sentRevision: number | null;
  confirmedRevision: number | null;
  supplierNote: string | null;
  items: { answer: AgreementAnswer | null }[];
}

export function agreementState(a: Status): AgreementState {
  if (a.confirmedRevision === a.revision) return 'AGREED';
  if (a.sentRevision === null) return 'DRAFT';
  if (a.sentRevision !== a.revision) return 'CHANGED';
  return a.supplierNote || a.items.some((i) => i.answer === 'CHANGE')
    ? 'ASKED'
    : 'SENT';
}

/** El proveedor ya lo ha visto: cambiarlo es otra revisión. */
export const isOut = (a: Pick<Status, 'revision' | 'sentRevision'>): boolean =>
  a.sentRevision === a.revision;

export const snapshotOf = (a: {
  totalCents: number | null;
  items: ({ id: string } & AgreementItemContent)[];
}): AgreementSnapshot => ({
  totalCents: a.totalCents,
  items: a.items.map((i) => ({
    id: i.id,
    section: i.section,
    text: i.text,
    amountCents: i.amountCents,
    dueDate: i.dueDate?.toISOString().slice(0, 10) ?? null,
    source: i.source,
    unclear: i.unclear,
  })),
});

const euros = (cents: number) =>
  `${(cents / 100).toLocaleString('es-ES', { minimumFractionDigits: cents % 100 ? 2 : 0 })} €`;

/** Una cosa en una línea, para el rastro de cambios. */
export function itemLine(
  i: Pick<AgreementItemContent, 'text' | 'amountCents' | 'dueDate'>,
): string {
  return [
    i.text,
    i.amountCents === null ? null : euros(i.amountCents),
    i.dueDate &&
      i.dueDate.toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }),
  ]
    .filter(Boolean)
    .join(' · ');
}

export const totalLine = (cents: number | null): string =>
  cents === null ? 'sin total' : euros(cents);

export interface AnswerInput {
  itemId: string;
  answer: AgreementAnswer;
  note?: string | null;
}

/** Qué le falta a la respuesta del proveedor, o `null` si está completa. */
export function answersProblem(
  itemIds: string[],
  answers: AnswerInput[],
): string | null {
  const by = new Map(answers.map((a) => [a.itemId, a]));
  if (
    by.size !== answers.length ||
    answers.some((a) => !itemIds.includes(a.itemId))
  )
    return 'La pareja ha cambiado algo. Míralo otra vez.';
  if (itemIds.some((id) => !by.has(id)))
    return 'Falta contestar a alguna cosa.';
  if (answers.some((a) => a.answer === 'CHANGE' && !a.note?.trim()))
    return 'Escribe qué hay que cambiar.';
  return null;
}
