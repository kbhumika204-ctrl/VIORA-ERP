import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { AccessJwtPayload, AuthenticatedUser } from '../../common/auth/auth.types';
import { JwtSecretsProvider } from '../../common/auth/jwt-secrets';
import { AppEnv } from '../../config/env.schema';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RolesService } from '../roles/roles.service';
import { BootstrapTenantDto } from './dto/bootstrap-tenant.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { SignupDto } from './dto/signup.dto';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly secrets: JwtSecretsProvider,
    private readonly config: ConfigService<AppEnv, true>,
    private readonly rolesService: RolesService,
    private readonly auditService: AuditService,
  ) {}

  async bootstrapTenant(
    dto: BootstrapTenantDto,
    bootstrapHeader: string | undefined,
    meta: RequestMeta,
  ) {
    this.verifyBootstrapSecretIfConfigured(bootstrapHeader);

    const tenantSlug = dto.tenantSlug.trim().toLowerCase();
    const adminEmail = dto.adminEmail.trim().toLowerCase();
    const branchCode = dto.primaryBranchCode.trim().toUpperCase();

    const db = this.prisma.getClient();
    const existingTenant = await db.tenant.findUnique({
      where: { slug: tenantSlug },
      select: { id: true },
    });
    if (existingTenant) {
      throw new ConflictException(
        `Institute with slug "${tenantSlug}" already exists`,
      );
    }

    const passwordHash = await argon2.hash(dto.adminPassword, {
      type: argon2.argon2id,
    });
    const rawRefreshToken = this.generateOpaqueRefreshToken();
    const refreshTokenHash = this.hashRefreshToken(rawRefreshToken);
    const refreshExpiresAt = this.computeRefreshExpiry();

    let created: {
      tenant: { id: string; name: string; slug: string };
      branch: { id: string; name: string; code: string };
      superAdminRole: { id: string; code: string; permissions: string[] };
      user: { id: string; email: string; fullName: string; tokenVersion: number };
    };

    try {
      created = await db.$transaction(
        async (tx) => {
          const tenant = await tx.tenant.create({
            data: {
              name: dto.tenantName.trim(),
              slug: tenantSlug,
            },
          });

          const branch = await tx.branch.create({
            data: {
              tenantId: tenant.id,
              name: dto.primaryBranchName.trim(),
              code: branchCode,
              city: dto.primaryBranchCity?.trim() ?? null,
              isPrimary: true,
            },
          });

          const seededRoles = await this.rolesService.seedDefaultRolesForTenant(
            tx,
            tenant.id,
          );
          const superAdminRole = seededRoles.find(
            (role) => role.code === 'SUPER_ADMIN',
          );
          if (!superAdminRole) {
            throw new Error(
              'SUPER_ADMIN role missing from seeded role templates',
            );
          }

          const user = await tx.user.create({
            data: {
              tenantId: tenant.id,
              branchId: branch.id,
              roleId: superAdminRole.id,
              email: adminEmail,
              fullName: dto.adminFullName.trim(),
              passwordHash,
              lastLoginAt: new Date(),
            },
          });

          await tx.refreshSession.create({
            data: {
              tenantId: tenant.id,
              userId: user.id,
              tokenHash: refreshTokenHash,
              expiresAt: refreshExpiresAt,
              userAgent: meta.userAgent?.slice(0, 255) ?? null,
              ipAddress: meta.ipAddress ?? null,
            },
          });

          await this.auditService.recordWithClient(tx, {
            tenantId: tenant.id,
            branchId: branch.id,
            actorUserId: user.id,
            action: 'TENANT_BOOTSTRAPPED',
            resourceType: 'tenant',
            resourceId: tenant.id,
            metadata: {
              tenantSlug: tenant.slug,
              branchCode: branch.code,
              seededRolesCount: seededRoles.length,
            },
            ipAddress: meta.ipAddress,
          });

          return { tenant, branch, superAdminRole, user };
        },
        { maxWait: 15_000, timeout: 30_000 },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          `Institute with slug "${tenantSlug}" already exists`,
        );
      }
      throw error;
    }

    const accessToken = await this.signAccessToken({
      sub: created.user.id,
      tenantId: created.tenant.id,
      branchId: created.branch.id,
      roleCode: created.superAdminRole.code,
      tokenVersion: created.user.tokenVersion,
      type: 'access',
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: this.secrets.accessTtl,
      tenant: {
        id: created.tenant.id,
        name: created.tenant.name,
        slug: created.tenant.slug,
      },
      branch: {
        id: created.branch.id,
        name: created.branch.name,
        code: created.branch.code,
      },
      user: {
        id: created.user.id,
        email: created.user.email,
        fullName: created.user.fullName,
        roleCode: created.superAdminRole.code,
        permissions: created.superAdminRole.permissions,
      },
    };
  }

  async signup(dto: SignupDto, meta: RequestMeta) {
    const tenantSlug = dto.tenantSlug.trim().toLowerCase();
    const email = dto.email.trim().toLowerCase();
    const branchCode = dto.branchCode?.trim().toUpperCase();

    const db = this.prisma.getClient();
    const tenant = await db.tenant.findUnique({
      where: { slug: tenantSlug },
      select: { id: true, name: true, slug: true, status: true },
    });
    if (!tenant || tenant.status !== 'ACTIVE') {
      throw new NotFoundException(
        `Active institute with slug "${tenantSlug}" not found`,
      );
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });
    const rawRefreshToken = this.generateOpaqueRefreshToken();
    const refreshTokenHash = this.hashRefreshToken(rawRefreshToken);
    const refreshExpiresAt = this.computeRefreshExpiry();

    const created = await this.prisma.withRlsContext(
      {
        tenantId: tenant.id,
        userId: '00000000-0000-0000-0000-000000000000',
        branchId: null,
        role: 'SUPER_ADMIN',
      },
      async (tx) => {
        const branch = branchCode
          ? await tx.branch.findFirst({
              where: { tenantId: tenant.id, code: branchCode, isActive: true },
              select: { id: true, name: true, code: true },
            })
          : await tx.branch.findFirst({
              where: { tenantId: tenant.id, isActive: true },
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
              select: { id: true, name: true, code: true },
            });

        if (!branch) {
          throw new BadRequestException(
            branchCode
              ? `Active branch with code "${branchCode}" not found in institute`
              : 'No active branch found for this institute',
          );
        }

        const studentRole = await tx.role.findUnique({
          where: { tenantId_code: { tenantId: tenant.id, code: 'STUDENT' } },
          select: { id: true, code: true, permissions: true },
        });
        if (!studentRole) {
          throw new NotFoundException('STUDENT role not configured for institute');
        }

        const existingUser = await tx.user.findUnique({
          where: { tenantId_email: { tenantId: tenant.id, email } },
          select: { id: true },
        });
        if (existingUser) {
          throw new ConflictException(
            `An account with email "${email}" already exists in this institute`,
          );
        }

        const user = await tx.user.create({
          data: {
            tenantId: tenant.id,
            branchId: branch.id,
            roleId: studentRole.id,
            email,
            fullName: dto.fullName.trim(),
            phone: dto.phone?.trim() || null,
            passwordHash,
            status: 'ACTIVE',
          },
          select: {
            id: true,
            email: true,
            fullName: true,
            tokenVersion: true,
          },
        });

        await tx.refreshSession.create({
          data: {
            tenantId: tenant.id,
            userId: user.id,
            tokenHash: refreshTokenHash,
            expiresAt: refreshExpiresAt,
            userAgent: meta.userAgent ?? null,
            ipAddress: meta.ipAddress ?? null,
          },
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: tenant.id,
          branchId: branch.id,
          actorUserId: user.id,
          action: 'STUDENT_SELF_SIGNUP',
          resourceType: 'user',
          resourceId: user.id,
          metadata: { email: user.email, branchCode: branch.code },
          ipAddress: meta.ipAddress,
        });

        return { branch, studentRole, user };
      },
    );

    const accessToken = await this.signAccessToken({
      sub: created.user.id,
      tenantId: tenant.id,
      branchId: created.branch.id,
      roleCode: created.studentRole.code,
      tokenVersion: created.user.tokenVersion,
      type: 'access',
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: this.secrets.accessTtl,
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
      },
      branch: {
        id: created.branch.id,
        name: created.branch.name,
        code: created.branch.code,
      },
      user: {
        id: created.user.id,
        email: created.user.email,
        fullName: created.user.fullName,
        roleCode: created.studentRole.code,
        permissions: created.studentRole.permissions,
      },
    };
  }

  async login(dto: LoginDto, meta: RequestMeta) {
    const tenantSlug = dto.tenantSlug.trim().toLowerCase();
    const rawIdentifier = (dto.identifier ?? dto.email ?? '').trim();
    if (!rawIdentifier) {
      throw new BadRequestException('Email or Registration ID is required');
    }
    const db = this.prisma.getClient();

    const tenant = await db.tenant.findUnique({
      where: { slug: tenantSlug },
      select: { id: true, name: true, slug: true, status: true },
    });
    if (!tenant || tenant.status !== 'ACTIVE') {
      throw new UnauthorizedException('Invalid credentials');
    }

    const userSelect = {
      id: true,
      tenantId: true,
      branchId: true,
      email: true,
      fullName: true,
      passwordHash: true,
      status: true,
      tokenVersion: true,
      role: { select: { id: true, code: true, permissions: true } },
      branch: { select: { id: true, code: true, name: true } },
    } as const;

    let user = rawIdentifier.includes('@')
      ? await db.user.findUnique({
          where: {
            tenantId_email: {
              tenantId: tenant.id,
              email: rawIdentifier.toLowerCase(),
            },
          },
          select: userSelect,
        })
      : null;

    // Support Student login via Registration ID (admissionNumber or enrollmentNumber)
    if (!user && !rawIdentifier.includes('@')) {
      const regCode = rawIdentifier.toUpperCase();
      const adm = await db.admission.findFirst({
        where: {
          tenantId: tenant.id,
          admissionNumber: regCode,
        },
        select: { studentUserId: true },
      });
      let targetUserId = adm?.studentUserId;
      if (!targetUserId) {
        const enr = await db.batchEnrollment.findFirst({
          where: {
            tenantId: tenant.id,
            enrollmentNumber: regCode,
          },
          select: { studentUserId: true },
        });
        targetUserId = enr?.studentUserId;
      }
      if (targetUserId) {
        user = await db.user.findFirst({
          where: { id: targetUserId, tenantId: tenant.id },
          select: userSelect,
        });
      }
    }

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Invalid credentials');
    }

    const rawRefreshToken = this.generateOpaqueRefreshToken();
    const refreshTokenHash = this.hashRefreshToken(rawRefreshToken);
    const refreshExpiresAt = this.computeRefreshExpiry();

    await this.prisma.withRlsContext(
      {
        tenantId: tenant.id,
        userId: user.id,
        branchId: user.branchId,
        role: user.role.code,
      },
      async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        });

        await tx.refreshSession.create({
          data: {
            tenantId: tenant.id,
            userId: user.id,
            tokenHash: refreshTokenHash,
            expiresAt: refreshExpiresAt,
            userAgent: meta.userAgent?.slice(0, 255) ?? null,
            ipAddress: meta.ipAddress ?? null,
          },
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: tenant.id,
          branchId: user.branchId,
          actorUserId: user.id,
          action: 'AUTH_LOGIN',
          resourceType: 'user',
          resourceId: user.id,
          ipAddress: meta.ipAddress,
        });
      },
    );

    const accessToken = await this.signAccessToken({
      sub: user.id,
      tenantId: tenant.id,
      branchId: user.branchId,
      roleCode: user.role.code,
      tokenVersion: user.tokenVersion,
      type: 'access',
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: this.secrets.accessTtl,
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
      },
      branch: user.branch,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        roleCode: user.role.code,
        permissions: user.role.permissions,
      },
    };
  }

  async refresh(dto: RefreshTokenDto, meta: RequestMeta) {
    const db = this.prisma.getClient();
    const tokenHash = this.hashRefreshToken(dto.refreshToken);

    const existingSession = await db.refreshSession.findUnique({
      where: { tokenHash },
      include: {
        tenant: { select: { id: true, status: true } },
        user: {
          select: {
            id: true,
            branchId: true,
            status: true,
            tokenVersion: true,
            role: { select: { code: true } },
          },
        },
      },
    });

    if (!existingSession) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (existingSession.revokedAt) {
      // Refresh token replay detected: revoke all active sessions for this user.
      await this.prisma.withRlsContext(
        {
          tenantId: existingSession.tenantId,
          userId: existingSession.userId,
          branchId: existingSession.user.branchId,
          role: existingSession.user.role.code,
        },
        async (tx) => {
          await tx.refreshSession.updateMany({
            where: {
              tenantId: existingSession.tenantId,
              userId: existingSession.userId,
              revokedAt: null,
            },
            data: { revokedAt: new Date() },
          });

          await tx.user.update({
            where: { id: existingSession.userId },
            data: { tokenVersion: { increment: 1 } },
          });

          await this.auditService.recordWithClient(tx, {
            tenantId: existingSession.tenantId,
            branchId: existingSession.user.branchId,
            actorUserId: existingSession.userId,
            action: 'AUTH_REFRESH_REUSE_DETECTED',
            resourceType: 'refresh_session',
            resourceId: existingSession.id,
            ipAddress: meta.ipAddress,
          });
        },
      );
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    if (
      existingSession.expiresAt <= new Date() ||
      existingSession.tenant.status !== 'ACTIVE' ||
      existingSession.user.status !== 'ACTIVE'
    ) {
      throw new UnauthorizedException('Refresh session expired or inactive');
    }

    const nextRawToken = this.generateOpaqueRefreshToken();
    const nextTokenHash = this.hashRefreshToken(nextRawToken);
    const nextExpiresAt = this.computeRefreshExpiry();

    await this.prisma.withRlsContext(
      {
        tenantId: existingSession.tenantId,
        userId: existingSession.userId,
        branchId: existingSession.user.branchId,
        role: existingSession.user.role.code,
      },
      async (tx) => {
        const nextSession = await tx.refreshSession.create({
          data: {
            tenantId: existingSession.tenantId,
            userId: existingSession.userId,
            tokenHash: nextTokenHash,
            expiresAt: nextExpiresAt,
            userAgent: meta.userAgent?.slice(0, 255) ?? null,
            ipAddress: meta.ipAddress ?? null,
          },
        });

        await tx.refreshSession.update({
          where: { id: existingSession.id },
          data: {
            revokedAt: new Date(),
            replacedBySessionId: nextSession.id,
          },
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: existingSession.tenantId,
          branchId: existingSession.user.branchId,
          actorUserId: existingSession.userId,
          action: 'AUTH_TOKEN_REFRESHED',
          resourceType: 'refresh_session',
          resourceId: nextSession.id,
          ipAddress: meta.ipAddress,
        });
      },
    );

    const accessToken = await this.signAccessToken({
      sub: existingSession.user.id,
      tenantId: existingSession.tenantId,
      branchId: existingSession.user.branchId,
      roleCode: existingSession.user.role.code,
      tokenVersion: existingSession.user.tokenVersion,
      type: 'access',
    });

    return {
      accessToken,
      refreshToken: nextRawToken,
      expiresIn: this.secrets.accessTtl,
    };
  }

  async logout(
    actor: AuthenticatedUser,
    dto: RefreshTokenDto,
    meta: RequestMeta,
  ) {
    const tokenHash = this.hashRefreshToken(dto.refreshToken);

    await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        await tx.refreshSession.updateMany({
          where: {
            tenantId: actor.tenantId,
            userId: actor.userId,
            tokenHash,
            revokedAt: null,
          },
          data: { revokedAt: new Date() },
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: actor.branchId,
          actorUserId: actor.userId,
          action: 'AUTH_LOGOUT',
          resourceType: 'user',
          resourceId: actor.userId,
          ipAddress: meta.ipAddress,
        });
      },
    );

    return { loggedOut: true };
  }

  async me(actor: AuthenticatedUser) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const branch = actor.branchId
          ? await tx.branch.findFirst({
              where: { id: actor.branchId, tenantId: actor.tenantId },
              select: { id: true, code: true, name: true, city: true },
            })
          : null;

        return {
          userId: actor.userId,
          email: actor.email,
          fullName: actor.fullName,
          tenantId: actor.tenantId,
          tenantSlug: actor.tenantSlug,
          roleCode: actor.roleCode,
          permissions: actor.permissions,
          branch,
        };
      },
    );
  }

  private async signAccessToken(payload: AccessJwtPayload): Promise<string> {
    return this.jwtService.signAsync(payload, {
      secret: this.secrets.accessSecret,
      expiresIn: this.secrets.accessTtl as never,
    });
  }

  private generateOpaqueRefreshToken(): string {
    return randomBytes(48).toString('base64url');
  }

  private hashRefreshToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  private computeRefreshExpiry(): Date {
    const ttl = this.secrets.refreshTtl.trim();
    const match = /^(\d+)([smhd])$/.exec(ttl);
    const msPerUnit: Record<string, number> = {
      s: 1000,
      m: 60_000,
      h: 3_600_000,
      d: 86_400_000,
    };
    const durationMs = match
      ? Number(match[1]) * msPerUnit[match[2]]
      : 7 * 86_400_000;
    return new Date(Date.now() + durationMs);
  }

  private verifyBootstrapSecretIfConfigured(provided?: string): void {
    const expected = this.config.get('BOOTSTRAP_SECRET', { infer: true });
    if (!expected) {
      return;
    }
    if (!provided) {
      throw new ForbiddenException('Missing x-bootstrap-secret header');
    }
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new ForbiddenException('Invalid bootstrap secret');
    }
  }
}
