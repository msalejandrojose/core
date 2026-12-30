import { Inject, Injectable } from '@nestjs/common';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  guestName,
  people,
  type ChangeEntry,
} from '../../domain/services/history';
import {
  canSeeDiets,
  canSeeGuests,
  withoutDiet,
} from '../../domain/services/guests';
import { canArrangeGuests, type TableShape } from '../../domain/services/menus';
import {
  canSeeWedding,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_CATERING_REPOSITORY,
  type SeatAssignment,
  type SeatGuest,
  type Table,
  type TableData,
  type WeddingCateringRepositoryPort,
} from '../ports/wedding-catering-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import {
  WEDDING_VENUE_REPOSITORY,
  type WeddingVenueRepositoryPort,
} from '../ports/wedding-venue-repository.port';
import { renderSeatingPdf } from '../../infrastructure/pdf/seating-pdf';
import { HistoryUseCases } from './history.use-cases';
import type { PdfFile } from './offers.use-cases';

export interface TableInput {
  name: string;
  number?: number | null;
  shape?: TableShape;
  seats: number;
  minSeats?: number | null;
  freeSeating?: boolean;
  isHeadTable?: boolean;
  spaceId?: string | null;
  posX?: number;
  posY?: number;
  rotation?: number;
}

export interface SeatingView {
  canEdit: boolean;
  /** Si no, vienen vacías y hay que decirlo: no es que no tengan. */
  canSeeDiets: boolean;
  tables: Table[];
  /** Invitados que no han dicho que no, con su mesa y sitio. */
  guests: SeatGuest[];
  spaces: { id: string; name: string }[];
}

export const MAX_SEATS = 40;

@Injectable()
export class SeatingUseCases {
  constructor(
    @Inject(WEDDING_CATERING_REPOSITORY)
    private readonly catering: WeddingCateringRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_VENUE_REPOSITORY)
    private readonly venues: WeddingVenueRepositoryPort,
    private readonly history: HistoryUseCases,
  ) {}

  async view(actor: WeddingActor, weddingId: string): Promise<SeatingView> {
    const wedding = await this.visibleWedding(actor, weddingId);
    const diets = canSeeDiets(actor, {
      id: weddingId,
      venueId: wedding.venue?.id ?? null,
    });
    const [tables, guests, spaces] = await Promise.all([
      this.catering.listTables(weddingId),
      this.catering.listSeatGuests(weddingId),
      wedding.venue
        ? this.venues.listSpaces(wedding.venue.id)
        : Promise.resolve([]),
    ]);
    return {
      canEdit: canArrangeGuests(actor, weddingId),
      canSeeDiets: diets,
      tables,
      guests: guests
        .filter((g) => g.rsvpStatus !== 'DECLINED')
        .map((g) => (diets ? g : withoutDiet(g))),
      spaces: spaces
        .filter((s) => s.isActive)
        .map((s) => ({ id: s.id, name: s.name })),
    };
  }

  /** El plano y quién va en cada mesa, para imprimir. */
  async pdf(
    actor: WeddingActor,
    weddingId: string,
    needs: boolean,
  ): Promise<PdfFile> {
    const view = await this.view(actor, weddingId);
    // Sin poder verlas, un papel «con alergias» y ninguna escrita engañaría.
    if (needs && !view.canSeeDiets)
      throw new WeddingForbiddenError('guests.diets');
    if (!view.tables.length)
      throw new WeddingInvalidError('Todavía no hay mesas que imprimir.');
    const wedding = (await this.weddings.findById(weddingId))!;
    return {
      name: `Mesas ${wedding.title}${needs ? '' : ' (sin alergias)'}.pdf`,
      body: await renderSeatingPdf({
        title: wedding.title,
        date: wedding.date,
        venueName: wedding.venue?.name ?? null,
        tables: view.tables,
        guests: view.guests,
        needs,
        printedAt: new Date(),
      }),
    };
  }

  async createTable(actor: WeddingActor, weddingId: string, input: TableInput) {
    const wedding = await this.editableWedding(actor, weddingId);
    const data = this.tableData(input);
    // Sin sitio elegido, en el primer hueco: en 0,0 sale cortada en la esquina.
    if (input.posX === undefined && input.posY === undefined) {
      const n = (await this.catering.listTables(weddingId)).length;
      data.posX = 3 + (n % 6) * 4.5;
      data.posY = Math.min(18, 3 + Math.floor(n / 6) * 4.5);
    }
    if (data.spaceId)
      await this.assertSpace(wedding.venue?.id ?? null, data.spaceId);
    const table = await this.catering.createTable(weddingId, data);
    await this.history.record({ actor }, weddingId, [
      {
        section: 'SEATING',
        action: `añadió la mesa ${table.name}`,
        after: `${table.seats} sitios`,
      },
    ]);
    return table;
  }

  async updateTable(
    actor: WeddingActor,
    tableId: string,
    input: Partial<TableInput>,
  ) {
    const table = await this.catering.findTable(tableId);
    if (!table) throw new WeddingInvalidError('No existe esa mesa.');
    const wedding = await this.editableWedding(actor, table.weddingId);
    const data: Partial<TableData> = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new WeddingInvalidError('Ponle nombre a la mesa.');
      data.name = name;
    }
    if (input.number !== undefined) data.number = input.number;
    if (input.shape !== undefined) data.shape = input.shape;
    if (input.isHeadTable !== undefined) data.isHeadTable = input.isHeadTable;
    if (input.posX !== undefined) data.posX = input.posX;
    if (input.posY !== undefined) data.posY = input.posY;
    if (input.rotation !== undefined) data.rotation = input.rotation;
    if (input.freeSeating !== undefined) data.freeSeating = input.freeSeating;
    const free = data.freeSeating ?? table.freeSeating;
    if (input.spaceId !== undefined) {
      if (input.spaceId)
        await this.assertSpace(wedding.venue?.id ?? null, input.spaceId);
      data.spaceId = input.spaceId;
    }
    if (input.seats !== undefined) {
      this.assertSeats(input.seats);
      const seated = (
        await this.catering.listSeatGuests(table.weddingId)
      ).filter((g) => g.tableId === tableId);
      if (
        seated.length > input.seats ||
        (!free && seated.some((g) => (g.seatNumber ?? 0) > input.seats!))
      ) {
        throw new WeddingInvalidError(
          `Hay ${seated.length} personas sentadas: mueve a alguien antes de quitar sillas.`,
        );
      }
      data.seats = input.seats;
    }
    if (input.minSeats !== undefined) data.minSeats = input.minSeats;
    this.assertMinSeats(
      data.minSeats === undefined ? table.minSeats : data.minSeats,
      data.seats ?? table.seats,
    );
    const updated = await this.catering.updateTable(tableId, data);
    if (free !== table.freeSeating) {
      // Al dejar los sitios libres se olvidan las sillas; al volver a
      // asignarlos, cada uno recibe una por orden.
      const seated = (
        await this.catering.listSeatGuests(table.weddingId)
      ).filter((g) => g.tableId === tableId);
      await this.catering.applySeating(
        seated.map((g, i) => ({
          guestId: g.id,
          tableId,
          seatNumber: free ? null : i + 1,
        })),
      );
    }
    // Mover una mesa por el plano no se apunta: son muchos cambios sin interés.
    const entries: ChangeEntry[] = [];
    if (table.name !== updated.name)
      entries.push({
        section: 'SEATING',
        action: `cambió el nombre de la mesa ${table.name}`,
        before: table.name,
        after: updated.name,
      });
    if (table.freeSeating !== updated.freeSeating)
      entries.push({
        section: 'SEATING',
        action: `cambió cómo se sientan en la mesa ${updated.name}`,
        before: table.freeSeating ? 'Sitio libre' : 'Sitio asignado',
        after: updated.freeSeating ? 'Sitio libre' : 'Sitio asignado',
      });
    if (table.seats !== updated.seats)
      entries.push({
        section: 'SEATING',
        action: `cambió los sitios de la mesa ${updated.name}`,
        before: `${table.seats} sitios`,
        after: `${updated.seats} sitios`,
      });
    await this.history.record({ actor }, table.weddingId, entries);
    return updated;
  }

  async deleteTable(actor: WeddingActor, tableId: string): Promise<void> {
    const table = await this.catering.findTable(tableId);
    if (!table) throw new WeddingInvalidError('No existe esa mesa.');
    await this.editableWedding(actor, table.weddingId);
    const seated = (await this.catering.listSeatGuests(table.weddingId)).filter(
      (g) => g.tableId === tableId,
    ).length;
    await this.catering.deleteTable(tableId);
    await this.history.record({ actor }, table.weddingId, [
      {
        section: 'SEATING',
        action: `eliminó la mesa ${table.name}`,
        before: seated ? `${people(seated)} con sitio` : 'Vacía',
      },
    ]);
  }

  /**
   * Sienta, mueve o levanta invitados. Comprueba que mesa e invitado sean de
   * la boda, que no se pase del aforo y que no haya dos en la misma silla.
   * Sin número de silla se asigna la primera libre.
   */
  async seat(
    actor: WeddingActor,
    weddingId: string,
    changes: SeatAssignment[],
  ): Promise<SeatingView> {
    await this.editableWedding(actor, weddingId);
    if (!changes.length) return this.view(actor, weddingId);
    const [tables, guests] = await Promise.all([
      this.catering.listTables(weddingId),
      this.catering.listSeatGuests(weddingId),
    ]);
    const tableById = new Map(tables.map((t) => [t.id, t]));
    const guestById = new Map(guests.map((g) => [g.id, g]));

    // Estado final: lo de ahora con los cambios aplicados.
    const final = new Map<
      string,
      { tableId: string | null; seatNumber: number | null }
    >(
      guests.map((g) => [
        g.id,
        { tableId: g.tableId, seatNumber: g.seatNumber },
      ]),
    );
    for (const c of changes) {
      const g = guestById.get(c.guestId);
      if (!g)
        throw new WeddingInvalidError('Algún invitado no es de esta boda.');
      if (c.tableId && !tableById.has(c.tableId)) {
        throw new WeddingInvalidError('Alguna mesa no es de esta boda.');
      }
      if (c.tableId && g.rsvpStatus === 'DECLINED') {
        throw new WeddingInvalidError(`${g.firstName} ha dicho que no viene.`);
      }
      final.set(c.guestId, {
        tableId: c.tableId,
        // En una mesa de sitio libre nadie tiene silla.
        seatNumber:
          c.tableId && !tableById.get(c.tableId)!.freeSeating
            ? c.seatNumber
            : null,
      });
    }

    const changed = new Set(changes.map((c) => c.guestId));
    for (const t of tables) {
      const at = [...final.entries()].filter(([, s]) => s.tableId === t.id);
      if (at.length > t.seats) {
        throw new WeddingInvalidError(
          `${t.name} tiene ${t.seats} sitios y no caben ${at.length}.`,
        );
      }
      if (t.freeSeating) continue;
      const taken = new Set<number>();
      for (const [, s] of at) {
        if (s.seatNumber === null) continue;
        if (s.seatNumber < 1 || s.seatNumber > t.seats) {
          throw new WeddingInvalidError(
            `${t.name} no tiene la silla ${s.seatNumber}.`,
          );
        }
        if (taken.has(s.seatNumber)) {
          throw new WeddingInvalidError(
            `La silla ${s.seatNumber} de ${t.name} ya está ocupada.`,
          );
        }
        taken.add(s.seatNumber);
      }
      // Silla automática para los que llegan sin número.
      let next = 1;
      for (const [id, s] of at) {
        if (s.seatNumber !== null || !changed.has(id)) continue;
        while (taken.has(next)) next++;
        s.seatNumber = next;
        taken.add(next);
      }
    }

    await this.catering.applySeating(
      [...changed].map((guestId) => ({ guestId, ...final.get(guestId)! })),
    );
    const tableName = (id: string | null) =>
      id ? (tableById.get(id)?.name ?? 'Otra mesa') : 'Sin mesa';
    await this.history.record(
      { actor },
      weddingId,
      [...changed].flatMap((id): ChangeEntry[] => {
        const g = guestById.get(id)!;
        const to = final.get(id)!.tableId;
        // Cambiar de silla en la misma mesa no se apunta.
        if (g.tableId === to) return [];
        const name = guestName(g);
        return [
          {
            section: 'SEATING',
            action: !to
              ? `quitó a ${name} de su mesa`
              : g.tableId
                ? `movió a ${name} de mesa`
                : `sentó a ${name}`,
            before: tableName(g.tableId),
            after: tableName(to),
          },
        ];
      }),
    );
    return this.view(actor, weddingId);
  }

  // ── Helpers ───────────────────────────────────────────────────────────

  private tableData(input: TableInput): TableData {
    const name = input.name.trim();
    if (!name) throw new WeddingInvalidError('Ponle nombre a la mesa.');
    this.assertSeats(input.seats);
    this.assertMinSeats(input.minSeats ?? null, input.seats);
    return {
      name,
      number: input.number ?? null,
      shape: input.shape ?? 'ROUND',
      seats: input.seats,
      minSeats: input.minSeats ?? null,
      freeSeating: input.freeSeating ?? false,
      isHeadTable: input.isHeadTable ?? false,
      spaceId: input.spaceId ?? null,
      posX: input.posX ?? 0,
      posY: input.posY ?? 0,
      rotation: input.rotation ?? 0,
    };
  }

  private assertSeats(seats: number) {
    if (!Number.isInteger(seats) || seats < 1 || seats > MAX_SEATS) {
      throw new WeddingInvalidError(
        `Una mesa tiene entre 1 y ${MAX_SEATS} sitios.`,
      );
    }
  }

  private assertMinSeats(min: number | null, max: number) {
    if (min !== null && (!Number.isInteger(min) || min < 1 || min > max)) {
      throw new WeddingInvalidError(
        'El mínimo de personas no puede ser mayor que el máximo.',
      );
    }
  }

  private async assertSpace(venueId: string | null, spaceId: string) {
    const space = await this.venues.findSpace(spaceId);
    if (!space || space.venueId !== venueId) {
      throw new WeddingInvalidError(
        'Ese espacio no es de la finca de la boda.',
      );
    }
  }

  private async visibleWedding(actor: WeddingActor, weddingId: string) {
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
    // El plano de mesas va con los invitados.
    if (
      !canSeeGuests(actor, {
        id: weddingId,
        venueId: wedding.venue?.id ?? null,
      })
    )
      throw new WeddingForbiddenError('seating.read');
    return wedding;
  }

  private async editableWedding(actor: WeddingActor, weddingId: string) {
    const wedding = await this.visibleWedding(actor, weddingId);
    if (!canArrangeGuests(actor, weddingId)) {
      throw new WeddingForbiddenError('seating.write');
    }
    return wedding;
  }
}
