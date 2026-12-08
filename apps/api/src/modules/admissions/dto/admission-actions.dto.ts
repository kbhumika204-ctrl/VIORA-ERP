import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { ADMISSION_STATUSES } from './create-admission.dto';

export const ADMISSION_DOCUMENT_TYPES = [
  'ID_PROOF',
  'PHOTO',
  'EDUCATION_CERTIFICATE',
  'ADDRESS_PROOF',
  'OTHER',
] as const;

export class UpdateAdmissionStatusDto {
  @ApiProperty({ enum: ADMISSION_STATUSES })
  @IsIn(ADMISSION_STATUSES)
  status!: (typeof ADMISSION_STATUSES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;
}

export class PayInstallmentDto {
  @ApiProperty({ example: 5000, minimum: 0.01 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amountPaid!: number;
}

export class UploadAdmissionDocumentDto {
  @ApiProperty({ enum: ADMISSION_DOCUMENT_TYPES })
  @IsIn(ADMISSION_DOCUMENT_TYPES)
  documentType!: (typeof ADMISSION_DOCUMENT_TYPES)[number];
}
