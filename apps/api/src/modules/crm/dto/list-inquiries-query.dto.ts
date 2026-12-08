import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { INQUIRY_SOURCES, INQUIRY_STATUSES } from './create-inquiry.dto';

export class ListInquiriesQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ enum: INQUIRY_STATUSES })
  @IsOptional()
  @IsIn(INQUIRY_STATUSES)
  status?: (typeof INQUIRY_STATUSES)[number];

  @ApiPropertyOptional({ enum: INQUIRY_SOURCES })
  @IsOptional()
  @IsIn(INQUIRY_SOURCES)
  source?: (typeof INQUIRY_SOURCES)[number];

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  assignedCounselorId?: string;

  @ApiPropertyOptional({ enum: ['TODAY', 'OVERDUE', 'UPCOMING'] })
  @IsOptional()
  @IsIn(['TODAY', 'OVERDUE', 'UPCOMING'])
  followUpBucket?: 'TODAY' | 'OVERDUE' | 'UPCOMING';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}
