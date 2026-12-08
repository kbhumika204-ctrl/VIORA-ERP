import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const VALID_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;

export class CreateBatchDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  courseId!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  facultyProfileId?: string;

  @ApiProperty({ example: 'ADCA-MORN-01' })
  @IsString()
  @MinLength(2)
  @MaxLength(48)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'code must contain only letters, numbers, hyphens, or underscores',
  })
  code!: string;

  @ApiProperty({ example: 'ADCA Morning Lab Batch A' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @ApiProperty({ example: '09:00 AM - 11:00 AM' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  timingLabel!: string;

  @ApiProperty({ example: ['MON', 'WED', 'FRI'] })
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(VALID_DAYS, { each: true })
  daysOfWeek!: string[];

  @ApiPropertyOptional({ example: 'Computer Lab 2' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  roomOrLab?: string;

  @ApiProperty({ example: '2026-07-01' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ example: '2026-12-31' })
  @IsDateString()
  endDate!: string;

  @ApiProperty({ example: 30, minimum: 1, maximum: 500 })
  @IsInt()
  @Min(1)
  @Max(500)
  capacity!: number;

  @ApiPropertyOptional({ enum: ['UPCOMING', 'ONGOING', 'COMPLETED', 'CANCELLED'] })
  @IsOptional()
  @IsIn(['UPCOMING', 'ONGOING', 'COMPLETED', 'CANCELLED'])
  status?: 'UPCOMING' | 'ONGOING' | 'COMPLETED' | 'CANCELLED';
}
