import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { AccessJwtPayload, RequestWithUser } from './auth.types';
import { IS_PUBLIC_KEY } from './decorators';
import { JwtSecretsProvider } from './jwt-secrets';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly secrets: JwtSecretsProvider,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = this.extractBearerToken(request);
    if (!token) {
      throw new UnauthorizedException('Missing bearer access token');
    }

    let payload: AccessJwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessJwtPayload>(token, {
        secret: this.secrets.accessSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    if (payload.type !== 'access' || !payload.sub || !payload.tenantId) {
      throw new UnauthorizedException('Invalid access token payload');
    }

    const userRecord = await this.prisma.withRlsContext(
      {
        tenantId: payload.tenantId,
        userId: payload.sub,
        branchId: payload.branchId,
        role: payload.roleCode,
      },
      async (tx) =>
        tx.user.findUnique({
          where: { id: payload.sub },
          select: {
            id: true,
            tenantId: true,
            branchId: true,
            roleId: true,
            email: true,
            fullName: true,
            status: true,
            tokenVersion: true,
            tenant: { select: { slug: true, status: true } },
            role: { select: { code: true, permissions: true } },
          },
        }),
    );

    if (
      !userRecord ||
      userRecord.status !== 'ACTIVE' ||
      userRecord.tenant.status !== 'ACTIVE' ||
      userRecord.tokenVersion !== payload.tokenVersion
    ) {
      throw new UnauthorizedException('Session is no longer active');
    }

    request.user = {
      userId: userRecord.id,
      tenantId: userRecord.tenantId,
      tenantSlug: userRecord.tenant.slug,
      branchId: userRecord.branchId,
      roleId: userRecord.roleId,
      roleCode: userRecord.role.code,
      permissions: userRecord.role.permissions,
      tokenVersion: userRecord.tokenVersion,
      email: userRecord.email,
      fullName: userRecord.fullName,
    };

    return true;
  }

  private extractBearerToken(request: RequestWithUser): string | null {
    const authHeader = request.headers.authorization;
    if (!authHeader) {
      return null;
    }
    const [scheme, token] = authHeader.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      return null;
    }
    return token.trim();
  }
}
