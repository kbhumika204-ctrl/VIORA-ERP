import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class BootstrapTenantDto {
  @ApiProperty({ example: 'Viora Institute of Technology' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  tenantName!: string;

  @ApiProperty({ example: 'viora-tech' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  @Matches(/^[a-z0-9-]+$/, {
    message: 'tenantSlug must be lowercase letters, numbers, or hyphens',
  })
  tenantSlug!: string;

  @ApiProperty({ example: 'Main Campus' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  primaryBranchName!: string;

  @ApiProperty({ example: 'MAIN-01' })
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'primaryBranchCode must contain only letters, numbers, hyphens, or underscores',
  })
  primaryBranchCode!: string;

  @ApiPropertyOptional({ example: 'Mumbai' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  primaryBranchCity?: string;

  @ApiProperty({ example: 'Institute Owner' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  adminFullName!: string;

  @ApiProperty({ example: 'admin@viora.edu' })
  @IsEmail()
  @MaxLength(255)
  adminEmail!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  adminPassword!: string;
}
