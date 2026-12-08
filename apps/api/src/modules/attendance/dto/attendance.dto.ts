import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LEAVE'] as const;
export const APPROVAL_DECISIONS = ['APPROVED', 'REJECTED'] as const;

export class AttendanceMarkItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  studentUserId!: string;

  @ApiProperty({ enum: ATTENDANCE_STATUSES })
  @IsIn(ATTENDANCE_STATUSES)
  status!: (typeof ATTENDANCE_STATUSES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  remarks?: string;
}

export class SubmitAttendanceSessionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  batchId!: string;

  @ApiProperty({ example: '2026-12-07' })
  @IsDateString()
  sessionDate!: string;

  @ApiPropertyOptional({ example: 'Functions, Recursion & List Comprehensions' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  topicCovered?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @ApiProperty({ type: [AttendanceMarkItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AttendanceMarkItemDto)
  marks!: AttendanceMarkItemDto[];
}

export class AttendanceDecisionDto {
  @ApiProperty({ enum: APPROVAL_DECISIONS })
  @IsIn(APPROVAL_DECISIONS)
  decision!: (typeof APPROVAL_DECISIONS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  rejectionReason?: string;
}

export class RequestAttendanceCorrectionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  recordId!: string;

  @ApiProperty({ enum: ATTENDANCE_STATUSES })
  @IsIn(ATTENDANCE_STATUSES)
  toStatus!: (typeof ATTENDANCE_STATUSES)[number];

  @ApiProperty({ example: 'Student submitted medical certificate for approved leave' })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}

export class ListAttendanceQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  batchId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  studentUserId?: string;

  @ApiPropertyOptional({ example: '2026-12' })
  @IsOptional()
  @IsString()
  month?: string;

  @ApiPropertyOptional({ example: '2026-12-07' })
  @IsOptional()
  @IsDateString()
  date?: string;
}
