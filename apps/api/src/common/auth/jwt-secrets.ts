import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppEnv } from '../../config/env.schema';

@Injectable()
export class JwtSecretsProvider {
  readonly accessSecret: string;
  readonly refreshSecret: string;
  readonly accessTtl: string;
  readonly refreshTtl: string;

  constructor(config: ConfigService<AppEnv, true>) {
    const nodeEnv = config.get('NODE_ENV', { infer: true });
    const configuredAccess = config.get('JWT_ACCESS_SECRET', { infer: true });
    const configuredRefresh = config.get('JWT_REFRESH_SECRET', { infer: true });

    this.accessSecret = this.resolveSecret(
      configuredAccess,
      'JWT_ACCESS_SECRET',
      nodeEnv,
    );
    this.refreshSecret = this.resolveSecret(
      configuredRefresh,
      'JWT_REFRESH_SECRET',
      nodeEnv,
    );
    this.accessTtl = config.get('JWT_ACCESS_TTL', { infer: true });
    this.refreshTtl = config.get('JWT_REFRESH_TTL', { infer: true });
  }

  private resolveSecret(
    value: string | undefined,
    name: string,
    nodeEnv: string,
  ): string {
    const isMissingOrPlaceholder =
      !value || value.trim().length < 32 || value.startsWith('CHANGE_ME_');

    if (isMissingOrPlaceholder) {
      if (nodeEnv === 'production') {
        throw new Error(
          `${name} must be set to a cryptographically strong 32+ char secret in production.`,
        );
      }
      // Ephemeral per-process CSPRNG secret for local/test runs without hardcoded secrets.
      return randomBytes(48).toString('hex');
    }

    return value;
  }
}
