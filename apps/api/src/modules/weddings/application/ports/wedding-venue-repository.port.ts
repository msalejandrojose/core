import type { VenueMemberRole } from '../../domain/services/wedding-actor';

export const WEDDING_VENUE_REPOSITORY = Symbol('WEDDING_VENUE_REPOSITORY');

export type DayAvailability = 'FREE' | 'HOLD' | 'BOOKED';

export interface VenueListItem {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  maxCapacity: number | null;
  commissionBps: number;
  isActive: boolean;
  spacesCount: number;
  membersCount: number;
  /** Bodas no canceladas con fecha de hoy en adelante. */
  upcomingWeddings: number;
  nextWeddingDate: Date | null;
  /** Nombre del primer gerente (o miembro) de la finca, para el listado. */
  contactName: string | null;
  createdAt: Date;
}

export interface VenueDetail extends VenueListItem {
  legalName: string | null;
  taxId: string | null;
  description: string | null;
  updatedAt: Date;
}

export interface VenueWriteData {
  name: string;
  slug: string;
  legalName: string | null;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  description: string | null;
  maxCapacity: number | null;
  commissionBps: number;
  isActive: boolean;
}

export interface VenueSpace {
  id: string;
  venueId: string;
  name: string;
  description: string | null;
  isIndoor: boolean;
  seatedCapacity: number | null;
  standingCapacity: number | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
}

export interface VenueSpaceWriteData {
  name: string;
  description: string | null;
  isIndoor: boolean;
  seatedCapacity: number | null;
  standingCapacity: number | null;
  sortOrder: number;
  isActive: boolean;
}

export interface VenueMember {
  userId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: VenueMemberRole;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface WeddingVenueRepositoryPort {
  /** `venueIds` undefined = todas (organizador). */
  list(filter: {
    venueIds?: string[];
    q?: string;
    isActive?: boolean;
  }): Promise<VenueListItem[]>;
  findById(id: string): Promise<VenueDetail | null>;
  slugExists(slug: string, exceptId?: string): Promise<boolean>;
  create(data: VenueWriteData): Promise<string>;
  update(id: string, data: VenueWriteData): Promise<void>;

  listSpaces(venueId: string): Promise<VenueSpace[]>;
  findSpace(spaceId: string): Promise<VenueSpace | null>;
  createSpace(venueId: string, data: VenueSpaceWriteData): Promise<string>;
  updateSpace(spaceId: string, data: VenueSpaceWriteData): Promise<void>;
  /** Borra el espacio si no se ha usado nunca; si no, lo desactiva. */
  deleteSpace(spaceId: string): Promise<'deleted' | 'deactivated'>;

  listMembers(venueId: string): Promise<VenueMember[]>;
  upsertMember(
    venueId: string,
    userId: string,
    role: VenueMemberRole,
  ): Promise<void>;
  removeMember(venueId: string, userId: string): Promise<void>;
  membershipsOf(
    userId: string,
  ): Promise<{ venueId: string; role: VenueMemberRole }[]>;

  /**
   * Estado de cada finca un día concreto: reservas de bodas no canceladas y
   * bloqueos de la finca entera. Las fincas sin entrada están libres.
   */
  availabilityOn(
    date: Date,
    exceptWeddingId?: string,
  ): Promise<Map<string, DayAvailability>>;
}
