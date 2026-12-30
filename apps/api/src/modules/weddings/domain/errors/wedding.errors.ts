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

export class WeddingGuestGroupNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      'WEDDING_GUEST_GROUP_NOT_FOUND',
      'No existe ese grupo de invitados.',
      {
        id,
      },
    );
  }
}

export class WeddingGuestNotFoundError extends DomainError {
  constructor(id: string) {
    super('WEDDING_GUEST_NOT_FOUND', 'No existe ese invitado.', { id });
  }
}

export class WeddingRsvpNotFoundError extends DomainError {
  constructor() {
    super(
      'WEDDING_RSVP_NOT_FOUND',
      'Este enlace de invitación no es válido. Pide uno nuevo a los novios.',
    );
  }
}

export class WeddingRsvpClosedError extends DomainError {
  constructor(deadline: string) {
    super(
      'WEDDING_RSVP_CLOSED',
      'El plazo para confirmar ya ha terminado. Escribe a los novios si necesitas cambiar algo.',
      { deadline },
    );
  }
}

export class WeddingRsvpChangedError extends DomainError {
  constructor() {
    super(
      'WEDDING_RSVP_CHANGED',
      'La respuesta ha cambiado mientras la rellenabais. Revisadla y volved a enviarla.',
    );
  }
}

export class WeddingDeliveryOutdatedError extends DomainError {
  constructor() {
    super(
      'WEDDING_DELIVERY_OUTDATED',
      'Ha cambiado algo más mientras lo mirabas. Revísalo y vuelve a marcarlo.',
    );
  }
}

export class WeddingDayLinkNotFoundError extends DomainError {
  constructor() {
    super(
      'WEDDING_DAY_LINK_NOT_FOUND',
      'Este enlace no es válido o ya ha caducado. Pide uno nuevo a la organización.',
    );
  }
}

export class WeddingAlbumNotFoundError extends DomainError {
  constructor() {
    super(
      'WEDDING_ALBUM_NOT_FOUND',
      'Este enlace del álbum no es válido o ha cambiado. Escanea otra vez el QR o pídeselo a los novios.',
    );
  }
}

/** Falta entrar con un nombre, o la clave guardada ya no sirve. */
export class WeddingAlbumGuestNotFoundError extends DomainError {
  constructor() {
    super(
      'WEDDING_ALBUM_GUEST_NOT_FOUND',
      'Escribe tu nombre para entrar en el álbum.',
    );
  }
}

export class WeddingAlbumClosedError extends DomainError {
  constructor() {
    super(
      'WEDDING_ALBUM_CLOSED',
      'El álbum ya no acepta fotos nuevas. Puedes seguir viendo las que hay.',
    );
  }
}

export class WeddingAlbumPhotoNotFoundError extends DomainError {
  constructor() {
    super('WEDDING_ALBUM_PHOTO_NOT_FOUND', 'Esa foto ya no está en el álbum.');
  }
}

export class WeddingAlbumFullError extends DomainError {
  constructor(reason: string) {
    super('WEDDING_ALBUM_FULL', reason);
  }
}

export class WeddingAlbumDownloadExpiredError extends DomainError {
  constructor() {
    super(
      'WEDDING_ALBUM_DOWNLOAD_EXPIRED',
      'Este enlace de descarga ya no vale. Pide otro desde el álbum.',
    );
  }
}

export class WeddingThreadNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      'WEDDING_THREAD_NOT_FOUND',
      'No existe esa conversación o no estás en ella.',
      { id },
    );
  }
}

export class WeddingStaffNotFoundError extends DomainError {
  constructor(id: string) {
    super('WEDDING_STAFF_NOT_FOUND', 'No existe esa persona del personal.', {
      id,
    });
  }
}

export class WeddingSiteNotFoundError extends DomainError {
  constructor() {
    super(
      'WEDDING_SITE_NOT_FOUND',
      'Esta web no existe o los novios aún no la han publicado.',
    );
  }
}

export class WeddingSiteSlugTakenError extends DomainError {
  constructor() {
    super(
      'WEDDING_SITE_SLUG_TAKEN',
      'Esa dirección ya la usa otra boda. Probad con otra.',
    );
  }
}

export class WeddingGuestLoginError extends DomainError {
  constructor() {
    super('WEDDING_GUEST_LOGIN', 'Ese email y esa contraseña no coinciden.');
  }
}

export class WeddingGuestSessionError extends DomainError {
  constructor() {
    super('WEDDING_GUEST_SESSION', 'Tu sesión ha terminado. Vuelve a entrar.');
  }
}

export class WeddingGuestAccountTakenError extends DomainError {
  constructor() {
    super(
      'WEDDING_GUEST_ACCOUNT_TAKEN',
      'Esa persona o ese email ya tienen cuenta. Entra con tu contraseña.',
    );
  }
}

export class WeddingGuestResetError extends DomainError {
  constructor() {
    super('WEDDING_GUEST_RESET', 'Este enlace ya no vale. Pide otro.');
  }
}

/** Hay una versión nueva de las condiciones o la privacidad por aceptar. */
export class WeddingLegalPendingError extends DomainError {
  constructor(kinds: string[]) {
    super(
      'WEDDING_LEGAL_PENDING',
      'Antes de seguir, acepta las condiciones de uso y la política de privacidad.',
      { kinds },
    );
  }
}

export class WeddingLegalNotFoundError extends DomainError {
  constructor(what: string) {
    super('WEDDING_LEGAL_NOT_FOUND', 'Este texto aún no está publicado.', {
      what,
    });
  }
}

export class WeddingDataRequestNotFoundError extends DomainError {
  constructor(id: string) {
    super('WEDDING_DATA_REQUEST_NOT_FOUND', 'No existe esa petición.', { id });
  }
}

export class WeddingSurveyLinkError extends DomainError {
  constructor() {
    super(
      'WEDDING_SURVEY_LINK',
      'Este enlace ya no vale. Abre el último correo que te llegó.',
    );
  }
}

export class WeddingSurveyClosedError extends DomainError {
  constructor(message = 'La encuesta ya está cerrada.') {
    super('WEDDING_SURVEY_CLOSED', message);
  }
}

export class WeddingOfferNotFoundError extends DomainError {
  constructor(id: string) {
    super('WEDDING_OFFER_NOT_FOUND', 'Ese presupuesto ya no existe.', { id });
  }
}

export class WeddingOfferLinkError extends DomainError {
  constructor() {
    super(
      'WEDDING_OFFER_LINK',
      'Este enlace no funciona. Pide a la finca que te lo mande otra vez.',
    );
  }
}

/** Ha cambiado mientras lo tenía delante, o ya no está como él cree. */
export class WeddingOfferChangedError extends DomainError {
  constructor(message = 'El presupuesto ha cambiado. Míralo otra vez.') {
    super('WEDDING_OFFER_CHANGED', message);
  }
}

export class WeddingAgreementNotFoundError extends DomainError {
  constructor() {
    super('WEDDING_AGREEMENT_NOT_FOUND', 'Ese acuerdo ya no existe.');
  }
}

export class WeddingAgreementLinkError extends DomainError {
  constructor() {
    super(
      'WEDDING_AGREEMENT_LINK',
      'Este enlace no funciona. Pide a la pareja que te lo mande otra vez.',
    );
  }
}

/** La pareja lo ha cambiado mientras el proveedor contestaba. */
export class WeddingAgreementChangedError extends DomainError {
  constructor(message = 'La pareja ha cambiado algo. Míralo otra vez.') {
    super('WEDDING_AGREEMENT_CHANGED', message);
  }
}

export class WeddingReviewNotFoundError extends DomainError {
  constructor() {
    super('WEDDING_REVIEW_NOT_FOUND', 'Esa reseña ya no está.');
  }
}
