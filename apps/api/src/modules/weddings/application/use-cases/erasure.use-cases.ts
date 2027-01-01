import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
} from '../../domain/errors/wedding.errors';
import { canManageLegal } from '../../domain/services/legal';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import {
  WEDDING_ERASURE_REPOSITORY,
  type AccountBlock,
  type ErasableVenue,
  type PersonRecord,
  type WeddingErasureRepositoryPort,
} from '../ports/wedding-erasure-repository.port';

const BLOCKS: Record<AccountBlock['reason'], (name: string) => string> = {
  COUPLE: (n) =>
    `Su cuenta es de la boda de ${n}. Para borrarla, retira la boda y elimínala en la papelera.`,
  VENUE: (n) =>
    `Su cuenta es del equipo de ${n}. Quítala antes de ese equipo o borra la finca.`,
  SUPPLIER: (n) => `Su cuenta es del equipo de ${n}. Quítala antes de ahí.`,
  TEAM: () => 'Su cuenta tiene un rol en Unaly. Quítaselo antes en Equipo.',
};

/** Por qué no se puede borrar la cuenta, dicho para el administrador. */
export const blockText = (b: AccountBlock): string =>
  BLOCKS[b.reason]('name' in b ? b.name : '');

/**
 * Borrar lo que no va con una boda y no tiene plazo propio: los emails que se
 * dejan en la web, las cuentas que no llegan a tener boda y las fincas.
 */
@Injectable()
export class ErasureUseCases {
  private readonly logger = new Logger(ErasureUseCases.name);

  constructor(
    @Inject(WEDDING_ERASURE_REPOSITORY)
    private readonly erasure: WeddingErasureRepositoryPort,
  ) {}

  async findPerson(actor: WeddingActor, email: string): Promise<PersonRecord> {
    this.assertManage(actor);
    return this.erasure.findPerson(normalize(email));
  }

  /** Borra todo lo que se puede de ese email. No tiene vuelta atrás. */
  async erasePerson(actor: WeddingActor, email: string): Promise<void> {
    this.assertManage(actor);
    const clean = normalize(email);
    const { leads, visits, account } = await this.erasure.findPerson(clean);
    if (account?.id === actor.userId)
      throw new WeddingInvalidError('No puedes borrar tu propia cuenta.');
    const erasable = account && !account.block;
    if (!leads.length && !visits && !erasable)
      throw new WeddingInvalidError(
        account?.block
          ? blockText(account.block)
          : 'No hay nada que borrar de ese email.',
      );
    if (leads.length || visits)
      await this.erasure.erasePerson(
        clean,
        leads.map((l) => l.id),
      );
    if (erasable && !(await this.erasure.eraseAccount(account.id)))
      throw new WeddingInvalidError(
        'Su cuenta ha cambiado mientras tanto. Vuelve a buscarla.',
      );
    this.logger.log('Datos de una persona borrados a petición.');
  }

  async venues(actor: WeddingActor): Promise<ErasableVenue[]> {
    this.assertManage(actor);
    return this.erasure.venues();
  }

  /** Borra una finca y su equipo. No tiene vuelta atrás. */
  async eraseVenue(actor: WeddingActor, id: string): Promise<void> {
    this.assertManage(actor);
    const venue = (await this.erasure.venues()).find((v) => v.id === id);
    if (!venue) throw new WeddingInvalidError('No encontramos esa finca.');
    if (venue.weddings || !(await this.erasure.eraseVenue(id)))
      throw new WeddingInvalidError(
        `${venue.name} tiene bodas con datos. Retíralas y elimínalas antes, o espera a que pase su plazo.`,
      );
    this.logger.log(`Finca borrada: ${id}`);
  }

  private assertManage(actor: WeddingActor) {
    if (!canManageLegal(actor)) throw new WeddingForbiddenError('legal');
  }
}

const normalize = (email: string) => email.trim().toLowerCase();
