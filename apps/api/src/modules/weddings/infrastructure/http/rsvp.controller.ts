import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../../iam/infrastructure/http/decorators/public.decorator';
import { RsvpUseCases } from '../../application/use-cases/rsvp.use-cases';
import { RsvpSubmitDto, RsvpViewDto } from './dto/guests.dto';

const RSVP_THROTTLE = { default: { limit: 30, ttl: 60_000 } };
// El día de la boda lo abren todos a la vez desde la wifi de la finca (una
// sola IP). Los tokens son de 144 bits: no se aciertan probando.
const VIEW_THROTTLE = { default: { limit: 300, ttl: 60_000 } };

// Web pública de confirmación. Sin login: el token del enlace identifica al
// grupo. Limitado por IP para que no se puedan probar tokens a lo bruto.
@ApiTags('rsvp')
@Public()
@Throttle(RSVP_THROTTLE)
@Controller('rsvp')
export class RsvpController {
  constructor(private readonly rsvp: RsvpUseCases) {}

  @Get(':token')
  @Throttle(VIEW_THROTTLE)
  @ApiOperation({
    summary:
      'Invitación del grupo: boda, personas, respuesta actual y detalles',
  })
  @ApiOkResponse({ type: RsvpViewDto })
  async view(@Param('token') token: string): Promise<RsvpViewDto> {
    return RsvpViewDto.from(await this.rsvp.view(token));
  }

  @Get(':token/calendar.ics')
  @Throttle(VIEW_THROTTLE)
  @Header('Content-Type', 'text/calendar; charset=utf-8')
  @Header('Content-Disposition', 'inline; filename="boda.ics"')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'La boda, para el calendario del móvil' })
  @ApiProduces('text/calendar')
  @ApiOkResponse({ schema: { type: 'string' } })
  calendar(@Param('token') token: string): Promise<string> {
    return this.rsvp.calendar(token);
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
