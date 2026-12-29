import {
  Body,
  Controller,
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
import { Throttle } from '@nestjs/throttler';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { RequiresPermission } from '../../../iam/infrastructure/http/decorators/requires-permission.decorator';
import { PaginatedResponseDto } from '../../../../shared/http/dto/paginated-response.dto';
import { ApiPaginatedResponse } from '../../../../shared/http/decorators/api-paginated-response.decorator';
import { LegalUseCases } from '../../application/use-cases/legal.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import { WeddingsUseCases } from '../../application/use-cases/weddings.use-cases';
import { parseDateOnly } from './dto/venues.dto';
import {
  CreateWeddingDto,
  InviteCoupleDto,
  InvitePartnerDto,
  ListWeddingsQueryDto,
  UpdateWeddingDto,
  WeddingContextDto,
  WeddingDetailDto,
  WeddingListItemDto,
  WeddingPackDto,
  WeddingPersonDto,
  WeddingStatusCountsDto,
} from './dto/weddings.dto';

const toDate = (v: string | null | undefined) =>
  v === undefined ? undefined : v === null ? null : parseDateOnly(v);

// Bodas. Listado y ficha según el perfil (organizador: todas; finca: las de
// sus fincas, sin importes; novios: la suya). Alta y edición, organizador.
@ApiTags('weddings')
@Auth()
@Controller('weddings')
export class WeddingsController {
  constructor(
    private readonly weddings: WeddingsUseCases,
    private readonly actors: WeddingActorResolver,
    private readonly legal: LegalUseCases,
  ) {}

  @Get('me')
  @ApiOperation({
    summary:
      'Perfil del usuario en bodas: organizador, finca y/o novios, con sus fincas y bodas. El front elige la vista con `primaryProfile`.',
  })
  @ApiOkResponse({ type: WeddingContextDto })
  async me(
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<WeddingContextDto> {
    const actor = await this.actors.resolve(user.sub, { allowPending: true });
    const [context, legal] = await Promise.all([
      this.weddings.context(actor),
      this.legal.gate(user.sub),
    ]);
    return WeddingContextDto.from(context, legal);
  }

  @Get('status-counts')
  @ApiOperation({
    summary: 'Número de bodas visibles por estado (pestañas del listado)',
  })
  @ApiOkResponse({ type: WeddingStatusCountsDto })
  async statusCounts(
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<WeddingStatusCountsDto> {
    const actor = await this.actors.resolve(user.sub);
    return this.weddings.countByStatus(actor);
  }

  @Get('packs')
  @RequiresPermission('weddings', 'READ')
  @ApiOperation({ summary: 'Paquetes activos (paso 3 del alta)' })
  @ApiOkResponse({ type: [WeddingPackDto] })
  async packs(
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<WeddingPackDto[]> {
    const actor = await this.actors.resolve(user.sub);
    return (await this.weddings.packs(actor)).map((p) =>
      WeddingPackDto.from(p),
    );
  }

  @Get('planners')
  @RequiresPermission('weddings', 'READ')
  @ApiOperation({ summary: 'Equipo organizador que puede coordinar una boda' })
  @ApiOkResponse({ type: [WeddingPersonDto] })
  async planners(
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<WeddingPersonDto[]> {
    const actor = await this.actors.resolve(user.sub);
    return (await this.weddings.planners(actor)).map((p) =>
      WeddingPersonDto.from(p),
    );
  }

  @Get()
  @ApiOperation({
    summary: 'Bodas visibles, la más próxima primero (paginado por offset)',
  })
  @ApiPaginatedResponse(WeddingListItemDto)
  async list(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: ListWeddingsQueryDto,
  ): Promise<PaginatedResponseDto<WeddingListItemDto>> {
    const actor = await this.actors.resolve(user.sub);
    const { items, total } = await this.weddings.list(actor, {
      status: q.status,
      venueId: q.venueId,
      q: q.q,
      from: q.from ? parseDateOnly(q.from) : undefined,
      to: q.to ? parseDateOnly(q.to) : undefined,
      page: q.page,
      limit: q.limit,
    });
    return PaginatedResponseDto.of(
      items.map((w) => WeddingListItemDto.from(w)),
      total,
      q.page,
      q.limit,
    );
  }

  @Post()
  @RequiresPermission('weddings', 'WRITE')
  @ApiOperation({
    summary:
      'Alta de boda (los 4 pasos del asistente). Opcionalmente invita a la pareja a su app y pide la fecha a la finca.',
  })
  @ApiCreatedResponse({ type: WeddingDetailDto })
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: CreateWeddingDto,
  ): Promise<WeddingDetailDto> {
    const actor = await this.actors.resolve(user.sub);
    const wedding = await this.weddings.create(actor, {
      partnerAName: dto.partnerAName,
      partnerBName: dto.partnerBName,
      contactEmail: dto.contactEmail ?? null,
      contactPhone: dto.contactPhone ?? null,
      partnerALastName: dto.partnerALastName ?? null,
      partnerBLastName: dto.partnerBLastName ?? null,
      partnerBEmail: dto.partnerBEmail ?? null,
      partnerBPhone: dto.partnerBPhone ?? null,
      leadSource: dto.leadSource ?? null,
      date: dto.date ? parseDateOnly(dto.date) : null,
      estimatedGuests: dto.estimatedGuests ?? null,
      venueId: dto.venueId ?? null,
      packId: dto.packId ?? null,
      budgetTargetCents: dto.budgetTargetCents ?? null,
      coordinatorId: dto.coordinatorId ?? null,
      notes: dto.notes ?? null,
      inviteCouple: dto.inviteCouple ?? false,
      requestVenueHold: dto.requestVenueHold ?? false,
      offerId: dto.offerId ?? null,
    });
    return WeddingDetailDto.fromDetail(wedding);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Ficha de la boda' })
  @ApiOkResponse({ type: WeddingDetailDto })
  async get(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<WeddingDetailDto> {
    const actor = await this.actors.resolve(user.sub);
    return WeddingDetailDto.fromDetail(await this.weddings.get(actor, id));
  }

  @Patch(':id')
  @RequiresPermission('weddings', 'WRITE')
  @ApiOperation({
    summary:
      'Editar la boda. Confirmarla (BOOKED) confirma la fecha en la finca; cancelarla la libera.',
  })
  @ApiOkResponse({ type: WeddingDetailDto })
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWeddingDto,
  ): Promise<WeddingDetailDto> {
    const actor = await this.actors.resolve(user.sub);
    const wedding = await this.weddings.update(actor, id, {
      ...dto,
      date: toDate(dto.date),
      rsvpDeadline: toDate(dto.rsvpDeadline),
    });
    return WeddingDetailDto.fromDetail(wedding);
  }

  @Post(':id/invite-couple')
  @RequiresPermission('weddings', 'WRITE')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Invitar (o reenviar la invitación) a la pareja a su app con un enlace por email',
  })
  @ApiOkResponse({ type: WeddingDetailDto })
  async inviteCouple(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InviteCoupleDto,
  ): Promise<WeddingDetailDto> {
    const actor = await this.actors.resolve(user.sub);
    return WeddingDetailDto.fromDetail(
      await this.weddings.inviteCouple(actor, id, dto.email ?? null),
    );
  }

  @Post(':id/invite-partner')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Los novios: invitar a la otra persona de la pareja, reenviarle el enlace o corregir su email mientras no haya entrado',
  })
  @ApiOkResponse({ type: WeddingDetailDto })
  async invitePartner(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InvitePartnerDto,
  ): Promise<WeddingDetailDto> {
    const actor = await this.actors.resolve(user.sub);
    return WeddingDetailDto.fromDetail(
      await this.weddings.invitePartner(actor, id, dto.email),
    );
  }
}
