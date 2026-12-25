import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { GuestPortalUseCases } from '../../application/use-cases/guest-portal.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import { PortalSettingsDto, UpdatePortalDto } from './dto/portal.dto';

// Los permisos se deciden en los casos de uso por perfil: lo llevan los novios
// y la organización; la finca no.
@ApiTags('wedding-portal')
@Auth()
@Controller('weddings/:id/guest-portal')
export class WeddingPortalController {
  constructor(
    private readonly portal: GuestPortalUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lo que ven los invitados en su enlace' })
  @ApiOkResponse({ type: PortalSettingsDto })
  async view(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PortalSettingsDto> {
    const actor = await this.actors.resolve(user.sub);
    return PortalSettingsDto.from(await this.portal.settings(actor, id));
  }

  @Patch()
  @ApiOperation({ summary: 'Cambiar lo que ven los invitados' })
  @ApiOkResponse({ type: PortalSettingsDto })
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePortalDto,
  ): Promise<PortalSettingsDto> {
    const actor = await this.actors.resolve(user.sub);
    return PortalSettingsDto.from(await this.portal.update(actor, id, dto));
  }
}
