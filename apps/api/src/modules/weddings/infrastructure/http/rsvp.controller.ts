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
import { LegalUseCases } from '../../application/use-cases/legal.use-cases';
import { RsvpUseCases } from '../../application/use-cases/rsvp.use-cases';
import { RsvpSubmitDto, RsvpViewDto } from './dto/guests.dto';
import { InvitationDataRequestDto, DataRequestSentDto } from './dto/legal.dto';

const RSVP_THROTTLE = { default: { limit: 30, ttl: 60_000 } };
const REQUEST_THROTTLE = { default: { limit: 5, ttl: 60_000 } };

// Web pública de confirmación. Sin login: el token del enlace identifica al
// grupo. Limitado por IP para que no se puedan probar tokens a lo bruto.
@ApiTags('rsvp')
@Public()
@Throttle(RSVP_THROTTLE)
@Controller('rsvp')
export class RsvpController {
  constructor(
    private readonly rsvp: RsvpUseCases,
    private readonly legal: LegalUseCases,
  ) {}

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

  @Post(':token/data-request')
  @Throttle(REQUEST_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Pedir ver, corregir o borrar los datos de una persona',
  })
  @ApiOkResponse({ type: DataRequestSentDto })
  async dataRequest(
    @Param('token') token: string,
    @Body() dto: InvitationDataRequestDto,
  ): Promise<DataRequestSentDto> {
    const { dueDate } = await this.legal.requestFromInvitation(token, {
      ...dto,
      message: dto.message ?? null,
    });
    return { dueDate: dueDate.toISOString().slice(0, 10) };
  }
}
