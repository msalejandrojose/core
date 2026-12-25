import { ApiProperty } from '@nestjs/swagger';
import {
  PERMISSION_LEVELS,
  type PermissionLevel,
} from '../../../domain/entities/permission-level';

export class PermissionEntryDto {
  @ApiProperty()
  apiSectionId!: string;

  @ApiProperty({ enum: PERMISSION_LEVELS })
  level!: PermissionLevel;

  @ApiProperty({
    enum: PERMISSION_LEVELS,
    nullable: true,
    description:
      'Solo en usuarios: `level` está aceptado, lo que pase de `maxLevel` está denegado y lo de en medio se hereda. `null`, nada denegado.',
  })
  maxLevel!: PermissionLevel | null;

  static of(
    apiSectionId: string,
    level: PermissionLevel,
    maxLevel: PermissionLevel | null = null,
  ): PermissionEntryDto {
    const dto = new PermissionEntryDto();
    dto.apiSectionId = apiSectionId;
    dto.level = level;
    dto.maxLevel = maxLevel;
    return dto;
  }
}
