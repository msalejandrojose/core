import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { Public } from '../../../iam/infrastructure/http/decorators/public.decorator';
import { CoupleOfferUseCases } from '../../application/use-cases/couple-offer.use-cases';
import {
  OffersUseCases,
  type PdfFile,
} from '../../application/use-cases/offers.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import { attachment } from './attachment';
import {
  AskSignatureDto,
  CoupleMessageDto,
  CoupleOfferDto,
  CreateOfferDto,
  EmailOfferDto,
  OfferAccountDto,
  OfferDateDto,
  OfferDateQueryDto,
  OfferDepositDto,
  OfferDto,
  OfferListItemDto,
  OfferPricingDto,
  OfferRevisionDto,
  OffersQueryDto,
  SaveOfferPricingDto,
  SignOfferCodeDto,
  SignOfferDto,
  UpdateOfferDto,
} from './dto/offers.dto';

const PDF = 'application/pdf';
const pdfResponse = { schema: { type: 'string', format: 'binary' } } as const;

function sendPdf(res: Response, file: PdfFile): void {
  res.set({
    'Content-Type': PDF,
    'Content-Disposition': attachment(file.name),
    'Cache-Control': 'private, no-store',
  });
  res.send(file.body);
}

// Los presupuestos de una finca. Los hace su gerencia; la organización solo ve
// los firmados que la finca le ha pasado para dar de alta la boda.
@ApiTags('wedding-offers')
@Auth()
@Controller('wedding-offers')
export class WeddingOffersController {
  constructor(
    private readonly offers: OffersUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Presupuestos de una finca, lo último primero' })
  @ApiOkResponse({ type: [OfferListItemDto] })
  async list(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: OffersQueryDto,
  ): Promise<OfferListItemDto[]> {
    const actor = await this.actors.resolve(user.sub);
    return (await this.offers.list(actor, q.venueId)).map((o) =>
      OfferListItemDto.from(o),
    );
  }

  @Get('pricing/:venueId')
  @ApiOperation({ summary: 'Precios, extras y condiciones de la finca' })
  @ApiOkResponse({ type: OfferPricingDto })
  async pricing(
    @CurrentUser() user: AccessTokenPayload,
    @Param('venueId', ParseUUIDPipe) venueId: string,
  ): Promise<OfferPricingDto> {
    const actor = await this.actors.resolve(user.sub);
    return OfferPricingDto.from(await this.offers.pricing(actor, venueId));
  }

  @Put('pricing/:venueId')
  @ApiOkResponse({ type: OfferPricingDto })
  async savePricing(
    @CurrentUser() user: AccessTokenPayload,
    @Param('venueId', ParseUUIDPipe) venueId: string,
    @Body() dto: SaveOfferPricingDto,
  ): Promise<OfferPricingDto> {
    const actor = await this.actors.resolve(user.sub);
    return OfferPricingDto.from(
      await this.offers.savePricing(actor, venueId, dto),
    );
  }

  @Get('date')
  @ApiOperation({ summary: 'Si una fecha está libre en la finca' })
  @ApiOkResponse({ type: OfferDateDto })
  async date(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: OfferDateQueryDto,
  ): Promise<OfferDateDto> {
    const actor = await this.actors.resolve(user.sub);
    return {
      status: await this.offers.dateStatus(
        actor,
        q.venueId,
        q.date,
        q.exceptId ?? null,
      ),
    };
  }

  @Post()
  @ApiOperation({ summary: 'Hacer un presupuesto. Queda como borrador' })
  @ApiOkResponse({ type: OfferDto })
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Body() { venueId, ...input }: CreateOfferDto,
  ): Promise<OfferDto> {
    const actor = await this.actors.resolve(user.sub);
    return OfferDto.from(await this.offers.create(actor, venueId, input));
  }

  @Get(':id')
  @ApiOkResponse({ type: OfferDto })
  async get(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OfferDto> {
    const actor = await this.actors.resolve(user.sub);
    return OfferDto.from(await this.offers.get(actor, id));
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cambiarlo. Si ya se envió, la pareja ve el nuevo' })
  @ApiOkResponse({ type: OfferDto })
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { revision, ...input }: UpdateOfferDto,
  ): Promise<OfferDto> {
    const actor = await this.actors.resolve(user.sub);
    return OfferDto.from(await this.offers.update(actor, id, revision, input));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Borrar uno sin firmar. Su enlace deja de valer' })
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.offers.remove(actor, id);
  }

  @Post(':id/send')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Abrir el enlace de la pareja' })
  @ApiOkResponse({ type: OfferDto })
  async send(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { revision }: OfferRevisionDto,
  ): Promise<OfferDto> {
    const actor = await this.actors.resolve(user.sub);
    return OfferDto.from(await this.offers.send(actor, id, revision));
  }

  @Post(':id/email')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Mandar el enlace por correo' })
  @ApiOkResponse({ type: OfferDto })
  async email(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { email }: EmailOfferDto,
  ): Promise<OfferDto> {
    const actor = await this.actors.resolve(user.sub);
    return OfferDto.from(await this.offers.email(actor, id, email));
  }

  @Post(':id/ask-signature')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pedir la firma de uno ya enviado' })
  @ApiOkResponse({ type: OfferDto })
  async askSignature(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { revision, depositCents }: AskSignatureDto,
  ): Promise<OfferDto> {
    const actor = await this.actors.resolve(user.sub);
    return OfferDto.from(
      await this.offers.askSignature(actor, id, revision, depositCents ?? null),
    );
  }

  @Post(':id/deposit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Apuntar si ha llegado la señal' })
  @ApiOkResponse({ type: OfferDto })
  async deposit(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { paid }: OfferDepositDto,
  ): Promise<OfferDto> {
    const actor = await this.actors.resolve(user.sub);
    return OfferDto.from(await this.offers.setDeposit(actor, id, paid));
  }

  @Post(':id/tell')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Avisar a la organización para que cree la boda' })
  @ApiOkResponse({ type: OfferDto })
  async tell(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OfferDto> {
    const actor = await this.actors.resolve(user.sub);
    return OfferDto.from(await this.offers.tell(actor, id));
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Anular uno firmado y dejar libre la fecha' })
  @ApiOkResponse({ type: OfferDto })
  async cancel(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OfferDto> {
    const actor = await this.actors.resolve(user.sub);
    return OfferDto.from(await this.offers.cancel(actor, id));
  }

  @Get(':id/pdf')
  @ApiOperation({ summary: 'El PDF; si está firmado, el que se firmó' })
  @ApiProduces(PDF)
  @ApiOkResponse(pdfResponse)
  async pdf(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    sendPdf(res, await this.offers.pdf(actor, id));
  }
}

const TOKEN = 'x-offer-token';
/** La finca mira cómo queda: no cuenta como visto y también abre borradores. */
const PREVIEW = 'x-offer-preview';

// La pareja, sin cuenta. El código del enlace va en una cabecera para que no
// acabe en los registros.
@ApiTags('couple-offer')
@ApiHeader({ name: TOKEN, description: 'Código del enlace.' })
@Public()
@Throttle({ default: { limit: 60, ttl: 60_000 } })
@Controller('couple-offer')
export class CoupleOfferController {
  constructor(private readonly offers: CoupleOfferUseCases) {}

  @Get()
  @ApiOperation({ summary: 'El presupuesto' })
  @ApiOkResponse({ type: CoupleOfferDto })
  async view(
    @Headers(TOKEN) token = '',
    @Headers(PREVIEW) preview = '',
  ): Promise<CoupleOfferDto> {
    return CoupleOfferDto.from(await this.offers.view(token, preview === '1'));
  }

  @Get('pdf')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiProduces(PDF)
  @ApiOkResponse(pdfResponse)
  async pdf(
    @Res() res: Response,
    @Headers(TOKEN) token = '',
    @Headers(PREVIEW) preview = '',
  ): Promise<void> {
    sendPdf(res, await this.offers.pdf(token, preview === '1'));
  }

  @Post('interested')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: '«Nos interesa». No compromete a nada' })
  @ApiNoContentResponse()
  interested(@Headers(TOKEN) token = ''): Promise<void> {
    return this.offers.interested(token);
  }

  @Post('message')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiNoContentResponse()
  message(
    @Body() { text }: CoupleMessageDto,
    @Headers(TOKEN) token = '',
  ): Promise<void> {
    return this.offers.message(token, text);
  }

  @Post('account')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Un enlace a su correo para guardarlo en su cuenta',
  })
  @ApiNoContentResponse()
  account(
    @Body() dto: OfferAccountDto,
    @Headers(TOKEN) token = '',
  ): Promise<void> {
    return this.offers.account(token, dto);
  }

  @Post('sign/code')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Quién firma. Le llega un código a su correo' })
  @ApiNoContentResponse()
  code(
    @Body() dto: SignOfferCodeDto,
    @Headers(TOKEN) token = '',
  ): Promise<void> {
    return this.offers.sendCode(token, dto);
  }

  @Post('sign')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Firmar con obligación de pago y reservar la fecha',
  })
  @ApiOkResponse({ type: CoupleOfferDto })
  async sign(
    @Req() req: Request,
    @Body() dto: SignOfferDto,
    @Headers(TOKEN) token = '',
  ): Promise<CoupleOfferDto> {
    return CoupleOfferDto.from(
      await this.offers.sign(token, dto, {
        ip: req.ip ?? null,
        userAgent: req.get('user-agent') ?? null,
      }),
    );
  }

  @Post('copy')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 2, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Mandar otra vez la copia al correo de quien firmó',
  })
  @ApiNoContentResponse()
  copy(@Headers(TOKEN) token = ''): Promise<void> {
    return this.offers.resendCopy(token);
  }
}
