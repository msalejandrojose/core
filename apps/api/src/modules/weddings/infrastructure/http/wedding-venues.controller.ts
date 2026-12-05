import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { RequiresPermission } from '../../../iam/infrastructure/http/decorators/requires-permission.decorator';
import { VenuesUseCases } from '../../application/use-cases/venues.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  DeleteSpaceResultDto,
  InviteVenueMemberDto,
  ListVenuesQueryDto,
  parseDateOnly,
  UpdateVenueDto,
  UpdateVenueSpaceDto,
  VenueAvailabilityDto,
  VenueAvailabilityQueryDto,
  VenueDetailDto,
  VenueDto,
  VenueInputDto,
  VenueMemberDto,
  VenueSpaceDto,
  VenueSpaceInputDto,
} from './dto/venues.dto';

// Fincas, espacios y equipo de cada finca. El organizador ve y gestiona todas;
// el equipo de una finca solo la suya (el gerente puede editarla). El alcance
// lo decide `WeddingActorResolver`, no `@RequiresPermission`, porque la finca
// no tiene permisos de IAM: su acceso viene de `WeddingVenueMember`.
@ApiTags('weddings')
@Auth()
@Controller('wedding-venues')
export class WeddingVenuesController {
  constructor(
    private readonly venues: VenuesUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Fincas visibles para el usuario' })
  @ApiOkResponse({ type: [VenueDto] })
  async list(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: ListVenuesQueryDto,
  ): Promise<VenueDto[]> {
    const actor = await this.actors.resolve(user.sub);
    const rows = await this.venues.list(actor, {
      q: q.q,
      isActive: q.isActive,
    });
    return rows.map((v) => VenueDto.from(v));
  }

  @Get('availability')
  @RequiresPermission('weddings', 'READ')
  @ApiOperation({
    summary:
      'Estado de cada finca activa en un día (libre, pre-reserva, reservada)',
  })
  @ApiOkResponse({ type: [VenueAvailabilityDto] })
  async availability(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: VenueAvailabilityQueryDto,
  ): Promise<VenueAvailabilityDto[]> {
    const actor = await this.actors.resolve(user.sub);
    const rows = await this.venues.availability(
      actor,
      parseDateOnly(q.date),
      q.exceptWeddingId,
    );
    return rows.map((r) => VenueAvailabilityDto.from(r));
  }

  @Post()
  @RequiresPermission('weddings.venues', 'WRITE')
  @ApiOperation({ summary: 'Dar de alta una finca' })
  @ApiCreatedResponse({ type: VenueDetailDto })
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: VenueInputDto,
  ): Promise<VenueDetailDto> {
    const actor = await this.actors.resolve(user.sub);
    const venue = await this.venues.create(actor, {
      name: dto.name,
      legalName: dto.legalName ?? null,
      taxId: dto.taxId ?? null,
      email: dto.email ?? null,
      phone: dto.phone ?? null,
      address: dto.address ?? null,
      city: dto.city ?? null,
      description: dto.description ?? null,
      maxCapacity: dto.maxCapacity ?? null,
      commissionBps: dto.commissionBps ?? 800,
      isActive: dto.isActive ?? true,
    });
    return VenueDetailDto.fromDetail(venue);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Ficha de una finca' })
  @ApiOkResponse({ type: VenueDetailDto })
  async get(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<VenueDetailDto> {
    const actor = await this.actors.resolve(user.sub);
    return VenueDetailDto.fromDetail(await this.venues.get(actor, id));
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Editar la ficha de una finca (organizador o gerente; la comisión y la baja solo el organizador)',
  })
  @ApiOkResponse({ type: VenueDetailDto })
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVenueDto,
  ): Promise<VenueDetailDto> {
    const actor = await this.actors.resolve(user.sub);
    return VenueDetailDto.fromDetail(await this.venues.update(actor, id, dto));
  }

  // ── Espacios ───────────────────────────────────────────────────────────

  @Get(':id/spaces')
  @ApiOperation({ summary: 'Espacios de la finca (activos primero)' })
  @ApiOkResponse({ type: [VenueSpaceDto] })
  async listSpaces(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<VenueSpaceDto[]> {
    const actor = await this.actors.resolve(user.sub);
    return (await this.venues.listSpaces(actor, id)).map((s) =>
      VenueSpaceDto.from(s),
    );
  }

  @Post(':id/spaces')
  @ApiOperation({ summary: 'Añadir un espacio a la finca' })
  @ApiCreatedResponse({ type: VenueSpaceDto })
  async createSpace(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VenueSpaceInputDto,
  ): Promise<VenueSpaceDto> {
    const actor = await this.actors.resolve(user.sub);
    const space = await this.venues.createSpace(actor, id, {
      name: dto.name,
      description: dto.description ?? null,
      isIndoor: dto.isIndoor ?? false,
      seatedCapacity: dto.seatedCapacity ?? null,
      standingCapacity: dto.standingCapacity ?? null,
      sortOrder: dto.sortOrder ?? 0,
      isActive: dto.isActive ?? true,
    });
    return VenueSpaceDto.from(space);
  }

  @Patch(':id/spaces/:spaceId')
  @ApiOperation({ summary: 'Editar un espacio' })
  @ApiOkResponse({ type: VenueSpaceDto })
  async updateSpace(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Body() dto: UpdateVenueSpaceDto,
  ): Promise<VenueSpaceDto> {
    const actor = await this.actors.resolve(user.sub);
    return VenueSpaceDto.from(
      await this.venues.updateSpace(actor, id, spaceId, dto),
    );
  }

  @Delete(':id/spaces/:spaceId')
  @ApiOperation({
    summary:
      'Quitar un espacio. Si ya se usó en alguna boda se desactiva en vez de borrarse.',
  })
  @ApiOkResponse({ type: DeleteSpaceResultDto })
  async deleteSpace(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
  ): Promise<DeleteSpaceResultDto> {
    const actor = await this.actors.resolve(user.sub);
    return { result: await this.venues.deleteSpace(actor, id, spaceId) };
  }

  // ── Equipo de la finca ─────────────────────────────────────────────────

  @Get(':id/members')
  @ApiOperation({ summary: 'Personas con acceso al portal de la finca' })
  @ApiOkResponse({ type: [VenueMemberDto] })
  async listMembers(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<VenueMemberDto[]> {
    const actor = await this.actors.resolve(user.sub);
    return (await this.venues.listMembers(actor, id)).map((m) =>
      VenueMemberDto.from(m),
    );
  }

  @Post(':id/members')
  @ApiOperation({
    summary:
      'Dar acceso a una persona de la finca. Si no tiene cuenta se crea y recibe un enlace por email.',
  })
  @ApiOkResponse({ type: [VenueMemberDto] })
  @HttpCode(HttpStatus.OK)
  async inviteMember(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InviteVenueMemberDto,
  ): Promise<VenueMemberDto[]> {
    const actor = await this.actors.resolve(user.sub);
    const members = await this.venues.inviteMember(actor, id, {
      email: dto.email,
      firstName: dto.firstName ?? null,
      lastName: dto.lastName ?? null,
      role: dto.role ?? 'MANAGER',
    });
    return members.map((m) => VenueMemberDto.from(m));
  }

  @Delete(':id/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Quitar el acceso de una persona a la finca' })
  async removeMember(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.venues.removeMember(actor, id, userId);
  }
}
