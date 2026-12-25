import type {
  DeliveryData,
  DeliveryFact,
  DeliveryKind,
} from '../../domain/services/deliveries';
import type { WeddingScope } from '../../domain/services/wedding-actor';

export const WEDDING_DELIVERY_REPOSITORY = Symbol(
  'WEDDING_DELIVERY_REPOSITORY',
);

export interface DeliveryRow {
  weddingId: string;
  kind: DeliveryKind;
  dueDate: Date | null;
  deliveredAt: Date | null;
  /** La primera entrega: reabrir no la borra. */
  firstDeliveredAt: Date | null;
  deliveredBy: string | null;
  /** Lo último que la finca sabe; `null` si nunca se ha entregado. */
  snapshot: DeliveryFact[] | null;
  acknowledgedAt: Date | null;
  acknowledgedBy: string | null;
  /** Último aviso por email de cambios sin ver, y qué había entonces. */
  changeNotifiedAt: Date | null;
  notifiedRevision: string | null;
}

export interface ChangeNotice {
  at: Date | null;
  revision: string | null;
}

export interface DeliveryWedding {
  id: string;
  title: string;
  date: Date | null;
  venueName: string | null;
}

export interface WeddingDeliveryRepositoryPort {
  /** Solo las que tienen fila; las demás están pendientes y con su fecha por defecto. */
  rows(weddingIds: string[]): Promise<DeliveryRow[]>;
  /** Invitados, menús y mesas de cada boda. */
  data(weddingIds: string[]): Promise<Map<string, DeliveryData>>;
  /** Bodas confirmadas entre esas fechas, de la más próxima a la más lejana. */
  upcoming(
    scope: WeddingScope,
    from: Date,
    to: Date,
    limit: number,
  ): Promise<DeliveryWedding[]>;
  setDueDate(
    weddingId: string,
    kind: DeliveryKind,
    dueDate: Date | null,
  ): Promise<void>;
  /**
   * Marca como entregada. La foto solo se guarda la primera vez: si se reabre
   * y se vuelve a entregar, la finca sigue viendo qué cambió desde lo que ella
   * conocía. Si ya estaba entregada no hace nada.
   */
  deliver(
    weddingId: string,
    kind: DeliveryKind,
    by: string,
    snapshot: DeliveryFact[],
    at: Date,
  ): Promise<void>;
  reopen(weddingId: string, kind: DeliveryKind): Promise<void>;
  /** La finca ha visto los cambios: la foto pasa a ser lo de ahora. */
  acknowledge(
    weddingId: string,
    kind: DeliveryKind,
    by: string,
    snapshot: DeliveryFact[],
    at: Date,
  ): Promise<void>;
  /** `true` si toca avisar: nadie lo ha hecho desde el último aviso leído. */
  claimChangeNotice(
    weddingId: string,
    kind: DeliveryKind,
    last: Date | null,
    notice: ChangeNotice,
  ): Promise<boolean>;
  setChangeNotice(
    weddingId: string,
    kind: DeliveryKind,
    notice: ChangeNotice,
  ): Promise<void>;
  /** Bodas confirmadas desde ese día que ya han entregado eso alguna vez. */
  watched(kind: DeliveryKind, from: Date): Promise<string[]>;
}
