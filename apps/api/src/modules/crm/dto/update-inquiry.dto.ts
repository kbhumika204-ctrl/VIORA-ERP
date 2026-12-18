import { ApiPropertyOptional } from '@nestjs/swagger';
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
import {
  INQUIRY_BATCH_TIMINGS,
  INQUIRY_EDUCATION_STATUSES,
  INQUIRY_SOURCES,
  INQUIRY_STATUSES,
  TEN_DIGIT_MOBILE_REGEX,
} from './create-inquiry.dto';

export class UpdateInquiryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  studentName?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined && v !== '')
  @IsString()
  @MaxLength(32)
  @Matches(TEN_DIGIT_MOBILE_REGEX, {
    message: 'Alternate / Parent phone must be a 10-digit mobile number',
  })
  alternatePhone?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined && v !== '')
  @IsEmail()
  @MaxLength(255)
  email?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(160)
  areaLocality?: string | null;

  @ApiPropertyOptional({ enum: INQUIRY_EDUCATION_STATUSES, nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined && v !== '')
  @IsIn(INQUIRY_EDUCATION_STATUSES)
  educationStatus?: (typeof INQUIRY_EDUCATION_STATUSES)[number] | null;

  @ApiPropertyOptional({ enum: INQUIRY_BATCH_TIMINGS, nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined && v !== '')
  @IsIn(INQUIRY_BATCH_TIMINGS)
  preferredBatchTiming?: (typeof INQUIRY_BATCH_TIMINGS)[number] | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  demoScheduled?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined && v !== '')
  @IsDateString()
  demoScheduledDate?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsUUID()
  interestedCourseId?: string | null;

  @ApiPropertyOptional({ enum: INQUIRY_SOURCES })
  @IsOptional()
  @IsIn(INQUIRY_SOURCES)
  source?: (typeof INQUIRY_SOURCES)[number];

  @ApiPropertyOptional({ enum: INQUIRY_STATUSES })
  @IsOptional()
  @IsIn(INQUIRY_STATUSES)
  status?: (typeof INQUIRY_STATUSES)[number];

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsUUID()
  assignedCounselorId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsDateString()
  nextFollowUpAt?: string | null;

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

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  lostReason?: string;
}
