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
} from '@nestjs/common';
import {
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
import { GuestMusicUseCases } from '../../application/use-cases/guest-music.use-cases';
import { MusicUseCases } from '../../application/use-cases/music.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  AcceptSongsDto,
  AskSongDto,
  CoupleMusicDto,
  GuestMusicDto,
  MarkSongDto,
  SaveMomentDto,
  TeamMusicDto,
  UpdateMusicDto,
  VoteSongDto,
} from './dto/music.dto';

// Lo preparan los novios; la organización lo ve en `team`. La finca y el
// catering, nada. Lo comprueban los casos de uso.
@ApiTags('wedding-music')
@Auth()
@Controller('weddings/:id/music')
export class WeddingMusicController {
  constructor(
    private readonly music: MusicUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get()
  @ApiOperation({ summary: 'La música, para los novios' })
  @ApiOkResponse({ type: CoupleMusicDto })
  async view(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CoupleMusicDto> {
    const actor = await this.actors.resolve(user.sub);
    return CoupleMusicDto.from(await this.music.view(actor, id));
  }

  @Patch()
  @ApiOperation({ summary: 'Lo que le dicen al DJ y cómo se piden canciones' })
  @ApiOkResponse({ type: CoupleMusicDto })
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMusicDto,
  ): Promise<CoupleMusicDto> {
    const actor = await this.actors.resolve(user.sub);
    return CoupleMusicDto.from(await this.music.update(actor, id, dto));
  }

  @Get('team')
  @ApiOperation({ summary: 'La música, para la organización' })
  @ApiOkResponse({ type: TeamMusicDto })
  async team(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TeamMusicDto> {
    const actor = await this.actors.resolve(user.sub);
    return TeamMusicDto.from(await this.music.teamView(actor, id));
  }

  @Post('remind')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Recordar a los novios las canciones que faltan' })
  @ApiOkResponse({ type: TeamMusicDto })
  async remind(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TeamMusicDto> {
    const actor = await this.actors.resolve(user.sub);
    return TeamMusicDto.from(await this.music.remind(actor, id));
  }

  @Post('songs/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pasar al DJ varias de las pedidas' })
  @ApiOkResponse({ type: CoupleMusicDto })
  async acceptSongs(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AcceptSongsDto,
  ): Promise<CoupleMusicDto> {
    const actor = await this.actors.resolve(user.sub);
    return CoupleMusicDto.from(
      await this.music.acceptSongs(actor, id, dto.songIds),
    );
  }

  @Patch('songs/:songId')
  @ApiOperation({
    summary: 'Pasarla al DJ, que no falte, quitarla o devolverla',
  })
  @ApiOkResponse({ type: CoupleMusicDto })
  async markSong(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('songId', ParseUUIDPipe) songId: string,
    @Body() dto: MarkSongDto,
  ): Promise<CoupleMusicDto> {
    const actor = await this.actors.resolve(user.sub);
    return CoupleMusicDto.from(
      await this.music.markSong(actor, id, songId, dto),
    );
  }

  @Post('moments')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Añadir un momento' })
  @ApiOkResponse({ type: CoupleMusicDto })
  async addMoment(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveMomentDto,
  ): Promise<CoupleMusicDto> {
    const actor = await this.actors.resolve(user.sub);
    return CoupleMusicDto.from(await this.music.addMoment(actor, id, dto));
  }

  @Patch('moments/:key')
  @ApiOperation({ summary: 'Elegir la canción de un momento' })
  @ApiOkResponse({ type: CoupleMusicDto })
  async saveMoment(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('key') key: string,
    @Body() dto: SaveMomentDto,
  ): Promise<CoupleMusicDto> {
    const actor = await this.actors.resolve(user.sub);
    return CoupleMusicDto.from(
      await this.music.saveMoment(actor, id, key, dto),
    );
  }

  @Delete('moments/:key')
  @ApiOperation({ summary: 'Quitar un momento que no va a haber' })
  @ApiOkResponse({ type: CoupleMusicDto })
  async removeMoment(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('key') key: string,
  ): Promise<CoupleMusicDto> {
    const actor = await this.actors.resolve(user.sub);
    return CoupleMusicDto.from(await this.music.removeMoment(actor, id, key));
  }
}

const SESSION = 'x-guest-session';
const PREVIEW = 'x-site-preview';

// El límite es por IP y en la fiesta todos salen por la misma wifi.
@ApiTags('wedding-sites')
@Public()
@Throttle({ default: { limit: 300, ttl: 60_000 } })
@ApiHeader({ name: SESSION, required: false })
@Controller('wedding-sites/:slug/music')
export class GuestMusicController {
  constructor(private readonly music: GuestMusicUseCases) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiHeader({ name: PREVIEW, required: false })
  @ApiOperation({ summary: 'Las canciones pedidas, para quien ha entrado' })
  @ApiOkResponse({ type: GuestMusicDto })
  view(
    @Param('slug') slug: string,
    @Headers(SESSION) session?: string,
    @Headers(PREVIEW) preview?: string,
  ): Promise<GuestMusicDto> {
    return this.music.view(slug, { session, preview });
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pedir una canción' })
  @ApiOkResponse({ type: GuestMusicDto })
  ask(
    @Param('slug') slug: string,
    @Body() dto: AskSongDto,
    @Headers(SESSION) session?: string,
  ): Promise<GuestMusicDto> {
    return this.music.ask(slug, session, dto);
  }

  @Post(':songId/vote')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sumarse a la de otro, o dejar de estarlo' })
  @ApiOkResponse({ type: GuestMusicDto })
  vote(
    @Param('slug') slug: string,
    @Param('songId', ParseUUIDPipe) songId: string,
    @Body() dto: VoteSongDto,
    @Headers(SESSION) session?: string,
  ): Promise<GuestMusicDto> {
    return this.music.vote(slug, session, songId, dto.on);
  }

  @Post(':songId/remove')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Quitar una suya' })
  @ApiOkResponse({ type: GuestMusicDto })
  remove(
    @Param('slug') slug: string,
    @Param('songId', ParseUUIDPipe) songId: string,
    @Headers(SESSION) session?: string,
  ): Promise<GuestMusicDto> {
    return this.music.withdraw(slug, session, songId);
  }
}
