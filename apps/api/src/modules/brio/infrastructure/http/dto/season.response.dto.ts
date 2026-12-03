import { ApiProperty } from '@nestjs/swagger';
import type { SeasonView } from '../../../application/use-cases/typical-foods.use-case';
import type { SeasonCode } from '../../../domain/services/seasons';
import { FoodResponseDto } from './food.response.dto';

const CODES: SeasonCode[] = [
  'navidad',
  'san-valentin',
  'carnaval',
  'semana-santa',
  'san-juan',
  'halloween',
  'verano',
  'otono',
  'invierno',
  'primavera',
];

/** La temporada de un día: su aviso en la pestaña Comida y la clave de su animación. */
export class SeasonResponseDto {
  @ApiProperty({
    enum: CODES,
    description: 'También es la clave del tema visual.',
  })
  code: SeasonCode;
  @ApiProperty({ example: 'Navidad' }) label: string;
  @ApiProperty({ example: 'Ya es Navidad' }) title: string;
  @ApiProperty({ example: 'Turrón, polvorones, roscón, cordero y marisco' })
  blurb: string;
  @ApiProperty({ example: 'turron', description: 'Dibujo de la app.' })
  icon: string;
  @ApiProperty({ enum: ['festivity', 'season'] })
  kind: 'festivity' | 'season';
  @ApiProperty({ example: '2026-12-01' }) startsOn: string;
  @ApiProperty({ example: '2027-01-06' }) endsOn: string;
  @ApiProperty({
    type: [FoodResponseDto],
    description: 'Algunos de sus platos.',
  })
  foods: FoodResponseDto[];

  static from(view: SeasonView): SeasonResponseDto {
    const s = view.season;
    return {
      code: s.code,
      label: s.label,
      title: s.title,
      blurb: s.blurb,
      icon: s.icon,
      kind: s.kind,
      startsOn: s.startsOn,
      endsOn: s.endsOn,
      foods: view.foods.map((f) => FoodResponseDto.from(f)),
    };
  }
}
