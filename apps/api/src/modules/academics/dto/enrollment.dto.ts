import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class EnrollStudentDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  studentUserId!: string;

  @ApiPropertyOptional({ example: 'ENR-2026-0001' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'enrollmentNumber must contain only letters, numbers, hyphens, or underscores',
  })
  enrollmentNumber?: string;

  @ApiPropertyOptional({ example: 18000, minimum: 0 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  feeAgreed?: number;

  @ApiPropertyOptional({ example: 5000, minimum: 0 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  feePaid?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;
}

export class UpdateEnrollmentDto {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'COMPLETED', 'DROPPED'] })
  @IsOptional()
  @IsIn(['ACTIVE', 'COMPLETED', 'DROPPED'])
  status?: 'ACTIVE' | 'COMPLETED' | 'DROPPED';

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  feePaid?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;
}

export class BulkEnrollStudentsDto {
  @ApiProperty({ type: [String], format: 'uuid' })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  studentUserIds!: string[];

  @ApiPropertyOptional({ example: 0, minimum: 0 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  feePaid?: number;
}
