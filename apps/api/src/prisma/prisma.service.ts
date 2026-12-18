import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../generated/prisma/client';
import { AppEnv } from '../config/env.schema';
import { applyRlsContext, RlsContext } from './rls-context';

@Injectable()
export class PrismaService implements OnModuleDestroy {
  private pool: Pool | null = null;
  private client: PrismaClient | null = null;

  constructor(private readonly config: ConfigService<AppEnv, true>) {
    const connectionString = this.config.get('DATABASE_URL', { infer: true });
    if (connectionString) {
      this.pool = new Pool({
        connectionString,
        max: 20,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 20_000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10_000,
        allowExitOnIdle: true,
      });
      this.pool.on('error', () => {
        // Prevent unhandled pool idle socket error events on remote Postgres poolers
      });
      const adapter = new PrismaPg(this.pool);
      this.client = new PrismaClient({ adapter });
    }
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  getClient(): PrismaClient {
    if (!this.client) {
      throw new Error(
        'DATABASE_URL is not configured. Copy .env.example to .env and configure PostgreSQL before querying the database.',
      );
    }
    return this.client;
  }

  async withRlsContext<T>(
    context: RlsContext,
    fn: (tx: PrismaClient) => Promise<T>,
  ): Promise<T> {
    const client = this.getClient();
    const runOnce = () =>
      client.$transaction(
        async (tx) => {
          await applyRlsContext(tx, context);
          return fn(tx as unknown as PrismaClient);
        },
        { maxWait: 20_000, timeout: 45_000 },
      );

    try {
      return await runOnce();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const code = (err as { code?: string } | null)?.code;
      if (
        code === 'P2010' ||
        code === 'P1017' ||
        code === 'P2028' ||
        msg.includes('ConnectionClosed') ||
        msg.includes('closed the connection')
      ) {
        if (code === 'P2028') {
          await new Promise((r) => setTimeout(r, 150));
        }
        return runOnce();
      }
      throw err;
    }
  }

  async checkConnection(): Promise<boolean> {
    if (!this.pool) {
      return false;
    }
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.$disconnect();
    }
    if (this.pool) {
      await this.pool.end();
    }
  }
}
