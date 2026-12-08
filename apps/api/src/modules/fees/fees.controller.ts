import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { PERMISSIONS } from '@erp/shared';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import {
  ApprovalDecisionDto,
  CreateCustomInstallmentDto,
  CreateDiscountRequestDto,
  CreateReversalDto,
  ListFeesQueryDto,
  RecordPaymentDto,
} from './dto/fees.dto';
import { FeesService } from './fees.service';

@ApiTags('Finance & Fees')
@ApiBearerAuth()
@Controller('fees')
export class FeesController {
  constructor(private readonly feesService: FeesService) {}

  @Get('dashboard')
  @RequirePermissions(PERMISSIONS.FEES_READ)
  @ApiOperation({
    summary:
      'Get fintech collection dashboard (totals, today, monthly, pending, overdue, branch/course breakdown)',
  })
  getDashboard(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.feesService.getDashboard(user, branchId);
  }

  @Get('pending')
  @RequirePermissions(PERMISSIONS.FEES_READ)
  @ApiOperation({ summary: 'List pending and overdue student fee installments' })
  listPending(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListFeesQueryDto,
  ) {
    return this.feesService.listPendingInstallments(user, query);
  }

  @Get('payments')
  @RequirePermissions(PERMISSIONS.FEES_READ)
  @ApiOperation({ summary: 'List recorded fee payments and approval statuses' })
  listPayments(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListFeesQueryDto,
  ) {
    return this.feesService.listPayments(user, query);
  }

  @Post('payments')
  @RequirePermissions(PERMISSIONS.FEES_WRITE)
  @ApiOperation({
    summary:
      'Record offline fee payment (Cash auto-approved; Cheque/Bank Transfer requires approval unless Super Admin / Branch Manager approves)',
  })
  recordPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RecordPaymentDto,
    @Req() req: Request,
  ) {
    return this.feesService.recordPayment(user, dto, req.ip);
  }

  @Post('payments/:id/decision')
  @RequirePermissions(PERMISSIONS.FEES_WRITE)
  @ApiOperation({
    summary:
      'Approve or reject pending Cheque / Bank Transfer payment (Super Admin or Branch Manager only)',
  })
  decidePayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApprovalDecisionDto,
    @Req() req: Request,
  ) {
    return this.feesService.decidePayment(user, id, dto, req.ip);
  }

  @Get('receipts')
  @RequirePermissions(PERMISSIONS.FEES_READ)
  @ApiOperation({ summary: 'List issued fee receipts (branch & financial year numbered)' })
  listReceipts(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListFeesQueryDto,
  ) {
    return this.feesService.listReceipts(user, query);
  }

  @Get('receipts/:id/pdf')
  @RequirePermissions(PERMISSIONS.FEES_READ)
  @ApiOperation({ summary: 'Download printable PDF fee receipt' })
  async downloadReceiptPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const file = await this.feesService.getReceiptPdf(user, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.buffer);
  }

  @Get('ledger')
  @RequirePermissions(PERMISSIONS.FEES_READ)
  @ApiOperation({ summary: 'Inspect append-only fee ledger entries' })
  listLedger(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListFeesQueryDto,
  ) {
    return this.feesService.listLedger(user, query);
  }

  @Post('installments')
  @RequirePermissions(PERMISSIONS.FEES_WRITE)
  @ApiOperation({ summary: 'Create additional custom installment on an admission' })
  createInstallment(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCustomInstallmentDto,
    @Req() req: Request,
  ) {
    return this.feesService.createCustomInstallment(user, dto, req.ip);
  }

  @Get('reversals')
  @RequirePermissions(PERMISSIONS.FEES_READ)
  @ApiOperation({ summary: 'List payment reversal requests and decisions' })
  listReversals(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.feesService.listReversals(user, branchId);
  }

  @Post('reversals')
  @RequirePermissions(PERMISSIONS.FEES_WRITE)
  @ApiOperation({ summary: 'Request payment reversal with mandatory reason' })
  requestReversal(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateReversalDto,
    @Req() req: Request,
  ) {
    return this.feesService.requestReversal(user, dto, req.ip);
  }

  @Post('reversals/:id/decision')
  @RequirePermissions(PERMISSIONS.FEES_WRITE)
  @ApiOperation({
    summary:
      'Approve or reject payment reversal (Super Admin or Branch Manager only)',
  })
  decideReversal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApprovalDecisionDto,
    @Req() req: Request,
  ) {
    return this.feesService.decideReversal(user, id, dto, req.ip);
  }

  @Get('discounts')
  @RequirePermissions(PERMISSIONS.FEES_READ)
  @ApiOperation({ summary: 'List student fee discount requests' })
  listDiscounts(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.feesService.listDiscounts(user, branchId);
  }

  @Post('discounts')
  @RequirePermissions(PERMISSIONS.FEES_WRITE)
  @ApiOperation({ summary: 'Submit student fee discount request for approval' })
  requestDiscount(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateDiscountRequestDto,
    @Req() req: Request,
  ) {
    return this.feesService.requestDiscount(user, dto, req.ip);
  }

  @Post('discounts/:id/decision')
  @RequirePermissions(PERMISSIONS.FEES_WRITE)
  @ApiOperation({ summary: 'Approve or reject discount request (Super Admin only)' })
  decideDiscount(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApprovalDecisionDto,
    @Req() req: Request,
  ) {
    return this.feesService.decideDiscount(user, id, dto, req.ip);
  }

  @Get('my-fees')
  @RequirePermissions(PERMISSIONS.FEES_READ_OWN)
  @ApiOperation({ summary: 'Student self-service fee plan, installments, and receipts' })
  getMyFees(@CurrentUser() user: AuthenticatedUser) {
    return this.feesService.getMyFees(user);
  }

  @Get('my-receipts/:id/pdf')
  @RequirePermissions(PERMISSIONS.FEES_READ_OWN)
  @ApiOperation({ summary: 'Student self-service printable PDF receipt download' })
  async downloadMyReceiptPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const file = await this.feesService.getReceiptPdf(user, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.buffer);
  }
}
