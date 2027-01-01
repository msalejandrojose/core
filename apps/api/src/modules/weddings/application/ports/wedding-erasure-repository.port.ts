/** Por qué no se puede borrar una cuenta desde aquí. */
export type AccountBlock =
  | { reason: 'COUPLE'; name: string }
  | { reason: 'VENUE'; name: string }
  | { reason: 'SUPPLIER'; name: string }
  | { reason: 'TEAM' };

/** Lo que Unaly guarda de un email fuera de las bodas. */
export interface PersonRecord {
  /** Contactos que dejó en la web o apuntó el equipo. */
  leads: { id: string; name: string | null; createdAt: Date }[];
  /** Visitas a fincas pedidas sin cuenta, con su email. */
  visits: number;
  /** Presupuestos de fincas a su nombre: los borra la finca o su plazo. */
  offers: number;
  account: {
    id: string;
    name: string | null;
    createdAt: Date;
    block: AccountBlock | null;
  } | null;
}

export interface ErasableVenue {
  id: string;
  name: string;
  isActive: boolean;
  /** Bodas suyas que aún tienen datos: hay que borrarlas antes. */
  weddings: number;
  members: number;
}

export interface WeddingErasureRepositoryPort {
  findPerson(email: string): Promise<PersonRecord>;
  /** Borra sus contactos y su rastro, y olvida su email en las visitas. */
  erasePerson(email: string, leadIds: string[]): Promise<void>;
  /**
   * Borra la cuenta y pone sus ficheros en la cola, si sigue sin boda, finca
   * ni equipo. `false` si ya no se puede.
   */
  eraseAccount(userId: string): Promise<boolean>;
  venues(): Promise<ErasableVenue[]>;
  /**
   * Borra la finca, lo que guardaba y las cuentas de su equipo que no tengan
   * otro acceso. Las facturas se quedan. `false` si le quedan bodas con datos.
   */
  eraseVenue(id: string): Promise<boolean>;
}

export const WEDDING_ERASURE_REPOSITORY = 'WEDDING_ERASURE_REPOSITORY';
