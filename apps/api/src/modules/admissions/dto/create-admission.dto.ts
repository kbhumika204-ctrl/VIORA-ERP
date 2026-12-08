import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const ADMISSION_STATUSES = [
  'PENDING_DOCUMENTS',
  'CONFIRMED',
  'CANCELLED',
] as const;

export class CreateAdmissionDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Convert an existing CRM Inquiry into this Admission',
  })
  @IsOptional()
  @IsUUID()
  inquiryId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Link an existing active STUDENT user account',
  })
  @IsOptional()
  @IsUUID()
  studentUserId?: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  courseId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  batchId!: string;

  @ApiPropertyOptional({ example: 'Rutuja Patil' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  studentName?: string;

  @ApiPropertyOptional({ example: '+91-9876543210' })
  @IsOptional()
  @IsString()
  @MinLength(7)
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional({ example: 'rutuja@student.edu' })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({ minLength: 8, maxLength: 128 })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  studentPassword?: string;

  @ApiPropertyOptional({ example: '2026-12-05' })
  @IsOptional()
  @IsDateString()
  admissionDate?: string;

  @ApiPropertyOptional({
    enum: ['PENDING_DOCUMENTS', 'CONFIRMED'],
    default: 'CONFIRMED',
  })
  @IsOptional()
  @IsIn(['PENDING_DOCUMENTS', 'CONFIRMED'])
  status?: 'PENDING_DOCUMENTS' | 'CONFIRMED';

  @ApiPropertyOptional({ example: '2004-05-14' })
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @ApiPropertyOptional({ example: 'Female' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  gender?: string;

  @ApiPropertyOptional({ example: 'Suresh Patil' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  guardianName?: string;

  @ApiPropertyOptional({ example: '+91-9822011223' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  guardianPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;

  @ApiPropertyOptional({ example: 'HSC / 12th Pass' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  qualification?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional({ example: 0, minimum: 0 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  discountAmount?: number;

  @ApiPropertyOptional({ example: 5000, minimum: 0 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  upfrontPaid?: number;

  @ApiPropertyOptional({ example: 3, minimum: 1, maximum: 12, default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  installmentCount?: number;

  @ApiPropertyOptional({ example: '2026-12-05' })
  @IsOptional()
  @IsDateString()
  firstDueDate?: string;

  @ApiPropertyOptional({ example: 30, minimum: 7, maximum: 90, default: 30 })
  @IsOptional()
  @IsInt()
  @Min(7)
  @Max(90)
  installmentIntervalDays?: number;
}
