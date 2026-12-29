import type {
  DishCourse,
  MenuKind,
  TableShape,
} from '../../domain/services/menus';
import type { GuestDiet } from '../../domain/services/diet';
import type { AllergenRef } from './wedding-guest-repository.port';

export const WEDDING_CATERING_REPOSITORY = Symbol(
  'WEDDING_CATERING_REPOSITORY',
);

export interface Dish {
  id: string;
  venueId: string;
  name: string;
  description: string | null;
  course: DishCourse;
  isVegetarian: boolean;
  isVegan: boolean;
  isActive: boolean;
  allergens: AllergenRef[];
  /** Cuándo se confirmó la lista de alérgenos; `null` si nadie la ha mirado. */
  allergensReviewedAt: Date | null;
  /** Nombre de quien la confirmó, si sigue teniendo cuenta. */
  allergensReviewedBy: string | null;
}

export interface DishData {
  name: string;
  description: string | null;
  course: DishCourse;
  isVegetarian: boolean;
  isVegan: boolean;
  isActive: boolean;
  allergenIds: string[];
  allergensReviewedAt: Date | null;
  allergensReviewedById: string | null;
}

export interface Menu {
  id: string;
  venueId: string;
  weddingId: string | null;
  name: string;
  kind: MenuKind;
  pricePerPersonCents: number | null;
  description: string | null;
  isActive: boolean;
  sentToKitchenAt: Date | null;
  dishes: Dish[];
  /** Invitados con este menú (solo menús de boda). */
  guestsCount: number;
}

export interface MenuData {
  name: string;
  kind: MenuKind;
  pricePerPersonCents: number | null;
  description: string | null;
  isActive: boolean;
  /** Platos en orden. */
  dishIds: string[];
}

/** Invitado tal como lo necesitan cocina y el plano. */
export interface SeatGuest {
  id: string;
  groupId: string;
  groupName: string;
  firstName: string;
  lastName: string | null;
  ageGroup: 'ADULT' | 'CHILD' | 'BABY';
  rsvpStatus: 'PENDING' | 'ATTENDING' | 'DECLINED';
  dietaryNotes: string | null;
  diet: GuestDiet | null;
  isPregnant: boolean;
  severeAllergy: boolean;
  allergens: AllergenRef[];
  menuId: string | null;
  tableId: string | null;
  seatNumber: number | null;
}

export interface Table {
  id: string;
  weddingId: string;
  spaceId: string | null;
  name: string;
  number: number | null;
  shape: TableShape;
  seats: number;
  /** Personas a partir de las que se monta; null = sin mínimo. */
  minSeats: number | null;
  /** Sin sitios asignados: sus invitados no llevan número de silla. */
  freeSeating: boolean;
  isHeadTable: boolean;
  posX: number;
  posY: number;
  rotation: number;
}

export interface TableData {
  spaceId: string | null;
  name: string;
  number: number | null;
  shape: TableShape;
  seats: number;
  /** Personas a partir de las que se monta; null = sin mínimo. */
  minSeats: number | null;
  /** Sin sitios asignados: sus invitados no llevan número de silla. */
  freeSeating: boolean;
  isHeadTable: boolean;
  posX: number;
  posY: number;
  rotation: number;
}

export interface SeatAssignment {
  guestId: string;
  tableId: string | null;
  seatNumber: number | null;
}

export interface WeddingCateringRepositoryPort {
  // Carta de la finca
  listDishes(venueId: string, includeInactive: boolean): Promise<Dish[]>;
  findDish(id: string): Promise<Dish | null>;
  createDish(venueId: string, data: DishData): Promise<Dish>;
  updateDish(id: string, data: Partial<DishData>): Promise<Dish>;
  /** Borra el plato o, si está en algún menú, lo desactiva. */
  removeDish(id: string): Promise<'deleted' | 'deactivated'>;
  /** Ids de platos que existen y son de esa finca. */
  dishesOfVenue(venueId: string, ids: string[]): Promise<string[]>;

  // Menús (catálogo: weddingId null; de boda: weddingId)
  listMenus(filter: {
    venueId?: string;
    weddingId?: string | null;
  }): Promise<Menu[]>;
  findMenu(id: string): Promise<Menu | null>;
  createMenu(
    venueId: string,
    weddingId: string | null,
    data: MenuData,
  ): Promise<Menu>;
  updateMenu(id: string, data: Partial<MenuData>): Promise<Menu>;
  deleteMenu(id: string): Promise<void>;
  markSentToKitchen(weddingId: string, at: Date): Promise<void>;

  // Invitados para cocina y plano
  listSeatGuests(weddingId: string): Promise<SeatGuest[]>;
  /** Mensajes que han dejado los grupos al responder. */
  listResponseNotes(
    weddingId: string,
  ): Promise<{ groupName: string; note: string }[]>;
  assignMenus(
    assignments: { guestId: string; menuId: string }[],
  ): Promise<void>;

  // Mesas
  listTables(weddingId: string): Promise<Table[]>;
  findTable(id: string): Promise<Table | null>;
  createTable(weddingId: string, data: TableData): Promise<Table>;
  updateTable(id: string, data: Partial<TableData>): Promise<Table>;
  deleteTable(id: string): Promise<void>;
  /** Aplica las asignaciones en una transacción (primero libera, luego sienta). */
  applySeating(assignments: SeatAssignment[]): Promise<void>;
}
