import { Injectable } from '@nestjs/common';
import { NoticesUseCases } from '../../weddings/application/use-cases/notices.use-cases';
import type { InstagramNotifierPort } from '../application/ports/instagram-notifier.port';

/** Por el centro de avisos de Unaly, con sus preferencias de email. */
@Injectable()
export class WeddingInstagramNotifier implements InstagramNotifierPort {
  constructor(private readonly notices: NoticesUseCases) {}

  waiting(c: { id: string; who: string; reason: string }): Promise<void> {
    return this.notices.instagram(c);
  }
}
