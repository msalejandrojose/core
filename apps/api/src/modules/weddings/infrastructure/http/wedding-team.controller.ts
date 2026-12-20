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
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { TeamUseCases } from '../../application/use-cases/team.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  ChangeTeamRoleDto,
  InviteTeamMemberDto,
  TeamMemberDto,
  TeamViewDto,
} from './dto/team.dto';

// Equipo de la empresa organizadora. El permiso es el área `team`
// (subsección `weddings.team` de IAM), que resuelve `WeddingActorResolver`.
@ApiTags('weddings')
@Auth()
@Controller('wedding-team')
export class WeddingTeamController {
  constructor(
    private readonly team: TeamUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Personas del equipo, roles y bodas que llevan' })
  @ApiOkResponse({ type: TeamViewDto })
  async list(@CurrentUser() user: AccessTokenPayload): Promise<TeamViewDto> {
    const actor = await this.actors.resolve(user.sub);
    return TeamViewDto.from(await this.team.list(actor));
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Invitar a una persona con un rol. Si no tiene cuenta se crea y recibe un enlace por email.',
  })
  @ApiOkResponse({ type: TeamMemberDto })
  async invite(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: InviteTeamMemberDto,
  ): Promise<TeamMemberDto> {
    const actor = await this.actors.resolve(user.sub);
    return TeamMemberDto.from(
      await this.team.invite(actor, {
        email: dto.email,
        firstName: dto.firstName ?? null,
        lastName: dto.lastName ?? null,
        role: dto.role,
      }),
    );
  }

  @Patch(':userId')
  @ApiOperation({ summary: 'Cambiar el rol de una persona del equipo' })
  @ApiOkResponse({ type: TeamMemberDto })
  async changeRole(
    @CurrentUser() user: AccessTokenPayload,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: ChangeTeamRoleDto,
  ): Promise<TeamMemberDto> {
    const actor = await this.actors.resolve(user.sub);
    return TeamMemberDto.from(
      await this.team.changeRole(actor, userId, dto.role),
    );
  }

  @Delete(':userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Quitar el acceso de una persona al equipo' })
  async remove(
    @CurrentUser() user: AccessTokenPayload,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.team.remove(actor, userId);
  }

  @Post(':userId/resend')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Volver a mandar el enlace de acceso' })
  async resend(
    @CurrentUser() user: AccessTokenPayload,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<void> {
    const actor = await this.actors.resolve(user.sub);
    await this.team.resend(actor, userId);
  }

  @Post(':userId/weddings/:weddingId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Poner a la persona en el equipo de una boda' })
  @ApiOkResponse({ type: TeamMemberDto })
  async addToWedding(
    @CurrentUser() user: AccessTokenPayload,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Param('weddingId', ParseUUIDPipe) weddingId: string,
  ): Promise<TeamMemberDto> {
    const actor = await this.actors.resolve(user.sub);
    return TeamMemberDto.from(
      await this.team.addToWedding(actor, userId, weddingId),
    );
  }

  @Delete(':userId/weddings/:weddingId')
  @ApiOperation({ summary: 'Sacar a la persona del equipo de una boda' })
  @ApiOkResponse({ type: TeamMemberDto })
  async removeFromWedding(
    @CurrentUser() user: AccessTokenPayload,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Param('weddingId', ParseUUIDPipe) weddingId: string,
  ): Promise<TeamMemberDto> {
    const actor = await this.actors.resolve(user.sub);
    return TeamMemberDto.from(
      await this.team.removeFromWedding(actor, userId, weddingId),
    );
  }
}
