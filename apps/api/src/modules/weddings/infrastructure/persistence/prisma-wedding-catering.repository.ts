import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type { Prisma } from '../../../../generated/prisma/client';
import type {
  Dish,
  DishData,
  Menu,
  MenuData,
  SeatAssignment,
  SeatGuest,
  Table,
  TableData,
  WeddingCateringRepositoryPort,
} from '../../application/ports/wedding-catering-repository.port';
import { personName } from '../../domain/services/team';

const allergenSelect = { select: { id: true, code: true, name: true } };

const dishInclude = {
  allergens: { include: { allergen: allergenSelect } },
  allergensReviewedBy: {
    select: { firstName: true, lastName: true, email: true },
  },
} satisfies Prisma.WeddingDishInclude;

const menuInclude = {
  dishes: {
    include: { dish: { include: dishInclude } },
    orderBy: { sortOrder: 'asc' },
  },
  _count: {
    select: { guests: { where: { rsvpStatus: { not: 'DECLINED' } } } },
  },
} satisfies Prisma.WeddingMenuInclude;

type DishRow = Prisma.WeddingDishGetPayload<{ include: typeof dishInclude }>;
type MenuRow = Prisma.WeddingMenuGetPayload<{ include: typeof menuInclude }>;

function toDish(r: DishRow): Dish {
  return {
    id: r.id,
    venueId: r.venueId,
    name: r.name,
    description: r.description,
    course: r.course,
    isVegetarian: r.isVegetarian,
    isVegan: r.isVegan,
    isActive: r.isActive,
    allergens: r.allergens
      .map((a) => a.allergen)
      .sort((a, b) => a.name.localeCompare(b.name)),
    allergensReviewedAt: r.allergensReviewedAt,
    allergensReviewedBy: r.allergensReviewedBy
      ? personName(r.allergensReviewedBy)
      : null,
  };
}

function toMenu(r: MenuRow): Menu {
  return {
    id: r.id,
    venueId: r.venueId,
    weddingId: r.weddingId,
    name: r.name,
    kind: r.kind,
    pricePerPersonCents: r.pricePerPersonCents,
    description: r.description,
    isActive: r.isActive,
    sentToKitchenAt: r.sentToKitchenAt,
    dishes: r.dishes.map((d) => toDish(d.dish)),
    guestsCount: r._count.guests,
  };
}

function toTable(r: Prisma.WeddingTableGetPayload<object>): Table {
  return {
    id: r.id,
    weddingId: r.weddingId,
    spaceId: r.spaceId,
    name: r.name,
    number: r.number,
    shape: r.shape,
    seats: r.seats,
    minSeats: r.minSeats,
    freeSeating: r.freeSeating,
    isHeadTable: r.isHeadTable,
    posX: r.posX,
    posY: r.posY,
    rotation: r.rotation,
  };
}

@Injectable()
export class PrismaWeddingCateringRepository implements WeddingCateringRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  // ── Platos ────────────────────────────────────────────────────────────

  async listDishes(venueId: string, includeInactive: boolean) {
    const rows = await this.prisma.weddingDish.findMany({
      where: { venueId, ...(includeInactive ? {} : { isActive: true }) },
      include: dishInclude,
      orderBy: [{ course: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toDish);
  }

  async findDish(id: string) {
    const row = await this.prisma.weddingDish.findUnique({
      where: { id },
      include: dishInclude,
    });
    return row ? toDish(row) : null;
  }

  async createDish(venueId: string, data: DishData) {
    const { allergenIds, ...rest } = data;
    const row = await this.prisma.weddingDish.create({
      data: {
        venueId,
        ...rest,
        allergens: {
          create: allergenIds.map((allergenId) => ({ allergenId })),
        },
      },
      include: dishInclude,
    });
    return toDish(row);
  }

  async updateDish(id: string, data: Partial<DishData>) {
    const { allergenIds, ...rest } = data;
    const row = await this.prisma.weddingDish.update({
      where: { id },
      data: {
        ...rest,
        ...(allergenIds
          ? {
              allergens: {
                deleteMany: {},
                create: allergenIds.map((allergenId) => ({ allergenId })),
              },
            }
          : {}),
      },
      include: dishInclude,
    });
    return toDish(row);
  }

  async removeDish(id: string): Promise<'deleted' | 'deactivated'> {
    const used = await this.prisma.weddingMenuDish.count({
      where: { dishId: id },
    });
    if (used) {
      await this.prisma.weddingDish.update({
        where: { id },
        data: { isActive: false },
      });
      return 'deactivated';
    }
    await this.prisma.weddingDish.delete({ where: { id } });
    return 'deleted';
  }

  async dishesOfVenue(venueId: string, ids: string[]) {
    if (!ids.length) return [];
    const rows = await this.prisma.weddingDish.findMany({
      where: { venueId, id: { in: ids } },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  // ── Menús ─────────────────────────────────────────────────────────────

  async listMenus(filter: { venueId?: string; weddingId?: string | null }) {
    const rows = await this.prisma.weddingMenu.findMany({
      where: {
        ...(filter.venueId ? { venueId: filter.venueId } : {}),
        ...(filter.weddingId !== undefined
          ? { weddingId: filter.weddingId }
          : {}),
      },
      include: menuInclude,
      orderBy: [{ kind: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toMenu);
  }

  async findMenu(id: string) {
    const row = await this.prisma.weddingMenu.findUnique({
      where: { id },
      include: menuInclude,
    });
    return row ? toMenu(row) : null;
  }

  async createMenu(venueId: string, weddingId: string | null, data: MenuData) {
    const { dishIds, ...rest } = data;
    const row = await this.prisma.weddingMenu.create({
      data: {
        venueId,
        weddingId,
        ...rest,
        dishes: {
          create: dishIds.map((dishId, sortOrder) => ({ dishId, sortOrder })),
        },
      },
      include: menuInclude,
    });
    return toMenu(row);
  }

  async updateMenu(id: string, data: Partial<MenuData>) {
    const { dishIds, ...rest } = data;
    const row = await this.prisma.weddingMenu.update({
      where: { id },
      data: {
        ...rest,
        ...(dishIds
          ? {
              dishes: {
                deleteMany: {},
                create: dishIds.map((dishId, sortOrder) => ({
                  dishId,
                  sortOrder,
                })),
              },
            }
          : {}),
      },
      include: menuInclude,
    });
    return toMenu(row);
  }

  async deleteMenu(id: string) {
    await this.prisma.weddingMenu.delete({ where: { id } });
  }

  async markSentToKitchen(weddingId: string, at: Date) {
    await this.prisma.weddingMenu.updateMany({
      where: { weddingId },
      data: { sentToKitchenAt: at },
    });
  }

  // ── Invitados ─────────────────────────────────────────────────────────

  async listSeatGuests(weddingId: string): Promise<SeatGuest[]> {
    const rows = await this.prisma.weddingGuest.findMany({
      where: { weddingId },
      include: {
        group: { select: { name: true } },
        allergens: { include: { allergen: allergenSelect } },
      },
      orderBy: [{ group: { name: 'asc' } }, { createdAt: 'asc' }],
    });
    return rows.map((r) => ({
      id: r.id,
      groupId: r.groupId,
      groupName: r.group.name,
      firstName: r.firstName,
      lastName: r.lastName,
      ageGroup: r.ageGroup,
      rsvpStatus: r.rsvpStatus,
      dietaryNotes: r.dietaryNotes,
      diet: r.diet,
      isPregnant: r.isPregnant,
      severeAllergy: r.severeAllergy,
      allergens: r.allergens.map((a) => a.allergen),
      menuId: r.menuId,
      tableId: r.tableId,
      seatNumber: r.seatNumber,
    }));
  }

  async listResponseNotes(
    weddingId: string,
  ): Promise<{ groupName: string; note: string }[]> {
    const rows = await this.prisma.weddingGuestGroup.findMany({
      where: { weddingId, responseNote: { not: null } },
      select: { name: true, responseNote: true },
      orderBy: { name: 'asc' },
    });
    return rows
      .filter((r) => r.responseNote?.trim())
      .map((r) => ({ groupName: r.name, note: r.responseNote!.trim() }));
  }

  async assignMenus(assignments: { guestId: string; menuId: string }[]) {
    await this.prisma.$transaction(
      assignments.map((a) =>
        this.prisma.weddingGuest.update({
          where: { id: a.guestId },
          data: { menuId: a.menuId },
        }),
      ),
    );
  }

  // ── Mesas ─────────────────────────────────────────────────────────────

  async listTables(weddingId: string) {
    const rows = await this.prisma.weddingTable.findMany({
      where: { weddingId },
      orderBy: [{ isHeadTable: 'desc' }, { number: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toTable);
  }

  async findTable(id: string) {
    const row = await this.prisma.weddingTable.findUnique({ where: { id } });
    return row ? toTable(row) : null;
  }

  async createTable(weddingId: string, data: TableData) {
    return toTable(
      await this.prisma.weddingTable.create({ data: { weddingId, ...data } }),
    );
  }

  async updateTable(id: string, data: Partial<TableData>) {
    return toTable(
      await this.prisma.weddingTable.update({ where: { id }, data }),
    );
  }

  async deleteTable(id: string) {
    // Los invitados sentados quedan sin mesa (onDelete: SetNull).
    await this.prisma.weddingTable.delete({ where: { id } });
  }

  async applySeating(assignments: SeatAssignment[]) {
    const ids = assignments.map((a) => a.guestId);
    await this.prisma.$transaction([
      // Liberar primero evita choques con @@unique([tableId, seatNumber]).
      this.prisma.weddingGuest.updateMany({
        where: { id: { in: ids } },
        data: { tableId: null, seatNumber: null },
      }),
      ...assignments
        .filter((a) => a.tableId)
        .map((a) =>
          this.prisma.weddingGuest.update({
            where: { id: a.guestId },
            data: { tableId: a.tableId, seatNumber: a.seatNumber },
          }),
        ),
    ]);
  }
}
