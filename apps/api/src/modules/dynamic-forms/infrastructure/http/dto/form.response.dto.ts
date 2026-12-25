import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type Form,
  type FormStatus,
} from '../../../domain/entities/form.entity';

export class FormResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() title: string;
  @ApiPropertyOptional({ nullable: true }) description: string | null;
  @ApiProperty() schema: unknown;
  @ApiProperty({ enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED'] }) status: FormStatus;
  @ApiPropertyOptional({ nullable: true }) createdById: string | null;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Función que lo gestiona; con valor, aquí no se edita.',
  })
  managedBy: string | null;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;

  static fromDomain(form: Form): FormResponseDto {
    const dto = new FormResponseDto();
    dto.id = form.id;
    dto.title = form.title;
    dto.description = form.description;
    dto.schema = form.schema;
    dto.status = form.status;
    dto.createdById = form.createdById;
    dto.managedBy = form.managedBy;
    dto.createdAt = form.createdAt;
    dto.updatedAt = form.updatedAt;
    return dto;
  }
}
