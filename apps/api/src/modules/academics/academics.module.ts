import { Module } from '@nestjs/common';
import { LocalPrivateStorageAdapter } from '../../common/storage/local-private-storage.adapter';
import { AuditModule } from '../audit/audit.module';
import { BatchesController } from './batches.controller';
import { BatchesService } from './batches.service';
import { CoursesController } from './courses.controller';
import { CoursesService } from './courses.service';

@Module({
  imports: [AuditModule],
  controllers: [CoursesController, BatchesController],
  providers: [CoursesService, BatchesService, LocalPrivateStorageAdapter],
  exports: [CoursesService, BatchesService],
})
export class AcademicsModule {}
