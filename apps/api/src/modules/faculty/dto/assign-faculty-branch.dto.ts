import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class AssignFacultyBranchDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  branchId!: string;
}
