import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ERP_MODULES, HealthStatusResponse } from '@erp/shared';
import { Public } from '../auth/decorators';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Phase 0 architecture & runtime readiness check' })
  @ApiOkResponse({ description: 'Service status and registered ERP modules' })
  async getHealth(): Promise<
    HealthStatusResponse & {
      database: { configured: boolean; connected: boolean };
    }
  > {
    const configured = this.prisma.isConfigured();
    const connected = configured ? await this.prisma.checkConnection() : false;

    return {
      status: 'ok',
      service: '@erp/api',
      phase: 'phase-0-foundation',
      timestamp: new Date().toISOString(),
      modules: ERP_MODULES,
      database: {
        configured,
        connected,
      },
    };
  }
}
