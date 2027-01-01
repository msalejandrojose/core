import { weddingOver } from '../../domain/services/guest-portal';
import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import { renderActionEmail } from '../../../iam/domain/services/action-email';
import {
  WeddingForbiddenError,
  WeddingGuestGroupNotFoundError,
  WeddingGuestNotFoundError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  canDeleteGuests,
  canEditGuests,
  canSeeDiets,
  canSeeGuestContacts,
  canSeeGuests,
  canSendInvitations,
  detailsTemplate,
  dietTemplate,
  fillMessage,
  invitationTemplate,
  LINK_TAG,
  MAX_MESSAGE,
  messageAroundLink,
  rsvpPublicUrl,
  whatsappNumber,
  whatsappUrl,
  withoutDiet,
  type GuestAgeGroup,
  type GuestSide,
  type RsvpStatus,
} from '../../domain/services/guests';
import {
  dietAdded,
  guestAdded,
  guestChanges,
  guestName,
  guestRemoved,
  people,
  type ChangeEntry,
} from '../../domain/services/history';
import {
  canSeeWedding,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  dietText,
  hasNeeds,
  type DietInfo,
  type GuestDiet,
} from '../../domain/services/diet';
import {
  readGuestSheet,
  type GuestSheet,
} from '../../domain/services/guest-sheet';
import {
  readSpreadsheet,
  SpreadsheetError,
} from '../../domain/services/spreadsheet';
import {
  WEDDING_GUEST_REPOSITORY,
  type AllergenRef,
  type Guest,
  type GuestData,
  type GuestGroup,
  type GuestGroupData,
  type GuestSummary,
  type InvitationRecord,
  type WeddingGuestRepositoryPort,
} from '../ports/wedding-guest-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingDetail,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';

import { DeliveriesUseCases } from './deliveries.use-cases';
import { HistoryUseCases } from './history.use-cases';

/** Máximo de grupos por importación (una boda grande ronda los 150). */
export const MAX_IMPORT_GROUPS = 500;

export function newRsvpToken(): string {
  return randomBytes(18).toString('base64url');
}

export interface GuestInput {
  firstName: string;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  ageGroup?: GuestAgeGroup;
  rsvpStatus?: RsvpStatus;
  dietaryNotes?: string | null;
  diet?: GuestDiet | null;
  isPregnant?: boolean;
  severeAllergy?: boolean;
  needsBus?: boolean;
  notes?: string | null;
  allergenIds?: string[];
  /** Menú de la boda asignado (fase 3). */
  menuId?: string | null;
}

export interface GuestGroupInput {
  name: string;
  side?: GuestSide;
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  allowedPlusOnes?: number;
  guests?: GuestInput[];
}

export interface SendInvitationsInput {
  channel: 'EMAIL' | 'WHATSAPP';
  /** Sin grupos: todos los que tengan contacto para el canal. */
  groupIds?: string[];
  /** Recordatorio: solo a los grupos que aún no han respondido. */
  reminder: boolean;
  /** Los detalles de la boda: solo a los grupos en los que viene alguien. */
  details?: boolean;
  /** Que confirmen las alergias y dietas que apuntó otra persona. */
  diets?: boolean;
  /** Solo los mensajes escritos, para verlos y cambiarlos: no sale ninguno. */
  prepare?: boolean;
  /** El mensaje cambiado a mano, con `{nombres}` y `{enlace}` o ya rellenos. */
  message?: string;
  /** Lo ha copiado y mandado por su cuenta: solo se apunta. */
  copied?: boolean;
}

export interface SendResult {
  groupId: string;
  groupName: string;
  result: 'SENT' | 'SKIPPED' | 'FAILED';
  reason: string | null;
  /** WhatsApp: enlace wa.me con el mensaje escrito, para abrir y enviar. */
  whatsappUrl: string | null;
  /** Al preparar: el mensaje de este grupo. */
  text: string | null;
  /** Al preparar: el mismo mensaje sin los nombres ni el enlace puestos. */
  template: string | null;
}

export interface GuestListView {
  canEdit: boolean;
  canSend: boolean;
  canDelete: boolean;
  /** Si no, vienen vacíos y hay que decirlo: no es que no tengan. */
  canSeeContacts: boolean;
  canSeeDiets: boolean;
  rsvpDeadline: Date | null;
  summary: GuestSummary;
  groups: (GuestGroup & { rsvpUrl: string | null })[];
}

/** Qué datos delicados puede ver quien pregunta. */
interface Sees {
  contacts: boolean;
  diets: boolean;
}

const clean = (v: string | null | undefined): string | null => {
  const t = v?.trim();
  return t ? t : null;
};

@Injectable()
export class GuestsUseCases {
  private readonly logger = new Logger(GuestsUseCases.name);

  constructor(
    @Inject(WEDDING_GUEST_REPOSITORY)
    private readonly guests: WeddingGuestRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    private readonly config: ConfigService,
    private readonly deliveries: DeliveriesUseCases,
    private readonly history: HistoryUseCases,
  ) {}

  /** Enlace público de confirmación del grupo. */
  rsvpUrl(token: string): string {
    return rsvpPublicUrl(this.config, token);
  }

  async list(actor: WeddingActor, weddingId: string): Promise<GuestListView> {
    const wedding = await this.visibleWedding(actor, weddingId);
    const [groups, summary] = await Promise.all([
      this.guests.listGroups(weddingId),
      this.guests.summary(weddingId),
    ]);
    const sees = this.sees(actor, weddingId, wedding.venue?.id);
    return {
      canEdit: canEditGuests(actor, weddingId),
      canSend: canSendInvitations(actor, weddingId),
      canDelete: canDeleteGuests(actor, weddingId),
      canSeeContacts: sees.contacts,
      canSeeDiets: sees.diets,
      rsvpDeadline: wedding.rsvpDeadline,
      summary,
      groups: groups.map((g) => this.present(g, sees)),
    };
  }

  async allergens(): Promise<AllergenRef[]> {
    return this.guests.listAllergens();
  }

  async createGroup(
    actor: WeddingActor,
    weddingId: string,
    input: GuestGroupInput,
  ) {
    await this.editableWedding(actor, weddingId);
    const group = await this.insertGroup(weddingId, input);
    await this.deliveries.guestsChanged(weddingId);
    await this.history.record({ actor }, weddingId, groupAdded(group));
    return this.present(group, this.sees(actor, weddingId));
  }

  /**
   * Lee un Excel o un CSV y dice qué se añadiría, sin guardar nada: ni los
   * invitados ni el archivo. Lo que se acepte se manda a `importGroups`.
   */
  async readFile(
    actor: WeddingActor,
    weddingId: string,
    file: Buffer,
  ): Promise<GuestSheet> {
    await this.editableWedding(actor, weddingId);
    const groups = await this.guests.listGroups(weddingId);
    try {
      const { rows, sheet, others } = readSpreadsheet(file);
      const read = readGuestSheet(
        rows,
        groups.flatMap((g) => g.guests.map(guestName)),
      );
      if (others.length)
        read.warnings.unshift(
          `Solo se ha leído la hoja «${sheet}». El archivo también tiene: ${others.join(', ')}.`,
        );
      return read;
    } catch (e) {
      if (e instanceof SpreadsheetError)
        throw new WeddingInvalidError(e.message);
      throw e;
    }
  }

  /** Alta masiva (pegar una lista o importar una hoja de cálculo). */
  async importGroups(
    actor: WeddingActor,
    weddingId: string,
    groups: GuestGroupInput[],
  ): Promise<{ groups: number; guests: number }> {
    await this.editableWedding(actor, weddingId);
    if (!groups.length) throw new WeddingInvalidError('La lista está vacía.');
    if (groups.length > MAX_IMPORT_GROUPS) {
      throw new WeddingInvalidError(
        `Como mucho ${MAX_IMPORT_GROUPS} grupos de una vez.`,
      );
    }
    let guests = 0;
    const diets: ChangeEntry[] = [];
    for (const g of groups) {
      const created = await this.insertGroup(weddingId, g);
      guests += created.guests.length;
      diets.push(...created.guests.flatMap(dietAdded));
    }
    await this.deliveries.guestsChanged(weddingId);
    await this.history.record({ actor }, weddingId, [
      {
        section: 'GUESTS',
        action: 'importó una lista de invitados',
        after: `${groups.length === 1 ? '1 grupo' : `${groups.length} grupos`}, ${people(guests)}`,
      },
      ...diets,
    ]);
    return { groups: groups.length, guests };
  }

  async updateGroup(
    actor: WeddingActor,
    groupId: string,
    input: Partial<Omit<GuestGroupInput, 'guests'>>,
  ) {
    const group = await this.editableGroup(actor, groupId);
    // Lo que no puede ver le llega vacío: que no lo borre al guardar.
    if (!this.sees(actor, group.weddingId).contacts)
      input = { ...input, contactEmail: undefined, contactPhone: undefined };
    const data: Partial<GuestGroupData> = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new WeddingInvalidError('Ponle nombre al grupo.');
      data.name = name;
    }
    if (input.side !== undefined) data.side = input.side;
    if (input.contactName !== undefined)
      data.contactName = clean(input.contactName);
    if (input.contactEmail !== undefined)
      data.contactEmail = clean(input.contactEmail)?.toLowerCase() ?? null;
    if (input.contactPhone !== undefined)
      data.contactPhone = clean(input.contactPhone);
    if (input.allowedPlusOnes !== undefined)
      data.allowedPlusOnes = input.allowedPlusOnes;
    const updated = await this.guests.updateGroup(group.id, data);
    await this.history.record(
      { actor },
      group.weddingId,
      groupChanges(group, updated),
    );
    return this.present(updated, this.sees(actor, group.weddingId));
  }

  async deleteGroup(actor: WeddingActor, groupId: string): Promise<void> {
    const group = await this.editableGroup(actor, groupId);
    if (!canDeleteGuests(actor, group.weddingId))
      throw new WeddingForbiddenError('guests.delete');
    await this.guests.deleteGroup(group.id);
    await this.deliveries.guestsChanged(group.weddingId);
    await this.history.record({ actor }, group.weddingId, [
      {
        section: 'GUESTS',
        action: `eliminó el grupo ${group.name}`,
        before: people(group.guests.length),
      },
      ...group.guests.map(guestRemoved),
    ]);
  }

  /** Invalida el enlace anterior del grupo (p. ej. si se reenvió a quien no era). */
  async regenerateToken(actor: WeddingActor, groupId: string) {
    const group = await this.editableGroup(actor, groupId);
    await this.guests.setGroupToken(group.id, newRsvpToken());
    const updated = await this.guests.findGroup(group.id);
    return this.present(updated!, this.sees(actor, group.weddingId));
  }

  async addGuest(
    actor: WeddingActor,
    groupId: string,
    input: GuestInput,
  ): Promise<Guest> {
    const group = await this.editableGroup(actor, groupId);
    const guest = await this.guests.addGuest(
      group.weddingId,
      group.id,
      this.guestData(input),
    );
    await this.deliveries.guestsChanged(group.weddingId);
    await this.history.record(
      { actor },
      group.weddingId,
      guestAdded(guest, group.name),
    );
    return this.presentGuest(guest, this.sees(actor, group.weddingId));
  }

  async updateGuest(
    actor: WeddingActor,
    guestId: string,
    input: Partial<GuestInput>,
  ): Promise<Guest> {
    const guest = await this.guests.findGuest(guestId);
    if (!guest || !canEditGuests(actor, guest.weddingId)) {
      throw new WeddingGuestNotFoundError(guestId);
    }
    // Lo que no puede ver le llega vacío: que no lo borre al guardar.
    const sees = this.sees(actor, guest.weddingId);
    if (!sees.contacts)
      input = { ...input, email: undefined, phone: undefined };
    if (!sees.diets)
      input = {
        ...input,
        dietaryNotes: undefined,
        diet: undefined,
        isPregnant: undefined,
        severeAllergy: undefined,
        allergenIds: undefined,
      };
    const data: Partial<GuestData> = {};
    if (input.firstName !== undefined) {
      const firstName = input.firstName.trim();
      if (!firstName) throw new WeddingInvalidError('Escribe el nombre.');
      data.firstName = firstName;
    }
    if (input.lastName !== undefined) data.lastName = clean(input.lastName);
    if (input.email !== undefined)
      data.email = clean(input.email)?.toLowerCase() ?? null;
    if (input.phone !== undefined) data.phone = clean(input.phone);
    if (input.ageGroup !== undefined) data.ageGroup = input.ageGroup;
    if (input.rsvpStatus !== undefined) data.rsvpStatus = input.rsvpStatus;
    if (input.dietaryNotes !== undefined)
      data.dietaryNotes = clean(input.dietaryNotes);
    if (input.diet !== undefined) data.diet = input.diet;
    if (input.isPregnant !== undefined) data.isPregnant = input.isPregnant;
    if (input.severeAllergy !== undefined)
      data.severeAllergy = input.severeAllergy;
    if (input.needsBus !== undefined) data.needsBus = input.needsBus;
    if (input.notes !== undefined) data.notes = clean(input.notes);
    if (input.allergenIds !== undefined) data.allergenIds = input.allergenIds;
    if (input.menuId !== undefined) {
      if (
        input.menuId &&
        !(await this.guests.menuBelongsTo(input.menuId, guest.weddingId))
      ) {
        throw new WeddingInvalidError('Ese menú no es de esta boda.');
      }
      data.menuId = input.menuId;
    }
    // Lo cambia otra persona: queda por confirmar hasta que lo diga él.
    const health = (g: Omit<DietInfo, 'allergens'>, ids: string[]) => ({
      ...g,
      allergens: ids.map((name) => ({ name })),
    });
    const ids = guest.allergens.map((a) => a.id);
    const before = health(guest, ids);
    const after = health({ ...guest, ...data }, data.allergenIds ?? ids);
    if (dietText(before) !== dietText(after))
      data.healthNotedAt = hasNeeds(after) ? new Date() : null;
    const updated = await this.guests.updateGuest(guestId, data);
    await this.deliveries.guestsChanged(guest.weddingId);
    const menus =
      guest.menuId === updated.menuId
        ? new Map<string, string>()
        : await this.guests.menuNames(guest.weddingId);
    await this.history.record(
      { actor },
      guest.weddingId,
      guestChanges(guest, updated, (id) => menus.get(id)),
    );
    return this.presentGuest(updated, sees);
  }

  async deleteGuest(actor: WeddingActor, guestId: string): Promise<void> {
    const guest = await this.guests.findGuest(guestId);
    if (!guest || !canEditGuests(actor, guest.weddingId)) {
      throw new WeddingGuestNotFoundError(guestId);
    }
    if (!canDeleteGuests(actor, guest.weddingId))
      throw new WeddingForbiddenError('guests.delete');
    await this.guests.deleteGuest(guestId);
    await this.deliveries.guestsChanged(guest.weddingId);
    await this.history.record({ actor }, guest.weddingId, [
      guestRemoved(guest),
    ]);
  }

  /**
   * Envía la invitación (o un recordatorio) a los grupos. Por email sale
   * desde la plataforma; por WhatsApp se devuelve el enlace wa.me con el
   * mensaje escrito, porque lo manda quien lo abre desde su móvil, y se
   * registra como enviado.
   */
  async sendInvitations(
    actor: WeddingActor,
    weddingId: string,
    input: SendInvitationsInput,
  ): Promise<SendResult[]> {
    const wedding = await this.editableWedding(actor, weddingId);
    if (!canSendInvitations(actor, weddingId))
      throw new WeddingForbiddenError('guests.invite');
    // El enlace de WhatsApp lleva el teléfono y la página del grupo, donde
    // salen sus alergias.
    const sees = this.sees(actor, weddingId);
    if (input.channel === 'WHATSAPP' && !(sees.contacts && sees.diets))
      throw new WeddingInvalidError(
        'Para enviar por WhatsApp hace falta poder ver los teléfonos y las alergias de los invitados. Por email sí puedes.',
      );
    const all = await this.guests.listGroups(weddingId);
    const wanted = input.groupIds?.length
      ? all.filter((g) => input.groupIds!.includes(g.id))
      : all;
    if ((input.details || input.diets) && weddingOver(wedding.date)) {
      throw new WeddingInvalidError(
        'La boda ya ha pasado: los detalles se han retirado del enlace.',
      );
    }
    if (input.diets && !sees.diets)
      throw new WeddingForbiddenError('guests.diets');
    const message = input.message?.trim();
    if (input.message !== undefined && !message)
      throw new WeddingInvalidError('Escribe el mensaje antes de enviarlo.');
    if (message && message.length > MAX_MESSAGE)
      throw new WeddingInvalidError(
        `El mensaje es muy largo: como mucho, ${MAX_MESSAGE} caracteres.`,
      );
    const coupleNames = `${wedding.partnerAName} y ${wedding.partnerBName}`;
    const results: SendResult[] = [];

    for (const group of wanted) {
      const base = {
        groupId: group.id,
        groupName: group.name,
        whatsappUrl: null,
        text: null as string | null,
        template: null as string | null,
      };
      if (
        input.reminder &&
        !input.details &&
        !input.diets &&
        group.respondedAt
      ) {
        results.push({
          ...base,
          result: 'SKIPPED',
          reason: 'Ya ha respondido',
        });
        continue;
      }
      if (
        input.details &&
        !group.guests.some((g) => g.rsvpStatus === 'ATTENDING')
      ) {
        results.push({
          ...base,
          result: 'SKIPPED',
          reason: 'Aún no ha confirmado nadie',
        });
        continue;
      }
      if (input.diets && !group.guests.some((g) => g.healthNotedAt)) {
        results.push({
          ...base,
          result: 'SKIPPED',
          reason: 'No tiene alergias ni dietas por confirmar',
        });
        continue;
      }
      const url = this.rsvpUrl(group.rsvpToken);
      // Los detalles no son una invitación: no cambian su estado.
      const record = async (
        r: Pick<
          InvitationRecord,
          'channel' | 'status' | 'recipient' | 'errorMessage'
        >,
      ) => {
        if (input.prepare || input.diets) return;
        if (input.details) {
          if (r.status === 'SENT')
            await this.guests.recordDetailsSent(group.id);
          return;
        }
        await this.guests.recordInvitation({
          weddingId,
          groupId: group.id,
          isReminder: input.reminder,
          ...r,
        });
      };
      const guestNames = group.guests
        .filter((g) => !g.isPlusOne)
        .map((g) => g.firstName);
      const alone = guestNames.length === 1;
      const template =
        message ??
        (input.diets
          ? dietTemplate({ alone, coupleNames })
          : input.details
            ? detailsTemplate({ alone, coupleNames })
            : invitationTemplate({
                alone,
                coupleNames,
                date: wedding.date,
                venueName: wedding.venue?.name ?? null,
                deadline: wedding.rsvpDeadline,
                isReminder: input.reminder,
              }));
      const text = fillMessage(template, guestNames, url);
      if (input.prepare) {
        base.template = template;
        // Quien no ve las alergias tampoco ve el enlace, que las enseña.
        base.text =
          sees.contacts && sees.diets
            ? text
            : fillMessage(template, guestNames, LINK_TAG);
      }

      if (input.copied) {
        await record({
          channel: 'WHATSAPP',
          status: 'SENT',
          recipient: group.contactPhone,
          errorMessage: null,
        });
        results.push({ ...base, result: 'SENT', reason: null });
        continue;
      }

      if (input.channel === 'WHATSAPP') {
        const phone = whatsappNumber(group.contactPhone);
        if (!phone) {
          results.push({
            ...base,
            result: 'SKIPPED',
            reason: group.contactPhone
              ? `El teléfono «${group.contactPhone}» no es válido`
              : 'Sin móvil de contacto',
          });
          continue;
        }
        await record({
          channel: 'WHATSAPP',
          status: 'SENT',
          recipient: group.contactPhone,
          errorMessage: null,
        });
        results.push({
          ...base,
          result: 'SENT',
          reason: null,
          whatsappUrl: whatsappUrl(phone, text),
        });
        continue;
      }

      if (!group.contactEmail) {
        results.push({
          ...base,
          result: 'SKIPPED',
          reason: 'Sin email de contacto',
        });
        continue;
      }
      if (input.prepare) {
        results.push({ ...base, result: 'SENT', reason: null });
        continue;
      }
      const parts = messageAroundLink(text, url);
      try {
        await this.mailer.send({
          to: group.contactEmail,
          subject: input.diets
            ? `¿Está bien lo que ${alone ? 'puedes' : 'podéis'} comer? Boda de ${coupleNames}`
            : input.details
              ? `Los detalles de la boda de ${coupleNames}`
              : input.reminder
                ? `¿${alone ? 'Vienes' : 'Venís'} a la boda de ${coupleNames}?`
                : `Invitación a la boda de ${coupleNames}`,
          html: renderActionEmail({
            title:
              input.details || input.diets
                ? `La boda de ${coupleNames}`
                : input.reminder
                  ? `¿Contamos ${alone ? 'contigo' : 'con vosotros'}?`
                  : `${coupleNames} se casan`,
            intro: parts.before,
            outro: parts.after,
            cta: input.diets
              ? 'Ver y confirmar'
              : input.details
                ? 'Ver los detalles'
                : 'Confirmar asistencia',
            url,
          }),
          text,
        });
        await record({
          channel: 'EMAIL',
          status: 'SENT',
          recipient: group.contactEmail,
          errorMessage: null,
        });
        results.push({ ...base, result: 'SENT', reason: null });
      } catch (err) {
        this.logger.error(
          `No se pudo enviar la invitación al grupo ${group.id}: ${String(err)}`,
        );
        await record({
          channel: 'EMAIL',
          status: 'FAILED',
          recipient: group.contactEmail,
          errorMessage: String(err).slice(0, 500),
        });
        results.push({
          ...base,
          result: 'FAILED',
          reason: 'No se pudo enviar el email',
        });
      }
    }
    return results;
  }

  // ── Helpers ────────────────────────────────────────────────────────────

  private sees(
    actor: WeddingActor,
    weddingId: string,
    venueId: string | null = null,
  ): Sees {
    return {
      contacts: canSeeGuestContacts(actor, weddingId),
      diets: canSeeDiets(actor, { id: weddingId, venueId }),
    };
  }

  private present(
    group: GuestGroup,
    sees: Sees,
  ): GuestGroup & { rsvpUrl: string | null } {
    // Con el enlace del grupo se ven y se cambian sus datos: va con los dos.
    const link = sees.contacts && sees.diets;
    return {
      ...group,
      rsvpToken: link ? group.rsvpToken : '',
      rsvpUrl: link ? this.rsvpUrl(group.rsvpToken) : null,
      contactEmail: sees.contacts ? group.contactEmail : null,
      contactPhone: sees.contacts ? group.contactPhone : null,
      responseNote: sees.diets ? group.responseNote : null,
      guests: group.guests.map((g) => this.presentGuest(g, sees)),
    };
  }

  private presentGuest(guest: Guest, sees: Sees): Guest {
    const g = sees.diets
      ? guest
      : { ...withoutDiet(guest), healthNotedAt: null };
    return sees.contacts ? g : { ...g, email: null, phone: null };
  }

  private async insertGroup(
    weddingId: string,
    input: GuestGroupInput,
  ): Promise<GuestGroup> {
    const name = input.name.trim();
    if (!name) throw new WeddingInvalidError('Ponle nombre al grupo.');
    const guests = (input.guests ?? []).map((g) => this.guestData(g));
    return this.guests.createGroup(
      weddingId,
      newRsvpToken(),
      {
        name,
        side: input.side ?? 'BOTH',
        contactName: clean(input.contactName),
        contactEmail: clean(input.contactEmail)?.toLowerCase() ?? null,
        contactPhone: clean(input.contactPhone),
        allowedPlusOnes: input.allowedPlusOnes ?? 0,
      },
      guests,
    );
  }

  private guestData(input: GuestInput): GuestData {
    const firstName = input.firstName.trim();
    if (!firstName) throw new WeddingInvalidError('Escribe el nombre.');
    const health = {
      dietaryNotes: clean(input.dietaryNotes),
      diet: input.diet ?? null,
      isPregnant: input.isPregnant ?? false,
      severeAllergy: input.severeAllergy ?? false,
    };
    const allergenIds = input.allergenIds ?? [];
    return {
      firstName,
      lastName: clean(input.lastName),
      email: clean(input.email)?.toLowerCase() ?? null,
      phone: clean(input.phone),
      ageGroup: input.ageGroup ?? 'ADULT',
      isPlusOne: false,
      rsvpStatus: input.rsvpStatus ?? 'PENDING',
      ...health,
      // No lo dice el invitado: falta que lo confirme desde su invitación.
      healthNotedAt: hasNeeds({
        ...health,
        allergens: allergenIds.map((name) => ({ name })),
      })
        ? new Date()
        : null,
      needsBus: input.needsBus ?? false,
      notes: clean(input.notes),
      allergenIds,
      menuId: input.menuId ?? null,
    };
  }

  private async visibleWedding(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<WeddingDetail> {
    const wedding = await this.weddings.findById(weddingId);
    if (
      !wedding ||
      !canSeeWedding(actor, {
        id: weddingId,
        venueId: wedding.venue?.id ?? null,
      })
    ) {
      throw new WeddingNotFoundError(weddingId);
    }
    if (
      !canSeeGuests(actor, {
        id: weddingId,
        venueId: wedding.venue?.id ?? null,
      })
    )
      throw new WeddingForbiddenError('guests.read');
    return wedding;
  }

  private async editableWedding(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<WeddingDetail> {
    const wedding = await this.visibleWedding(actor, weddingId);
    if (!canEditGuests(actor, weddingId)) {
      throw new WeddingForbiddenError('guests.write');
    }
    return wedding;
  }

  private async editableGroup(
    actor: WeddingActor,
    groupId: string,
  ): Promise<GuestGroup> {
    const group = await this.guests.findGroup(groupId);
    if (!group || !canEditGuests(actor, group.weddingId)) {
      throw new WeddingGuestGroupNotFoundError(groupId);
    }
    return group;
  }
}

function groupAdded(group: GuestGroup): ChangeEntry[] {
  return [
    {
      section: 'GUESTS',
      action: `añadió el grupo ${group.name}`,
      after: group.guests.map(guestName).join(', ') || 'Sin personas todavía',
    },
    ...group.guests.flatMap(dietAdded),
  ];
}

const SIDE_LABEL: Record<GuestSide, string> = {
  PARTNER_A: 'De una parte',
  PARTNER_B: 'De la otra parte',
  BOTH: 'De los dos',
};

function groupChanges(before: GuestGroup, after: GuestGroup): ChangeEntry[] {
  const out: ChangeEntry[] = [];
  const add = (action: string, a?: string, b?: string) =>
    out.push({ section: 'GUESTS', action, before: a, after: b });
  if (before.name !== after.name)
    add(`cambió el nombre del grupo ${before.name}`, before.name, after.name);
  if (before.side !== after.side)
    add(
      `cambió de qué parte es el grupo ${after.name}`,
      SIDE_LABEL[before.side],
      SIDE_LABEL[after.side],
    );
  if (before.allowedPlusOnes !== after.allowedPlusOnes)
    add(
      `cambió los acompañantes del grupo ${after.name}`,
      String(before.allowedPlusOnes),
      String(after.allowedPlusOnes),
    );
  if (
    before.contactName !== after.contactName ||
    before.contactEmail !== after.contactEmail ||
    before.contactPhone !== after.contactPhone
  )
    add(`cambió el contacto del grupo ${after.name}`);
  return out;
}
