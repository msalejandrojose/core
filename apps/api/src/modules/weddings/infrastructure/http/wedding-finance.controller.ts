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
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { type AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import { Auth } from '../../../iam/infrastructure/http/decorators/auth.decorator';
import { CurrentUser } from '../../../iam/infrastructure/http/decorators/current-user.decorator';
import { BillingUseCases } from '../../application/use-cases/billing.use-cases';
import { BudgetUseCases } from '../../application/use-cases/budget.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import { ViewUrlDto } from './dto/planning.dto';
import {
  BudgetDto,
  BudgetItemInputDto,
  CommissionInvoiceDto,
  InvoiceDto,
  InvoicesQueryDto,
  MarkPaidDto,
  PackDto,
  PackInputDto,
  PackInvoiceDto,
  PaymentDto,
  PaymentInputDto,
  QuoteDto,
  QuoteInputDto,
  SupplierCategoryDto,
  SupplierDetailDto,
  SupplierDto,
  SupplierInputDto,
  SupplierQuoteRefDto,
  SuppliersQueryDto,
  UpdateBudgetItemDto,
  UpdateInvoiceDto,
  UpdatePackDto,
  UpdatePaymentDto,
  UpdateQuoteDto,
  UpdateSupplierDto,
  VoteDto,
} from './dto/finance.dto';

// Fase 5: proveedores, presupuesto de la boda (partidas, presupuestos de
// proveedores, voto de los novios), pagos y facturación. La finca no ve
// nada de esto salvo sus facturas de comisión.
@ApiTags('wedding-finance')
@Auth()
@Controller()
export class WeddingFinanceController {
  constructor(
    private readonly budget: BudgetUseCases,
    private readonly billing: BillingUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  private actor(user: AccessTokenPayload) {
    return this.actors.resolve(user.sub);
  }

  // ── Proveedores ────────────────────────────────────────────────────────

  @Get('wedding-supplier-categories')
  @ApiOperation({ summary: 'Categorías de proveedor' })
  @ApiOkResponse({ type: [SupplierCategoryDto] })
  async categories(
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<SupplierCategoryDto[]> {
    return (await this.budget.categories(await this.actor(user))).map((c) =>
      SupplierCategoryDto.from(c),
    );
  }

  @Get('wedding-suppliers')
  @ApiOperation({ summary: 'Catálogo de proveedores' })
  @ApiOkResponse({ type: [SupplierDto] })
  async suppliers(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: SuppliersQueryDto,
  ): Promise<SupplierDto[]> {
    return (await this.budget.suppliers(await this.actor(user), q)).map((s) =>
      SupplierDto.from(s),
    );
  }

  @Get('wedding-suppliers/:supplierId')
  @ApiOperation({
    summary: 'Ficha de proveedor con sus presupuestos en otras bodas',
  })
  @ApiOkResponse({ type: SupplierDetailDto })
  async supplier(
    @CurrentUser() user: AccessTokenPayload,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
  ): Promise<SupplierDetailDto> {
    const res = await this.budget.supplier(await this.actor(user), supplierId);
    return {
      supplier: SupplierDto.from(res.supplier),
      quotes: res.quotes.map((q) => SupplierQuoteRefDto.from(q)),
    };
  }

  @Post('wedding-suppliers')
  @ApiOperation({ summary: 'Añadir un proveedor' })
  @ApiCreatedResponse({ type: SupplierDto })
  async createSupplier(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: SupplierInputDto,
  ): Promise<SupplierDto> {
    return SupplierDto.from(
      await this.budget.createSupplier(await this.actor(user), dto),
    );
  }

  @Patch('wedding-suppliers/:supplierId')
  @ApiOperation({ summary: 'Editar un proveedor' })
  @ApiOkResponse({ type: SupplierDto })
  async updateSupplier(
    @CurrentUser() user: AccessTokenPayload,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Body() dto: UpdateSupplierDto,
  ): Promise<SupplierDto> {
    return SupplierDto.from(
      await this.budget.updateSupplier(await this.actor(user), supplierId, dto),
    );
  }

  // ── Presupuesto ────────────────────────────────────────────────────────

  @Get('weddings/:id/budget')
  @ApiOperation({
    summary: 'Presupuesto de la boda: partidas, presupuestos, votos y pagos',
  })
  @ApiOkResponse({ type: BudgetDto })
  async getBudget(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BudgetDto> {
    return BudgetDto.from(await this.budget.budget(await this.actor(user), id));
  }

  @Post('weddings/:id/budget-items')
  @ApiOperation({ summary: 'Añadir una partida' })
  @ApiCreatedResponse()
  async createItem(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BudgetItemInputDto,
  ): Promise<{ id: string }> {
    const item = await this.budget.createItem(await this.actor(user), id, dto);
    return { id: item.id };
  }

  @Patch('wedding-budget-items/:itemId')
  @ApiOperation({
    summary: 'Editar una partida, abrir la votación o elegir presupuesto',
  })
  @ApiOkResponse()
  async updateItem(
    @CurrentUser() user: AccessTokenPayload,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateBudgetItemDto,
  ): Promise<{ id: string }> {
    const item = await this.budget.updateItem(
      await this.actor(user),
      itemId,
      dto,
    );
    return { id: item.id };
  }

  @Delete('wedding-budget-items/:itemId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Borrar una partida con sus presupuestos' })
  @ApiNoContentResponse()
  async deleteItem(
    @CurrentUser() user: AccessTokenPayload,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<void> {
    await this.budget.deleteItem(await this.actor(user), itemId);
  }

  @Post('wedding-budget-items/:itemId/quotes')
  @ApiOperation({ summary: 'Añadir un presupuesto de proveedor a la partida' })
  @ApiCreatedResponse({ type: QuoteDto })
  async createQuote(
    @CurrentUser() user: AccessTokenPayload,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: QuoteInputDto,
  ): Promise<QuoteDto> {
    return QuoteDto.from(
      await this.budget.createQuote(await this.actor(user), itemId, dto),
    );
  }

  @Patch('wedding-quotes/:quoteId')
  @ApiOperation({
    summary: 'Editar un presupuesto (ACCEPTED lo elige para la partida)',
  })
  @ApiOkResponse({ type: QuoteDto })
  async updateQuote(
    @CurrentUser() user: AccessTokenPayload,
    @Param('quoteId', ParseUUIDPipe) quoteId: string,
    @Body() dto: UpdateQuoteDto,
  ): Promise<QuoteDto> {
    return QuoteDto.from(
      await this.budget.updateQuote(await this.actor(user), quoteId, dto),
    );
  }

  @Delete('wedding-quotes/:quoteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Borrar un presupuesto' })
  @ApiNoContentResponse()
  async deleteQuote(
    @CurrentUser() user: AccessTokenPayload,
    @Param('quoteId', ParseUUIDPipe) quoteId: string,
  ): Promise<void> {
    await this.budget.deleteQuote(await this.actor(user), quoteId);
  }

  @Put('wedding-quotes/:quoteId/vote')
  @ApiOperation({ summary: 'Votar este presupuesto (novios, uno por partida)' })
  @ApiOkResponse({ type: BudgetDto })
  async vote(
    @CurrentUser() user: AccessTokenPayload,
    @Param('quoteId', ParseUUIDPipe) quoteId: string,
    @Body() dto: VoteDto,
  ): Promise<BudgetDto> {
    return BudgetDto.from(
      await this.budget.vote(await this.actor(user), quoteId, dto.comment),
    );
  }

  @Get('wedding-quotes/:quoteId/file-url')
  @ApiOperation({ summary: 'URL temporal para ver el fichero del presupuesto' })
  @ApiOkResponse({ type: ViewUrlDto })
  async quoteFileUrl(
    @CurrentUser() user: AccessTokenPayload,
    @Param('quoteId', ParseUUIDPipe) quoteId: string,
  ): Promise<ViewUrlDto> {
    return {
      url: await this.budget.quoteFileUrl(await this.actor(user), quoteId),
    };
  }

  @Delete('wedding-quotes/:quoteId/vote')
  @ApiOperation({ summary: 'Quitar mi voto' })
  @ApiOkResponse({ type: BudgetDto })
  async unvote(
    @CurrentUser() user: AccessTokenPayload,
    @Param('quoteId', ParseUUIDPipe) quoteId: string,
  ): Promise<BudgetDto> {
    return BudgetDto.from(
      await this.budget.unvote(await this.actor(user), quoteId),
    );
  }

  // ── Pagos ──────────────────────────────────────────────────────────────

  @Post('weddings/:id/payments')
  @ApiOperation({ summary: 'Añadir un pago o plazo' })
  @ApiCreatedResponse({ type: PaymentDto })
  async createPayment(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PaymentInputDto,
  ): Promise<PaymentDto> {
    return PaymentDto.from(
      await this.budget.createPayment(await this.actor(user), id, dto),
    );
  }

  @Patch('wedding-payments/:paymentId')
  @ApiOperation({
    summary:
      'Editar un pago (los novios solo pueden marcarlo pagado y quién paga)',
  })
  @ApiOkResponse({ type: PaymentDto })
  async updatePayment(
    @CurrentUser() user: AccessTokenPayload,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body() dto: UpdatePaymentDto,
  ): Promise<PaymentDto> {
    return PaymentDto.from(
      await this.budget.updatePayment(await this.actor(user), paymentId, dto),
    );
  }

  @Delete('wedding-payments/:paymentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Borrar un pago' })
  @ApiNoContentResponse()
  async deletePayment(
    @CurrentUser() user: AccessTokenPayload,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
  ): Promise<void> {
    await this.budget.deletePayment(await this.actor(user), paymentId);
  }

  // ── Packs ──────────────────────────────────────────────────────────────

  @Get('wedding-packs')
  @ApiOperation({ summary: 'Packs que se venden a los novios' })
  @ApiOkResponse({ type: [PackDto] })
  async packs(@CurrentUser() user: AccessTokenPayload): Promise<PackDto[]> {
    return (await this.billing.packs(await this.actor(user))).map((p) =>
      PackDto.from(p),
    );
  }

  @Post('wedding-packs')
  @ApiOperation({ summary: 'Crear un pack' })
  @ApiCreatedResponse({ type: PackDto })
  async createPack(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: PackInputDto,
  ): Promise<PackDto> {
    return PackDto.from(
      await this.billing.createPack(await this.actor(user), dto),
    );
  }

  @Patch('wedding-packs/:packId')
  @ApiOperation({ summary: 'Editar un pack' })
  @ApiOkResponse({ type: PackDto })
  async updatePack(
    @CurrentUser() user: AccessTokenPayload,
    @Param('packId', ParseUUIDPipe) packId: string,
    @Body() dto: UpdatePackDto,
  ): Promise<PackDto> {
    return PackDto.from(
      await this.billing.updatePack(await this.actor(user), packId, dto),
    );
  }

  // ── Facturas ───────────────────────────────────────────────────────────

  @Get('wedding-invoices')
  @ApiOperation({
    summary:
      'Facturas (organizador: todas; finca: sus comisiones; novios: su pack)',
  })
  @ApiOkResponse({ type: [InvoiceDto] })
  async invoices(
    @CurrentUser() user: AccessTokenPayload,
    @Query() q: InvoicesQueryDto,
  ): Promise<InvoiceDto[]> {
    return (await this.billing.list(await this.actor(user), q)).map((i) =>
      InvoiceDto.from(i),
    );
  }

  @Get('wedding-invoices/:invoiceId')
  @ApiOperation({ summary: 'Una factura' })
  @ApiOkResponse({ type: InvoiceDto })
  async invoice(
    @CurrentUser() user: AccessTokenPayload,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ): Promise<InvoiceDto> {
    return InvoiceDto.from(
      await this.billing.get(await this.actor(user), invoiceId),
    );
  }

  @Post('weddings/:id/invoices/pack')
  @ApiOperation({ summary: 'Borrador de factura del pack a los novios' })
  @ApiCreatedResponse({ type: InvoiceDto })
  async packInvoice(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PackInvoiceDto,
  ): Promise<InvoiceDto> {
    return InvoiceDto.from(
      await this.billing.createPackInvoice(await this.actor(user), id, dto),
    );
  }

  @Post('weddings/:id/invoices/commission')
  @ApiOperation({ summary: 'Borrador de factura de comisión a la finca' })
  @ApiCreatedResponse({ type: InvoiceDto })
  async commissionInvoice(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CommissionInvoiceDto,
  ): Promise<InvoiceDto> {
    return InvoiceDto.from(
      await this.billing.createCommissionInvoice(
        await this.actor(user),
        id,
        dto,
      ),
    );
  }

  @Patch('wedding-invoices/:invoiceId')
  @ApiOperation({ summary: 'Editar un borrador (recalcula IVA y total)' })
  @ApiOkResponse({ type: InvoiceDto })
  async updateInvoice(
    @CurrentUser() user: AccessTokenPayload,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
    @Body() dto: UpdateInvoiceDto,
  ): Promise<InvoiceDto> {
    return InvoiceDto.from(
      await this.billing.updateDraft(await this.actor(user), invoiceId, dto),
    );
  }

  @Post('wedding-invoices/:invoiceId/issue')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Emitir: asigna el número correlativo del año' })
  @ApiOkResponse({ type: InvoiceDto })
  async issue(
    @CurrentUser() user: AccessTokenPayload,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ): Promise<InvoiceDto> {
    return InvoiceDto.from(
      await this.billing.issue(await this.actor(user), invoiceId),
    );
  }

  @Post('wedding-invoices/:invoiceId/paid')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Marcar como cobrada (o deshacerlo)' })
  @ApiOkResponse({ type: InvoiceDto })
  async markPaid(
    @CurrentUser() user: AccessTokenPayload,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
    @Body() dto: MarkPaidDto,
  ): Promise<InvoiceDto> {
    return InvoiceDto.from(
      await this.billing.markPaid(await this.actor(user), invoiceId, dto.paid),
    );
  }

  @Post('wedding-invoices/:invoiceId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Anular una emitida (o borrar un borrador: devuelve null)',
  })
  @ApiOkResponse({ type: InvoiceDto })
  async cancel(
    @CurrentUser() user: AccessTokenPayload,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ): Promise<InvoiceDto | null> {
    const res = await this.billing.cancel(await this.actor(user), invoiceId);
    return res ? InvoiceDto.from(res) : null;
  }
}
