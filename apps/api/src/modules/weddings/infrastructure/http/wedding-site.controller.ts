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
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { Public } from '../../../iam/infrastructure/http/decorators/public.decorator';
import { GuestSiteUseCases } from '../../application/use-cases/guest-site.use-cases';
import { SiteUseCases } from '../../application/use-cases/site.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import { WeddingInvalidError } from '../../domain/errors/wedding.errors';
import { MAX_PHOTO_BYTES } from '../../domain/services/site';
import {
  MySiteDto,
  PublicSiteDto,
  SiteChoicesDto,
  SiteEmailDto,
  SiteInvitationDto,
  SiteInvitationInputDto,
  SiteLoginDto,
  SiteMenuChoiceDto,
  SiteRegisterDto,
  SiteResetDto,
  SiteSessionDto,
  SiteSettingsDto,
  UpdateSiteDto,
  UpdateSitePhotoDto,
} from './dto/site.dto';

type PhotoFiles = Partial<Record<'photo' | 'thumb', Express.Multer.File[]>>;

const PhotoUpload = () =>
  UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'photo', maxCount: 1 },
        { name: 'thumb', maxCount: 1 },
      ],
      { limits: { fileSize: MAX_PHOTO_BYTES, files: 2, fields: 0 } },
    ),
  );
const PHOTO_BODY = {
  schema: {
    type: 'object',
    required: ['photo', 'thumb'],
    properties: {
      photo: { type: 'string', format: 'binary' },
      thumb: { type: 'string', format: 'binary' },
    },
  },
};

function photoOf(files: PhotoFiles) {
  const [photo, thumb] = [files.photo?.[0], files.thumb?.[0]];
  if (!photo || !thumb) throw new WeddingInvalidError('Falta la foto.');
  return { photo: photo.buffer, thumb: thumb.buffer };
}

// Los permisos se deciden en los casos de uso por perfil: la montan los novios
// y la organización; la finca no.
@ApiTags('wedding-site')
@Auth()
@Controller('weddings/:id/site')
export class WeddingSiteController {
  constructor(
    private readonly site: SiteUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get()
  @ApiOperation({ summary: 'La web de la boda y cómo está montada' })
  @ApiOkResponse({ type: SiteSettingsDto })
  async view(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SiteSettingsDto> {
    const actor = await this.actors.resolve(user.sub);
    return SiteSettingsDto.from(await this.site.view(actor, id));
  }

  @Patch()
  @ApiOperation({
    summary: 'Cambiar la web: qué sale, estilo, dirección y publicarla',
  })
  @ApiOkResponse({ type: SiteSettingsDto })
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { menuDeadline, ...dto }: UpdateSiteDto,
  ): Promise<SiteSettingsDto> {
    const actor = await this.actors.resolve(user.sub);
    return SiteSettingsDto.from(
      await this.site.update(actor, id, {
        ...dto,
        ...(menuDeadline === undefined
          ? {}
          : { menuDeadline: menuDeadline ? new Date(menuDeadline) : null }),
      }),
    );
  }

  @Post('photos')
  @HttpCode(HttpStatus.OK)
  @ApiConsumes('multipart/form-data')
  @ApiBody(PHOTO_BODY)
  @PhotoUpload()
  @ApiOperation({ summary: 'Añadir una foto, ya reducida, con su miniatura' })
  @ApiOkResponse({ type: SiteSettingsDto })
  async addPhoto(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: PhotoFiles = {},
  ): Promise<SiteSettingsDto> {
    const actor = await this.actors.resolve(user.sub);
    return SiteSettingsDto.from(
      await this.site.addPhoto(actor, id, photoOf(files)),
    );
  }

  @Patch('photos/:photoId')
  @ApiOperation({ summary: 'Describir una foto o ponerla la primera' })
  @ApiOkResponse({ type: SiteSettingsDto })
  async updatePhoto(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @Body() dto: UpdateSitePhotoDto,
  ): Promise<SiteSettingsDto> {
    const actor = await this.actors.resolve(user.sub);
    return SiteSettingsDto.from(
      await this.site.updatePhoto(actor, id, photoId, dto),
    );
  }

  @Delete('photos/:photoId')
  @ApiOperation({ summary: 'Quitar una foto' })
  @ApiOkResponse({ type: SiteSettingsDto })
  async deletePhoto(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
  ): Promise<SiteSettingsDto> {
    const actor = await this.actors.resolve(user.sub);
    return SiteSettingsDto.from(
      await this.site.deletePhoto(actor, id, photoId),
    );
  }

  @Put('cover')
  @ApiConsumes('multipart/form-data')
  @ApiBody(PHOTO_BODY)
  @PhotoUpload()
  @ApiOperation({ summary: 'Poner la foto de portada' })
  @ApiOkResponse({ type: SiteSettingsDto })
  async setCover(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: PhotoFiles = {},
  ): Promise<SiteSettingsDto> {
    const actor = await this.actors.resolve(user.sub);
    return SiteSettingsDto.from(
      await this.site.setCover(actor, id, photoOf(files)),
    );
  }

  @Delete('cover')
  @ApiOperation({ summary: 'Volver al dibujo de la finca' })
  @ApiOkResponse({ type: SiteSettingsDto })
  async removeCover(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SiteSettingsDto> {
    const actor = await this.actors.resolve(user.sub);
    return SiteSettingsDto.from(await this.site.setCover(actor, id, null));
  }

  @Get('choices')
  @ApiOperation({
    summary: 'Qué menú tiene cada invitado y quién tiene cuenta',
  })
  @ApiOkResponse({ type: SiteChoicesDto })
  async choices(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SiteChoicesDto> {
    return this.site.choices(await this.actors.resolve(user.sub), id);
  }

  @Delete('accounts/:guestId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Quitar la cuenta de un invitado: puede crear otra',
  })
  @ApiNoContentResponse()
  async removeAccount(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('guestId', ParseUUIDPipe) guestId: string,
  ): Promise<void> {
    await this.site.removeAccount(
      await this.actors.resolve(user.sub),
      id,
      guestId,
    );
  }
}

const SESSION = 'x-guest-session';
const PREVIEW = 'x-site-preview';
// El día de la boda la abren todos a la vez desde la wifi de la finca.
const VIEW_THROTTLE = { default: { limit: 300, ttl: 60_000 } };
// Contraseñas y emails: que no se puedan probar a lo bruto.
const ACCESS_THROTTLE = { default: { limit: 20, ttl: 60_000 } };
const MAIL_THROTTLE = { default: { limit: 5, ttl: 60_000 } };

// La web de la boda, en internet. La cuenta de un invitado no es un `User`: su
// sesión va en una cabecera propia y solo vale en la web de esa boda.
@ApiTags('wedding-sites')
@Public()
@Throttle(VIEW_THROTTLE)
@ApiHeader({ name: SESSION, required: false })
@ApiHeader({ name: PREVIEW, required: false })
@Controller('wedding-sites/:slug')
export class GuestSiteController {
  constructor(private readonly site: GuestSiteUseCases) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'La web de una boda' })
  @ApiOkResponse({ type: PublicSiteDto })
  async view(
    @Param('slug') slug: string,
    @Headers(SESSION) session?: string,
    @Headers(PREVIEW) preview?: string,
  ): Promise<PublicSiteDto> {
    return PublicSiteDto.from(await this.site.view(slug, { session, preview }));
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Lo del grupo de quien ha entrado con su cuenta' })
  @ApiOkResponse({ type: MySiteDto })
  async mine(
    @Param('slug') slug: string,
    @Headers(SESSION) session?: string,
    @Headers(PREVIEW) preview?: string,
  ): Promise<MySiteDto> {
    return MySiteDto.from(await this.site.mine(slug, { session, preview }));
  }

  @Post('me/menu')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Elegir menú para alguien de su grupo' })
  @ApiOkResponse({ type: MySiteDto })
  async chooseMenu(
    @Param('slug') slug: string,
    @Body() dto: SiteMenuChoiceDto,
    @Headers(SESSION) session?: string,
  ): Promise<MySiteDto> {
    return MySiteDto.from(await this.site.chooseMenu(slug, session, dto));
  }

  @Post('invitation')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACCESS_THROTTLE)
  @ApiOperation({ summary: 'Quién puede crear cuenta con esta invitación' })
  @ApiOkResponse({ type: SiteInvitationDto })
  invitation(
    @Param('slug') slug: string,
    @Body() dto: SiteInvitationInputDto,
  ): Promise<SiteInvitationDto> {
    return this.site.invitation(slug, dto.token);
  }

  @Post('register')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACCESS_THROTTLE)
  @ApiOperation({ summary: 'Crear la cuenta desde la invitación' })
  @ApiOkResponse({ type: SiteSessionDto })
  register(
    @Param('slug') slug: string,
    @Body() dto: SiteRegisterDto,
  ): Promise<SiteSessionDto> {
    return this.site.register(slug, dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACCESS_THROTTLE)
  @ApiOperation({ summary: 'Entrar con email y contraseña' })
  @ApiOkResponse({ type: SiteSessionDto })
  login(
    @Param('slug') slug: string,
    @Body() dto: SiteLoginDto,
  ): Promise<SiteSessionDto> {
    return this.site.login(slug, dto);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cerrar la sesión' })
  @ApiNoContentResponse()
  logout(@Headers(SESSION) session?: string): Promise<void> {
    return this.site.logout(session);
  }

  @Post('forgot')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle(MAIL_THROTTLE)
  @ApiOperation({
    summary:
      'Pedir por email otra contraseña o la invitación. No dice si está en la lista',
  })
  @ApiNoContentResponse()
  forgot(
    @Param('slug') slug: string,
    @Body() dto: SiteEmailDto,
  ): Promise<void> {
    return this.site.forgot(slug, dto.email);
  }

  @Post('reset')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACCESS_THROTTLE)
  @ApiOperation({ summary: 'Poner otra contraseña con el enlace del email' })
  @ApiOkResponse({ type: SiteSessionDto })
  reset(
    @Param('slug') slug: string,
    @Body() dto: SiteResetDto,
  ): Promise<SiteSessionDto> {
    return this.site.reset(slug, dto);
  }
}
