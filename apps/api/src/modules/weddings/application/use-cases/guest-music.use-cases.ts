import { Injectable } from '@nestjs/common';
import { WeddingGuestSessionError } from '../../domain/errors/wedding.errors';
import type { SiteStyle } from '../../domain/services/site';
import { GuestSiteUseCases, type SiteVisitor } from './guest-site.use-cases';
import {
  MusicRequests,
  type AskInput,
  type GroupMusic,
} from './music-requests';

export interface GuestMusicView extends GroupMusic {
  isPreview: boolean;
  style: SiteStyle;
  partners: [string, string];
  /** Una persona sola: de tú. */
  solo: boolean;
}

/** Las canciones para el DJ, para quien entra en la web con su cuenta. */
@Injectable()
export class GuestMusicUseCases {
  constructor(
    private readonly site: GuestSiteUseCases,
    private readonly requests: MusicRequests,
  ) {}

  async view(slug: string, visitor: SiteVisitor): Promise<GuestMusicView> {
    const { site, wedding, isPreview, group } = await this.site.visit(
      slug,
      visitor,
    );
    if (!group && !isPreview) throw new WeddingGuestSessionError();
    return {
      ...(await this.requests.view(wedding, group)),
      isPreview: !group,
      style: site.style,
      partners: [wedding.partnerAName, wedding.partnerBName],
      solo: group?.guests.length === 1,
    };
  }

  async ask(
    slug: string,
    session: string | undefined,
    input: AskInput,
  ): Promise<GuestMusicView> {
    const { wedding, group, guestId } = await this.enter(slug, session);
    await this.requests.ask(wedding, group, guestId, input);
    return this.view(slug, { session });
  }

  async vote(
    slug: string,
    session: string | undefined,
    songId: string,
    on: boolean,
  ): Promise<GuestMusicView> {
    const { wedding, group, guestId } = await this.enter(slug, session);
    await this.requests.vote(wedding, group, guestId, songId, on);
    return this.view(slug, { session });
  }

  async withdraw(
    slug: string,
    session: string | undefined,
    songId: string,
  ): Promise<GuestMusicView> {
    const { wedding, group } = await this.enter(slug, session);
    await this.requests.withdraw(wedding, group, songId);
    return this.view(slug, { session });
  }

  private async enter(slug: string, session: string | undefined) {
    const { wedding, account, group } = await this.site.visit(slug, {
      session,
    });
    if (!account || !group) throw new WeddingGuestSessionError();
    return { wedding, group, guestId: account.guestId };
  }
}
