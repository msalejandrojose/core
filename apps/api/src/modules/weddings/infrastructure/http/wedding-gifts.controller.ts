import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UploadedFiles,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { Public } from '../../../iam/infrastructure/http/decorators/public.decorator';
import { GiftsUseCases } from '../../application/use-cases/gifts.use-cases';
import { GuestGiftsUseCases } from '../../application/use-cases/guest-gifts.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  CancelGiftDto,
  CheckGiftDto,
  GiftProblemDto,
  GiftListDto,
  GiveGiftDto,
  GuestGiftListDto,
  MarkContributionDto,
  NewGiftDto,
  NoteGiftDto,
  SaveGiftDto,
  UpdateGiftListDto,
} from './dto/gifts.dto';
import {
  PHOTO_BODY,
  PhotoUpload,
  photoOf,
  type PhotoFiles,
} from './photo-upload';

const giftOf = (dto: SaveGiftDto) => ({
  kind: dto.kind,
  name: dto.name,
  note: dto.note ?? null,
  priceCents: dto.priceCents ?? null,
  shopUrl: dto.shopUrl ?? null,
});

const notedOf = (dto: NoteGiftDto) => ({
  fromName: dto.fromName,
  groupId: dto.groupId ?? null,
  amountCents: dto.amountCents ?? null,
  method: dto.method ?? null,
  thing: dto.thing ?? null,
  message: dto.message ?? null,
});

// Solo los novios: lo comprueban los casos de uso. La organización y la finca
// no ven ni la lista ni quién regala.
@ApiTags('wedding-gifts')
@Auth()
@Controller('weddings/:id/gifts')
export class WeddingGiftsController {
  constructor(
    private readonly gifts: GiftsUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get()
  @ApiOperation({ summary: 'La lista de regalos y lo que ha llegado' })
  @ApiOkResponse({ type: GiftListDto })
  async view(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GiftListDto> {
    const actor = await this.actors.resolve(user.sub);
    return GiftListDto.from(await this.gifts.view(actor, id));
  }

  @Patch()
  @ApiOperation({ summary: 'Cambiar el texto, la cuenta y qué se enseña' })
  @ApiOkResponse({ type: GiftListDto })
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGiftListDto,
  ): Promise<GiftListDto> {
    const actor = await this.actors.resolve(user.sub);
    return GiftListDto.from(await this.gifts.update(actor, id, dto));
  }

  @Post('items')
  @ApiOperation({ summary: 'Añadir un regalo' })
  @ApiCreatedResponse({ type: NewGiftDto })
  async add(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveGiftDto,
  ): Promise<NewGiftDto> {
    const actor = await this.actors.resolve(user.sub);
    const added = await this.gifts.addGift(actor, id, giftOf(dto));
    return { id: added.id, list: GiftListDto.from(added.list) };
  }

  @Put('items/:giftId')
  @ApiOperation({ summary: 'Cambiar un regalo' })
  @ApiOkResponse({ type: GiftListDto })
  async save(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('giftId', ParseUUIDPipe) giftId: string,
    @Body() dto: SaveGiftDto,
  ): Promise<GiftListDto> {
    const actor = await this.actors.resolve(user.sub);
    return GiftListDto.from(
      await this.gifts.updateGift(actor, id, giftId, giftOf(dto)),
    );
  }

  @Post('items/:giftId/first')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ponerlo el primero, en grande' })
  @ApiOkResponse({ type: GiftListDto })
  async first(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('giftId', ParseUUIDPipe) giftId: string,
  ): Promise<GiftListDto> {
    const actor = await this.actors.resolve(user.sub);
    return GiftListDto.from(
      await this.gifts.updateGift(actor, id, giftId, { first: true }),
    );
  }

  @Delete('items/:giftId')
  @ApiOperation({ summary: 'Quitar un regalo que nadie ha elegido' })
  @ApiOkResponse({ type: GiftListDto })
  async remove(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('giftId', ParseUUIDPipe) giftId: string,
  ): Promise<GiftListDto> {
    const actor = await this.actors.resolve(user.sub);
    return GiftListDto.from(await this.gifts.deleteGift(actor, id, giftId));
  }

  @Put('items/:giftId/photo')
  @ApiConsumes('multipart/form-data')
  @ApiBody(PHOTO_BODY)
  @PhotoUpload()
  @ApiOperation({ summary: 'Poner la foto de un regalo' })
  @ApiOkResponse({ type: GiftListDto })
  async setPhoto(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('giftId', ParseUUIDPipe) giftId: string,
    @UploadedFiles() files: PhotoFiles = {},
  ): Promise<GiftListDto> {
    const actor = await this.actors.resolve(user.sub);
    return GiftListDto.from(
      await this.gifts.setPhoto(actor, id, giftId, photoOf(files)),
    );
  }

  @Delete('items/:giftId/photo')
  @ApiOperation({ summary: 'Volver al dibujo' })
  @ApiOkResponse({ type: GiftListDto })
  async removePhoto(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('giftId', ParseUUIDPipe) giftId: string,
  ): Promise<GiftListDto> {
    const actor = await this.actors.resolve(user.sub);
    return GiftListDto.from(await this.gifts.setPhoto(actor, id, giftId, null));
  }

  @Post('contributions')
  @ApiOperation({ summary: 'Apuntar uno que no es de la lista' })
  @ApiCreatedResponse({ type: GiftListDto })
  async note(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: NoteGiftDto,
  ): Promise<GiftListDto> {
    const actor = await this.actors.resolve(user.sub);
    return GiftListDto.from(await this.gifts.note(actor, id, notedOf(dto)));
  }

  @Put('contributions/:contributionId')
  @ApiOperation({ summary: 'Cambiar uno de los que han apuntado' })
  @ApiOkResponse({ type: GiftListDto })
  async updateNoted(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('contributionId', ParseUUIDPipe) contributionId: string,
    @Body() dto: NoteGiftDto,
  ): Promise<GiftListDto> {
    const actor = await this.actors.resolve(user.sub);
    return GiftListDto.from(
      await this.gifts.updateNoted(actor, id, contributionId, notedOf(dto)),
    );
  }

  @Patch('contributions/:contributionId')
  @ApiOperation({ summary: 'Ha llegado, no se ve en el banco o agradecido' })
  @ApiOkResponse({ type: GiftListDto })
  async mark(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('contributionId', ParseUUIDPipe) contributionId: string,
    @Body() dto: MarkContributionDto,
  ): Promise<GiftListDto> {
    const actor = await this.actors.resolve(user.sub);
    return GiftListDto.from(
      await this.gifts.mark(actor, id, contributionId, dto),
    );
  }

  @Delete('contributions/:contributionId')
  @ApiOperation({ summary: 'Quitar uno que no ha llegado' })
  @ApiOkResponse({ type: GiftListDto })
  async removeContribution(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('contributionId', ParseUUIDPipe) contributionId: string,
  ): Promise<GiftListDto> {
    const actor = await this.actors.resolve(user.sub);
    return GiftListDto.from(
      await this.gifts.removeContribution(actor, id, contributionId),
    );
  }
}

const SESSION = 'x-guest-session';
const PREVIEW = 'x-site-preview';

@ApiTags('wedding-sites')
@Public()
@ApiHeader({ name: SESSION, required: false })
@Controller('wedding-sites/:slug/gifts')
export class GuestGiftsController {
  constructor(private readonly gifts: GuestGiftsUseCases) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  @ApiHeader({ name: PREVIEW, required: false })
  @ApiOperation({ summary: 'La lista de regalos, para quien ha entrado' })
  @ApiOkResponse({ type: GuestGiftListDto })
  view(
    @Param('slug') slug: string,
    @Headers(SESSION) session?: string,
    @Headers(PREVIEW) preview?: string,
  ): Promise<GuestGiftListDto> {
    return this.gifts.view(slug, { session, preview });
  }

  @Post('cancel')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Anular lo que ha apuntado su grupo' })
  @ApiOkResponse({ type: GuestGiftListDto })
  cancel(
    @Param('slug') slug: string,
    @Body() dto: CancelGiftDto,
    @Headers(SESSION) session?: string,
  ): Promise<GuestGiftListDto> {
    return this.gifts.cancel(slug, session, dto.id);
  }

  @Post(':giftId/check')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Si puede poner esa cantidad, antes de enviarla' })
  @ApiOkResponse({ type: GiftProblemDto })
  async check(
    @Param('slug') slug: string,
    @Param('giftId', ParseUUIDPipe) giftId: string,
    @Body() dto: CheckGiftDto,
    @Headers(SESSION) session?: string,
  ): Promise<GiftProblemDto> {
    return {
      problem: await this.gifts.problem(slug, session, giftId, dto.amountCents),
    };
  }

  @Post(':giftId')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Avisar de que lo ha enviado, o quedarse un objeto',
  })
  @ApiOkResponse({ type: GuestGiftListDto })
  give(
    @Param('slug') slug: string,
    @Param('giftId', ParseUUIDPipe) giftId: string,
    @Body() dto: GiveGiftDto,
    @Headers(SESSION) session?: string,
  ): Promise<GuestGiftListDto> {
    return this.gifts.give(slug, session, giftId, dto);
  }
}
