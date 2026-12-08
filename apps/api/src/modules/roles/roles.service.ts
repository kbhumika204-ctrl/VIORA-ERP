import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DEFAULT_ROLE_TEMPLATES,
  PERMISSIONS,
  PermissionCode,
} from '@erp/shared';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaClient } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';

const VALID_PERMISSIONS = new Set<string>(Object.values(PERMISSIONS));

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /** Seeds the 6 standard RBAC roles for a newly created tenant in a single batch insert. */
  async seedDefaultRolesForTenant(
    tx: Pick<PrismaClient, 'role'>,
    tenantId: string,
  ) {
    return tx.role.createManyAndReturn({
      data: DEFAULT_ROLE_TEMPLATES.map((template) => ({
        tenantId,
        code: template.code,
        name: template.name,
        description: template.description,
        isSystem: true,
        permissions: [...template.permissions],
      })),
    });
  }

  async list(actor: AuthenticatedUser) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) =>
        tx.role.findMany({
          where: { tenantId: actor.tenantId },
          orderBy: [{ isSystem: 'desc' }, { code: 'asc' }],
          select: {
            id: true,
            tenantId: true,
            code: true,
            name: true,
            description: true,
            isSystem: true,
            permissions: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
    );
  }

  async create(
    actor: AuthenticatedUser,
    dto: CreateRoleDto,
    ipAddress?: string,
  ) {
    const code = dto.code.trim().toUpperCase();
    const permissions = this.validatePermissions(dto.permissions, actor);

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const existing = await tx.role.findUnique({
          where: { tenantId_code: { tenantId: actor.tenantId, code } },
          select: { id: true },
        });
        if (existing) {
          throw new ConflictException(`Role "${code}" already exists`);
        }

        const role = await tx.role.create({
          data: {
            tenantId: actor.tenantId,
            code,
            name: dto.name.trim(),
            description: dto.description?.trim() ?? null,
            isSystem: false,
            permissions,
          },
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: actor.branchId,
          actorUserId: actor.userId,
          action: 'ROLE_CREATED',
          resourceType: 'role',
          resourceId: role.id,
          metadata: { code: role.code, permissions: role.permissions },
          ipAddress,
        });

        return role;
      },
    );
  }

  async update(
    actor: AuthenticatedUser,
    roleId: string,
    dto: UpdateRoleDto,
    ipAddress?: string,
  ) {
    const validatedPermissions = dto.permissions
      ? this.validatePermissions(dto.permissions, actor)
      : undefined;

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const existing = await tx.role.findFirst({
          where: { id: roleId, tenantId: actor.tenantId },
        });
        if (!existing) {
          throw new NotFoundException('Role not found');
        }
        if (existing.code === 'SUPER_ADMIN') {
          throw new ForbiddenException(
            'SUPER_ADMIN system role permissions cannot be modified',
          );
        }

        const updated = await tx.role.update({
          where: { id: existing.id },
          data: {
            ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
            ...(dto.description !== undefined
              ? { description: dto.description.trim() }
              : {}),
            ...(validatedPermissions !== undefined
              ? { permissions: validatedPermissions }
              : {}),
          },
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: actor.branchId,
          actorUserId: actor.userId,
          action: 'ROLE_UPDATED',
          resourceType: 'role',
          resourceId: updated.id,
          metadata: { code: updated.code, permissions: updated.permissions },
          ipAddress,
        });

        return updated;
      },
    );
  }

  private validatePermissions(
    permissions: string[],
    actor: AuthenticatedUser,
  ): PermissionCode[] {
    const unique = [...new Set(permissions.map((p) => p.trim()))];
    for (const perm of unique) {
      if (!VALID_PERMISSIONS.has(perm)) {
        throw new BadRequestException(`Unknown permission code: "${perm}"`);
      }
      if (perm === PERMISSIONS.ALL && actor.roleCode !== 'SUPER_ADMIN') {
        throw new ForbiddenException(
          'Only SUPER_ADMIN can assign wildcard (*) permissions',
        );
      }
    }
    return unique as PermissionCode[];
  }
}
