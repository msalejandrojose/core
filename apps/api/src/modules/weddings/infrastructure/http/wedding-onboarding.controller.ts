import { Body, Controller, Get, Patch, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { OnboardingUseCases } from '../../application/use-cases/onboarding.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  ChangeOnboardingDto,
  OnboardingDto,
  OnboardingQueryDto,
} from './dto/onboarding.dto';

// Primeros pasos de organización, finca, catering y novios. Cada uno pide los
// de su vista; los pasos se marcan solos con los datos que ya hay.
@ApiTags('weddings')
@Auth()
@Controller('wedding-onboarding')
export class WeddingOnboardingController {
  constructor(
    private readonly onboarding: OnboardingUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Primeros pasos que le quedan en esa vista' })
  @ApiOkResponse({ type: OnboardingDto })
  async get(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: OnboardingQueryDto,
  ): Promise<OnboardingDto> {
    const actor = await this.actors.resolve(user.sub);
    return OnboardingDto.from(await this.onboarding.guide(actor, q.view));
  }

  @Patch()
  @ApiOperation({
    summary: 'Marcar un paso como visto o saltado, ocultarlos o cerrarlos',
  })
  @ApiOkResponse({ type: OnboardingDto })
  async change(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: ChangeOnboardingDto,
  ): Promise<OnboardingDto> {
    const actor = await this.actors.resolve(user.sub);
    return OnboardingDto.from(await this.onboarding.change(actor, dto));
  }
}
