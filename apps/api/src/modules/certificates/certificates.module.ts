import { Module } from '@nestjs/common';
import { LocalPrivateStorageAdapter } from '../../common/storage/local-private-storage.adapter';
import { AuditModule } from '../audit/audit.module';
import { CertificatesController } from './certificates.controller';
import { CertificatesService } from './certificates.service';

@Module({
  imports: [AuditModule],
  controllers: [CertificatesController],
  providers: [CertificatesService, LocalPrivateStorageAdapter],
  exports: [CertificatesService],
})
export class CertificatesModule {}
