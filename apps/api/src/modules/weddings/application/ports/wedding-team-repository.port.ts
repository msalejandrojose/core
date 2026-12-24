export const WEDDING_TEAM_REPOSITORY = Symbol('WEDDING_TEAM_REPOSITORY');

/** Una persona del equipo organizador (usuario del backoffice con rol de bodas). */
export interface TeamMemberRow {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  /** Entra también con contraseña (no depende del enlace). */
  hasPassword: boolean;
  /** Códigos de los roles que tiene (de bodas y de la plataforma). */
  roleCodes: string[];
}

/** Boda que lleva una persona del equipo. */
export interface TeamWedding {
  id: string;
  title: string;
  date: Date | null;
  status: string;
  venueName: string | null;
  /** Es la coordinadora principal; si no, está en el equipo de la boda. */
  coordinator: boolean;
}

export interface WeddingTeamRepositoryPort {
  /** Bodas que coordina o en cuyo equipo está. */
  assignedWeddingIds(userId: string): Promise<string[]>;
  /**
   * Personas con alguno de estos roles. Las cuentas de finca y de novios no
   * aparecen aunque tengan uno.
   */
  listMembers(roleCodes: string[]): Promise<TeamMemberRow[]>;
  findMember(userId: string): Promise<TeamMemberRow | null>;
  /** Bodas de cada persona, por id de usuario. */
  weddingsOf(userIds: string[]): Promise<Map<string, TeamWedding[]>>;
  /**
   * Deja a la persona con este rol de bodas y sin los demás de `teamCodes`.
   * Los roles que no son de bodas (p. ej. `admin`) no se tocan.
   */
  setTeamRole(
    userId: string,
    roleCode: string,
    teamCodes: string[],
    assignedById: string,
  ): Promise<void>;
  /** Quita los roles de bodas y la saca de los equipos de boda. */
  removeFromTeam(userId: string, teamCodes: string[]): Promise<void>;
  addToWedding(weddingId: string, userId: string): Promise<void>;
  removeFromWedding(weddingId: string, userId: string): Promise<void>;
}
