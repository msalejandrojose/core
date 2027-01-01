import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { Public } from '../../../iam/infrastructure/http/decorators/public.decorator';
import { ErasureUseCases } from '../../application/use-cases/erasure.use-cases';
import { LegalUseCases } from '../../application/use-cases/legal.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import { LEGAL_KINDS, type LegalKind } from '../../domain/services/legal';
import {
  AcceptLegalDto,
  CoupleDataRequestDto,
  CreateDataRequestDto,
  DataRequestErasedDto,
  DataRequestSentDto,
  GuestDataSheetDto,
  GuestMatchDto,
  LegalDocumentDto,
  LegalDraftDto,
  LegalGateDto,
  LegalOverviewDto,
  LegalSettingsDto,
  PublishLegalDto,
  ResolveDataRequestDto,
  SaveLegalDraftDto,
  SignAgreementDto,
  TrashWeddingDto,
  WeddingExportDto,
} from './dto/legal.dto';
import {
  ErasableVenueDto,
  PersonEmailDto,
  PersonRecordDto,
} from './dto/erasure.dto';
import { ViewUrlDto } from './dto/planning.dto';
import { parseDateOnly } from './dto/venues.dto';

const KindPipe = new ParseEnumPipe(
  Object.fromEntries(LEGAL_KINDS.map((k) => [k, k])),
);
const ApiKind = () => ApiParam({ name: 'kind', enum: LEGAL_KINDS });

// Lo legal: textos publicados y su aceptación (cualquiera), y la pantalla
// Legal con textos, acuerdos, papelera, borrado y peticiones (administrador).
@ApiTags('wedding-legal')
@Auth()
@Controller()
export class WeddingLegalController {
  constructor(
    private readonly legal: LegalUseCases,
    private readonly erasure: ErasureUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  private actor(user: AccessTokenPayload) {
    return this.actors.resolve(user.sub);
  }

  @Public()
  @Get('wedding-legal/documents/:kind')
  @ApiKind()
  @ApiOperation({ summary: 'Texto legal publicado (404 si aún no lo está)' })
  @ApiOkResponse({ type: LegalDocumentDto })
  async read(@Param('kind', KindPipe) kind: LegalKind) {
    return LegalDocumentDto.from(await this.legal.read(kind));
  }

  @Post('wedding-legal/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Aceptar los textos pendientes (guarda versión, fecha e IP)',
  })
  @ApiOkResponse({ type: LegalGateDto })
  async accept(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: AcceptLegalDto,
    @Req() req: Request,
  ): Promise<LegalGateDto> {
    const actor = await this.actors.resolve(user.sub, { allowPending: true });
    return LegalGateDto.from(
      await this.legal.accept(dto.documentIds, {
        userId: actor.userId,
        email: user.email,
        ipAddress: req.ip ?? null,
        userAgent: req.get('user-agent')?.slice(0, 500) ?? null,
      }),
    );
  }

  @Get('wedding-legal')
  @ApiOperation({ summary: 'Pantalla Legal completa' })
  @ApiOkResponse({ type: LegalOverviewDto })
  async overview(@CurrentUser() user: AccessTokenPayload) {
    return LegalOverviewDto.from(
      await this.legal.overview(await this.actor(user)),
    );
  }

  @Put('wedding-legal/settings')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Datos del titular y plazo de borrado' })
  @ApiNoContentResponse()
  async saveSettings(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: LegalSettingsDto,
  ): Promise<void> {
    await this.legal.saveSettings(await this.actor(user), dto);
  }

  @Get('wedding-legal/documents/:kind/draft')
  @ApiKind()
  @ApiOperation({ summary: 'Texto que se edita y cómo quedaría publicado' })
  @ApiOkResponse({ type: LegalDraftDto })
  async draft(
    @CurrentUser() user: AccessTokenPayload,
    @Param('kind', KindPipe) kind: LegalKind,
  ): Promise<LegalDraftDto> {
    return this.legal.draft(await this.actor(user), kind);
  }

  @Put('wedding-legal/documents/:kind/draft')
  @ApiKind()
  @ApiOperation({ summary: 'Guardar el borrador del texto' })
  @ApiOkResponse({ type: LegalDraftDto })
  async saveDraft(
    @CurrentUser() user: AccessTokenPayload,
    @Param('kind', KindPipe) kind: LegalKind,
    @Body() dto: SaveLegalDraftDto,
  ): Promise<LegalDraftDto> {
    return this.legal.saveDraft(await this.actor(user), kind, dto.source);
  }

  @Post('wedding-legal/documents/:kind/publish')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiKind()
  @ApiOperation({
    summary:
      'Publicar la versión nueva. En condiciones y privacidad se avisa por email y empieza a valer un mes después.',
  })
  @ApiNoContentResponse()
  async publish(
    @CurrentUser() user: AccessTokenPayload,
    @Param('kind', KindPipe) kind: LegalKind,
    @Body() dto: PublishLegalDto,
  ): Promise<void> {
    await this.legal.publish(await this.actor(user), kind, {
      now: dto.now ?? false,
      changeNote: dto.changeNote ?? null,
    });
  }

  // ── Acuerdos con fincas y caterings ────────────────────────────────────────

  @Post('wedding-legal/agreements/:partyId/send')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Enviar el acuerdo por email para que lo firmen' })
  @ApiNoContentResponse()
  async sendAgreement(
    @CurrentUser() user: AccessTokenPayload,
    @Param('partyId', ParseUUIDPipe) partyId: string,
  ): Promise<void> {
    await this.legal.sendAgreement(await this.actor(user), partyId);
  }

  @Post('wedding-legal/agreements/:partyId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Registrar el acuerdo firmado' })
  @ApiNoContentResponse()
  async signAgreement(
    @CurrentUser() user: AccessTokenPayload,
    @Param('partyId', ParseUUIDPipe) partyId: string,
    @Body() dto: SignAgreementDto,
  ): Promise<void> {
    await this.legal.signAgreement(await this.actor(user), partyId, {
      ...dto,
      signedAt: parseDateOnly(dto.signedAt),
    });
  }

  @Get('wedding-legal/agreements/:partyId/:version/view-url')
  @ApiOperation({ summary: 'URL temporal para ver el acuerdo firmado' })
  @ApiOkResponse({ type: ViewUrlDto })
  async agreementUrl(
    @CurrentUser() user: AccessTokenPayload,
    @Param('partyId', ParseUUIDPipe) partyId: string,
    @Param('version', ParseIntPipe) version: number,
  ): Promise<ViewUrlDto> {
    return {
      url: await this.legal.agreementFileUrl(
        await this.actor(user),
        partyId,
        version,
      ),
    };
  }

  // ── Papelera ───────────────────────────────────────────────────────────

  @Post('weddings/:id/trash')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Retirar la boda (se puede restaurar)' })
  @ApiNoContentResponse()
  async trash(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TrashWeddingDto,
  ): Promise<void> {
    await this.legal.trash(await this.actor(user), id, dto.reason ?? null);
  }

  @Get('weddings/:id/export')
  @ApiOperation({ summary: 'Copia de los datos de la boda, por hojas' })
  @ApiOkResponse({ type: WeddingExportDto })
  async exportWedding(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<WeddingExportDto> {
    return this.legal.exportWedding(await this.actor(user), id);
  }

  @Post('wedding-legal/trash/:id/restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Restaurar una boda de la papelera' })
  @ApiNoContentResponse()
  async restore(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.legal.restore(await this.actor(user), id);
  }

  @Delete('wedding-legal/trash/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Eliminar definitivamente (sin vuelta atrás)' })
  @ApiNoContentResponse()
  async destroy(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.legal.destroy(await this.actor(user), id);
  }

  // ── Borrar lo que no va con una boda ───────────────────────────────────

  @Post('wedding-legal/people/search')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Lo que se guarda de un email: contactos de la web y cuenta',
  })
  @ApiOkResponse({ type: PersonRecordDto })
  async findPerson(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: PersonEmailDto,
  ): Promise<PersonRecordDto> {
    return PersonRecordDto.from(
      await this.erasure.findPerson(await this.actor(user), dto.email),
    );
  }

  @Post('wedding-legal/people/erase')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Borrar los contactos y la cuenta de ese email (sin vuelta atrás)',
  })
  @ApiNoContentResponse()
  async erasePerson(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: PersonEmailDto,
  ): Promise<void> {
    await this.erasure.erasePerson(await this.actor(user), dto.email);
  }

  @Get('wedding-legal/venues')
  @ApiOperation({ summary: 'Fincas que se pueden borrar' })
  @ApiOkResponse({ type: [ErasableVenueDto] })
  async erasableVenues(
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<ErasableVenueDto[]> {
    return this.erasure.venues(await this.actor(user));
  }

  @Delete('wedding-legal/venues/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Borrar una finca y las cuentas de su equipo (sin vuelta atrás)',
  })
  @ApiNoContentResponse()
  async eraseVenue(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.erasure.eraseVenue(await this.actor(user), id);
  }

  // ── Peticiones de datos ────────────────────────────────────────────────

  @Get('wedding-legal/guests')
  @ApiOperation({ summary: 'Buscar al invitado que hace la petición' })
  @ApiOkResponse({ type: [GuestMatchDto] })
  async searchGuests(
    @CurrentUser() user: AccessTokenPayload,
    @Query('q') q?: string,
  ): Promise<GuestMatchDto[]> {
    return this.legal.searchGuests(await this.actor(user), String(q ?? ''));
  }

  @Post('wedding-legal/requests')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Apuntar una petición llegada por otra vía' })
  @ApiNoContentResponse()
  async createRequest(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: CreateDataRequestDto,
  ): Promise<void> {
    await this.legal.createRequest(await this.actor(user), {
      kind: dto.kind,
      name: dto.name ?? '',
      email: dto.email ?? null,
      message: dto.message ?? null,
      guestId: dto.guestId ?? null,
    });
  }

  @Post('wedding-legal/my-requests')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Los novios piden una copia, un cambio o el borrado de sus datos',
  })
  @ApiOkResponse({ type: DataRequestSentDto })
  async myRequest(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: CoupleDataRequestDto,
  ): Promise<DataRequestSentDto> {
    // También quien no acepta las condiciones puede pedir sus datos.
    const { dueDate } = await this.legal.requestFromCouple(
      await this.actors.resolve(user.sub, { allowPending: true }),
      { kind: dto.kind, message: dto.message ?? null },
    );
    return { dueDate: dueDate.toISOString().slice(0, 10) };
  }

  @Get('wedding-legal/requests/:id/data')
  @ApiOperation({ summary: 'Lo que se guarda de quien hace la petición' })
  @ApiOkResponse({ type: GuestDataSheetDto })
  async requestData(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GuestDataSheetDto> {
    return this.legal.requestData(await this.actor(user), id);
  }

  @Post('wedding-legal/requests/:id/resolve')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cerrar la petición, apuntando qué se hizo' })
  @ApiNoContentResponse()
  async resolveRequest(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveDataRequestDto,
  ): Promise<void> {
    await this.legal.resolveRequest(await this.actor(user), id, dto);
  }

  @Post('wedding-legal/requests/:id/erase')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Borrar al invitado y avisarle por email' })
  @ApiOkResponse({ type: DataRequestErasedDto })
  async erase(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DataRequestErasedDto> {
    return this.legal.eraseFromRequest(await this.actor(user), id);
  }
}
