import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const PAYMENT_METHODS = ['CASH', 'CHEQUE', 'BANK_TRANSFER'] as const;
export const APPROVAL_DECISIONS = ['APPROVED', 'REJECTED'] as const;

export class RecordPaymentDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  admissionId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  installmentId!: string;

  @ApiProperty({
    example: 500000,
    description: 'Payment amount in integer paise (e.g. 500000 = ₹5,000.00)',
  })
  @IsInt()
  @Min(1)
  amountPaise!: number;

  @ApiProperty({ enum: PAYMENT_METHODS })
  @IsIn(PAYMENT_METHODS)
  paymentMethod!: (typeof PAYMENT_METHODS)[number];

  @ApiPropertyOptional({ example: 'CHQ-448921 / UTR98123456' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  transactionReference?: string;

  @ApiPropertyOptional({ example: '2026-12-07T10:30:00.000Z' })
  @IsOptional()
  @IsDateString()
  paymentDate?: string;

  @ApiPropertyOptional({
    description:
      'For CHEQUE / BANK_TRANSFER: only SUPER_ADMIN or BRANCH_ADMIN may mark approved immediately; otherwise defaults to PENDING_APPROVAL.',
  })
  @IsOptional()
  @IsBoolean()
  approveImmediately?: boolean;

  @ApiPropertyOptional({ example: 'pay-inst1-abc123' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  idempotencyKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export const STUDENT_PAYMENT_CHANNELS = ['UPI', 'CARD', 'NET_BANKING'] as const;

export class StudentPayFeeDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  admissionId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  installmentId!: string;

  @ApiProperty({
    example: 500000,
    description: 'Payment amount in integer paise (e.g. 500000 = ₹5,000.00)',
  })
  @IsInt()
  @Min(1)
  amountPaise!: number;

  @ApiPropertyOptional({ enum: STUDENT_PAYMENT_CHANNELS })
  @IsOptional()
  @IsIn(STUDENT_PAYMENT_CHANNELS)
  paymentChannel?: (typeof STUDENT_PAYMENT_CHANNELS)[number];

  @ApiPropertyOptional({ example: 'UTR4290184712' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  transactionReference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  idempotencyKey?: string;
}

export class CreateRazorpayOrderDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  admissionId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  installmentId!: string;

  @ApiProperty({
    example: 500000,
    description: 'Order amount in integer paise (e.g. 500000 = ₹5,000.00)',
  })
  @IsInt()
  @Min(100)
  amountPaise!: number;
}

export class VerifyRazorpayPaymentDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  admissionId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  installmentId!: string;

  @ApiProperty({ example: 500000 })
  @IsInt()
  @Min(100)
  amountPaise!: number;

  @ApiProperty({ example: 'order_PqR123456' })
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  razorpayOrderId!: string;

  @ApiProperty({ example: 'pay_XyZ123456' })
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  razorpayPaymentId!: string;

  @ApiProperty({ example: 'hmac_hex_signature' })
  @IsString()
  @MinLength(4)
  @MaxLength(256)
  razorpaySignature!: string;
}

export class UpdateRazorpayConfigDto {
  @ApiProperty({ example: 'rzp_test_1DP5mmOlF5G5ag' })
  @IsString()
  @MinLength(8)
  @MaxLength(80)
  keyId!: string;

  @ApiProperty({ example: 'your_razorpay_key_secret' })
  @IsString()
  @MinLength(8)
  @MaxLength(120)
  keySecret!: string;

  @ApiPropertyOptional({ example: 'your_webhook_secret' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  webhookSecret?: string;

  @ApiPropertyOptional({ example: 'VIORA Institute Main Bank (HDFC)' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  accountLabel?: string;
}

export class ApprovalDecisionDto {
  @ApiProperty({ enum: APPROVAL_DECISIONS })
  @IsIn(APPROVAL_DECISIONS)
  decision!: (typeof APPROVAL_DECISIONS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  rejectionReason?: string;
}

export class CreateReversalDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  paymentId!: string;

  @ApiProperty({ example: 'Cheque bounced / wrong installment credited' })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}

export class CreateDiscountRequestDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  admissionId!: string;

  @ApiProperty({
    example: 100000,
    description: 'Discount amount in integer paise (e.g. 100000 = ₹1,000.00)',
  })
  @IsInt()
  @Min(1)
  amountPaise!: number;

  @ApiProperty({ example: 'Merit scholarship / sibling discount' })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}

export class CreateCustomInstallmentDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  admissionId!: string;

  @ApiProperty({ example: 'Lab / Exam Fee Installment' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  title!: string;

  @ApiProperty({ example: '2027-01-15' })
  @IsDateString()
  dueDate!: string;

  @ApiProperty({ example: 250000 })
  @IsInt()
  @Min(1)
  amountPaise!: number;
}

export class ListFeesQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  admissionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  overdueOnly?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  approvalStatus?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  financialYear?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class UpsertFeeReceiptTemplateDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ example: 'Main Center Official Fee Receipt Format' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: 'Dr. Bhumika Kothari' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  signatoryName?: string;

  @ApiPropertyOptional({ example: 'Authorized Signatory' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  signatoryTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  termsAndConditions?: string;
}
