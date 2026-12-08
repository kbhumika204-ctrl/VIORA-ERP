import { DynamicModule, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { QUEUE_NAMES } from '@erp/shared';
import { AppEnv } from '../../config/env.schema';

@Module({})
export class QueueInfrastructureModule {
  /**
   * Registers BullMQ only when ENABLE_QUEUES=true so offline Phase 0 checks
   * and unit tests do not require a live Redis server on startup.
   */
  static register(): DynamicModule {
    const enabled = process.env['ENABLE_QUEUES'] === 'true';
    if (!enabled) {
      return {
        module: QueueInfrastructureModule,
      };
    }

    return {
      module: QueueInfrastructureModule,
      imports: [
        BullModule.forRootAsync({
          imports: [ConfigModule],
          inject: [ConfigService],
          useFactory: (config: ConfigService<AppEnv, true>) => ({
            prefix: config.get('BULLMQ_PREFIX', { infer: true }),
            connection: {
              host: config.get('REDIS_HOST', { infer: true }),
              port: config.get('REDIS_PORT', { infer: true }),
              password: config.get('REDIS_PASSWORD', { infer: true }) || undefined,
              db: config.get('REDIS_DB', { infer: true }),
            },
          }),
        }),
        BullModule.registerQueue(
          { name: QUEUE_NAMES.NOTIFICATIONS },
          { name: QUEUE_NAMES.REPORTS },
          { name: QUEUE_NAMES.CERTIFICATES },
        ),
      ],
      exports: [BullModule],
    };
  }
}
