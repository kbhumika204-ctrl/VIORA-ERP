import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const LMS_MATERIAL_TYPES = [
  'PDF_DOCUMENT',
  'NOTES',
  'VIDEO_LESSON',
] as const;

export const BATCH_TEST_TYPES = ['WRITTEN_PRACTICAL', 'MCQ'] as const;

export class UpsertSyllabusProgressDto {
  @ApiProperty({ example: 0 })
  @IsInt()
  @Min(0)
  moduleIndex!: number;

  @ApiProperty({ example: 'Module 1: Python Fundamentals' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  moduleTitle!: string;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @IsInt()
  @Min(0)
  plannedHours?: number;

  @ApiProperty({ example: 12 })
  @IsInt()
  @Min(0)
  completedHours!: number;

  @ApiProperty({ example: false })
  @IsBoolean()
  isCompleted!: boolean;
}

export class CreateBatchAssignmentDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  batchId!: string;

  @ApiProperty({ example: 'Build a CLI Expense Tracker' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(3000)
  description!: string;

  @ApiProperty({ example: '2026-12-15' })
  @IsDateString()
  dueDate!: string;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxMarks?: number;
}

export class GradeSubmissionDto {
  @ApiProperty({ example: 88 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  marksObtained!: number;

  @ApiPropertyOptional({ example: 'Clean implementation; handle edge cases.' })
  @IsOptional()
  @IsString()
  @MaxLength(1500)
  facultyFeedback?: string;
}

export class McqQuestionDto {
  @ApiProperty({ example: 'Which keyword defines a function in Python?' })
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  question!: string;

  @ApiProperty({ type: [String], example: ['func', 'def', 'lambda', 'fn'] })
  @IsArray()
  @ArrayMinSize(2)
  @IsString({ each: true })
  options!: string[];

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(0)
  correctIndex!: number;

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(1)
  marks!: number;
}

export class CreateBatchTestDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  batchId!: string;

  @ApiPropertyOptional({ enum: BATCH_TEST_TYPES, default: 'WRITTEN_PRACTICAL' })
  @IsOptional()
  @IsIn(BATCH_TEST_TYPES)
  testType?: (typeof BATCH_TEST_TYPES)[number];

  @ApiProperty({ example: 'Mid-Term Practical Evaluation' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  instructions?: string;

  @ApiPropertyOptional({ type: [McqQuestionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => McqQuestionDto)
  mcqQuestions?: McqQuestionDto[];

  @ApiProperty({ example: '2026-12-20' })
  @IsDateString()
  testDate!: string;

  @ApiProperty({ example: 100 })
  @IsInt()
  @Min(1)
  maxMarks!: number;

  @ApiProperty({ example: 40 })
  @IsInt()
  @Min(0)
  passingMarks!: number;
}

export class SubmitMcqTestDto {
  @ApiProperty({ type: [Number], example: [1, 0, 2] })
  @IsArray()
  @ArrayMinSize(1)
  @IsInt({ each: true })
  @Min(0, { each: true })
  answers!: number[];
}

export class TestScoreItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  studentUserId!: string;

  @ApiProperty({ example: 84.5 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  marksObtained!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  remarks?: string;
}

export class RecordTestMarksDto {
  @ApiProperty({ type: [TestScoreItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => TestScoreItemDto)
  scores!: TestScoreItemDto[];
}

export class UploadLmsMaterialDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  batchId!: string;

  @ApiPropertyOptional({ enum: LMS_MATERIAL_TYPES, default: 'PDF_DOCUMENT' })
  @IsOptional()
  @IsIn(LMS_MATERIAL_TYPES)
  materialType?: (typeof LMS_MATERIAL_TYPES)[number];

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  moduleIndex?: number;

  @ApiProperty({ example: 'Week 2 Lecture Notes & Lab Sheet' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ example: 'https://example.com/lessons/week2.mp4' })
  @IsOptional()
  @IsUrl()
  @MaxLength(500)
  videoUrl?: string;

  @ApiPropertyOptional({ example: 35 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  durationMinutes?: number;
}
