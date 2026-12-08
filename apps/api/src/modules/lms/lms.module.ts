import { Module } from '@nestjs/common';
import { LocalPrivateStorageAdapter } from '../../common/storage/local-private-storage.adapter';
import { STORAGE_PORT } from '../../common/storage/storage.port';
import { AuditModule } from '../audit/audit.module';
import { LmsController } from './lms.controller';
import { LmsService } from './lms.service';
import { StudentPortalController } from './student-portal.controller';
import { StudentPortalService } from './student-portal.service';

@Module({
  imports: [AuditModule],
  controllers: [LmsController, StudentPortalController],
  providers: [
    LmsService,
    StudentPortalService,
    LocalPrivateStorageAdapter,
    {
      provide: STORAGE_PORT,
      useExisting: LocalPrivateStorageAdapter,
    },
  ],
  exports: [LmsService, StudentPortalService],
})
export class LmsModule {}
