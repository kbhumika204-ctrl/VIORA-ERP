import { Module } from '@nestjs/common';
import { LocalPrivateStorageAdapter } from '../../common/storage/local-private-storage.adapter';
import { STORAGE_PORT } from '../../common/storage/storage.port';
import { AuditModule } from '../audit/audit.module';
import { AdmissionsController } from './admissions.controller';
import { AdmissionsService } from './admissions.service';

@Module({
  imports: [AuditModule],
  controllers: [AdmissionsController],
  providers: [
    AdmissionsService,
    LocalPrivateStorageAdapter,
    {
      provide: STORAGE_PORT,
      useExisting: LocalPrivateStorageAdapter,
    },
  ],
  exports: [AdmissionsService],
})
export class AdmissionsModule {}
