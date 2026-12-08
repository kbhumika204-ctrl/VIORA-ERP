import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export const INQUIRY_SOURCES = [
  'WALK_IN',
  'PHONE_CALL',
  'WEBSITE',
  'WHATSAPP',
  'REFERRAL',
  'SOCIAL_MEDIA',
  'OTHER',
] as const;

export const INQUIRY_STATUSES = [
  'NEW',
  'CONTACTED',
  'INTERESTED',
  'CONVERTED',
  'LOST',
] as const;

export class CreateInquiryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiProperty({ example: 'Rutuja Patil' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  studentName!: string;

  @ApiProperty({ example: '+91-9876543210' })
  @IsString()
  @MinLength(7)
  @MaxLength(32)
  phone!: string;

  @ApiPropertyOptional({ example: 'rutuja@example.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  interestedCourseId?: string;

  @ApiPropertyOptional({ enum: INQUIRY_SOURCES, default: 'WALK_IN' })
  @IsOptional()
  @IsIn(INQUIRY_SOURCES)
  source?: (typeof INQUIRY_SOURCES)[number];

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  assignedCounselorId?: string;

  @ApiPropertyOptional({ example: '2026-12-05T15:30:00.000Z' })
  @IsOptional()
  @IsDateString()
  inquiryDate?: string;

  @ApiPropertyOptional({ example: '2026-12-06T11:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  nextFollowUpAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  outcome?: string;
}
