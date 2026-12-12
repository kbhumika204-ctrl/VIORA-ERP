import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateUserDto } from './dto/create-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const SAFE_USER_SELECT = {
  id: true,
  tenantId: true,
  branchId: true,
  roleId: true,
  email: true,
  fullName: true,
  phone: true,
  fatherName: true,
  motherName: true,
  parentPhone: true,
  photoObjectKey: true,
  status: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  role: { select: { id: true, code: true, name: true } },
  branch: { select: { id: true, code: true, name: true } },
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(actor: AuthenticatedUser, query?: ListUsersQueryDto) {
    const search = query?.search?.trim();

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const rows = await tx.user.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(query?.branchId ? { branchId: query.branchId } : {}),
            ...(query?.status ? { status: query.status } : {}),
            ...(query?.roleCode
              ? { role: { code: query.roleCode.trim().toUpperCase() } }
              : {}),
            ...(search
              ? {
                  OR: [
                    { fullName: { contains: search, mode: 'insensitive' } },
                    { email: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          orderBy: { createdAt: 'desc' },
          select: SAFE_USER_SELECT,
        });
        return rows.map(({ photoObjectKey, ...u }) => ({
          ...u,
          hasPhoto: Boolean(photoObjectKey),
        }));
      },
    );
  }

  async create(
    actor: AuthenticatedUser,
    dto: CreateUserDto,
    ipAddress?: string,
  ) {
    const email = dto.email.trim().toLowerCase();
    const targetBranchId =
      actor.roleCode === 'SUPER_ADMIN'
        ? (dto.branchId ?? actor.branchId)
        : actor.branchId;

    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      dto.branchId &&
      dto.branchId !== actor.branchId
    ) {
      throw new ForbiddenException(
        'Cannot create users outside your assigned branch',
      );
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const role = await tx.role.findFirst({
          where: { id: dto.roleId, tenantId: actor.tenantId },
          select: { id: true, code: true },
        });
        if (!role) {
          throw new NotFoundException('Role not found in this institute');
        }
        if (role.code === 'SUPER_ADMIN' && actor.roleCode !== 'SUPER_ADMIN') {
          throw new ForbiddenException(
            'Only SUPER_ADMIN can assign the SUPER_ADMIN role',
          );
        }
        if (role.code !== 'SUPER_ADMIN' && !targetBranchId) {
          throw new BadRequestException(
            'branchId is required for non-SUPER_ADMIN users',
          );
        }

        if (targetBranchId) {
          const branch = await tx.branch.findFirst({
            where: {
              id: targetBranchId,
              tenantId: actor.tenantId,
              isActive: true,
            },
            select: { id: true },
          });
          if (!branch) {
            throw new NotFoundException(
              'Active branch not found in this institute',
            );
          }
        }

        const existing = await tx.user.findUnique({
          where: { tenantId_email: { tenantId: actor.tenantId, email } },
          select: { id: true },
        });
        if (existing) {
          throw new ConflictException(
            `User with email "${email}" already exists in this institute`,
          );
        }

        const created = await tx.user.create({
          data: {
            tenantId: actor.tenantId,
            branchId: targetBranchId ?? null,
            roleId: role.id,
            email,
            fullName: dto.fullName.trim(),
            phone: dto.phone?.trim() || null,
            passwordHash,
          },
          select: SAFE_USER_SELECT,
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: created.branchId,
          actorUserId: actor.userId,
          action: 'USER_CREATED',
          resourceType: 'user',
          resourceId: created.id,
          metadata: {
            email: created.email,
            roleCode: created.role.code,
            branchId: created.branchId,
          },
          ipAddress,
        });

        return created;
      },
    );
  }

  async update(
    actor: AuthenticatedUser,
    targetUserId: string,
    dto: UpdateUserDto,
    ipAddress?: string,
  ) {
    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      dto.branchId &&
      dto.branchId !== actor.branchId
    ) {
      throw new ForbiddenException(
        'Only SUPER_ADMIN can reassign users to another branch',
      );
    }

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const target = await tx.user.findFirst({
          where: { id: targetUserId, tenantId: actor.tenantId },
          select: {
            id: true,
            branchId: true,
            roleId: true,
            role: { select: { code: true } },
          },
        });
        if (!target) {
          throw new NotFoundException('User not found');
        }
        if (
          target.role.code === 'SUPER_ADMIN' &&
          actor.roleCode !== 'SUPER_ADMIN'
        ) {
          throw new ForbiddenException(
            'Only SUPER_ADMIN can modify a SUPER_ADMIN user',
          );
        }

        let nextRoleId = target.roleId;
        let nextRoleCode = target.role.code;

        if (dto.roleId && dto.roleId !== target.roleId) {
          if (actor.userId === targetUserId) {
            throw new BadRequestException('Cannot change your own role');
          }
          const newRole = await tx.role.findFirst({
            where: { id: dto.roleId, tenantId: actor.tenantId },
            select: { id: true, code: true },
          });
          if (!newRole) {
            throw new NotFoundException('Role not found in this institute');
          }
          if (
            newRole.code === 'SUPER_ADMIN' &&
            actor.roleCode !== 'SUPER_ADMIN'
          ) {
            throw new ForbiddenException(
              'Only SUPER_ADMIN can assign the SUPER_ADMIN role',
            );
          }
          nextRoleId = newRole.id;
          nextRoleCode = newRole.code;
        }

        let nextBranchId = target.branchId;
        if (dto.branchId !== undefined) {
          const branch = await tx.branch.findFirst({
            where: {
              id: dto.branchId,
              tenantId: actor.tenantId,
              isActive: true,
            },
            select: { id: true },
          });
          if (!branch) {
            throw new NotFoundException(
              'Active branch not found in this institute',
            );
          }
          nextBranchId = branch.id;
        }

        const roleOrBranchChanged =
          nextRoleId !== target.roleId || nextBranchId !== target.branchId;

        const updated = await tx.user.update({
          where: { id: target.id },
          data: {
            ...(dto.fullName !== undefined
              ? { fullName: dto.fullName.trim() }
              : {}),
            ...(dto.phone !== undefined
              ? { phone: dto.phone.trim() || null }
              : {}),
            roleId: nextRoleId,
            branchId: nextBranchId,
            ...(roleOrBranchChanged ? { tokenVersion: { increment: 1 } } : {}),
          },
          select: SAFE_USER_SELECT,
        });

        if (roleOrBranchChanged) {
          await tx.refreshSession.updateMany({
            where: {
              tenantId: actor.tenantId,
              userId: target.id,
              revokedAt: null,
            },
            data: { revokedAt: new Date() },
          });
        }

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: updated.branchId,
          actorUserId: actor.userId,
          action: 'USER_UPDATED',
          resourceType: 'user',
          resourceId: updated.id,
          metadata: {
            roleCode: nextRoleCode,
            branchId: updated.branchId,
          },
          ipAddress,
        });

        return updated;
      },
    );
  }

  async updateStatus(
    actor: AuthenticatedUser,
    targetUserId: string,
    dto: UpdateUserStatusDto,
    ipAddress?: string,
  ) {
    if (actor.userId === targetUserId) {
      throw new BadRequestException('Cannot change your own account status');
    }

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const target = await tx.user.findFirst({
          where: { id: targetUserId, tenantId: actor.tenantId },
          select: {
            id: true,
            branchId: true,
            role: { select: { code: true } },
          },
        });
        if (!target) {
          throw new NotFoundException('User not found');
        }
        if (
          target.role.code === 'SUPER_ADMIN' &&
          actor.roleCode !== 'SUPER_ADMIN'
        ) {
          throw new ForbiddenException(
            'Cannot modify status of a SUPER_ADMIN user',
          );
        }

        const updated = await tx.user.update({
          where: { id: target.id },
          data: {
            status: dto.status,
            ...(dto.status === 'DISABLED'
              ? { tokenVersion: { increment: 1 } }
              : {}),
          },
          select: SAFE_USER_SELECT,
        });

        if (dto.status === 'DISABLED') {
          await tx.refreshSession.updateMany({
            where: {
              tenantId: actor.tenantId,
              userId: target.id,
              revokedAt: null,
            },
            data: { revokedAt: new Date() },
          });
        }

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: updated.branchId,
          actorUserId: actor.userId,
          action: 'USER_STATUS_UPDATED',
          resourceType: 'user',
          resourceId: updated.id,
          metadata: { status: updated.status },
          ipAddress,
        });

        return updated;
      },
    );
  }
}
