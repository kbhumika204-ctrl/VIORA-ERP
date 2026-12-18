import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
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

export const INQUIRY_LEAD_STATUS_OUTCOMES = [
  'Hot - Ready to Join',
  'Warm - Demo Requested',
  'Cold - Fee/Time Issue',
  'Just Enquiring',
] as const;

export const INQUIRY_EDUCATION_STATUSES = [
  '10th/12th',
  'College Student',
  'Graduate / Job Seeker',
  'Working',
] as const;

export const INQUIRY_BATCH_TIMINGS = [
  'Morning',
  'Afternoon',
  'Evening',
  'Weekend',
] as const;

export const TEN_DIGIT_MOBILE_REGEX = /^(?:\+?91[\s-]?)?\d{5}[\s-]?\d{5}$/;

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

  @ApiPropertyOptional({ example: '+91 9876543211' })
  @IsOptional()
  @ValidateIf((_, v) => v !== undefined && v !== null && v !== '')
  @IsString()
  @MaxLength(32)
  @Matches(TEN_DIGIT_MOBILE_REGEX, {
    message: 'Alternate / Parent phone must be a 10-digit mobile number',
  })
  alternatePhone?: string;

  @ApiPropertyOptional({ example: 'rutuja@example.com' })
  @IsOptional()
  @ValidateIf((_, v) => v !== undefined && v !== null && v !== '')
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({ example: 'Umbergaon, Station Road' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  areaLocality?: string;

  @ApiPropertyOptional({ enum: INQUIRY_EDUCATION_STATUSES })
  @IsOptional()
  @ValidateIf((_, v) => v !== undefined && v !== null && v !== '')
  @IsIn(INQUIRY_EDUCATION_STATUSES)
  educationStatus?: (typeof INQUIRY_EDUCATION_STATUSES)[number];

  @ApiPropertyOptional({ enum: INQUIRY_BATCH_TIMINGS })
  @IsOptional()
  @ValidateIf((_, v) => v !== undefined && v !== null && v !== '')
  @IsIn(INQUIRY_BATCH_TIMINGS)
  preferredBatchTiming?: (typeof INQUIRY_BATCH_TIMINGS)[number];

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  demoScheduled?: boolean;

  @ApiPropertyOptional({ example: '2026-12-20' })
  @IsOptional()
  @ValidateIf((_, v) => v !== undefined && v !== null && v !== '')
  @IsDateString()
  demoScheduledDate?: string;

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
