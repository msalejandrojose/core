import type { LegalKind, LegalSettings } from '../../domain/services/legal';

export interface LegalDocumentRow {
  id: string;
  kind: LegalKind;
  version: number;
  source: string;
  text: string | null;
  publishedAt: Date | null;
  /** Anunciada: aún no vale hasta ese día. */
  effectiveAt: Date | null;
  changeNote: string | null;
}

/** Alguien a quien falta avisar de una versión anunciada. */
export interface LegalNoticeTarget {
  userId: string;
  email: string;
}

export interface LegalAcceptanceData {
  userId: string;
  email: string;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface AgreementRow {
  version: number;
  sentAt: Date | null;
  signedAt: Date | null;
  signerName: string | null;
  file: { id: string; name: string } | null;
}

/** Quien trata datos de invitados por encargo: una finca o un catering. */
export interface AgreementParty {
  id: string;
  type: 'VENUE' | 'CATERER';
  name: string;
  email: string | null;
  /** De la versión más nueva a la más antigua. */
  agreements: AgreementRow[];
}

export interface RetentionWedding {
  id: string;
  title: string;
  date: Date | null;
  status: string;
  venueName: string | null;
  deletedAt: Date | null;
  deletedReason: string | null;
  dataErasedAt: Date | null;
}

export type DataRequestKind = 'ACCESS' | 'RECTIFY' | 'ERASE';
export type DataRequestStatus = 'OPEN' | 'DONE' | 'REJECTED';

export interface DataRequestRow {
  id: string;
  kind: DataRequestKind;
  status: DataRequestStatus;
  name: string;
  email: string | null;
  message: string | null;
  wedding: { id: string; title: string } | null;
  guestId: string | null;
  dueDate: Date;
  createdAt: Date;
  resolvedAt: Date | null;
  resolution: string | null;
}

export interface DataRequestData {
  kind: DataRequestKind;
  name: string;
  email: string | null;
  message: string | null;
  weddingId: string | null;
  guestId: string | null;
  dueDate: Date;
}

/** Lo que se sabe de un invitado, en líneas para leer o enviar. */
export interface GuestDataSheet {
  guestId: string;
  weddingId: string;
  name: string;
  fields: { label: string; value: string }[];
}

export interface GuestMatch {
  id: string;
  name: string;
  weddingId: string;
  weddingTitle: string;
}

/** Hoja de la copia de una boda: la primera fila es la cabecera. */
export interface ExportSheet {
  name: string;
  rows: string[][];
}

export interface WeddingLegalRepositoryPort {
  // Textos
  settings(): Promise<LegalSettings>;
  saveSettings(data: LegalSettings): Promise<void>;
  documents(): Promise<LegalDocumentRow[]>;
  /** La versión que vale ahora. */
  latestPublished(kind: LegalKind): Promise<LegalDocumentRow | null>;
  /** La anunciada que la va a sustituir, si hay. */
  upcoming(kind: LegalKind): Promise<LegalDocumentRow | null>;
  saveDraft(kind: LegalKind, version: number, source: string): Promise<void>;
  /** Crea (o convierte el borrador en) la versión publicada. */
  publish(data: {
    kind: LegalKind;
    version: number;
    source: string;
    text: string;
    publishedById: string;
    effectiveAt: Date | null;
    changeNote: string | null;
  }): Promise<void>;
  // Avisos de cambios
  /** Personas con acceso a las que falta avisar de esa versión. */
  noticeTargets(
    documentId: string,
    limit: number,
  ): Promise<LegalNoticeTarget[]>;
  markNotice(
    documentId: string,
    userId: string,
    sentAt: Date | null,
  ): Promise<void>;
  noticesSent(where: { documentId?: string; since?: Date }): Promise<number>;
  // Aceptaciones
  pendingFor(userId: string, kinds: LegalKind[]): Promise<LegalDocumentRow[]>;
  accept(documentIds: string[], data: LegalAcceptanceData): Promise<void>;
  /** Personas con acceso a bodas, y cuántas han aceptado todos esos textos. */
  acceptanceCounts(
    documentIds: string[],
  ): Promise<{ people: number; accepted: number }>;
  // Acuerdos con fincas y caterings
  agreementParties(): Promise<AgreementParty[]>;
  markAgreementSent(
    party: AgreementParty,
    version: number,
    at: Date,
  ): Promise<void>;
  signAgreement(
    party: AgreementParty,
    version: number,
    data: { signedAt: Date; signerName: string; fileId: string },
  ): Promise<void>;
  fileExists(fileId: string): Promise<boolean>;
  // Papelera y borrado
  /** Bodas con datos por borrar: ya celebradas o en la papelera. */
  retentionWeddings(today: Date): Promise<RetentionWedding[]>;
  findTrashed(id: string): Promise<RetentionWedding | null>;
  setDeleted(
    id: string,
    data: { deletedAt: Date | null; reason: string | null },
  ): Promise<void>;
  /**
   * Borra lo que hay de la boda (invitados, mensajes, adjuntos…) y las
   * cuentas de los novios que no tengan otra. Con `all`, también la ficha;
   * las facturas se quedan siempre. Mientras viva el álbum de fotos, que dura
   * más, se quedan también los novios: hay que avisarles antes de borrarlo.
   */
  eraseWedding(id: string, opts: { all: boolean; at: Date }): Promise<void>;
  /** Los novios que quedaron por el álbum, si ya se borró lo demás. */
  eraseCoupleLeft(weddingId: string): Promise<void>;
  /** Ficheros en cola que ya no usa nadie. */
  purgeableFiles(limit: number): Promise<{ id: string; storageKey: string }[]>;
  /** Pone un fichero en la cola de borrado. */
  queueFile(fileId: string): Promise<void>;
  /** Saca de la cola los que se han vuelto a usar. */
  unqueueUsedFiles(): Promise<void>;
  deleteFile(id: string): Promise<void>;
  /** Borra las conversaciones con los asistentes de bodas sin uso desde entonces. */
  deleteAssistantChats(audiences: string[], before: Date): Promise<number>;
  exportWedding(id: string): Promise<{ title: string; sheets: ExportSheet[] }>;
  // Peticiones de datos
  listRequests(limit: number): Promise<DataRequestRow[]>;
  findRequest(id: string): Promise<DataRequestRow | null>;
  createRequest(data: DataRequestData): Promise<string>;
  /** Peticiones abiertas de un grupo de invitados. */
  openRequestsOfWedding(weddingId: string, guestIds: string[]): Promise<number>;
  resolveRequest(
    id: string,
    data: {
      status: 'DONE' | 'REJECTED';
      resolution: string;
      resolvedById: string;
      at: Date;
    },
  ): Promise<void>;
  searchGuests(q: string, limit: number): Promise<GuestMatch[]>;
  guestData(guestId: string): Promise<GuestDataSheet | null>;
  /** Borra a un invitado, también de las fotos de lo entregado a la finca. */
  eraseGuest(guestId: string): Promise<void>;
}

export const WEDDING_LEGAL_REPOSITORY = 'WEDDING_LEGAL_REPOSITORY';
