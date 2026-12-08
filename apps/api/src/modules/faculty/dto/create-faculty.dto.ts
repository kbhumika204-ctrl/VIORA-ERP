import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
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

export class CreateFacultyDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Link an existing FACULTY user instead of creating a new user',
  })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({ example: 'Prof. Ananya Deshmukh' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  fullName?: string;

  @ApiPropertyOptional({ example: 'ananya.faculty@institute.edu' })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({ example: '+91-9820012345' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional({ minLength: 8, maxLength: 128 })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  primaryBranchId?: string;

  @ApiProperty({ example: 'FAC-001' })
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'employeeCode must contain only letters, numbers, hyphens, or underscores',
  })
  employeeCode!: string;

  @ApiProperty({ example: 'Full-Stack Web & Cloud Engineering' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  specialization!: string;

  @ApiPropertyOptional({ example: 'M.Tech Computer Science' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  qualification?: string;

  @ApiPropertyOptional({ example: 6, minimum: 0, maximum: 60 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  experienceYears?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  bio?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isMultiBranchApproved?: boolean;
}
