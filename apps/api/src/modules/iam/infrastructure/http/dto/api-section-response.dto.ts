import { ApiProperty } from '@nestjs/swagger';
import {
  PERMISSION_LEVELS,
  type PermissionLevel,
} from '../../../domain/entities/permission-level';
import { type ApiSection } from '../../../domain/entities/api-section.entity';

export class ApiSectionResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty({ type: String, nullable: true })
  parentSectionId!: string | null;

  @ApiProperty({
    enum: PERMISSION_LEVELS,
    nullable: true,
    description:
      'Permiso especial: nivel que necesita en su sección. `null` si es una sección.',
  })
  requiredLevel!: PermissionLevel | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  static fromApiSection(s: ApiSection): ApiSectionResponseDto {
    const dto = new ApiSectionResponseDto();
    dto.id = s.id;
    dto.code = s.code;
    dto.name = s.name;
    dto.description = s.description;
    dto.parentSectionId = s.parentSectionId;
    dto.requiredLevel = s.requiredLevel;
    dto.createdAt = s.createdAt;
    dto.updatedAt = s.updatedAt;
    return dto;
  }
}
