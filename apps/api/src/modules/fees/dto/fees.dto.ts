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
