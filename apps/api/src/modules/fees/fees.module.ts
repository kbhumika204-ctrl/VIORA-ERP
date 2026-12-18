import { Module } from '@nestjs/common';
import { LocalPrivateStorageAdapter } from '../../common/storage/local-private-storage.adapter';
import { AuditModule } from '../audit/audit.module';
import { FeesController } from './fees.controller';
import { FeesService } from './fees.service';

@Module({
  imports: [AuditModule],
  controllers: [FeesController],
  providers: [FeesService, LocalPrivateStorageAdapter],
  exports: [FeesService],
})
export class FeesModule {}
