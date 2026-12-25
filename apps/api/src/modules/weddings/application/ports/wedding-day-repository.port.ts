import type { DayChange, DayTimes } from '../../domain/services/day';
import type { PartyRole } from '../../domain/services/planning';

export const WEDDING_DAY_REPOSITORY = Symbol('WEDDING_DAY_REPOSITORY');

export type DayEventType =
  | 'START'
  | 'FINISH'
  | 'REOPEN'
  | 'DELAY'
  | 'SUPPLIER_ARRIVED';

export interface DayItem extends DayTimes {
  title: string;
  description: string | null;
  space: { id: string; name: string } | null;
  location: string | null;
  responsible: PartyRole | null;
  visibleToCouple: boolean;
  supplier: { id: string; name: string } | null;
}

export interface DaySupplier {
  id: string;
  name: string;
  phone: string | null;
  arrivedAt: Date | null;
  /** Token de su enlace, si se le ha creado. */
  token: string | null;
}

export interface DayEvent {
  id: string;
  type: DayEventType;
  label: string;
  minutes: number | null;
  /** Quién lo marcó; `null` si fue el proveedor o ya no tiene cuenta. */
  by: string | null;
  at: Date;
}

export interface NewDayEvent {
  id: string;
  type: DayEventType;
  itemId: string | null;
  supplierId: string | null;
  userId: string | null;
  label: string;
  minutes: number | null;
  at: Date;
}

export interface DayLink {
  id: string;
  weddingId: string;
  openedAt: Date | null;
  arrivedAt: Date | null;
  supplier: { id: string; name: string };
  wedding: {
    title: string;
    date: Date | null;
    cancelled: boolean;
    venue: { name: string; city: string | null } | null;
  };
}

export interface WeddingDayRepositoryPort {
  /** Momentos del cronograma por hora prevista en el plan. */
  items(weddingId: string): Promise<DayItem[]>;
  /** Proveedores que salen en el cronograma o tienen enlace. */
  suppliers(weddingId: string): Promise<DaySupplier[]>;
  /** Los últimos, del más reciente al más antiguo. */
  events(weddingId: string, limit: number): Promise<DayEvent[]>;
  /**
   * Guarda el evento y su efecto a la vez. `false` si ese evento ya estaba
   * (el dispositivo lo ha reenviado) y no se ha hecho nada.
   */
  record(
    weddingId: string,
    event: NewDayEvent,
    change: DayChange,
  ): Promise<boolean>;
  /** Crea el enlace o cambia su token (el anterior deja de valer). */
  setLink(weddingId: string, supplierId: string, token: string): Promise<void>;
  findLink(token: string): Promise<DayLink | null>;
  /** La primera vez que abre el enlace que vale ahora. */
  markOpened(linkId: string, at: Date): Promise<void>;
  /** Si ya constaba como llegado, conserva la primera hora. */
  markArrived(link: DayLink, eventId: string, at: Date): Promise<boolean>;
}
