import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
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
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { Public } from '../../../iam/infrastructure/http/decorators/public.decorator';
import { ApiCursorPaginatedResponse } from '../../../../shared/pagination/decorators/api-cursor-paginated-response.decorator';
import { CursorPaginatedResponseDto } from '../../../../shared/pagination/dto/cursor-paginated-response.dto';
import { AlbumUseCases } from '../../application/use-cases/album.use-cases';
import { GuestAlbumUseCases } from '../../application/use-cases/guest-album.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import { MAX_PHOTO_BYTES } from '../../domain/services/album';
import {
  AlbumContributorDto,
  AlbumDownloadDto,
  AlbumDownloadRequestDto,
  AlbumDto,
  AlbumEntryDto,
  AlbumPhotoDto,
  AlbumPhotosQueryDto,
  AlbumPosterDto,
  AlbumZipQueryDto,
  EnterAlbumDto,
  GuestAlbumDto,
  GuestPhotoDto,
  GuestPhotosQueryDto,
  UpdateAlbumDto,
  UpdateAlbumPhotoDto,
  UploadAlbumPhotoDto,
} from './dto/album.dto';

const PAGE = 20;

const attachment = (name: string) =>
  `attachment; filename="${name
    .normalize('NFD')
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/["\\]/g, '')}"; filename*=UTF-8''${encodeURIComponent(name)}`;

function sendPhoto(res: Response, file: { data: Buffer; name: string }): void {
  res.set({
    'Content-Type': 'image/jpeg',
    'Content-Disposition': attachment(file.name),
    'Cache-Control': 'private, no-store',
  });
  res.send(file.data);
}

// Los novios mandan en su álbum; la organización ve el QR y el estado y, si
// ellos quieren, las fotos. La finca y el catering, nada.
@ApiTags('wedding-album')
@Auth()
@Controller('weddings/:id/album')
export class WeddingAlbumController {
  constructor(
    private readonly albums: AlbumUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get()
  @ApiOperation({ summary: 'El álbum: enlace, QR, ajustes y estado' })
  @ApiOkResponse({ type: AlbumDto })
  async view(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AlbumDto> {
    const actor = await this.actors.resolve(user.sub);
    return AlbumDto.from(await this.albums.view(actor, id));
  }

  @Patch()
  @ApiOperation({ summary: 'Cambiar cómo funciona el álbum (los novios)' })
  @ApiOkResponse({ type: AlbumDto })
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAlbumDto,
  ): Promise<AlbumDto> {
    const actor = await this.actors.resolve(user.sub);
    return AlbumDto.from(await this.albums.update(actor, id, dto));
  }

  @Post('link')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cambiar el enlace y el QR (anula los de antes)' })
  @ApiOkResponse({ type: AlbumDto })
  async changeLink(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AlbumDto> {
    const actor = await this.actors.resolve(user.sub);
    return AlbumDto.from(await this.albums.changeLink(actor, id));
  }

  @Get('guests')
  @ApiOperation({ summary: 'Invitados con fotos a la vista' })
  @ApiOkResponse({ type: [AlbumContributorDto] })
  async guests(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AlbumContributorDto[]> {
    return this.albums.contributors(await this.actors.resolve(user.sub), id);
  }

  @Get('photos')
  @ApiOperation({ summary: 'Fotos, de la más nueva a la más antigua' })
  @ApiCursorPaginatedResponse(AlbumPhotoDto)
  async photos(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: AlbumPhotosQueryDto,
  ): Promise<CursorPaginatedResponseDto<AlbumPhotoDto>> {
    const limit = q.limit ?? PAGE;
    const page = await this.albums.photos(
      await this.actors.resolve(user.sub),
      id,
      { view: q.view ?? 'ALL', guestId: q.guestId, limit, cursor: q.cursor },
    );
    return CursorPaginatedResponseDto.of(
      page.items.map((p) => AlbumPhotoDto.from(p)),
      page.nextCursor,
      limit,
    );
  }

  @Patch('photos/:photoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Favorita, ocultar o volver a mostrar' })
  @ApiNoContentResponse()
  async updatePhoto(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @Body() dto: UpdateAlbumPhotoDto,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.albums.updatePhoto(actor, id, photoId, dto);
  }

  @Delete('photos/:photoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Borrar una foto para siempre' })
  @ApiNoContentResponse()
  async deletePhoto(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.albums.deletePhoto(actor, id, photoId);
  }

  @Get('photos/:photoId/file')
  @ApiOperation({ summary: 'Descargar una foto' })
  @ApiProduces('image/jpeg')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async file(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @Res() res: Response,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    sendPhoto(res, await this.albums.downloadPhoto(actor, id, photoId));
  }

  @Post('download')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Mandarme el enlace para descargarlas todas' })
  @ApiOkResponse({ type: AlbumDownloadRequestDto })
  async download(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AlbumDownloadRequestDto> {
    const actor = await this.actors.resolve(user.sub);
    return this.albums.requestDownload(actor, id);
  }
}

// Con el enlace del email, sin sesión: se abre donde se quieran guardar. El
// token va en la consulta (los registros lo tapan, ver `redactUrl`) porque el
// navegador descarga el ZIP con un enlace normal.
@ApiTags('wedding-album')
@Public()
@Throttle({ default: { limit: 60, ttl: 60_000 } })
@Controller('album-download')
export class AlbumDownloadController {
  private readonly logger = new Logger(AlbumDownloadController.name);

  constructor(private readonly albums: AlbumUseCases) {}

  @Get()
  @ApiOperation({ summary: 'Qué hay para descargar y en cuántos ZIP' })
  @ApiOkResponse({ type: AlbumDownloadDto })
  async view(@Query('token') token?: string): Promise<AlbumDownloadDto> {
    return AlbumDownloadDto.from(await this.albums.download(token ?? ''));
  }

  @Get('zip')
  @ApiOperation({ summary: 'Uno de los ZIP' })
  @ApiProduces('application/zip')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async zip(@Query() q: AlbumZipQueryDto, @Res() res: Response): Promise<void> {
    const zip = await this.albums.zip(q.token, q.from, q.to);
    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': attachment(zip.name),
      'Cache-Control': 'private, no-store',
    });
    try {
      await pipeline(Readable.from(zip.body), res);
    } catch (e) {
      // Ya ha salido parte: se corta y el navegador lo da por fallido.
      this.logger.warn(`ZIP de un álbum a medias: ${String(e)}`);
      res.destroy();
    }
  }
}

const TOKEN = 'x-album-token';
const KEY = 'x-album-key';

// El límite es por IP y en la boda todos salen por la misma wifi, la de la
// finca. El token tiene casi 70 bits: no se acierta probando.
const VIEW_THROTTLE = { default: { limit: 900, ttl: 60_000 } };
const UPLOAD_THROTTLE = { default: { limit: 600, ttl: 60_000 } };
const ENTER_THROTTLE = { default: { limit: 120, ttl: 60_000 } };

// Página del invitado, sin cuenta. Token y clave van en cabeceras y no en la
// ruta para que no acaben en los registros de peticiones o de errores.
@ApiTags('guest-album')
@ApiHeader({ name: TOKEN, description: 'Token del enlace del QR.' })
@ApiHeader({
  name: KEY,
  required: false,
  description: 'Clave de este móvil, de `POST /guest-album/enter`.',
})
@Public()
@Throttle(VIEW_THROTTLE)
@Controller('guest-album')
export class GuestAlbumController {
  constructor(private readonly album: GuestAlbumUseCases) {}

  @Get()
  @ApiOperation({ summary: 'De quién es el álbum y qué se puede hacer' })
  @ApiOkResponse({ type: GuestAlbumDto })
  async view(
    @Headers(TOKEN) token = '',
    @Headers(KEY) key = '',
  ): Promise<GuestAlbumDto> {
    return GuestAlbumDto.from(await this.album.view(token, key));
  }

  @Get('poster')
  @ApiOperation({ summary: 'Cartel para las mesas' })
  @ApiOkResponse({ type: AlbumPosterDto })
  async poster(@Headers(TOKEN) token = ''): Promise<AlbumPosterDto> {
    return AlbumPosterDto.from(await this.album.poster(token));
  }

  @Post('enter')
  @HttpCode(HttpStatus.OK)
  @Throttle(ENTER_THROTTLE)
  @ApiOperation({ summary: 'Entrar con un nombre (o cambiarlo)' })
  @ApiOkResponse({ type: AlbumEntryDto })
  enter(
    @Headers(TOKEN) token = '',
    @Headers(KEY) key = '',
    @Body() dto: EnterAlbumDto,
  ): Promise<AlbumEntryDto> {
    return this.album.enter(token, key, dto.name);
  }

  @Get('photos')
  @ApiOperation({ summary: 'Fotos, de la más nueva a la más antigua' })
  @ApiCursorPaginatedResponse(GuestPhotoDto)
  async photos(
    @Headers(TOKEN) token = '',
    @Headers(KEY) key = '',
    @Query() q: GuestPhotosQueryDto,
  ): Promise<CursorPaginatedResponseDto<GuestPhotoDto>> {
    const limit = q.limit ?? PAGE;
    const page = await this.album.photos(token, key, q.view ?? 'ALL', {
      limit,
      cursor: q.cursor,
    });
    return CursorPaginatedResponseDto.of(
      page.items.map((p) => GuestPhotoDto.from(p)),
      page.nextCursor,
      limit,
    );
  }

  @Post('photos')
  @HttpCode(HttpStatus.OK)
  @Throttle(UPLOAD_THROTTLE)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Subir una foto, ya reducida, con su miniatura' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['clientId', 'photo', 'thumb'],
      properties: {
        clientId: { type: 'string', format: 'uuid' },
        photo: { type: 'string', format: 'binary' },
        thumb: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOkResponse({ type: GuestPhotoDto })
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'photo', maxCount: 1 },
        { name: 'thumb', maxCount: 1 },
      ],
      { limits: { fileSize: MAX_PHOTO_BYTES, files: 2, fields: 1 } },
    ),
  )
  async upload(
    @Headers(TOKEN) token = '',
    @Headers(KEY) key = '',
    @Body() dto: UploadAlbumPhotoDto,
    @UploadedFiles()
    files: { photo?: Express.Multer.File[]; thumb?: Express.Multer.File[] },
  ): Promise<GuestPhotoDto> {
    const photo = files?.photo?.[0]?.buffer;
    const thumb = files?.thumb?.[0]?.buffer;
    if (!photo || !thumb)
      throw new BadRequestException('Falta la foto o su miniatura.');
    return GuestPhotoDto.from(
      await this.album.upload(token, key, {
        clientId: dto.clientId,
        photo,
        thumb,
      }),
    );
  }

  @Get('photos/:photoId/file')
  @ApiOperation({ summary: 'Descargar una foto' })
  @ApiProduces('image/jpeg')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async file(
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @Res() res: Response,
    @Headers(TOKEN) token = '',
    @Headers(KEY) key = '',
  ): Promise<void> {
    sendPhoto(res, await this.album.download(token, key, photoId));
  }

  @Delete('photos/:photoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Borrar una foto mía' })
  @ApiNoContentResponse()
  async remove(
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @Headers(TOKEN) token = '',
    @Headers(KEY) key = '',
  ): Promise<void> {
    await this.album.remove(token, key, photoId);
  }

  @Post('photos/:photoId/removal-request')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Pedir que se quite: se oculta ya, sin decir quién lo pide',
  })
  @ApiNoContentResponse()
  async requestRemoval(
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @Headers(TOKEN) token = '',
    @Headers(KEY) key = '',
  ): Promise<void> {
    await this.album.requestRemoval(token, key, photoId);
  }
}
