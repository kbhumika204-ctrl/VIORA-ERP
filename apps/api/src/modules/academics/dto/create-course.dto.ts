import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class SyllabusModuleDto {
  @ApiProperty({ example: 'Module 1: Fundamentals & OS' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @ApiProperty({ example: 20, minimum: 0, maximum: 2000 })
  @IsInt()
  @Min(0)
  @Max(2000)
  hours!: number;

  @ApiProperty({ example: ['Computer Architecture', 'Linux CLI'] })
  @IsArray()
  @IsString({ each: true })
  topics!: string[];
}

export class CreateCourseDto {
  @ApiProperty({ example: 'ADCA-01' })
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'code must contain only letters, numbers, hyphens, or underscores',
  })
  code!: string;

  @ApiProperty({ example: 'Advanced Diploma in Computer Applications' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @ApiProperty({ example: '12 Months' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  durationLabel!: string;

  @ApiPropertyOptional({ example: 360, minimum: 0, maximum: 10000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  durationHours?: number;

  @ApiPropertyOptional({ type: [SyllabusModuleDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SyllabusModuleDto)
  syllabus?: SyllabusModuleDto[];

  @ApiProperty({ example: 18000, minimum: 0 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  defaultFee!: number;

  @ApiPropertyOptional({ example: 1000, minimum: 0 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  registrationFee?: number;

  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE', 'ARCHIVED'] })
  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE', 'ARCHIVED'])
  status?: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
}
