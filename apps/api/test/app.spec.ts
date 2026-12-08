import { describe, expect, it } from 'vitest';
import { Test } from '@nestjs/testing';
import { ERP_MODULES } from '@erp/shared';
import { AppModule } from '../src/app.module';
import { HealthController } from '../src/common/health/health.controller';
import { validateEnv } from '../src/config/env.schema';
import { applyRlsContext } from '../src/prisma/rls-context';

describe('Phase 0 API Foundation', () => {
  it('validates default environment configuration without requiring secrets', () => {
    const parsed = validateEnv({});
    expect(parsed.API_PORT).toBe(4000);
    expect(parsed.API_PREFIX).toBe('api/v1');
    expect(parsed.ENABLE_QUEUES).toBe(false);
    expect(parsed.STORAGE_SIGNED_URL_TTL_SECONDS).toBe(300);
  });

  it('rejects invalid port numbers in environment configuration', () => {
    expect(() => validateEnv({ API_PORT: 'not-a-port' })).toThrow(
      /Invalid environment configuration/,
    );
  });

  it('boots AppModule and exposes all 16 ERP module names via HealthController', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const healthController = moduleRef.get(HealthController);
    const result = await healthController.getHealth();

    expect(result.status).toBe('ok');
    expect(result.phase).toBe('phase-0-foundation');
    expect(result.modules).toEqual(ERP_MODULES);
    expect(result.modules).toHaveLength(16);
    expect(typeof result.database.configured).toBe('boolean');
    expect(typeof result.database.connected).toBe('boolean');
    if (result.database.configured) {
      expect(result.database.connected).toBe(true);
    }

    await moduleRef.close();
  });

  it('applies transaction-local PostgreSQL RLS settings via parameterized query', async () => {
    const calls: Array<{ query: string; values: unknown[] }> = [];
    const mockTx = {
      $executeRawUnsafe: async (query: string, ...values: unknown[]) => {
        calls.push({ query, values });
        return 1;
      },
    };

    await applyRlsContext(mockTx, {
      tenantId: 'tenant-1',
      userId: 'user-1',
      branchId: 'branch-1',
      role: 'SUPER_ADMIN',
    });

    expect(calls).toHaveLength(2);
    expect(calls[0]?.query).toContain('SET LOCAL ROLE erp_runtime');
    expect(calls[1]?.values).toEqual(['tenant-1', 'user-1', 'branch-1', 'SUPER_ADMIN']);
    expect(calls[1]?.query).toContain("app.current_tenant_id");
    expect(calls[1]?.query).toContain("app.current_user_id");
    expect(calls[1]?.query).toContain("app.current_branch_id");
    expect(calls[1]?.query).toContain("app.current_role");
  });
});
