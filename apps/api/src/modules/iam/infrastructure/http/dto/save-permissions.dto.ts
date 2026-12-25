import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsUUID,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  PERMISSION_LEVELS,
  type PermissionLevel,
} from '../../../domain/entities/permission-level';

export class PermissionChangeDto {
  @ApiProperty()
  @IsUUID()
  sectionId!: string;

  @ApiProperty({
    enum: PERMISSION_LEVELS,
    nullable: true,
    description: '`null` quita el permiso propio y vuelve a heredar.',
  })
  @ValidateIf((_o, v) => v !== null)
  @IsIn(PERMISSION_LEVELS as readonly string[])
  level!: PermissionLevel | null;
}

export class SavePermissionsDto {
  @ApiProperty({ type: PermissionChangeDto, isArray: true })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PermissionChangeDto)
  changes!: PermissionChangeDto[];
}
