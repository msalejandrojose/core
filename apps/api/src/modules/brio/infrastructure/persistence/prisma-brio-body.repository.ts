import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type { BodyMeasurement } from '../../domain/entities/body-measurement.entity';
import type {
  BrioBodyRepositoryPort,
  SaveMeasurementData,
} from '../../application/ports/brio-body-repository.port';
import { num, toDateOnly, toMeasurement } from './brio.mapper';

@Injectable()
export class PrismaBrioBodyRepository implements BrioBodyRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async save(data: SaveMeasurementData): Promise<BodyMeasurement> {
    const values = {
      weightKg: data.weightKg,
      bodyFatPct: data.bodyFatPct,
      waistCm: data.waistCm,
      notes: data.notes,
    };
    const row = await this.prisma.brioBodyMeasurement.upsert({
      // Único por (usuario, día): pesarse dos veces el mismo día actualiza el
      // punto en vez de añadir ruido a la serie.
      where: {
        userId_measuredOn: {
          userId: data.userId,
          measuredOn: toDateOnly(data.measuredOn),
        },
      },
      // Repesarse el mismo día sin apuntar grasa, cintura o notas no las borra.
      update: {
        weightKg: data.weightKg,
        ...(data.bodyFatPct !== null ? { bodyFatPct: data.bodyFatPct } : {}),
        ...(data.waistCm !== null ? { waistCm: data.waistCm } : {}),
        ...(data.notes !== null ? { notes: data.notes } : {}),
      },
      create: {
        userId: data.userId,
        measuredOn: toDateOnly(data.measuredOn),
        ...values,
      },
    });
    return toMeasurement(row);
  }

  async latestWeightKg(userId: string): Promise<number | null> {
    const row = await this.prisma.brioBodyMeasurement.findFirst({
      where: { userId },
      orderBy: { measuredOn: 'desc' },
      select: { weightKg: true },
    });
    return row ? num(row.weightKg) : null;
  }

  async listBetween(
    userId: string,
    from: string,
    to: string,
  ): Promise<BodyMeasurement[]> {
    const rows = await this.prisma.brioBodyMeasurement.findMany({
      where: {
        userId,
        measuredOn: { gte: toDateOnly(from), lte: toDateOnly(to) },
      },
      orderBy: { measuredOn: 'asc' },
    });
    return rows.map(toMeasurement);
  }
}
