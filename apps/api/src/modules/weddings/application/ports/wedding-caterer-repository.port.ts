import type {
  DeliveryFact,
  DeliveryKind,
} from '../../domain/services/deliveries';
import type { WeddingStatus } from '../../domain/services/wedding-actor';
import type { ChangeNotice } from './wedding-delivery-repository.port';

export const WEDDING_CATERER_REPOSITORY = Symbol('WEDDING_CATERER_REPOSITORY');

export interface CatererRef {
  id: string;
  name: string;
}

export interface Caterer extends CatererRef {
  isActive: boolean;
  /** Es de la categoría catering: los demás proveedores no tienen cuenta. */
  isCatering: boolean;
}

export interface CatererMember {
  userId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface CatererWedding {
  id: string;
  title: string;
  date: Date | null;
  status: WeddingStatus;
  venue: { name: string; address: string | null; city: string | null } | null;
  caterer: CatererRef | null;
}

/** Lo que el catering ha visto de una entrega, y el último aviso por email. */
export interface CatererReceipt {
  weddingId: string;
  supplierId: string;
  kind: DeliveryKind;
  snapshot: DeliveryFact[] | null;
  seenAt: Date | null;
  seenBy: string | null;
  notifiedAt: Date | null;
  notifiedRevision: string | null;
}

export interface WeddingCatererRepositoryPort {
  /** Caterings activos en cuyo equipo está la persona. */
  membershipsOf(userId: string): Promise<CatererRef[]>;
  find(supplierId: string): Promise<Caterer | null>;
  listMembers(supplierId: string): Promise<CatererMember[]>;
  addMember(supplierId: string, userId: string): Promise<void>;
  removeMember(supplierId: string, userId: string): Promise<void>;
  /** Emails de quienes entran por ese catering con la cuenta activa. */
  memberEmails(supplierId: string): Promise<string[]>;

  /** Sus bodas confirmadas desde ese día, de la más próxima a la más lejana. */
  weddings(
    supplierIds: string[],
    from: Date,
    limit: number,
  ): Promise<CatererWedding[]>;
  findWedding(id: string): Promise<CatererWedding | null>;

  receipts(weddingIds: string[]): Promise<CatererReceipt[]>;
  /** Lo ha visto: la foto pasa a ser lo de ahora y se olvida el último aviso. */
  acknowledge(
    weddingId: string,
    supplierId: string,
    kind: DeliveryKind,
    by: string,
    snapshot: DeliveryFact[],
    at: Date,
  ): Promise<void>;
  /** La boda cambia de catering: el nuevo no ha visto nada. */
  clearReceipts(weddingId: string): Promise<void>;

  /** Bodas confirmadas desde ese día, con catering, que han entregado eso alguna vez. */
  watched(kind: DeliveryKind, from: Date): Promise<CatererWedding[]>;
  /** `true` si toca avisar: nadie lo ha hecho desde el último aviso leído. */
  claimNotice(
    weddingId: string,
    supplierId: string,
    kind: DeliveryKind,
    last: Date | null,
    notice: ChangeNotice,
  ): Promise<boolean>;
  setNotice(
    weddingId: string,
    supplierId: string,
    kind: DeliveryKind,
    notice: ChangeNotice,
  ): Promise<void>;
}
