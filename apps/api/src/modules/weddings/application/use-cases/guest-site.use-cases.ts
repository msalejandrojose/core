import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  PASSWORD_HASHER,
  type PasswordHasherPort,
} from '../../../iam/application/ports/password-hasher.port';
import { renderActionEmail } from '../../../iam/domain/services/action-email';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import {
  WeddingGuestAccountTakenError,
  WeddingGuestLoginError,
  WeddingGuestResetError,
  WeddingGuestSessionError,
  WeddingInvalidError,
  WeddingRsvpNotFoundError,
  WeddingSiteNotFoundError,
} from '../../domain/errors/wedding.errors';
import type { GuestDiet } from '../../domain/services/diet';
import { weddingOver } from '../../domain/services/guest-portal';
import {
  rsvpOpen,
  rsvpPublicUrl,
  type GuestAgeGroup,
  type RsvpStatus,
} from '../../domain/services/guests';
import { missingFor } from '../../domain/services/gifts';
import { guestName } from '../../domain/services/history';
import {
  menuPicking,
  menusFor,
  normalEmail,
  siteUrl,
  type MenuPicking,
  type SiteAccess,
  type SiteStyle,
} from '../../domain/services/site';
import {
  WEDDING_ALBUM_REPOSITORY,
  type WeddingAlbumRepositoryPort,
} from '../ports/wedding-album-repository.port';
import {
  WEDDING_CATERING_REPOSITORY,
  type WeddingCateringRepositoryPort,
} from '../ports/wedding-catering-repository.port';
import {
  WEDDING_DELIVERY_REPOSITORY,
  type WeddingDeliveryRepositoryPort,
} from '../ports/wedding-delivery-repository.port';
import {
  WEDDING_GIFT_REPOSITORY,
  type WeddingGiftRepositoryPort,
} from '../ports/wedding-gift-repository.port';
import {
  WEDDING_GUEST_REPOSITORY,
  type AllergenRef,
  type Guest,
  type GuestGroup,
  type WeddingGuestRepositoryPort,
} from '../ports/wedding-guest-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingDetail,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import {
  WEDDING_SITE_REPOSITORY,
  type GuestAccount,
  type Site,
  type WeddingSiteRepositoryPort,
} from '../ports/wedding-site-repository.port';
import { AlbumFiles } from './album-files';
import {
  GuestPortalUseCases,
  publicMenu,
  type PortalInfo,
  type PortalMenuView,
} from './guest-portal.use-cases';
import { HistoryUseCases } from './history.use-cases';
import { MusicRequests } from './music-requests';
import { SiteFiles, type SitePhotoView } from './site-files';

const DAY = 86_400_000;
const SESSION_DAYS = 180;
const RESET_HOURS = 1;
/** Lo que tarda siempre «He olvidado mi contraseña», exista o no el email. */
const FORGOT_MS = 1500;

/** Con qué entra: su sesión, o el enlace de prueba de los novios. */
export interface SiteVisitor {
  session?: string;
  preview?: string;
}

export interface PublicSiteView {
  slug: string;
  style: SiteStyle;
  access: SiteAccess;
  partners: [string, string];
  /** Hay que entrar para ver algo: lo demás viene vacío. */
  locked: boolean;
  isPreview: boolean;
  /** Ha entrado con su cuenta. */
  signedIn: boolean;
  date: Date | null;
  isOver: boolean;
  coverUrl: string | null;
  venue: {
    name: string;
    city: string | null;
    address: string | null;
    mapUrl: string | null;
    text: string | null;
  } | null;
  moments: PortalInfo['moments'];
  googleCalendarUrl: string | null;
  menus: PortalMenuView[];
  photos: SitePhotoView[];
  dressCode: string | null;
  transport: string | null;
  lodging: string | null;
  other: string | null;
}

export interface MySiteGuest {
  id: string;
  firstName: string;
  lastName: string | null;
  ageGroup: GuestAgeGroup;
  rsvpStatus: RsvpStatus;
  needsBus: boolean;
  allergenIds: string[];
  dietaryNotes: string | null;
  diet: GuestDiet | null;
  table: string | null;
  menuId: string | null;
  /** Entre cuáles puede elegir; vacío si no elige. */
  optionIds: string[];
}

/** Lo que solo ve cada grupo al entrar con su cuenta. */
export interface MySiteView {
  isPreview: boolean;
  me: { guestId: string; firstName: string; email: string } | null;
  guests: MySiteGuest[];
  showMenu: boolean;
  showTables: boolean;
  menus: PortalMenuView[];
  allergens: AllergenRef[];
  picking: MenuPicking & { enabled: boolean };
  /** El texto de los novios; con la lista de regalos, sobra. */
  gifts: string | null;
  /** Los novios tienen lista de regalos. */
  hasGiftList: boolean;
  /** Los invitados piden canciones para el DJ. */
  hasMusic: boolean;
  contact: PortalInfo['contact'];
  /** Su enlace para responder; `null` en el ejemplo. */
  rsvpUrl: string | null;
  rsvpOpen: boolean;
  /** El álbum de fotos de los invitados, si los novios lo tienen. */
  albumUrl: string | null;
}

export interface SiteInvitation {
  people: { id: string; firstName: string; hasAccount: boolean }[];
}

const hashOf = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');

/**
 * La web de la boda para quien la visita. La parte pública no lleva nada de
 * ningún invitado; lo de cada uno pide una cuenta, que solo se crea desde el
 * enlace de su invitación.
 */
@Injectable()
export class GuestSiteUseCases {
  private readonly logger = new Logger(GuestSiteUseCases.name);

  constructor(
    @Inject(WEDDING_SITE_REPOSITORY)
    private readonly sites: WeddingSiteRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_GUEST_REPOSITORY)
    private readonly guests: WeddingGuestRepositoryPort,
    @Inject(WEDDING_CATERING_REPOSITORY)
    private readonly catering: WeddingCateringRepositoryPort,
    @Inject(WEDDING_DELIVERY_REPOSITORY)
    private readonly deliveries: WeddingDeliveryRepositoryPort,
    @Inject(WEDDING_ALBUM_REPOSITORY)
    private readonly albums: WeddingAlbumRepositoryPort,
    @Inject(WEDDING_GIFT_REPOSITORY)
    private readonly giftLists: WeddingGiftRepositoryPort,
    @Inject(PASSWORD_HASHER) private readonly passwords: PasswordHasherPort,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    private readonly portal: GuestPortalUseCases,
    private readonly files: SiteFiles,
    private readonly albumFiles: AlbumFiles,
    private readonly history: HistoryUseCases,
    private readonly requests: MusicRequests,
    private readonly config: ConfigService,
  ) {}

  // ── La parte pública ───────────────────────────────────────────────────

  async view(slug: string, visitor: SiteVisitor): Promise<PublicSiteView> {
    const { site, wedding, isPreview } = await this.open(slug, visitor);
    const account = await this.accountOf(site, visitor);
    const base = {
      slug: site.slug,
      style: site.style,
      access: site.access,
      partners: [wedding.partnerAName, wedding.partnerBName] as [
        string,
        string,
      ],
      isPreview,
      signedIn: !!account,
    };
    if (site.access === 'GUESTS' && !account && !isPreview)
      return { ...base, ...LOCKED };
    const [info, menus, photos, coverUrl] = await Promise.all([
      this.portal.info(wedding, []),
      site.showDishes ? this.catering.listMenus({ weddingId: wedding.id }) : [],
      site.showPhotos ? this.sites.photos(wedding.id) : [],
      site.coverKey ? this.files.url(site.coverKey) : null,
    ]);
    const texts = site.showInfo ? info : null;
    return {
      ...base,
      locked: false,
      date: wedding.date,
      isOver: weddingOver(wedding.date),
      coverUrl,
      venue: wedding.venue && {
        name: wedding.venue.name,
        city: wedding.venue.city,
        address: site.showVenue ? (info?.address ?? null) : null,
        mapUrl: site.showVenue ? (info?.mapUrl ?? null) : null,
        text: site.showVenue ? site.venueText : null,
      },
      moments: site.showSchedule ? (info?.moments ?? []) : [],
      googleCalendarUrl: info?.googleCalendarUrl ?? null,
      menus: menus
        .filter((m) => m.isActive && m.dishes.length)
        .sort((a, b) => Number(b.kind === 'ADULT') - Number(a.kind === 'ADULT'))
        .map(publicMenu),
      photos: await Promise.all(photos.map((p) => this.files.photo(p))),
      dressCode: texts?.dressCode ?? null,
      transport: texts?.transport ?? null,
      lodging: texts?.lodging ?? null,
      other: texts?.other ?? null,
    };
  }

  // ── La cuenta ──────────────────────────────────────────────────────────

  /** Quién puede crear cuenta con esta invitación. */
  async invitation(slug: string, token: string): Promise<SiteInvitation> {
    const { site } = await this.open(slug);
    const group = await this.groupOf(site, token);
    const has = new Set(await this.sites.guestIdsWithAccount(site.weddingId));
    return {
      people: adults(group).map((g) => ({
        id: g.id,
        firstName: g.firstName,
        hasAccount: has.has(g.id),
      })),
    };
  }

  async register(
    slug: string,
    input: { token: string; guestId: string; email: string; password: string },
    now = new Date(),
  ): Promise<{ session: string }> {
    const { site } = await this.open(slug);
    const group = await this.groupOf(site, input.token);
    const guest = adults(group).find((g) => g.id === input.guestId);
    if (!guest) throw new WeddingInvalidError('Elige quién eres.');
    const account = await this.sites.createAccount({
      weddingId: site.weddingId,
      guestId: guest.id,
      email: normalEmail(input.email),
      passwordHash: await this.passwords.hash(input.password),
    });
    if (!account) throw new WeddingGuestAccountTakenError();
    await this.history.record({ guest: group.name }, site.weddingId, [
      {
        section: 'ACCESS',
        action: `creó la cuenta de ${guestName(guest)} en la web`,
      },
    ]);
    return this.startSession(account, now);
  }

  async login(
    slug: string,
    input: { email: string; password: string },
    now = new Date(),
  ): Promise<{ session: string }> {
    const { site } = await this.open(slug);
    const account = await this.sites.accountByEmail(
      site.weddingId,
      normalEmail(input.email),
    );
    if (!account) {
      // Lo mismo que tarda comprobarla: el tiempo no dice si tiene cuenta.
      await this.passwords.hash(input.password);
      throw new WeddingGuestLoginError();
    }
    if (!(await this.passwords.verify(account.passwordHash, input.password)))
      throw new WeddingGuestLoginError();
    return this.startSession(account, now);
  }

  async logout(session: string | undefined): Promise<void> {
    if (session) await this.sites.deleteSession(hashOf(session));
  }

  /**
   * Con cuenta, le manda un enlace para poner otra contraseña; sin ella, el de
   * su invitación si su email está en la lista. Responde y tarda siempre igual.
   */
  async forgot(slug: string, email: string, now = new Date()): Promise<void> {
    const { site, wedding } = await this.open(slug);
    await Promise.all([
      new Promise((r) => setTimeout(r, FORGOT_MS)),
      this.help(site, wedding, normalEmail(email), now).catch((e: unknown) =>
        this.logger.error(`No se pudo mandar el email de acceso: ${String(e)}`),
      ),
    ]);
  }

  async reset(
    slug: string,
    input: { token: string; password: string },
    now = new Date(),
  ): Promise<{ session: string }> {
    const { site } = await this.open(slug);
    const account = await this.sites.useReset(
      site.weddingId,
      hashOf(input.token),
      await this.passwords.hash(input.password),
      now,
    );
    if (!account) throw new WeddingGuestResetError();
    return this.startSession(account, now);
  }

  // ── Lo suyo ────────────────────────────────────────────────────────────

  async mine(
    slug: string,
    visitor: SiteVisitor,
    now = new Date(),
  ): Promise<MySiteView> {
    const { site, wedding, isPreview } = await this.open(slug, visitor);
    const account = await this.accountOf(site, visitor);
    const group = account && (await this.guests.findGroup(account.groupId));
    if (account && group)
      return this.build(site, wedding, group.guests, now, { account, group });
    if (!isPreview) throw new WeddingGuestSessionError();
    const sample = await this.portal.sampleGuest(wedding.id);
    return this.build(site, wedding, [{ ...SAMPLE, ...sample }], now, null);
  }

  /** Elige menú para alguien de su grupo. */
  async chooseMenu(
    slug: string,
    session: string | undefined,
    input: { guestId: string; menuId: string },
    now = new Date(),
  ): Promise<MySiteView> {
    const { site, wedding } = await this.open(slug, { session });
    const account = await this.accountOf(site, { session });
    const group = account && (await this.guests.findGroup(account.groupId));
    if (!group) throw new WeddingGuestSessionError();
    const guest = group.guests.find((g) => g.id === input.guestId);
    if (!guest) throw new WeddingInvalidError('Esa persona no es de tu grupo.');
    if (!(await this.picking(site, wedding, now)).open)
      throw new WeddingInvalidError(
        'Ya no se puede cambiar de menú. Si es importante, escribe a los novios.',
      );
    const menus = await this.catering.listMenus({ weddingId: wedding.id });
    const menu = menusFor(guest, menus).find((m) => m.id === input.menuId);
    if (!menu) throw new WeddingInvalidError('Ese menú no se puede elegir.');
    if (guest.menuId !== menu.id) {
      await this.catering.assignMenus([{ guestId: guest.id, menuId: menu.id }]);
      await this.history.record({ guest: group.name }, wedding.id, [
        {
          section: 'MENUS',
          action: `eligió el menú de ${guestName(guest)}`,
          before: menus.find((m) => m.id === guest.menuId)?.name ?? 'Sin menú',
          after: menu.name,
        },
      ]);
    }
    return this.mine(slug, { session }, now);
  }

  /** Quién abre la web, para lo que va en otras páginas: regalos y canciones. */
  async visit(slug: string, visitor: SiteVisitor) {
    const { site, wedding, isPreview } = await this.open(slug, visitor);
    const account = await this.accountOf(site, visitor);
    const group = account && (await this.guests.findGroup(account.groupId));
    return { site, wedding, isPreview, account, group };
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private async build(
    site: Site,
    wedding: WeddingDetail,
    people: Guest[],
    now: Date,
    owner: { account: GuestAccount; group: GuestGroup } | null,
  ): Promise<MySiteView> {
    const [info, picking, menus, allergens, album, hasGiftList, music] =
      await Promise.all([
        this.portal.info(wedding, people, now),
        this.picking(site, wedding, now),
        this.catering.listMenus({ weddingId: wedding.id }),
        this.guests.listAllergens(),
        this.albums.find(wedding.id),
        this.hasGiftList(wedding.id),
        this.requests.state(wedding, now),
      ]);
    const over = weddingOver(wedding.date, now);
    const attending = info?.attending ?? null;
    const enabled = site.guestsPickMenu && !over;
    const showMenu = !!attending && (attending.showMenu || enabled);
    const guests = people.map((g): MySiteGuest => {
      const seat = attending?.guests.find((x) => x.id === g.id);
      const own = showMenu && menus.some((m) => m.id === g.menuId);
      return {
        id: g.id,
        firstName: g.firstName,
        lastName: g.lastName,
        ageGroup: g.ageGroup,
        rsvpStatus: g.rsvpStatus,
        needsBus: g.needsBus,
        allergenIds: g.allergens.map((a) => a.id),
        dietaryNotes: g.dietaryNotes,
        diet: g.diet,
        table: seat?.table ?? null,
        menuId: own && g.rsvpStatus === 'ATTENDING' ? g.menuId : null,
        optionIds: enabled ? menusFor(g, menus).map((m) => m.id) : [],
      };
    });
    const used = new Set(guests.flatMap((g) => [g.menuId, ...g.optionIds]));
    const me = owner && people.find((g) => g.id === owner.account.guestId);
    return {
      isPreview: !owner,
      me: me
        ? {
            guestId: me.id,
            firstName: me.firstName,
            email: owner.account.email,
          }
        : null,
      guests,
      showMenu,
      showTables: !!attending?.showTables,
      menus: menus.filter((m) => used.has(m.id)).map(publicMenu),
      allergens,
      picking: { ...picking, enabled },
      gifts: hasGiftList ? null : (attending?.gifts ?? null),
      hasGiftList,
      hasMusic: music === 'PARTY' || (music !== 'OFF' && !over),
      contact: info?.contact ?? null,
      rsvpUrl: owner && rsvpPublicUrl(this.config, owner.group.rsvpToken),
      rsvpOpen: rsvpOpen(wedding.rsvpDeadline, now) && !over,
      albumUrl:
        album && !album.purgedAt
          ? this.albumFiles.publicUrl('album', album.token)
          : null,
    };
  }

  private async hasGiftList(weddingId: string): Promise<boolean> {
    const [settings, gifts] = await Promise.all([
      this.giftLists.settings(weddingId),
      this.giftLists.gifts(weddingId),
    ]);
    return missingFor(settings, gifts) === null;
  }

  private async picking(site: Site, wedding: WeddingDetail, now: Date) {
    const rows = await this.deliveries.rows([wedding.id]);
    const picking = menuPicking(
      site,
      rows.find((r) => r.kind === 'MENUS'),
      wedding.date,
      now,
    );
    return {
      ...picking,
      open: picking.open && !weddingOver(wedding.date, now),
    };
  }

  private async help(
    site: Site,
    wedding: WeddingDetail,
    email: string,
    now: Date,
  ): Promise<void> {
    const couple = `${wedding.partnerAName} y ${wedding.partnerBName}`;
    const url = siteUrl(this.config, site.slug);
    const send = (cta: string, intro: string, link: string) =>
      this.mailer.send({
        to: email,
        subject: `La boda de ${couple}`,
        html: renderActionEmail({
          title: `La boda de ${couple}`,
          intro,
          cta,
          url: link,
        }),
        text: `${intro}\n${link}`,
      });
    const account = await this.sites.accountByEmail(site.weddingId, email);
    if (account) {
      const token = newToken();
      await this.sites.setReset(
        account.id,
        hashOf(token),
        new Date(now.getTime() + RESET_HOURS * 3_600_000),
      );
      await send(
        'Poner otra contraseña',
        'Pon una contraseña nueva para entrar en la web de la boda. El enlace vale una hora.',
        `${url}#clave=${token}`,
      );
      return;
    }
    const group = (await this.guests.listGroups(site.weddingId)).find((g) =>
      [g.contactEmail, ...g.guests.map((x) => x.email)].some(
        (e) => e && normalEmail(e) === email,
      ),
    );
    if (group)
      await send(
        'Crear mi cuenta',
        'Todavía no tienes cuenta en la web de la boda. Créala con este enlace y verás lo que los novios han preparado para ti.',
        `${url}#invitacion=${group.rsvpToken}`,
      );
  }

  private async startSession(account: GuestAccount, now: Date) {
    const session = newToken();
    await this.sites.createSession(
      account.id,
      hashOf(session),
      new Date(now.getTime() + SESSION_DAYS * DAY),
      now,
    );
    return { session };
  }

  private async accountOf(site: Site, visitor: SiteVisitor) {
    if (!visitor.session) return null;
    return this.sites.accountBySession(
      site.weddingId,
      hashOf(visitor.session),
      new Date(),
    );
  }

  private async groupOf(site: Site, token: string): Promise<GuestGroup> {
    const group = token ? await this.guests.findGroupByToken(token) : null;
    if (group?.weddingId !== site.weddingId)
      throw new WeddingRsvpNotFoundError();
    return group;
  }

  /** Publicada, o abierta desde la app de los novios con su enlace de prueba. */
  private async open(slug: string, visitor: SiteVisitor = {}) {
    const site = await this.sites.findBySlug(slug.toLowerCase());
    const wedding = site && (await this.weddings.findById(site.weddingId));
    if (!wedding || wedding.status === 'CANCELLED')
      throw new WeddingSiteNotFoundError();
    const isPreview =
      !!visitor.preview &&
      (await this.portal.weddingIdByPreview(visitor.preview)) === wedding.id;
    if (!site.publishedAt && !isPreview) throw new WeddingSiteNotFoundError();
    return { site, wedding, isPreview };
  }
}

const adults = (group: GuestGroup) =>
  group.guests.filter((g) => g.ageGroup === 'ADULT');

const LOCKED = {
  locked: true,
  date: null,
  isOver: false,
  coverUrl: null,
  venue: null,
  moments: [],
  googleCalendarUrl: null,
  menus: [],
  photos: [],
  dressCode: null,
  transport: null,
  lodging: null,
  other: null,
};

/** Una persona inventada para que los novios vean cómo queda. */
const SAMPLE: Guest = {
  id: 'ejemplo',
  groupId: 'ejemplo',
  firstName: 'Persona',
  lastName: 'de ejemplo',
  email: null,
  phone: null,
  ageGroup: 'ADULT',
  isPlusOne: false,
  rsvpStatus: 'ATTENDING',
  respondedAt: null,
  dietaryNotes: null,
  diet: null,
  isPregnant: false,
  severeAllergy: false,
  healthNotedAt: null,
  needsBus: false,
  notes: null,
  allergens: [],
  menuId: null,
  tableId: null,
  seatNumber: null,
};
