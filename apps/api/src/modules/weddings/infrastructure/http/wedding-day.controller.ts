import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import { DayUseCases } from '../../application/use-cases/day.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  DayActionsDto,
  DayActionsResultDto,
  SupplierArrivedDto,
  SupplierDayDto,
  SupplierPlayedDto,
  WeddingDayDto,
} from './dto/day.dto';

// El límite es por IP y el día de la boda todos salen por la misma wifi, la de
// la finca, preguntando varias veces por minuto.
const LIVE_THROTTLE = { default: { limit: 900, ttl: 60_000 } };

const SUPPLIER_TOKEN = 'x-day-token';
const SUPPLIER_PEEK = 'x-day-peek';

@ApiTags('wedding-day')
@Auth()
@Throttle(LIVE_THROTTLE)
@Controller('weddings/:id/day')
export class WeddingDayController {
  constructor(
    private readonly day: DayUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'El día en directo: qué pasa, qué viene y retrasos',
  })
  @ApiOkResponse({ type: WeddingDayDto })
  async view(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<WeddingDayDto> {
    return WeddingDayDto.from(
      await this.day.view(await this.actors.resolve(user.sub), id),
    );
  }

  @Post('actions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Marcar inicios, finales y retrasos (una o varias acciones)',
  })
  @ApiOkResponse({ type: DayActionsResultDto })
  async act(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DayActionsDto,
  ): Promise<DayActionsResultDto> {
    return DayActionsResultDto.from(
      await this.day.act(await this.actors.resolve(user.sub), id, dto.actions),
    );
  }

  @Post('suppliers/:supplierId/link')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Crear el enlace de un proveedor (si ya tenía, anula el anterior)',
  })
  @ApiOkResponse({ type: WeddingDayDto })
  async link(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
  ): Promise<WeddingDayDto> {
    return WeddingDayDto.from(
      await this.day.createLink(
        await this.actors.resolve(user.sub),
        id,
        supplierId,
      ),
    );
  }
}

// Página del proveedor, sin cuenta. El token va en una cabecera y no en la
// ruta para que no acabe en los registros de peticiones o de errores.
@ApiTags('wedding-day')
@ApiHeader({ name: SUPPLIER_TOKEN, description: 'Token del enlace.' })
@Public()
@Throttle(LIVE_THROTTLE)
@Controller('supplier-day')
export class SupplierDayController {
  constructor(private readonly day: DayUseCases) {}

  @Get()
  @ApiHeader({
    name: SUPPLIER_PEEK,
    required: false,
    description: 'Lo mira la organización: no cuenta como abierto.',
  })
  @ApiOperation({
    summary: 'El día para un proveedor: sus horas y el programa',
  })
  @ApiOkResponse({ type: SupplierDayDto })
  async view(
    @Headers(SUPPLIER_TOKEN) token: string | undefined,
    @Headers(SUPPLIER_PEEK) peek: string | undefined,
  ): Promise<SupplierDayDto> {
    return SupplierDayDto.from(
      await this.day.supplierView(token ?? '', { peek: !!peek }),
    );
  }

  @Post('played')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'El DJ marca si una canción ya ha sonado' })
  @ApiOkResponse({ type: SupplierDayDto })
  async played(
    @Headers(SUPPLIER_TOKEN) token: string | undefined,
    @Body() dto: SupplierPlayedDto,
  ): Promise<SupplierDayDto> {
    return SupplierDayDto.from(await this.day.supplierPlayed(token ?? '', dto));
  }

  @Post('arrived')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'El proveedor avisa de que ha llegado' })
  @ApiOkResponse({ type: SupplierDayDto })
  async arrived(
    @Headers(SUPPLIER_TOKEN) token: string | undefined,
    @Body() dto: SupplierArrivedDto,
  ): Promise<SupplierDayDto> {
    return SupplierDayDto.from(
      await this.day.supplierArrived(token ?? '', dto),
    );
  }
}
