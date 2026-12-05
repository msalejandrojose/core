import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../../iam/infrastructure/http/decorators/public.decorator';
import { RsvpUseCases } from '../../application/use-cases/rsvp.use-cases';
import { RsvpSubmitDto, RsvpViewDto } from './dto/guests.dto';

const RSVP_THROTTLE = { default: { limit: 30, ttl: 60_000 } };

// Web pública de confirmación. Sin login: el token del enlace identifica al
// grupo. Limitado por IP para que no se puedan probar tokens a lo bruto.
@ApiTags('rsvp')
@Public()
@Throttle(RSVP_THROTTLE)
@Controller('rsvp')
export class RsvpController {
  constructor(private readonly rsvp: RsvpUseCases) {}

  @Get(':token')
  @ApiOperation({
    summary: 'Invitación del grupo: boda, personas y respuesta actual',
  })
  @ApiOkResponse({ type: RsvpViewDto })
  async view(@Param('token') token: string): Promise<RsvpViewDto> {
    return RsvpViewDto.from(await this.rsvp.view(token));
  }

  @Post(':token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Responder (o cambiar la respuesta): asistencia por persona, alergias, autobús y acompañantes',
  })
  @ApiOkResponse({ type: RsvpViewDto })
  async submit(
    @Param('token') token: string,
    @Body() dto: RsvpSubmitDto,
  ): Promise<RsvpViewDto> {
    return RsvpViewDto.from(await this.rsvp.submit(token, dto));
  }
}
