import { extname } from 'node:path';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { StoredFile } from '../../domain/entities/stored-file.entity';
import { UploadFileUseCase } from '../../application/use-cases/upload-file.use-case';
import { GetFileUseCase } from '../../application/use-cases/get-file.use-case';
import { ListFilesUseCase } from '../../application/use-cases/list-files.use-case';
import { DeleteFileUseCase } from '../../application/use-cases/delete-file.use-case';
import { DownloadFileUseCase } from '../../application/use-cases/download-file.use-case';
import { GetFileSignedUrlUseCase } from '../../application/use-cases/get-file-signed-url.use-case';
import { CreateSignedUploadUseCase } from '../../application/use-cases/create-signed-upload.use-case';
import { ConfirmUploadUseCase } from '../../application/use-cases/confirm-upload.use-case';
import { LocalDiskStorageAdapter } from '../adapters/local-disk-storage.adapter';
import { Public } from '../../../iam/infrastructure/http/decorators/public.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { ResolvePermissionUseCase } from '../../../iam/application/use-cases/resolve-permission.use-case';
import type { AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { StoredFileResponseDto } from './dto/stored-file-response.dto';
import { ListFilesQueryDto } from './dto/list-files-query.dto';
import { CreateSignedUploadDto } from './dto/create-signed-upload.dto';
import { FileViewTokenService } from './file-view-token.service';
import { parseSingleRange, sanitizeFilename } from './http-range.util';

@ApiTags('files')
@Controller('files')
export class FilesController {
  constructor(
    private readonly uploadFile: UploadFileUseCase,
    private readonly getFile: GetFileUseCase,
    private readonly listFiles: ListFilesUseCase,
    private readonly deleteFile: DeleteFileUseCase,
    private readonly downloadFile: DownloadFileUseCase,
    private readonly getFileSignedUrl: GetFileSignedUrlUseCase,
    private readonly createSignedUpload: CreateSignedUploadUseCase,
    private readonly confirmUpload: ConfirmUploadUseCase,
    private readonly localDiskAdapter: LocalDiskStorageAdapter,
    private readonly viewTokens: FileViewTokenService,
    private readonly permissions: ResolvePermissionUseCase,
  ) {}

  /** Sección de IAM que da acceso a los ficheros de todo el mundo. */
  static readonly SECTION = 'files';

  /**
   * Cada fichero es de quien lo subió. Los demás solo lo ven (o borran) con
   * permiso sobre la sección de archivos; si no, respondemos como si no
   * existiera para no revelar ids ajenos.
   */
  private async assertAccess(
    user: AccessTokenPayload,
    id: string,
    level: 'READ' | 'WRITE',
  ): Promise<StoredFile> {
    const file = await this.getFile.execute(id);
    if (file.ownerUserId === user.sub) return file;
    if (await this.canManageAll(user, level)) return file;
    throw new NotFoundException(`File ${id} not found`);
  }

  private canManageAll(
    user: AccessTokenPayload,
    level: 'READ' | 'WRITE',
  ): Promise<boolean> {
    return this.permissions.isAllowed(user.sub, FilesController.SECTION, level);
  }

  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Sube un fichero directamente a través de la API.' })
  @ApiOkResponse({ type: StoredFileResponseDto })
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @CurrentUser() user: AccessTokenPayload,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<StoredFileResponseDto> {
    if (!file) {
      throw new BadRequestException('Falta el fichero en el campo "file".');
    }
    const stored = await this.uploadFile.execute({
      originalName: file.originalname,
      mimeType: file.mimetype,
      buffer: file.buffer,
      ownerUserId: user.sub,
    });
    return StoredFileResponseDto.fromDomain(stored);
  }

  @Post('signed-upload-url')
  @ApiOperation({
    summary:
      'Crea una URL firmada para subir el binario directamente al storage.',
  })
  async createUploadUrl(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: CreateSignedUploadDto,
  ) {
    // Solo quien gestiona todos los ficheros puede subir a nombre de otro.
    const ownerUserId =
      dto.ownerUserId && (await this.canManageAll(user, 'WRITE'))
        ? dto.ownerUserId
        : user.sub;
    return this.createSignedUpload.execute({ ...dto, ownerUserId });
  }

  @Post(':id/confirm')
  @ApiOperation({
    summary:
      'Confirma que un fichero subido vía signed upload URL llegó al storage.',
  })
  @ApiOkResponse({ type: StoredFileResponseDto })
  async confirm(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
  ): Promise<StoredFileResponseDto> {
    await this.assertAccess(user, id, 'WRITE');
    const file = await this.confirmUpload.execute(id);
    return StoredFileResponseDto.fromDomain(file);
  }

  @Get()
  @ApiOperation({ summary: 'Lista ficheros (paginado).' })
  async list(
    @CurrentUser() user: AccessTokenPayload,
    @Query() query: ListFilesQueryDto,
  ) {
    // Sin permiso sobre la sección, cada uno lista solo lo suyo.
    const all = await this.canManageAll(user, 'READ');
    const result = await this.listFiles.execute(
      all ? query : { ...query, ownerUserId: user.sub },
    );
    return {
      items: result.items.map((file) => StoredFileResponseDto.fromDomain(file)),
      total: result.total,
    };
  }

  @Get('raw')
  @Public()
  @ApiOperation({
    summary:
      'Sirve el binario de un fichero LOCAL a partir de un token firmado de corta duración.',
  })
  async raw(
    @Query('token') token: string,
    @Res() res: Response,
  ): Promise<void> {
    if (!token) {
      throw new BadRequestException('Falta el query param "token".');
    }
    const key = this.localDiskAdapter.verifyRawToken(token);
    const buffer = await this.localDiskAdapter.get(key);
    // Como en `view`: que valga en un <img> de otro origen (web, app).
    res.type(extname(key) || 'application/octet-stream');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(buffer);
  }

  @Get('view')
  @Public()
  @ApiOperation({
    summary:
      'Sirve el binario de un fichero para VISUALIZARLO inline (imagen/vídeo/doc) ' +
      'a partir de un token opaco de corta duración. Válido para cualquier driver ' +
      'y embebible en <img>/<video> sin cabeceras de auth. Soporta HTTP Range.',
  })
  async view(
    @Query('token') token: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    if (!token) {
      throw new BadRequestException('Falta el query param "token".');
    }
    const fileId = this.viewTokens.verify(token);
    const { file, buffer } = await this.downloadFile.execute(fileId);
    this.streamInline(req, res, file, buffer);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Devuelve la metadata de un fichero.' })
  @ApiOkResponse({ type: StoredFileResponseDto })
  async get(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
  ): Promise<StoredFileResponseDto> {
    const file = await this.assertAccess(user, id, 'READ');
    return StoredFileResponseDto.fromDomain(file);
  }

  @Get(':id/download')
  @ApiOperation({
    summary: 'Descarga el binario de un fichero a través de la API.',
  })
  async download(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    await this.assertAccess(user, id, 'READ');
    const { file, buffer } = await this.downloadFile.execute(id);
    res.set({
      'Content-Type': file.mimeType,
      'Content-Disposition': `attachment; filename="${file.originalName}"`,
    });
    res.send(buffer);
  }

  @Get(':id/signed-url')
  @ApiOperation({
    summary:
      'Devuelve una URL firmada de corta duración para acceder al fichero.',
  })
  async signedUrl(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
  ): Promise<{ url: string }> {
    await this.assertAccess(user, id, 'READ');
    const url = await this.getFileSignedUrl.execute(id);
    return { url };
  }

  @Get(':id/view')
  @ApiOperation({
    summary:
      'Visualiza el binario de un fichero inline (imagen/vídeo/doc) proxeado por ' +
      'la API, con sesión. Para <img>/<video>, usar `view-url`. Soporta HTTP Range.',
  })
  async viewById(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    await this.assertAccess(user, id, 'READ');
    const { file, buffer } = await this.downloadFile.execute(id);
    this.streamInline(req, res, file, buffer);
  }

  @Get(':id/view-url')
  @ApiOperation({
    summary:
      'Devuelve una URL opaca de corta duración (`/files/view?token=...`) para ' +
      'visualizar el fichero sin auth, embebible en <img>/<video>.',
  })
  async viewUrl(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
  ): Promise<{ url: string }> {
    await this.assertAccess(user, id, 'READ');
    return { url: `/files/view?token=${this.viewTokens.issue(id)}` };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Borra (lógicamente) un fichero.' })
  async remove(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
  ): Promise<void> {
    await this.assertAccess(user, id, 'WRITE');
    await this.deleteFile.execute(id);
  }

  // Sirve `buffer` inline con las cabeceras correctas y soporte de HTTP Range
  // (imprescindible para que el navegador pueda hacer seek en vídeo/audio).
  // El Content-Disposition es `inline` (no `attachment`) para que se visualice
  // dentro del navegador en lugar de descargarse.
  private streamInline(
    req: Request,
    res: Response,
    file: StoredFile,
    buffer: Buffer,
  ): void {
    const total = buffer.length;
    res.set({
      'Content-Type': file.mimeType,
      'Content-Disposition': `inline; filename="${sanitizeFilename(file.originalName)}"`,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=0, must-revalidate',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });

    const rangeHeader = req.headers.range;
    if (!rangeHeader) {
      res.set('Content-Length', String(total)).end(buffer);
      return;
    }

    const parsed = parseSingleRange(rangeHeader, total);
    if (!parsed) {
      res
        .status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
        .set('Content-Range', `bytes */${total}`)
        .end();
      return;
    }

    const { start, end } = parsed;
    const chunk = buffer.subarray(start, end + 1);
    res
      .status(HttpStatus.PARTIAL_CONTENT)
      .set({
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Content-Length': String(chunk.length),
      })
      .end(chunk);
  }
}
