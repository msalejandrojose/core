import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { renderActionEmail } from '../../../iam/domain/services/action-email';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import {
  STORAGE_PORT,
  type StoragePort,
} from '../../../storage/application/ports/storage.port';
import { FileViewTokenService } from '../../../storage/infrastructure/http/file-view-token.service';
import {
  WeddingDataRequestNotFoundError,
  WeddingDateTakenError,
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingLegalNotFoundError,
  WeddingNotFoundError,
  WeddingRsvpNotFoundError,
} from '../../domain/errors/wedding.errors';
import { AGENT_AUDIENCES } from '../../domain/services/assistant';
import {
  ACCEPTED_KINDS,
  canManageLegal,
  eraseDayOf,
  fillLegalText,
  inForce,
  LEGAL_KINDS,
  LEGAL_TITLES,
  legalBlocks,
  NOTICE_DAYS,
  RETENTION_OPTIONS,
  requestDueDate,
  type LegalBlock,
  type LegalKind,
  type LegalSettings,
} from '../../domain/services/legal';
import { DEFAULT_LEGAL_TEXTS } from '../../domain/services/legal-texts';
import { localDate, localHour } from '../../domain/services/reminders';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import {
  WEDDING_GUEST_REPOSITORY,
  type WeddingGuestRepositoryPort,
} from '../ports/wedding-guest-repository.port';
import {
  WEDDING_LEGAL_REPOSITORY,
  type AgreementParty,
  type DataRequestKind,
  type DataRequestRow,
  type GuestDataSheet,
  type GuestMatch,
  type LegalAcceptanceData,
  type LegalDocumentRow,
  type RetentionWedding,
  type WeddingLegalRepositoryPort,
} from '../ports/wedding-legal-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import {
  WEDDING_VENUE_REPOSITORY,
  type WeddingVenueRepositoryPort,
} from '../ports/wedding-venue-repository.port';
import { AlbumEraser } from './album-eraser';
import { SiteEraser } from './site-eraser';

/** Bodas y ficheros que se borran en cada repaso. */
const ERASE_BATCH = 20;
const FILE_BATCH = 100;
const REQUESTS_SHOWN = 100;
/** Avisos de cambios por repaso y por día: el correo tiene un tope diario. */
const NOTICE_BATCH = 10;
const NOTICES_PER_DAY = 50;

/** Página de cada texto en la web pública. */
export const LEGAL_PATHS: Record<LegalKind, string> = {
  TERMS: 'condiciones',
  PRIVACY: 'privacidad',
  NOTICE: 'aviso-legal',
  DPA: 'encargo',
  RETENTION: 'conservacion',
};

export interface LegalDocumentView {
  kind: LegalKind;
  title: string;
  version: number;
  publishedAt: Date;
  blocks: LegalBlock[];
  /** La anunciada, con lo que cambia y desde cuándo. */
  next: {
    version: number;
    effectiveAt: Date;
    changeNote: string | null;
    blocks: LegalBlock[];
  } | null;
}

/** Cómo se publica: avisando un mes antes o para que valga ya. */
export interface PublishInput {
  /** Solo por ley, por seguridad o para corregir una errata. */
  now: boolean;
  changeNote: string | null;
}

export interface PendingDocument {
  id: string;
  kind: LegalKind;
  title: string;
  version: number;
  publishedAt: Date;
}

/** Lo que alguien tiene por aceptar al entrar. */
export interface LegalGate {
  pending: PendingDocument[];
  retentionDays: number | null;
}

export interface LegalDocumentStatus {
  kind: LegalKind;
  title: string;
  /** Versión publicada, si hay. */
  publishedVersion: number | null;
  publishedAt: Date | null;
  /** Versión anunciada, cuándo empieza y a cuántos se ha avisado. */
  upcoming: { version: number; effectiveAt: Date; notified: number } | null;
  /** Versión que se publicaría ahora; `null` si no hay cambios. */
  draftVersion: number | null;
  /** Datos del titular que faltan para publicarla. */
  missing: string[];
  mustAccept: boolean;
}

export interface TrashedWedding {
  wedding: RetentionWedding;
  eraseDay: string | null;
}

export interface LegalOverview {
  settings: LegalSettings;
  documents: LegalDocumentStatus[];
  acceptances: { people: number; accepted: number; published: boolean };
  dpaVersion: number | null;
  agreements: AgreementParty[];
  /** Bodas celebradas con datos, la que antes se borra primero. */
  toErase: TrashedWedding[];
  trash: TrashedWedding[];
  requests: DataRequestRow[];
}

export interface DataRequestInput {
  kind: DataRequestKind;
  name: string;
  email: string | null;
  message: string | null;
  guestId: string | null;
}

const clean = (v: string | null | undefined) => v?.trim() || null;

/**
 * Lo legal mínimo: textos con versiones que se aceptan al entrar, acuerdos
 * con fincas y caterings, papelera de bodas, borrado de datos y peticiones de las
 * personas sobre sus datos.
 */
@Injectable()
export class LegalUseCases {
  private readonly logger = new Logger(LegalUseCases.name);
  private running = false;
  private noticing = false;

  constructor(
    @Inject(WEDDING_LEGAL_REPOSITORY)
    private readonly legal: WeddingLegalRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_VENUE_REPOSITORY)
    private readonly venues: WeddingVenueRepositoryPort,
    @Inject(WEDDING_GUEST_REPOSITORY)
    private readonly guests: WeddingGuestRepositoryPort,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    private readonly viewTokens: FileViewTokenService,
    private readonly sites: SiteEraser,
    private readonly albums: AlbumEraser,
    private readonly config: ConfigService,
  ) {}

  // ── Leer y aceptar ─────────────────────────────────────────────────────

  async read(kind: LegalKind): Promise<LegalDocumentView> {
    const [doc, next] = await Promise.all([
      this.legal.latestPublished(kind),
      this.legal.upcoming(kind),
    ]);
    if (!doc?.text || !doc.publishedAt)
      throw new WeddingLegalNotFoundError(kind);
    return {
      kind,
      title: LEGAL_TITLES[kind],
      version: doc.version,
      publishedAt: doc.effectiveAt ?? doc.publishedAt,
      blocks: legalBlocks(doc.text),
      next:
        next?.text && next.effectiveAt
          ? {
              version: next.version,
              effectiveAt: next.effectiveAt,
              changeNote: next.changeNote,
              blocks: legalBlocks(next.text),
            }
          : null,
    };
  }

  async gate(userId: string): Promise<LegalGate> {
    const [pending, settings] = await Promise.all([
      this.legal.pendingFor(userId, ACCEPTED_KINDS),
      this.legal.settings(),
    ]);
    return {
      pending: pending.map((d) => ({
        id: d.id,
        kind: d.kind,
        title: LEGAL_TITLES[d.kind],
        version: d.version,
        publishedAt: d.effectiveAt ?? d.publishedAt!,
      })),
      retentionDays: settings.retentionDays,
    };
  }

  /**
   * Acepta las versiones que la persona tiene delante. Si mientras tanto se
   * ha publicado otra, se le vuelve a pedir: no se acepta lo que no ha visto.
   */
  async accept(
    documentIds: string[],
    who: LegalAcceptanceData,
  ): Promise<LegalGate> {
    const pending = await this.legal.pendingFor(who.userId, ACCEPTED_KINDS);
    const ids = pending
      .map((d) => d.id)
      .filter((id) => documentIds.includes(id));
    if (ids.length) await this.legal.accept(ids, who);
    return this.gate(who.userId);
  }

  // ── Pantalla Legal ─────────────────────────────────────────────────────

  async overview(
    actor: WeddingActor,
    now = new Date(),
  ): Promise<LegalOverview> {
    this.assertManage(actor);
    const today = localDate(now);
    const [settings, docs, agreements, weddings, requests] = await Promise.all([
      this.legal.settings(),
      this.legal.documents(),
      this.legal.agreementParties(),
      this.legal.retentionWeddings(new Date(today)),
      this.legal.listRequests(REQUESTS_SHOWN),
    ]);
    const published = ACCEPTED_KINDS.flatMap(
      (k) => docs.find((d) => d.kind === k && inForce(d, now))?.id ?? [],
    );
    const withDay = weddings
      .map((wedding) => ({ wedding, eraseDay: eraseDayOf(wedding, settings) }))
      .sort((a, b) => (a.eraseDay ?? '9').localeCompare(b.eraseDay ?? '9'));
    return {
      settings,
      documents: await Promise.all(
        LEGAL_KINDS.map(async (k) => {
          const status = this.statusOf(k, docs, settings, now);
          const next = announced(k, docs, now);
          return {
            ...status,
            upcoming: next && {
              version: next.version,
              effectiveAt: next.effectiveAt!,
              notified: await this.legal.noticesSent({ documentId: next.id }),
            },
          };
        }),
      ),
      acceptances: {
        ...(await this.legal.acceptanceCounts(published)),
        published: published.length > 0,
      },
      dpaVersion:
        docs.find((d) => d.kind === 'DPA' && inForce(d, now))?.version ?? null,
      agreements,
      toErase: withDay.filter((w) => !w.wedding.deletedAt),
      trash: withDay.filter((w) => w.wedding.deletedAt),
      requests,
    };
  }

  async saveSettings(
    actor: WeddingActor,
    input: Omit<LegalSettings, 'retentionSince'>,
    now = new Date(),
  ): Promise<void> {
    this.assertManage(actor);
    const days = input.retentionDays;
    if (days !== null && !RETENTION_OPTIONS.some((o) => o === days))
      throw new WeddingInvalidError('Ese plazo de borrado no vale.');
    const before = await this.legal.settings();
    // Al activar o acortar el plazo se cuenta una semana de margen.
    const sooner =
      days !== null &&
      (before.retentionDays === null || days < before.retentionDays);
    await this.legal.saveSettings({
      ownerName: clean(input.ownerName),
      taxId: clean(input.taxId),
      address: clean(input.address),
      privacyEmail: clean(input.privacyEmail),
      jurisdiction: clean(input.jurisdiction),
      hosting: clean(input.hosting),
      retentionDays: days,
      retentionSince:
        days === null ? null : sooner ? now : before.retentionSince,
    });
  }

  /** El texto que se edita, y cómo quedaría publicado. */
  async draft(actor: WeddingActor, kind: LegalKind) {
    this.assertManage(actor);
    const [settings, docs] = await Promise.all([
      this.legal.settings(),
      this.legal.documents(),
    ]);
    const { source, version } = currentSource(kind, docs);
    const { text, missing } = fillLegalText(source, settings);
    return {
      kind,
      title: LEGAL_TITLES[kind],
      version,
      source,
      blocks: legalBlocks(text),
      missing,
    };
  }

  async saveDraft(actor: WeddingActor, kind: LegalKind, source: string) {
    this.assertManage(actor);
    if (!source.trim())
      throw new WeddingInvalidError('El texto no puede quedar vacío.');
    const { version } = currentSource(kind, await this.legal.documents());
    await this.legal.saveDraft(kind, version, source.trim());
    return this.draft(actor, kind);
  }

  /**
   * Publica la versión nueva. Un cambio en lo que hay que aceptar se anuncia
   * por email y empieza a valer un mes después, salvo que corra prisa.
   */
  async publish(
    actor: WeddingActor,
    kind: LegalKind,
    input: PublishInput,
    now = new Date(),
  ): Promise<void> {
    this.assertManage(actor);
    const [settings, docs] = await Promise.all([
      this.legal.settings(),
      this.legal.documents(),
    ]);
    const status = this.statusOf(kind, docs, settings, now);
    if (status.missing.length)
      throw new WeddingInvalidError(
        `Antes de publicar faltan datos: ${status.missing.join(', ')}.`,
      );
    if (status.draftVersion === null)
      throw new WeddingInvalidError('No hay cambios que publicar.');
    const first = status.publishedVersion === null;
    const notice = ACCEPTED_KINDS.includes(kind) && !first && !input.now;
    const changeNote = clean(input.changeNote);
    if (notice && !changeNote)
      throw new WeddingInvalidError(
        'Escribe qué cambia: va en el email que avisa a todos.',
      );
    if (notice && announced(kind, docs, now))
      throw new WeddingInvalidError(
        'Ya hay una versión anunciada. Espera a que empiece a valer o publica esta para ahora.',
      );
    let effectiveAt: Date | null = null;
    if (notice) {
      // Con mucha gente los avisos tardan días: todos tienen su mes entero.
      const { people } = await this.legal.acceptanceCounts([]);
      const days = NOTICE_DAYS + Math.ceil(people / NOTICES_PER_DAY);
      effectiveAt = new Date(now.getTime() + days * 86_400_000);
    }
    const { source } = currentSource(kind, docs);
    await this.legal.publish({
      kind,
      version: status.draftVersion,
      source,
      text: fillLegalText(source, settings).text,
      publishedById: actor.userId,
      effectiveAt,
      changeNote: notice ? changeNote : null,
    });
    // Los de hoy salen ya, sin esperar al repaso: la API puede apagarse antes.
    if (notice) await this.sendNotices(now, true);
  }

  /**
   * Avisa por email de las versiones anunciadas, poco a poco. Cada repaso
   * sigue donde se quedó el anterior.
   */
  async sendNotices(now = new Date(), asked = false): Promise<void> {
    const hour = localHour(now);
    if (this.noticing || (!asked && (hour < 9 || hour > 20))) return;
    this.noticing = true;
    try {
      for (const kind of ACCEPTED_KINDS) {
        const doc = await this.legal.upcoming(kind);
        if (!doc?.effectiveAt) continue;
        const today = await this.legal.noticesSent({
          since: new Date(now.getTime() - 86_400_000),
        });
        const left = Math.min(
          asked ? NOTICES_PER_DAY : NOTICE_BATCH,
          NOTICES_PER_DAY - today,
        );
        if (left <= 0) return;
        const mail = this.noticeMail(kind, doc, doc.effectiveAt);
        for (const p of await this.legal.noticeTargets(doc.id, left)) {
          let sentAt: Date | null = now;
          try {
            await this.mailer.send({ to: p.email, ...mail });
          } catch (e) {
            sentAt = null;
            this.logger.warn(`Aviso legal sin enviar: ${String(e)}`);
          }
          await this.legal.markNotice(doc.id, p.userId, sentAt);
        }
      }
    } finally {
      this.noticing = false;
    }
  }

  private noticeMail(
    kind: LegalKind,
    doc: LegalDocumentRow,
    effectiveAt: Date,
  ) {
    const title =
      kind === 'PRIVACY'
        ? 'Cambia la política de privacidad de Unaly'
        : 'Cambian las condiciones de uso de Unaly';
    const url = this.webUrl(`/legal/${LEGAL_PATHS[kind]}#version-nueva`);
    const day = effectiveAt.toLocaleDateString('es-ES', {
      dateStyle: 'long',
      timeZone: 'Europe/Madrid',
    });
    const intro = `Hola. El ${day} empieza a valer una versión nueva. Esto es lo que cambia:\n\n${doc.changeNote}\n\nPuedes leerla entera ya. Hasta ese día sigue valiendo la de ahora, y al entrar después te pediremos que aceptes la nueva. Si no estás de acuerdo, puedes dejar de usar Unaly y pedirnos una copia de tus datos o que los borremos.`;
    return {
      subject: title,
      html: renderActionEmail({
        title,
        intro,
        cta: 'Leer la versión nueva',
        url,
      }),
      text: `${intro}\n${url}`,
    };
  }

  // ── Acuerdos con fincas y caterings ────────────────────────────────────────

  async sendAgreement(actor: WeddingActor, partyId: string): Promise<void> {
    this.assertManage(actor);
    const { party, version } = await this.agreementOf(partyId);
    if (!party.email)
      throw new WeddingInvalidError(
        `${party.name} no tiene email: añádelo en su ficha.`,
      );
    const url = this.webUrl(`/legal/${LEGAL_PATHS.DPA}`);
    const { privacyEmail } = await this.legal.settings();
    const intro = `Para que ${party.name} guarde datos en Unaly y reciba los de los invitados, como las alergias, necesitamos que firméis el acuerdo de encargo de tratamiento. Leedlo, imprimidlo, firmadlo y enviádnoslo a ${privacyEmail ?? 'nuestro email'}.`;
    await this.mailer.send({
      to: party.email,
      subject: 'Acuerdo de protección de datos para firmar',
      html: renderActionEmail({
        title: 'Acuerdo de protección de datos',
        intro,
        cta: 'Ver el acuerdo',
        url,
      }),
      text: `${intro}\n${url}`,
    });
    await this.legal.markAgreementSent(party, version, new Date());
  }

  async signAgreement(
    actor: WeddingActor,
    partyId: string,
    input: { signedAt: Date; signerName: string; fileId: string },
    now = new Date(),
  ): Promise<void> {
    this.assertManage(actor);
    const { party, version } = await this.agreementOf(partyId);
    const signerName = input.signerName.trim();
    if (!signerName) throw new WeddingInvalidError('Escribe quién lo firma.');
    if (input.signedAt.toISOString().slice(0, 10) > localDate(now))
      throw new WeddingInvalidError(
        'La fecha de la firma no puede ser futura.',
      );
    if (!(await this.legal.fileExists(input.fileId)))
      throw new WeddingInvalidError('No encontramos el fichero subido.');
    await this.legal.signAgreement(party, version, { ...input, signerName });
  }

  /** URL de corta duración para ver el acuerdo firmado (relativa a /v1). */
  async agreementFileUrl(
    actor: WeddingActor,
    partyId: string,
    version: number,
  ): Promise<string> {
    this.assertManage(actor);
    const file = (await this.legal.agreementParties())
      .find((v) => v.id === partyId)
      ?.agreements.find((a) => a.version === version)?.file;
    if (!file) throw new WeddingLegalNotFoundError('agreement');
    return `/files/view?token=${this.viewTokens.issue(file.id, 600)}`;
  }

  // ── Papelera ───────────────────────────────────────────────────────────

  /** Retira la boda: deja de verse para todos y libera la fecha en la finca. */
  async trash(
    actor: WeddingActor,
    weddingId: string,
    reason: string | null,
    now = new Date(),
  ): Promise<void> {
    this.assertManage(actor);
    if (!(await this.weddings.findById(weddingId)))
      throw new WeddingNotFoundError(weddingId);
    await this.legal.setDeleted(weddingId, {
      deletedAt: now,
      reason: clean(reason),
    });
    await this.weddings.setVenueHold(weddingId, null);
  }

  async restore(actor: WeddingActor, weddingId: string): Promise<void> {
    this.assertManage(actor);
    if (!(await this.legal.findTrashed(weddingId)))
      throw new WeddingNotFoundError(weddingId);
    await this.legal.setDeleted(weddingId, { deletedAt: null, reason: null });
    const wedding = (await this.weddings.findById(weddingId))!;
    if (!wedding.venue || !wedding.date || wedding.status === 'CANCELLED')
      return;
    const taken = (
      await this.venues.availabilityOn(wedding.date, weddingId)
    ).get(wedding.venue.id);
    if (taken && taken !== 'FREE') {
      // La fecha se dio a otra boda: vuelve a la papelera, sin perder nada.
      await this.legal.setDeleted(weddingId, {
        deletedAt: new Date(),
        reason: 'La finca tiene otra boda ese día',
      });
      throw new WeddingDateTakenError(
        wedding.venue.id,
        wedding.date.toISOString().slice(0, 10),
      );
    }
    if (wedding.status !== 'INQUIRY')
      await this.weddings.setVenueHold(weddingId, {
        venueId: wedding.venue.id,
        date: wedding.date,
        status: 'BOOKED',
        holdUntil: null,
      });
  }

  /** Elimina entera una boda de la papelera. No tiene vuelta atrás. */
  async destroy(actor: WeddingActor, weddingId: string): Promise<void> {
    this.assertManage(actor);
    if (!(await this.legal.findTrashed(weddingId)))
      throw new WeddingNotFoundError(weddingId);
    await this.sites.beforeErasing(weddingId);
    await this.albums.beforeDestroying(weddingId);
    await this.legal.eraseWedding(weddingId, { all: true, at: new Date() });
    await this.purgeFiles();
  }

  /** Copia de todo lo que se va a borrar, para guardarla antes. */
  async exportWedding(actor: WeddingActor, weddingId: string) {
    this.assertManage(actor);
    const exists =
      (await this.weddings.findById(weddingId)) ??
      (await this.legal.findTrashed(weddingId));
    if (!exists) throw new WeddingNotFoundError(weddingId);
    return this.legal.exportWedding(weddingId);
  }

  // ── Borrado automático ─────────────────────────────────────────────────

  /** Repaso periódico: bodas, conversaciones y ficheros que ya tocan. */
  async runRetention(now = new Date()): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const settings = await this.legal.settings();
      const today = localDate(now);
      if (settings.retentionDays !== null) {
        const due = (await this.legal.retentionWeddings(new Date(today)))
          .filter((w) => {
            const day = eraseDayOf(w, settings);
            return day !== null && day <= today;
          })
          .slice(0, ERASE_BATCH);
        for (const w of due) {
          try {
            const all = w.deletedAt !== null;
            await this.sites.beforeErasing(w.id);
            if (all) await this.albums.beforeDestroying(w.id);
            await this.legal.eraseWedding(w.id, { all, at: now });
            this.logger.log(`Datos borrados por plazo: boda ${w.id}`);
          } catch (e) {
            this.logger.error(
              `No se pudo borrar la boda ${w.id}: ${String(e)}`,
            );
          }
        }
        if (this.graceOver(settings, today))
          await this.legal.deleteAssistantChats(
            AGENT_AUDIENCES.map((a) => a.code),
            new Date(now.getTime() - settings.retentionDays * 86_400_000),
          );
      }
      await this.purgeFiles();
    } finally {
      this.running = false;
    }
  }

  /** Quita del almacenamiento los ficheros en cola que ya no usa nadie. */
  private async purgeFiles(): Promise<void> {
    await this.legal.unqueueUsedFiles();
    for (const f of await this.legal.purgeableFiles(FILE_BATCH)) {
      try {
        await this.storage.delete(f.storageKey);
        await this.legal.deleteFile(f.id);
      } catch (e) {
        // Sigue en la cola: se intenta en el próximo repaso.
        this.logger.warn(`Fichero ${f.id} sin borrar: ${String(e)}`);
      }
    }
  }

  private graceOver(settings: LegalSettings, today: string): boolean {
    // Mismo margen que las bodas: como si hoy fuera el día que le toca.
    const day = eraseDayOf(
      { date: new Date(0), deletedAt: null, dataErasedAt: null },
      settings,
    );
    return day !== null && day <= today;
  }

  // ── Peticiones de datos ────────────────────────────────────────────────

  /** Desde el enlace de la invitación, sin cuenta. */
  async requestFromInvitation(
    token: string,
    input: {
      kind: DataRequestKind;
      guestId: string;
      email: string;
      message: string | null;
    },
    now = new Date(),
  ): Promise<{ dueDate: Date }> {
    const group = token ? await this.guests.findGroupByToken(token) : null;
    const wedding = group && (await this.weddings.findById(group.weddingId));
    if (!group || !wedding) throw new WeddingRsvpNotFoundError();
    const guest = group.guests.find((g) => g.id === input.guestId);
    if (!guest)
      throw new WeddingInvalidError('Elige a una persona de la invitación.');
    // Con la petición ya abierta no se acumulan más.
    const open = await this.legal.openRequestsOfWedding(
      group.weddingId,
      group.guests.map((g) => g.id),
    );
    if (open >= group.guests.length * 3)
      throw new WeddingInvalidError(
        'Ya tenemos vuestras peticiones. Os contestaremos por email.',
      );
    const dueDate = requestDueDate(now);
    await this.legal.createRequest({
      kind: input.kind,
      name: [guest.firstName, guest.lastName].filter(Boolean).join(' '),
      email: input.email.trim().toLowerCase(),
      message: clean(input.message),
      weddingId: group.weddingId,
      guestId: guest.id,
      dueDate,
    });
    await this.notifyRequest(dueDate);
    return { dueDate };
  }

  /** De los novios, sobre su boda: se atiende con la copia o la papelera. */
  async requestFromCouple(
    actor: WeddingActor,
    input: { kind: DataRequestKind; message: string | null },
    now = new Date(),
  ): Promise<{ dueDate: Date }> {
    const id = actor.coupleWeddingIds[0];
    const wedding = id ? await this.weddings.findById(id) : null;
    const me = wedding?.couple.find((c) => c.id === actor.userId);
    if (!wedding || !me) throw new WeddingForbiddenError('legal');
    const dueDate = requestDueDate(now);
    await this.legal.createRequest({
      kind: input.kind,
      name:
        [me.firstName, me.lastName].filter(Boolean).join(' ') || wedding.title,
      email: me.email,
      message: clean(input.message),
      weddingId: wedding.id,
      guestId: null,
      dueDate,
    });
    await this.notifyRequest(dueDate);
    return { dueDate };
  }

  /** Apuntada a mano: la que llega por email o por teléfono. */
  async createRequest(
    actor: WeddingActor,
    input: DataRequestInput,
    now = new Date(),
  ): Promise<void> {
    this.assertManage(actor);
    const guest = input.guestId
      ? await this.legal.guestData(input.guestId)
      : null;
    if (input.guestId && !guest)
      throw new WeddingInvalidError('No existe ese invitado.');
    const name = clean(input.name) ?? guest?.name;
    if (!name) throw new WeddingInvalidError('Escribe quién lo pide.');
    await this.legal.createRequest({
      kind: input.kind,
      name,
      email: clean(input.email)?.toLowerCase() ?? null,
      message: clean(input.message),
      weddingId: guest?.weddingId ?? null,
      guestId: guest?.guestId ?? null,
      dueDate: requestDueDate(now),
    });
  }

  async searchGuests(actor: WeddingActor, q: string): Promise<GuestMatch[]> {
    this.assertManage(actor);
    return q.trim().length < 2 ? [] : this.legal.searchGuests(q.trim(), 10);
  }

  async requestData(actor: WeddingActor, id: string): Promise<GuestDataSheet> {
    this.assertManage(actor);
    const request = await this.openable(id);
    const data = request.guestId
      ? await this.legal.guestData(request.guestId)
      : null;
    if (!data)
      throw new WeddingInvalidError(
        'La petición no está unida a ningún invitado.',
      );
    return data;
  }

  async resolveRequest(
    actor: WeddingActor,
    id: string,
    input: { status: 'DONE' | 'REJECTED'; resolution: string },
  ): Promise<void> {
    this.assertManage(actor);
    const request = await this.openable(id);
    this.assertOpen(request);
    const resolution = clean(input.resolution);
    if (!resolution)
      throw new WeddingInvalidError('Apunta qué se ha hecho o por qué no.');
    await this.legal.resolveRequest(id, {
      status: input.status,
      resolution,
      resolvedById: actor.userId,
      at: new Date(),
    });
  }

  /** Borra a la persona y se lo confirma por email, si lo dejó. */
  async eraseFromRequest(
    actor: WeddingActor,
    id: string,
  ): Promise<{ notified: boolean }> {
    this.assertManage(actor);
    const request = await this.openable(id);
    this.assertOpen(request);
    if (request.kind !== 'ERASE' || !request.guestId)
      throw new WeddingInvalidError(
        'Solo se puede borrar desde una petición de borrado unida a un invitado.',
      );
    await this.legal.eraseGuest(request.guestId);
    let notified = false;
    if (request.email) {
      const text = `Hola. Como pediste, hemos borrado los datos de ${request.name} de la lista de invitados. Guardamos solo el registro de esta petición, para poder demostrar que la atendimos.`;
      try {
        const url = this.webUrl(`/legal/${LEGAL_PATHS.PRIVACY}`);
        await this.mailer.send({
          to: request.email,
          subject: 'Hemos borrado tus datos',
          html: renderActionEmail({
            title: 'Datos borrados',
            intro: text,
            cta: 'Política de privacidad',
            url,
          }),
          text: `${text}\n${url}`,
        });
        notified = true;
      } catch (e) {
        this.logger.warn(`Aviso de borrado sin enviar: ${String(e)}`);
      }
    }
    await this.legal.resolveRequest(id, {
      status: 'DONE',
      resolution: notified
        ? 'Datos borrados y avisado por email'
        : 'Datos borrados, sin aviso por email',
      resolvedById: actor.userId,
      at: new Date(),
    });
    return { notified };
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private statusOf(
    kind: LegalKind,
    docs: LegalDocumentRow[],
    settings: LegalSettings,
    now: Date,
  ): Omit<LegalDocumentStatus, 'upcoming'> {
    const mine = docs.filter((d) => d.kind === kind && d.publishedAt);
    const current = mine.find((d) => inForce(d, now));
    const { source, version } = currentSource(kind, docs);
    const { text, missing } = fillLegalText(source, settings);
    // Se compara con lo último publicado, aunque solo esté anunciado.
    const changed = !mine.length || mine[0].text !== text;
    return {
      kind,
      title: LEGAL_TITLES[kind],
      publishedVersion: current?.version ?? null,
      publishedAt: current
        ? (current.effectiveAt ?? current.publishedAt)
        : null,
      draftVersion: changed ? version : null,
      missing: changed ? missing : [],
      mustAccept: ACCEPTED_KINDS.includes(kind),
    };
  }

  private async agreementOf(partyId: string) {
    const [parties, dpa] = await Promise.all([
      this.legal.agreementParties(),
      this.legal.latestPublished('DPA'),
    ]);
    const party = parties.find((p) => p.id === partyId);
    if (!party)
      throw new WeddingInvalidError('No encontramos esa finca o catering.');
    if (!dpa)
      throw new WeddingInvalidError(
        'Publica antes el acuerdo de encargo de tratamiento.',
      );
    return { party, version: dpa.version };
  }

  private async openable(id: string): Promise<DataRequestRow> {
    const r = await this.legal.findRequest(id);
    if (!r) throw new WeddingDataRequestNotFoundError(id);
    return r;
  }

  private assertOpen(r: DataRequestRow) {
    if (r.status !== 'OPEN')
      throw new WeddingInvalidError('Esa petición ya está resuelta.');
  }

  private assertManage(actor: WeddingActor) {
    if (!canManageLegal(actor)) throw new WeddingForbiddenError('legal');
  }

  /** Avisa de una petición nueva, sin datos de quien la hace. */
  private async notifyRequest(dueDate: Date): Promise<void> {
    try {
      const { privacyEmail } = await this.legal.settings();
      if (!privacyEmail) return;
      const intro = `Alguien ha hecho una petición sobre sus datos. Hay que contestarla antes del ${dueDate.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' })}.`;
      const base =
        this.config.get<string>('MAGIC_LINK_BACKOFFICE_URL') ??
        this.config.get<string>('APP_URL') ??
        'http://localhost:3000';
      const url = new URL('/legal', base).toString();
      await this.mailer.send({
        to: privacyEmail,
        subject: 'Nueva petición de datos personales',
        html: renderActionEmail({
          title: 'Petición de datos',
          intro,
          cta: 'Ver la petición',
          url,
        }),
        text: `${intro}\n${url}`,
      });
    } catch (e) {
      this.logger.warn(`Aviso de petición sin enviar: ${String(e)}`);
    }
  }

  private webUrl(path: string): string {
    const base =
      this.config.get<string>('RSVP_PUBLIC_URL') ??
      this.config.get<string>('APP_URL') ??
      'http://localhost:4321';
    return new URL(path, base).toString();
  }
}

/**
 * Texto que se edita y la versión que le toca: el borrador, si lo hay; si no,
 * el publicado, que al cambiar sería la siguiente; y al principio, el de serie.
 */
function currentSource(
  kind: LegalKind,
  docs: LegalDocumentRow[],
): { source: string; version: number } {
  const mine = docs.filter((d) => d.kind === kind);
  const draft = mine.find((d) => !d.publishedAt);
  if (draft) return { source: draft.source, version: draft.version };
  const published = mine.find((d) => d.publishedAt);
  if (published)
    return { source: published.source, version: published.version + 1 };
  return { source: DEFAULT_LEGAL_TEXTS[kind], version: 1 };
}

/** La última publicada, si aún no ha empezado a valer. */
function announced(
  kind: LegalKind,
  docs: LegalDocumentRow[],
  now: Date,
): LegalDocumentRow | null {
  const last = docs.find((d) => d.kind === kind && d.publishedAt);
  return last && !inForce(last, now) ? last : null;
}
