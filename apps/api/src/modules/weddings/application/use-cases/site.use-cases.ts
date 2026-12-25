import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  WeddingForbiddenError,
  WeddingGuestNotFoundError,
  WeddingInvalidError,
  WeddingNotFoundError,
  WeddingSiteSlugTakenError,
} from '../../domain/errors/wedding.errors';
import {
  canEditGuests,
  canSeeGuestContacts,
  type RsvpStatus,
} from '../../domain/services/guests';
import { guestName, type ChangeEntry } from '../../domain/services/history';
import {
  cleanSlug,
  defaultSlug,
  MAX_SITE_PHOTOS,
  menuPicking,
  siteUrl,
  type MenuPicking,
} from '../../domain/services/site';
import {
  canSeeWedding,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_CATERING_REPOSITORY,
  type WeddingCateringRepositoryPort,
} from '../ports/wedding-catering-repository.port';
import {
  WEDDING_DELIVERY_REPOSITORY,
  type WeddingDeliveryRepositoryPort,
} from '../ports/wedding-delivery-repository.port';
import {
  WEDDING_PORTAL_REPOSITORY,
  type WeddingPortalRepositoryPort,
} from '../ports/wedding-portal-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingDetail,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import {
  WEDDING_SITE_REPOSITORY,
  type Site,
  type SitePatch,
  type SiteSettings,
  type WeddingSiteRepositoryPort,
} from '../ports/wedding-site-repository.port';
import { HistoryUseCases } from './history.use-cases';
import { SiteFiles, type SitePhotoView } from './site-files';

export interface SiteSettingsView extends SiteSettings {
  canEdit: boolean;
  isPublished: boolean;
  slug: string;
  url: string;
  /** La web tal como quedará, aunque no esté publicada. */
  previewUrl: string;
  coverUrl: string | null;
  photos: SitePhotoView[];
  picking: MenuPicking;
  /** Con cuenta. */
  accounts: number;
}

export type SiteInput = Partial<SiteSettings> & {
  slug?: string;
  published?: boolean;
};

export interface SiteChoice {
  guestId: string;
  name: string;
  rsvpStatus: RsvpStatus;
  menuId: string | null;
  hasAccount: boolean;
}

export interface SiteChoices {
  menus: { id: string; name: string }[];
  guests: SiteChoice[];
}

/** La web de la boda para quien la monta: los novios y la organización. */
@Injectable()
export class SiteUseCases {
  constructor(
    @Inject(WEDDING_SITE_REPOSITORY)
    private readonly sites: WeddingSiteRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_PORTAL_REPOSITORY)
    private readonly portal: WeddingPortalRepositoryPort,
    @Inject(WEDDING_CATERING_REPOSITORY)
    private readonly catering: WeddingCateringRepositoryPort,
    @Inject(WEDDING_DELIVERY_REPOSITORY)
    private readonly deliveries: WeddingDeliveryRepositoryPort,
    private readonly files: SiteFiles,
    private readonly history: HistoryUseCases,
    private readonly config: ConfigService,
  ) {}

  async view(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<SiteSettingsView> {
    const { site, wedding } = await this.load(actor, weddingId);
    return this.build(actor, site, wedding);
  }

  async update(
    actor: WeddingActor,
    weddingId: string,
    input: SiteInput,
    now = new Date(),
  ): Promise<SiteSettingsView> {
    const { site } = await this.editable(actor, weddingId);
    const { slug, published, ...settings } = input;
    if (slug !== undefined) {
      const clean = cleanSlug(slug);
      if (!clean)
        throw new WeddingInvalidError(
          'La dirección necesita al menos tres letras o números.',
        );
      if (clean !== site.slug && !(await this.sites.setSlug(weddingId, clean)))
        throw new WeddingSiteSlugTakenError();
    }
    const patch: SitePatch = { ...settings };
    if (settings.venueText !== undefined)
      patch.venueText = settings.venueText?.trim() || null;
    if (published !== undefined && published !== !!site.publishedAt)
      patch.publishedAt = published ? now : null;
    if (Object.keys(patch).length) await this.sites.update(weddingId, patch);
    await this.history.record({ actor }, weddingId, [changeOf(patch)]);
    return this.view(actor, weddingId);
  }

  // ── Fotos ──────────────────────────────────────────────────────────────

  async addPhoto(
    actor: WeddingActor,
    weddingId: string,
    file: { photo: Buffer; thumb: Buffer },
  ): Promise<SiteSettingsView> {
    await this.editable(actor, weddingId);
    if ((await this.sites.photos(weddingId)).length >= MAX_SITE_PHOTOS)
      throw new WeddingInvalidError(
        `Caben ${MAX_SITE_PHOTOS} fotos. Quitad alguna para poner otra.`,
      );
    const saved = await this.files.save(weddingId, file.photo, file.thumb);
    try {
      await this.sites.addPhoto(weddingId, { ...saved, caption: null });
    } catch (e) {
      await this.files.remove([saved.storageKey, saved.thumbKey]);
      throw e;
    }
    return this.view(actor, weddingId);
  }

  async updatePhoto(
    actor: WeddingActor,
    weddingId: string,
    photoId: string,
    input: { caption?: string | null; first?: boolean },
  ): Promise<SiteSettingsView> {
    await this.editable(actor, weddingId);
    await this.photo(weddingId, photoId);
    if (input.caption !== undefined)
      await this.sites.updatePhoto(photoId, {
        caption: input.caption?.trim() || null,
      });
    if (input.first) await this.sites.movePhotoFirst(weddingId, photoId);
    return this.view(actor, weddingId);
  }

  async deletePhoto(
    actor: WeddingActor,
    weddingId: string,
    photoId: string,
  ): Promise<SiteSettingsView> {
    await this.editable(actor, weddingId);
    const photo = await this.photo(weddingId, photoId);
    await this.sites.deletePhoto(photoId);
    await this.files.remove([photo.storageKey, photo.thumbKey]);
    return this.view(actor, weddingId);
  }

  /** Foto de portada; sin `file`, vuelve el dibujo de la finca. */
  async setCover(
    actor: WeddingActor,
    weddingId: string,
    file: { photo: Buffer; thumb: Buffer } | null,
  ): Promise<SiteSettingsView> {
    const { site } = await this.editable(actor, weddingId);
    const saved =
      file && (await this.files.save(weddingId, file.photo, file.thumb));
    await this.sites.update(weddingId, { coverKey: saved?.storageKey ?? null });
    // La portada no usa miniatura.
    if (saved) await this.files.remove([saved.thumbKey]);
    if (site.coverKey) await this.files.remove([site.coverKey]);
    return this.view(actor, weddingId);
  }

  // ── Qué ha elegido cada uno ────────────────────────────────────────────

  async choices(actor: WeddingActor, weddingId: string): Promise<SiteChoices> {
    await this.load(actor, weddingId);
    const [guests, menus, accounts] = await Promise.all([
      this.catering.listSeatGuests(weddingId),
      this.catering.listMenus({ weddingId }),
      this.sites.guestIdsWithAccount(weddingId),
    ]);
    const has = new Set(accounts);
    return {
      menus: menus.map((m) => ({ id: m.id, name: m.name })),
      guests: guests
        .filter((g) =>
          g.ageGroup === 'BABY'
            ? false
            : g.rsvpStatus !== 'DECLINED' || has.has(g.id),
        )
        .map((g) => ({
          guestId: g.id,
          name: guestName(g),
          rsvpStatus: g.rsvpStatus,
          menuId: g.menuId,
          hasAccount: has.has(g.id),
        })),
    };
  }

  /** Si alguien la creó con otro nombre u otro email: que pueda repetirla. */
  async removeAccount(
    actor: WeddingActor,
    weddingId: string,
    guestId: string,
  ): Promise<void> {
    await this.editable(actor, weddingId);
    const guest = (await this.catering.listSeatGuests(weddingId)).find(
      (g) => g.id === guestId,
    );
    if (!guest || !(await this.sites.deleteAccount(weddingId, guestId)))
      throw new WeddingGuestNotFoundError(guestId);
    await this.history.record({ actor }, weddingId, [
      {
        section: 'ACCESS',
        action: `quitó la cuenta de ${guestName(guest)} en la web`,
      },
    ]);
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private async build(
    actor: WeddingActor,
    site: Site,
    wedding: WeddingDetail,
  ): Promise<SiteSettingsView> {
    const { weddingId, slug, publishedAt, coverKey } = site;
    const [preview, photos, rows, accounts, coverUrl] = await Promise.all([
      this.portal.previewToken(
        weddingId,
        randomBytes(24).toString('base64url'),
      ),
      this.sites.photos(weddingId),
      this.deliveries.rows([weddingId]),
      this.sites.guestIdsWithAccount(weddingId),
      coverKey ? this.files.url(coverKey) : null,
    ]);
    const url = siteUrl(this.config, slug);
    return {
      access: site.access,
      style: site.style,
      venueText: site.venueText,
      showSchedule: site.showSchedule,
      showVenue: site.showVenue,
      showDishes: site.showDishes,
      showPhotos: site.showPhotos,
      showInfo: site.showInfo,
      guestsPickMenu: site.guestsPickMenu,
      menuDeadline: site.menuDeadline,
      canEdit: canEditGuests(actor, weddingId),
      isPublished: !!publishedAt,
      slug,
      url,
      previewUrl: `${url}#ver=${preview}`,
      coverUrl,
      photos: await Promise.all(photos.map((p) => this.files.photo(p))),
      picking: menuPicking(
        site,
        rows.find((r) => r.kind === 'MENUS'),
        wedding.date,
      ),
      accounts: accounts.length,
    };
  }

  private async photo(weddingId: string, photoId: string) {
    const photo = (await this.sites.photos(weddingId)).find(
      (p) => p.id === photoId,
    );
    if (!photo) throw new WeddingInvalidError('Esa foto ya no está.');
    return photo;
  }

  private async editable(actor: WeddingActor, weddingId: string) {
    const found = await this.load(actor, weddingId);
    if (!canEditGuests(actor, weddingId))
      throw new WeddingForbiddenError('guests.write');
    return found;
  }

  private async load(actor: WeddingActor, weddingId: string) {
    const wedding = await this.weddings.findById(weddingId);
    if (
      !wedding ||
      !canSeeWedding(actor, {
        id: weddingId,
        venueId: wedding.venue?.id ?? null,
      })
    )
      throw new WeddingNotFoundError(weddingId);
    if (!canSeeGuestContacts(actor, weddingId))
      throw new WeddingForbiddenError('guests.read');
    const site = await this.sites.ensure(
      weddingId,
      defaultSlug(wedding.partnerAName, wedding.partnerBName),
    );
    return { site, wedding };
  }
}

function changeOf(patch: SitePatch): ChangeEntry {
  const action =
    patch.publishedAt === undefined
      ? 'cambió la web de la boda'
      : patch.publishedAt
        ? 'publicó la web de la boda'
        : 'ocultó la web de la boda';
  return { section: 'WEDDING', action };
}
