import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import type {
  AppointmentRow,
  AppointmentScope,
  NewAppointment,
  WeddingAppointmentRepositoryPort,
} from '../../application/ports/wedding-appointment-repository.port';
import {
  slotKey,
  type AgendaHour,
  type AppointmentHost,
  type AppointmentStatus,
  type Slot,
} from '../../domain/services/appointments';

const select = {
  id: true,
  kind: true,
  status: true,
  startsAt: true,
  endsAt: true,
  people: true,
  wedding: {
    select: {
      id: true,
      title: true,
      date: true,
      status: true,
      venueId: true,
      catererId: true,
    },
  },
  venue: { select: { id: true, name: true } },
  supplier: { select: { id: true, name: true } },
  requestedById: true,
  contactEmail: true,
  createdAt: true,
} satisfies Prisma.WeddingAppointmentSelect;

const STANDING: AppointmentStatus[] = ['REQUESTED', 'CONFIRMED'];
/** Las de una boda en la papelera no se ven. */
const VISIBLE: Prisma.WeddingAppointmentWhereInput = {
  OR: [{ weddingId: null }, { wedding: { deletedAt: null } }],
};
const LIST_LIMIT = 200;

@Injectable()
export class PrismaWeddingAppointmentRepository implements WeddingAppointmentRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  hours(host: AppointmentHost): Promise<AgendaHour[]> {
    return this.prisma.weddingAgendaHour.findMany({
      where: host,
      select: {
        weekday: true,
        startMinute: true,
        endMinute: true,
        slotMinutes: true,
      },
      orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }],
    });
  }

  async replaceHours(
    host: AppointmentHost,
    hours: AgendaHour[],
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.weddingAgendaHour.deleteMany({ where: host }),
      this.prisma.weddingAgendaHour.createMany({
        data: hours.map((h) => ({ ...host, ...h })),
      }),
    ]);
  }

  taken(host: AppointmentHost, from: Date, to: Date): Promise<Slot[]> {
    return this.prisma.weddingAppointment.findMany({
      where: {
        ...host,
        status: { in: STANDING },
        startsAt: { lt: to },
        endsAt: { gt: from },
      },
      select: { startsAt: true, endsAt: true },
    });
  }

  async busyDays(
    host: AppointmentHost,
    from: Date,
    to: Date,
  ): Promise<string[]> {
    const date = { gte: from, lte: to };
    const [weddings, blocks] = await Promise.all([
      this.prisma.wedding.findMany({
        where: {
          ...('venueId' in host
            ? { venueId: host.venueId }
            : { catererId: host.supplierId }),
          date,
          deletedAt: null,
          status: { in: ['BOOKED', 'CELEBRATED', 'CLOSED'] },
        },
        select: { date: true },
      }),
      'venueId' in host
        ? this.prisma.weddingVenueAvailability.findMany({
            where: {
              venueId: host.venueId,
              spaceId: null,
              date,
              status: { in: ['BOOKED', 'BLOCKED'] },
            },
            select: { date: true },
          })
        : [],
    ]);
    return [...weddings, ...blocks].flatMap((r) =>
      r.date ? [r.date.toISOString().slice(0, 10)] : [],
    );
  }

  async create(data: NewAppointment): Promise<string | null> {
    const { host, ...rest } = data;
    try {
      const row = await this.prisma.weddingAppointment.create({
        data: { ...rest, ...host, slotKey: slotKey(host, data.startsAt) },
        select: { id: true },
      });
      return row.id;
    } catch (err) {
      if (isTaken(err)) return null;
      throw err;
    }
  }

  find(id: string): Promise<AppointmentRow | null> {
    return this.prisma.weddingAppointment.findFirst({
      where: { id, ...VISIBLE },
      select,
    });
  }

  async findMany(ids: string[]): Promise<AppointmentRow[]> {
    if (!ids.length) return [];
    return this.prisma.weddingAppointment.findMany({
      where: { id: { in: ids }, ...VISIBLE },
      select,
    });
  }

  list(
    scope: AppointmentScope,
    filter: { from: Date; weddingId?: string },
  ): Promise<AppointmentRow[]> {
    return this.prisma.weddingAppointment.findMany({
      where: {
        AND: [
          VISIBLE,
          { endsAt: { gte: filter.from } },
          filter.weddingId ? { weddingId: filter.weddingId } : {},
          scope.all
            ? {}
            : {
                OR: [
                  { weddingId: { in: scope.weddingIds } },
                  { venueId: { in: scope.venueIds } },
                  { supplierId: { in: scope.supplierIds } },
                ],
              },
        ],
      },
      select,
      orderBy: { startsAt: 'asc' },
      take: LIST_LIMIT,
    });
  }

  async setStatus(
    id: string,
    from: AppointmentStatus[],
    status: AppointmentStatus,
    by: string | null,
    at: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.weddingAppointment.updateMany({
      where: { id, status: { in: from } },
      data: {
        status,
        decidedById: by,
        decidedAt: at,
        // El hueco vuelve a estar libre.
        ...(STANDING.includes(status) ? {} : { slotKey: null }),
      },
    });
    return count > 0;
  }

  async reschedule(
    id: string,
    host: AppointmentHost,
    slot: Slot,
  ): Promise<boolean> {
    try {
      const { count } = await this.prisma.weddingAppointment.updateMany({
        where: { id, status: 'REQUESTED' },
        data: { ...slot, slotKey: slotKey(host, slot.startsAt) },
      });
      return count > 0;
    } catch (err) {
      if (isTaken(err)) return false;
      throw err;
    }
  }

  async forgetContacts(before: Date): Promise<number> {
    const { count } = await this.prisma.weddingAppointment.updateMany({
      where: { contactEmail: { not: null }, endsAt: { lt: before } },
      data: { contactEmail: null },
    });
    return count;
  }
}

const isTaken = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
