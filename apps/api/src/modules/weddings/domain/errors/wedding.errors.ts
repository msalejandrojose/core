import { DomainError } from '../../../../shared/errors/domain-error';

export class WeddingNotFoundError extends DomainError {
  constructor(id: string) {
    super('WEDDING_NOT_FOUND', 'No existe esa boda o no tienes acceso.', {
      id,
    });
  }
}

export class WeddingVenueNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      'WEDDING_VENUE_NOT_FOUND',
      'No existe esa finca o no tienes acceso.',
      {
        id,
      },
    );
  }
}

export class WeddingVenueSpaceNotFoundError extends DomainError {
  constructor(id: string) {
    super('WEDDING_VENUE_SPACE_NOT_FOUND', 'No existe ese espacio.', { id });
  }
}

export class WeddingVenueSlugTakenError extends DomainError {
  constructor(slug: string) {
    super('WEDDING_VENUE_SLUG_TAKEN', 'Ya hay una finca con ese nombre.', {
      slug,
    });
  }
}

export class WeddingDateTakenError extends DomainError {
  constructor(venueId: string, date: string) {
    super('WEDDING_DATE_TAKEN', 'La finca ya tiene esa fecha reservada.', {
      venueId,
      date,
    });
  }
}

export class WeddingForbiddenError extends DomainError {
  constructor(action: string) {
    super('WEDDING_FORBIDDEN', 'No tienes permiso para hacer esto.', {
      action,
    });
  }
}

export class WeddingInvalidError extends DomainError {
  constructor(reason: string) {
    super('WEDDING_INVALID', reason, { reason });
  }
}

export class WeddingUserTypeConflictError extends DomainError {
  constructor(email: string) {
    super(
      'WEDDING_USER_TYPE_CONFLICT',
      'Ese email ya tiene una cuenta de otro tipo (app o backoffice). Usa otro email.',
      { email },
    );
  }
}
