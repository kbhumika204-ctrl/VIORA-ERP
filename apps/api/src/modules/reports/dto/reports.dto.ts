import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class ReportFilterQueryDto {
  @IsOptional()
  @IsString()
  dateFrom?: string;

  @IsOptional()
  @IsString()
  dateTo?: string;

  @IsOptional()
  @IsUUID('all')
  branchId?: string;

  @IsOptional()
  @IsUUID('all')
  courseId?: string;

  @IsOptional()
  @IsUUID('all')
  batchId?: string;

  @IsOptional()
  @IsUUID('all')
  counselorId?: string;

  @IsOptional()
  @IsUUID('all')
  facultyId?: string;

  @IsOptional()
  @IsString()
  academicYear?: string;

  @IsOptional()
  @IsString()
  compareBranchIds?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  absenteeismPage?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  absenteeismPageSize?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  duesPage?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  duesPageSize?: number;
}

export class ReportExportQueryDto extends ReportFilterQueryDto {
  @IsIn(['xlsx', 'pdf'])
  format!: 'xlsx' | 'pdf';
}
