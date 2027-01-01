import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, MaxLength } from 'class-validator';
import type {
  ErasableVenue,
  PersonRecord,
} from '../../../application/ports/wedding-erasure-repository.port';
import { blockText } from '../../../application/use-cases/erasure.use-cases';

/** En el cuerpo y no en la dirección: las direcciones acaban en registros. */
export class PersonEmailDto {
  @ApiProperty({ maxLength: 255 })
  @IsEmail({}, { message: 'Escribe un email válido.' })
  @MaxLength(255)
  email!: string;
}

export class PersonLeadDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: String, nullable: true }) name!: string | null;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
}

export class PersonAccountDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: String, nullable: true }) name!: string | null;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Por qué no se puede borrar desde aquí; null = se puede.',
  })
  blocked!: string | null;
}

export class PersonRecordDto {
  @ApiProperty({ type: [PersonLeadDto] }) leads!: PersonLeadDto[];
  @ApiProperty({ description: 'Visitas a fincas pedidas con ese email.' })
  visits!: number;
  @ApiProperty({
    description: 'Presupuestos de fincas a su nombre. No se borran aquí.',
  })
  offers!: number;
  @ApiProperty({ type: PersonAccountDto, nullable: true })
  account!: PersonAccountDto | null;

  static from(p: PersonRecord): PersonRecordDto {
    const { account: a } = p;
    return {
      leads: p.leads,
      visits: p.visits,
      offers: p.offers,
      account: a && {
        id: a.id,
        name: a.name,
        createdAt: a.createdAt,
        blocked: a.block && blockText(a.block),
      },
    };
  }
}

export class ErasableVenueDto implements ErasableVenue {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ description: 'Bodas con datos: hay que borrarlas antes.' })
  weddings!: number;
  @ApiProperty() members!: number;
}
