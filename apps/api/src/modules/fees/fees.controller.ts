import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { PERMISSIONS } from '@erp/shared';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import {
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/auth/decorators';
import {
  ApprovalDecisionDto,
  CreateCustomInstallmentDto,
  CreateDiscountRequestDto,
  CreateRazorpayOrderDto,
  CreateReversalDto,
  ListFeesQueryDto,
  RecordPaymentDto,
  StudentPayFeeDto,
  UpdateRazorpayConfigDto,
  UpsertFeeReceiptTemplateDto,
  VerifyRazorpayPaymentDto,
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

  @Get('receipts/:id/preview')
  @RequirePermissions(PERMISSIONS.FEES_READ)
  @ApiOperation({
    summary:
      'Get auto-populated dual-copy fee receipt data (history, pending installments, terms, signature)',
  })
  getReceiptPreview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.feesService.getReceiptPreview(user, id);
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

  @Get('receipt-templates')
  @RequirePermissions(PERMISSIONS.FEES_READ)
  @ApiOperation({
    summary: 'List center fee receipt format, digital signature, and terms configurations',
  })
  listReceiptTemplates(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.feesService.listReceiptTemplates(user, branchId);
  }

  @Post('receipt-templates')
  @RequirePermissions(PERMISSIONS.FEES_WRITE)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'templateFile', maxCount: 1 },
        { name: 'signatureFile', maxCount: 1 },
      ],
      { limits: { fileSize: 5 * 1024 * 1024 } },
    ),
  )
  @ApiOperation({
    summary:
      'Upload or update center fee receipt format image, digital signature, and terms & conditions',
  })
  upsertReceiptTemplate(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpsertFeeReceiptTemplateDto,
    @UploadedFiles()
    files: {
      templateFile?: Array<{
        buffer: Buffer;
        mimetype: string;
        originalname: string;
        size: number;
      }>;
      signatureFile?: Array<{
        buffer: Buffer;
        mimetype: string;
        originalname: string;
        size: number;
      }>;
    },
    @Req() req: Request,
  ) {
    return this.feesService.upsertReceiptTemplate(
      user,
      dto,
      files ?? {},
      req.ip,
    );
  }

  @Get('receipt-templates/:id/asset/:kind')
  @RequirePermissions(PERMISSIONS.FEES_READ)
  @ApiOperation({
    summary: 'Stream uploaded receipt format or digital signature image asset',
  })
  async getReceiptTemplateAsset(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind') kind: string,
    @Res() res: Response,
  ) {
    if (kind !== 'template' && kind !== 'signature') {
      throw new BadRequestException('kind must be "template" or "signature"');
    }
    const asset = await this.feesService.getReceiptTemplateAsset(user, id, kind);
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${asset.fileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(asset.buffer);
  }

  @Get('my-receipt-templates/:id/asset/:kind')
  @RequirePermissions(PERMISSIONS.FEES_READ_OWN)
  @ApiOperation({
    summary: 'Student access to receipt format/signature image asset for own receipt preview',
  })
  async getMyReceiptTemplateAsset(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind') kind: string,
    @Res() res: Response,
  ) {
    if (kind !== 'template' && kind !== 'signature') {
      throw new BadRequestException('kind must be "template" or "signature"');
    }
    const asset = await this.feesService.getReceiptTemplateAsset(user, id, kind);
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${asset.fileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(asset.buffer);
  }

  @Delete('receipt-templates/:id')
  @RequirePermissions(PERMISSIONS.FEES_WRITE)
  @ApiOperation({ summary: 'Delete a center fee receipt format configuration' })
  deleteReceiptTemplate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.feesService.deleteReceiptTemplate(user, id, req.ip);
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

  @Post('my-payments')
  @RequirePermissions(PERMISSIONS.FEES_READ_OWN)
  @ApiOperation({
    summary:
      'Student self-service fee payment with instant official receipt generation',
  })
  payMyFee(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: StudentPayFeeDto,
    @Req() req: Request,
  ) {
    return this.feesService.recordStudentSelfPayment(user, dto, req.ip);
  }

  @Get('razorpay/config')
  @RequirePermissions(PERMISSIONS.FEES_WRITE)
  @ApiOperation({
    summary: 'Get masked Razorpay gateway connection status (Super Admin only)',
  })
  getRazorpayConfig(@CurrentUser() user: AuthenticatedUser) {
    return this.feesService.getRazorpayConfig(user);
  }

  @Put('razorpay/config')
  @RequirePermissions(PERMISSIONS.FEES_WRITE)
  @ApiOperation({
    summary:
      'Connect or update institute Razorpay Key ID & encrypted Secret (Super Admin only)',
  })
  updateRazorpayConfig(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateRazorpayConfigDto,
    @Req() req: Request,
  ) {
    return this.feesService.updateRazorpayConfig(user, dto, req.ip);
  }

  @Delete('razorpay/config')
  @RequirePermissions(PERMISSIONS.FEES_WRITE)
  @ApiOperation({
    summary: 'Disconnect tenant Razorpay credentials (Super Admin only)',
  })
  disconnectRazorpayConfig(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.feesService.disconnectRazorpayConfig(user, req.ip);
  }

  @Post('razorpay/order')
  @RequirePermissions(PERMISSIONS.FEES_READ_OWN)
  @ApiOperation({ summary: 'Create Razorpay order for student fee installment' })
  createRazorpayOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateRazorpayOrderDto,
  ) {
    return this.feesService.createRazorpayOrder(user, dto);
  }

  @Post('razorpay/verify')
  @RequirePermissions(PERMISSIONS.FEES_READ_OWN)
  @ApiOperation({
    summary: 'Verify Razorpay payment signature and issue official receipt PDF',
  })
  verifyRazorpayPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: VerifyRazorpayPaymentDto,
    @Req() req: Request,
  ) {
    return this.feesService.verifyRazorpayPayment(user, dto, req.ip);
  }

  @Public()
  @Post('razorpay/webhook')
  @ApiOperation({ summary: 'Razorpay payment webhook endpoint (HMAC verified)' })
  handleRazorpayWebhook(
    @Headers('x-razorpay-signature') signature: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    const raw = JSON.stringify(body ?? {});
    const valid = this.feesService.verifyRazorpayWebhookSignature(raw, signature);
    if (!valid) {
      throw new BadRequestException('Invalid Razorpay webhook signature');
    }
    return { received: true };
  }

  @Get('my-receipts/:id/preview')
  @RequirePermissions(PERMISSIONS.FEES_READ_OWN)
  @ApiOperation({ summary: 'Student self-service dual-copy receipt preview data' })
  getMyReceiptPreview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.feesService.getReceiptPreview(user, id);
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
