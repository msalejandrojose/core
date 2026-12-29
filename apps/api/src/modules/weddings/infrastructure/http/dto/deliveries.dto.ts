import { ApiProperty } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsString,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import type {
  DeliveriesOverviewItem,
  DeliveriesView,
} from '../../../application/use-cases/deliveries.use-cases';
import { MAX_MESSAGE } from '../../../domain/services/guests';
import {
  DELIVERY_KINDS,
  type DeliveryKind,
} from '../../../domain/services/deliveries';

const STATUSES = ['TODO', 'LATE', 'DELIVERED', 'CHANGED'] as const;
const CHANGES = ['ADDED', 'REMOVED', 'CHANGED'] as const;

const iso = (d: Date | null) => d?.toISOString() ?? null;
const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

export class DeliveryChangeDto {
  @ApiProperty({ enum: CHANGES }) type!: (typeof CHANGES)[number];
  @ApiProperty({ example: 'Ana Ruiz' }) label!: string;
  @ApiProperty({ type: String, nullable: true }) before!: string | null;
  @ApiProperty({ type: String, nullable: true }) after!: string | null;
  @ApiProperty() guestId!: string;
  @ApiProperty({ type: String, nullable: true }) group!: string | null;
  @ApiProperty({ type: String, nullable: true }) table!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Sus alergias y dieta, si el cambio es de otra cosa.',
  })
  diet!: string | null;
}

export class DeliveryProgressDto {
  @ApiProperty() done!: number;
  @ApiProperty() total!: number;
  @ApiProperty() missing!: number;
}

export class DeliveryDto {
  @ApiProperty({ enum: DELIVERY_KINDS }) kind!: DeliveryKind;
  @ApiProperty({
    enum: STATUSES,
    description:
      'CHANGED: entregada, y algo ha cambiado sin que la finca lo vea.',
  })
  status!: (typeof STATUSES)[number];
  @ApiProperty({ type: String, format: 'date', nullable: true })
  dueDate!: string | null;
  @ApiProperty({ description: 'La fecha la ha puesto alguien a mano.' })
  customDueDate!: boolean;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  defaultDueDate!: string | null;
  @ApiProperty({ type: DeliveryProgressDto }) progress!: DeliveryProgressDto;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  deliveredAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) deliveredBy!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  acknowledgedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) acknowledgedBy!: string | null;
  @ApiProperty({
    description: 'Se entregó y se ha reabierto: sus cambios siguen saliendo.',
  })
  reopened!: boolean;
  @ApiProperty({ type: [DeliveryChangeDto] }) changes!: DeliveryChangeDto[];
  @ApiProperty({ description: 'Se devuelve al dar los cambios por vistos.' })
  revision!: string;
}

export class DeliveriesDto {
  @ApiProperty({ type: String, format: 'date', nullable: true })
  weddingDate!: string | null;
  @ApiProperty({ type: String, nullable: true }) venueName!: string | null;
  @ApiProperty() canDeliver!: boolean;
  @ApiProperty() canSetDeadlines!: boolean;
  @ApiProperty() canAcknowledge!: boolean;
  @ApiProperty({
    description: 'No puede ver las alergias: sus cambios no vienen.',
  })
  dietsHidden!: boolean;
  @ApiProperty({ type: [DeliveryDto] }) items!: DeliveryDto[];

  static from(v: DeliveriesView): DeliveriesDto {
    return {
      ...v,
      weddingDate: day(v.weddingDate),
      items: v.items.map((i) => ({
        ...i,
        deliveredAt: iso(i.deliveredAt),
        acknowledgedAt: iso(i.acknowledgedAt),
      })),
    };
  }
}

export class DeliveryReminderPersonDto {
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Para wa.me.' })
  whatsapp!: string | null;
}

export class DeliveryReminderDto {
  @ApiProperty({
    enum: DELIVERY_KINDS,
    isArray: true,
    description: 'Lo que falta por entregar.',
  })
  pending!: DeliveryKind[];
  @ApiProperty() text!: string;
  @ApiProperty({ type: [DeliveryReminderPersonDto] })
  people!: DeliveryReminderPersonDto[];
}

export class SendDeliveryReminderDto {
  @ApiProperty({ maxLength: MAX_MESSAGE })
  @IsString()
  @MaxLength(MAX_MESSAGE)
  message!: string;
}

export class DeliveryWeddingDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  date!: string | null;
  @ApiProperty({ type: String, nullable: true }) venueName!: string | null;
}

export class DeliverySummaryDto {
  @ApiProperty({ enum: DELIVERY_KINDS }) kind!: DeliveryKind;
  @ApiProperty({ enum: STATUSES }) status!: (typeof STATUSES)[number];
  @ApiProperty({ type: String, format: 'date', nullable: true })
  dueDate!: string | null;
  @ApiProperty() reopened!: boolean;
  @ApiProperty({ description: 'Cambios sin ver.' }) changes!: number;
  @ApiProperty({ description: 'Personas de las que aún no se sabe.' })
  missing!: number;
}

export class DeliveriesOverviewDto {
  @ApiProperty({ type: DeliveryWeddingDto }) wedding!: DeliveryWeddingDto;
  @ApiProperty({ type: [DeliverySummaryDto] }) items!: DeliverySummaryDto[];

  static from(v: DeliveriesOverviewItem): DeliveriesOverviewDto {
    return {
      wedding: { ...v.wedding, date: day(v.wedding.date) },
      items: v.items,
    };
  }
}

const VIEWS = ['PLANNER', 'VENUE'] as const;

export class DeliveriesOverviewQueryDto {
  @ApiProperty({ enum: VIEWS })
  @IsIn(VIEWS)
  view!: (typeof VIEWS)[number];
}

export class SetDeliveryDueDateDto {
  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: '`null` vuelve a la fecha por defecto.',
  })
  @ValidateIf((o: SetDeliveryDueDateDto) => o.dueDate !== null)
  @IsDateString()
  dueDate!: string | null;
}

export class AcknowledgeDeliveryDto {
  @ApiProperty({ description: 'La `revision` de lo que se está viendo.' })
  @IsString()
  @Length(16, 16)
  revision!: string;
}
