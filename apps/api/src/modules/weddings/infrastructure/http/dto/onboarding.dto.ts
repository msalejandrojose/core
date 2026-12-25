import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import type { OnboardingGuide } from '../../../application/use-cases/onboarding.use-cases';
import {
  ONBOARDING_STEP_STATUSES,
  ONBOARDING_VIEWS,
  type OnboardingStepStatus,
  type OnboardingView,
} from '../../../domain/services/onboarding';

export class OnboardingQueryDto {
  @ApiProperty({ enum: ONBOARDING_VIEWS })
  @IsIn(ONBOARDING_VIEWS)
  view!: OnboardingView;
}

export class ChangeOnboardingDto {
  @ApiProperty({ enum: ONBOARDING_VIEWS })
  @IsIn(ONBOARDING_VIEWS)
  view!: OnboardingView;

  @ApiProperty({ description: 'El `scopeId` que devuelve la consulta.' })
  @IsString()
  @MaxLength(36)
  scopeId!: string;

  @ApiPropertyOptional({
    description: 'Paso que se da por hecho al abrirlo.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  seen?: string;

  @ApiPropertyOptional({ description: 'Paso que no hace falta.' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  skip?: string;

  @ApiPropertyOptional({
    description: 'Quitarlos del inicio o volver a mostrarlos.',
  })
  @IsOptional()
  @IsBoolean()
  hidden?: boolean;

  @ApiPropertyOptional({ description: 'Cerrarlos para siempre.' })
  @IsOptional()
  @IsBoolean()
  closed?: boolean;
}

export class OnboardingStepDto {
  @ApiProperty() key!: string;
  @ApiProperty({
    enum: ONBOARDING_STEP_STATUSES,
    description:
      '`WAITING`: cuenta, pero falta algo antes. `LATER`: para más adelante, no cuenta.',
  })
  status!: OnboardingStepStatus;
  @ApiProperty() skipped!: boolean;
  @ApiProperty() canSkip!: boolean;
}

export class OnboardingCoupleDto {
  @ApiProperty({
    description: 'Falta que confirme la fecha, el lugar y los invitados.',
  })
  welcome!: boolean;
  @ApiProperty() partnerName!: string;
  @ApiProperty({ type: String, nullable: true }) partnerEmail!: string | null;
  @ApiProperty() partnerEntered!: boolean;
}

export class OnboardingGuideDto {
  @ApiProperty({ enum: ONBOARDING_VIEWS }) view!: OnboardingView;
  @ApiProperty() scopeId!: string;
  @ApiProperty({ type: [OnboardingStepDto] }) steps!: OnboardingStepDto[];
  @ApiProperty() done!: number;
  @ApiProperty() total!: number;
  @ApiProperty() finished!: boolean;
  @ApiProperty() hidden!: boolean;
  @ApiProperty({ description: 'En una tira, pasados los primeros días.' })
  compact!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Boda que abre el paso de los novios o el del catering.',
  })
  weddingId!: string | null;
  @ApiProperty({ type: OnboardingCoupleDto, nullable: true })
  couple!: OnboardingCoupleDto | null;
}

export class OnboardingDto {
  @ApiProperty({
    type: OnboardingGuideDto,
    nullable: true,
    description: '`null` si no hay pasos que enseñar.',
  })
  guide!: OnboardingGuideDto | null;

  static from(guide: OnboardingGuide | null): OnboardingDto {
    return { guide };
  }
}
