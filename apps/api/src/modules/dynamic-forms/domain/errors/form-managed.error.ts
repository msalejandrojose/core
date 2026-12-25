import { DomainError } from '../../../../shared/errors/domain-error';

export class FormManagedError extends DomainError {
  constructor(managedBy: string) {
    super('FORM_MANAGED', `Este formulario se cambia en ${managedBy}.`, {
      managedBy,
    });
  }
}
