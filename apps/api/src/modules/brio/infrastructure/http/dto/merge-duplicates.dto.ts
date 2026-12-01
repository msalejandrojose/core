import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsUUID } from 'class-validator';

export class MergeDuplicatesDto {
  @ApiProperty({ format: 'uuid', description: 'La sesión que se conserva.' })
  @IsUUID()
  keepId!: string;

  @ApiProperty({ type: [String], description: 'Las repetidas que se borran.' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsUUID(undefined, { each: true })
  removeIds!: string[];
}
