import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { INQUIRY_STATUSES } from './create-inquiry.dto';

export class LogFollowUpDto {
  @ApiProperty({ example: 'Spoke with student regarding Python morning batch timings.' })
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  notes!: string;

  @ApiPropertyOptional({ example: 'Asked for syllabus PDF & fee plan' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  outcome?: string;

  @ApiPropertyOptional({ enum: INQUIRY_STATUSES })
  @IsOptional()
  @IsIn(INQUIRY_STATUSES)
  nextStatus?: (typeof INQUIRY_STATUSES)[number];

  @ApiPropertyOptional({ example: '2026-12-07T10:30:00.000Z' })
  @IsOptional()
  @IsDateString()
  nextFollowUpAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  lostReason?: string;
}
