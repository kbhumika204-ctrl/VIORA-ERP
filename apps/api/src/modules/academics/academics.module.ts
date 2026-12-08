import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { BatchesController } from './batches.controller';
import { BatchesService } from './batches.service';
import { CoursesController } from './courses.controller';
import { CoursesService } from './courses.service';

@Module({
  imports: [AuditModule],
  controllers: [CoursesController, BatchesController],
  providers: [CoursesService, BatchesService],
  exports: [CoursesService, BatchesService],
})
export class AcademicsModule {}
