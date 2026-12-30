import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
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
import { AgreementsUseCases } from '../../application/use-cases/agreements.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import {
  WeddingAgreementDto,
  AnswerAgreementDto,
  NewAgreementDto,
  SaveAgreementDto,
  SaveAgreementItemDto,
  SendAgreementDto,
  SupplierAgreementDto,
} from './dto/agreements.dto';

// Solo la pareja: lo comprueban los casos de uso.
@ApiTags('wedding-agreements')
@Auth()
@Controller()
export class WeddingAgreementsController {
  constructor(
    private readonly agreements: AgreementsUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  private actor(user: AccessTokenPayload) {
    return this.actors.resolve(user.sub);
  }

  @Get('weddings/:id/agreements')
  @ApiOperation({ summary: 'Lo acordado con la finca y los proveedores' })
  @ApiOkResponse({ type: [WeddingAgreementDto] })
  async list(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<WeddingAgreementDto[]> {
    const all = await this.agreements.list(await this.actor(user), id);
    return all.map((a) => WeddingAgreementDto.from(a));
  }

  @Post('weddings/:id/agreements')
  @ApiOperation({
    summary: 'Empezar uno, de una opción del presupuesto o desde cero',
  })
  @ApiCreatedResponse({ type: WeddingAgreementDto })
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: NewAgreementDto,
  ): Promise<WeddingAgreementDto> {
    return WeddingAgreementDto.from(
      await this.agreements.create(await this.actor(user), id, dto),
    );
  }

  @Get('wedding-agreements/:agreementId')
  @ApiOkResponse({ type: WeddingAgreementDto })
  async get(
    @CurrentUser() user: AccessTokenPayload,
    @Param('agreementId', ParseUUIDPipe) id: string,
  ): Promise<WeddingAgreementDto> {
    return WeddingAgreementDto.from(
      await this.agreements.get(await this.actor(user), id),
    );
  }

  @Patch('wedding-agreements/:agreementId')
  @ApiOkResponse({ type: WeddingAgreementDto })
  async change(
    @CurrentUser() user: AccessTokenPayload,
    @Param('agreementId', ParseUUIDPipe) id: string,
    @Body() dto: SaveAgreementDto,
  ): Promise<WeddingAgreementDto> {
    return WeddingAgreementDto.from(
      await this.agreements.change(await this.actor(user), id, dto),
    );
  }

  @Delete('wedding-agreements/:agreementId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() user: AccessTokenPayload,
    @Param('agreementId', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.agreements.remove(await this.actor(user), id);
  }

  @Post('wedding-agreements/:agreementId/items')
  @ApiCreatedResponse({ type: WeddingAgreementDto })
  async addItem(
    @CurrentUser() user: AccessTokenPayload,
    @Param('agreementId', ParseUUIDPipe) id: string,
    @Body() dto: SaveAgreementItemDto,
  ): Promise<WeddingAgreementDto> {
    return WeddingAgreementDto.from(
      await this.agreements.addItem(
        await this.actor(user),
        id,
        SaveAgreementItemDto.toContent(dto),
      ),
    );
  }

  @Put('wedding-agreements/:agreementId/items/:itemId')
  @ApiOkResponse({ type: WeddingAgreementDto })
  async changeItem(
    @CurrentUser() user: AccessTokenPayload,
    @Param('agreementId', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: SaveAgreementItemDto,
  ): Promise<WeddingAgreementDto> {
    return WeddingAgreementDto.from(
      await this.agreements.changeItem(
        await this.actor(user),
        id,
        itemId,
        SaveAgreementItemDto.toContent(dto),
      ),
    );
  }

  @Delete('wedding-agreements/:agreementId/items/:itemId')
  @ApiOkResponse({ type: WeddingAgreementDto })
  async removeItem(
    @CurrentUser() user: AccessTokenPayload,
    @Param('agreementId', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<WeddingAgreementDto> {
    return WeddingAgreementDto.from(
      await this.agreements.removeItem(await this.actor(user), id, itemId),
    );
  }

  @Post('wedding-agreements/:agreementId/send')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Darlo por bueno y abrir el enlace al proveedor. El mensaje lo manda la pareja',
  })
  @ApiOkResponse({ type: WeddingAgreementDto })
  async send(
    @CurrentUser() user: AccessTokenPayload,
    @Param('agreementId', ParseUUIDPipe) id: string,
    @Body() dto: SendAgreementDto,
  ): Promise<WeddingAgreementDto> {
    return WeddingAgreementDto.from(
      await this.agreements.send(await this.actor(user), id, dto.revision),
    );
  }
}

const TOKEN = 'x-agreement-token';

/** El enlace del proveedor, sin cuenta. */
@ApiTags('wedding-agreements')
@ApiHeader({ name: 'X-Agreement-Token', required: true })
@Public()
@Throttle({ default: { limit: 60, ttl: 60_000 } })
@Controller('supplier-agreement')
export class SupplierAgreementController {
  constructor(private readonly agreements: AgreementsUseCases) {}

  @Get()
  @ApiOkResponse({ type: SupplierAgreementDto })
  async view(@Headers(TOKEN) token = ''): Promise<SupplierAgreementDto> {
    return SupplierAgreementDto.from(await this.agreements.supplierView(token));
  }

  @Post('answer')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Sí a todo, o qué cambiaría' })
  @ApiOkResponse({ type: SupplierAgreementDto })
  async answer(
    @Headers(TOKEN) token = '',
    @Body() dto: AnswerAgreementDto,
  ): Promise<SupplierAgreementDto> {
    return SupplierAgreementDto.from(
      await this.agreements.supplierAnswer(token, dto),
    );
  }
}
