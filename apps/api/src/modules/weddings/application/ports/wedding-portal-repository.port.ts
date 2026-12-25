import type { DayTimes } from '../../domain/services/day';

export const WEDDING_PORTAL_REPOSITORY = Symbol('WEDDING_PORTAL_REPOSITORY');

/** Lo que escriben los novios o la organización para sus invitados. */
export interface PortalTexts {
  dressCode: string | null;
  transport: string | null;
  lodging: string | null;
  gifts: string | null;
  other: string | null;
  contactName: string | null;
  contactPhone: string | null;
}

export interface Portal extends PortalTexts {
  showMenu: boolean;
  showTables: boolean;
}

export interface PortalMoment extends DayTimes {
  title: string;
  /** Espacio de la finca. */
  space: string | null;
  /** Lugar fuera de la finca. */
  location: string | null;
  visibleToCouple: boolean;
  visibleToGuests: boolean;
}

export interface PortalPlace {
  name: string;
  address: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface WeddingPortalRepositoryPort {
  find(weddingId: string): Promise<Portal | null>;
  /** El enlace de ejemplo; si la boda aún no tiene, se queda con `token`. */
  previewToken(weddingId: string, token: string): Promise<string>;
  weddingIdByPreview(token: string): Promise<string | null>;
  /** La fila existe: antes se ha pedido `previewToken`. */
  update(weddingId: string, data: Partial<Portal>): Promise<void>;
  /** Por hora del plan. */
  moments(weddingId: string): Promise<PortalMoment[]>;
  /** Solo toca los momentos de esa boda que ven los novios. */
  setMoments(
    weddingId: string,
    moments: { id: string; visible: boolean }[],
  ): Promise<void>;
  /** Dirección de la web de la boda, si está publicada. */
  publishedSlug(weddingId: string): Promise<string | null>;
  place(weddingId: string): Promise<PortalPlace | null>;
}
