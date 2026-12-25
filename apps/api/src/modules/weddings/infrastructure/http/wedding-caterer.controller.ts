import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { CatererUseCases } from '../../application/use-cases/caterer.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  DELIVERY_KINDS,
  type DeliveryKind,
} from '../../domain/services/deliveries';
import {
  CatererMemberDto,
  CatererOverviewDto,
  CatererWeddingDto,
  InviteCatererMemberDto,
} from './dto/caterer.dto';
import { AcknowledgeDeliveryDto } from './dto/deliveries.dto';

const KindPipe = new ParseEnumPipe(
  Object.fromEntries(DELIVERY_KINDS.map((k) => [k, k])),
);

// Los permisos se deciden en los casos de uso por perfil, por eso no hay
// @RequiresPermission. Las rutas de `wedding-caterer` son lo único de una boda
// que ve un catering, junto con sus mensajes.
@ApiTags('wedding-caterer')
@Auth()
@Controller()
export class WeddingCatererController {
  constructor(
    private readonly caterers: CatererUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get('wedding-caterer/weddings')
  @ApiOperation({ summary: 'Próximas bodas del catering' })
  @ApiOkResponse({ type: [CatererOverviewDto] })
  async overview(
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<CatererOverviewDto[]> {
    const actor = await this.actors.resolve(user.sub);
    return (await this.caterers.overview(actor)).map((i) =>
      CatererOverviewDto.from(i),
    );
  }

  @Get('wedding-caterer/weddings/:id')
  @ApiOperation({
    summary: 'Una boda para cocina: menús, alergias, mesas y horarios',
  })
  @ApiOkResponse({ type: CatererWeddingDto })
  async wedding(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CatererWeddingDto> {
    const actor = await this.actors.resolve(user.sub);
    return CatererWeddingDto.fromDetail(await this.caterers.wedding(actor, id));
  }

  @Post('wedding-caterer/weddings/:id/:kind/acknowledge')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'kind', enum: DELIVERY_KINDS })
  @ApiOperation({ summary: 'El catering da por vista una entrega' })
  @ApiOkResponse({ type: CatererWeddingDto })
  async acknowledge(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind', KindPipe) kind: DeliveryKind,
    @Body() dto: AcknowledgeDeliveryDto,
  ): Promise<CatererWeddingDto> {
    const actor = await this.actors.resolve(user.sub);
    return CatererWeddingDto.fromDetail(
      await this.caterers.acknowledge(actor, id, kind, dto.revision),
    );
  }

  // ── Quién entra (organización) ─────────────────────────────────────────

  @Get('wedding-suppliers/:supplierId/members')
  @ApiOperation({ summary: 'Personas con acceso por un catering' })
  @ApiOkResponse({ type: [CatererMemberDto] })
  async members(
    @CurrentUser() user: AccessTokenPayload,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
  ): Promise<CatererMemberDto[]> {
    const actor = await this.actors.resolve(user.sub);
    return (await this.caterers.members(actor, supplierId)).map((m) =>
      CatererMemberDto.from(m),
    );
  }

  @Post('wedding-suppliers/:supplierId/members')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Dar acceso a una persona del catering. Si no tiene cuenta se crea y recibe un enlace por email.',
  })
  @ApiOkResponse({ type: [CatererMemberDto] })
  async invite(
    @CurrentUser() user: AccessTokenPayload,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Body() dto: InviteCatererMemberDto,
  ): Promise<CatererMemberDto[]> {
    const actor = await this.actors.resolve(user.sub);
    const members = await this.caterers.invite(actor, supplierId, {
      email: dto.email,
      firstName: dto.firstName ?? null,
      lastName: dto.lastName ?? null,
    });
    return members.map((m) => CatererMemberDto.from(m));
  }

  @Delete('wedding-suppliers/:supplierId/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Quitar el acceso de una persona del catering' })
  async removeMember(
    @CurrentUser() user: AccessTokenPayload,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.caterers.removeMember(actor, supplierId, userId);
  }
}
