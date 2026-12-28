import { DomainError } from '../../../shared/errors/domain-error';

export class InstagramConversationNotFoundError extends DomainError {
  constructor(id: string) {
    super('INSTAGRAM_CONVERSATION_NOT_FOUND', 'No existe esa conversación.', {
      id,
    });
  }
}

export class InstagramNotConnectedError extends DomainError {
  constructor() {
    super('INSTAGRAM_NOT_CONNECTED', 'Instagram no está conectado.');
  }
}

export class InstagramWindowClosedError extends DomainError {
  constructor() {
    super(
      'INSTAGRAM_WINDOW_CLOSED',
      'Instagram ya no deja contestar desde aquí. Escríbele desde la app de Instagram.',
    );
  }
}

export class InstagramTooLongError extends DomainError {
  constructor() {
    super(
      'INSTAGRAM_TOO_LONG',
      'A un comentario solo se le puede mandar un mensaje corto. Acórtalo un poco.',
    );
  }
}

/** Lo que contesta Meta cuando algo no va. */
export class InstagramRejectedError extends DomainError {
  constructor(reason: string) {
    super('INSTAGRAM_REJECTED', `Instagram no lo acepta: ${reason}`);
  }
}
