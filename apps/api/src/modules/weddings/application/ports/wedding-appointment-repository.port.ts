import type {
  AgendaHour,
  AppointmentHost,
  AppointmentKind,
  AppointmentStatus,
  Slot,
} from '../../domain/services/appointments';
import type { WeddingStatus } from '../../domain/services/wedding-actor';

export const WEDDING_APPOINTMENT_REPOSITORY = Symbol(
  'WEDDING_APPOINTMENT_REPOSITORY',
);

export interface AppointmentRow extends Slot {
  id: string;
  kind: AppointmentKind;
  status: AppointmentStatus;
  people: number | null;
  wedding: {
    id: string;
    title: string;
    date: Date | null;
    status: WeddingStatus;
    venueId: string | null;
    catererId: string | null;
  } | null;
  venue: { id: string; name: string } | null;
  supplier: { id: string; name: string } | null;
  requestedById: string | null;
  /** Solo si la pidió alguien sin cuenta. */
  contactEmail: string | null;
  createdAt: Date;
}

export interface NewAppointment extends Slot {
  kind: AppointmentKind;
  status: AppointmentStatus;
  host: AppointmentHost;
  weddingId: string | null;
  people: number | null;
  requestedById: string | null;
  contactEmail: string | null;
}

/** De quién se listan: todas, o las de unas bodas, fincas y caterings. */
export type AppointmentScope =
  | { all: true }
  | {
      all: false;
      weddingIds: string[];
      venueIds: string[];
      supplierIds: string[];
    };

export interface WeddingAppointmentRepositoryPort {
  hours(host: AppointmentHost): Promise<AgendaHour[]>;
  replaceHours(host: AppointmentHost, hours: AgendaHour[]): Promise<void>;

  /** Citas en pie entre dos momentos. */
  taken(host: AppointmentHost, from: Date, to: Date): Promise<Slot[]>;
  /** Días (YYYY-MM-DD) en los que tiene boda o ha bloqueado la finca entera. */
  busyDays(host: AppointmentHost, from: Date, to: Date): Promise<string[]>;

  /** `null` si otra persona ha cogido ese hueco mientras tanto. */
  create(data: NewAppointment): Promise<string | null>;
  find(id: string): Promise<AppointmentRow | null>;
  findMany(ids: string[]): Promise<AppointmentRow[]>;
  list(
    scope: AppointmentScope,
    filter: { from: Date; weddingId?: string },
  ): Promise<AppointmentRow[]>;
  /** `false` si ya no estaba en uno de esos estados. */
  setStatus(
    id: string,
    from: AppointmentStatus[],
    status: AppointmentStatus,
    by: string | null,
    at: Date,
  ): Promise<boolean>;
  /** `false` si ya no estaba pedida o el hueco está cogido. */
  reschedule(id: string, host: AppointmentHost, slot: Slot): Promise<boolean>;
  /** Olvida el email de las visitas sin cuenta que ya pasaron. */
  forgetContacts(before: Date): Promise<number>;
}
