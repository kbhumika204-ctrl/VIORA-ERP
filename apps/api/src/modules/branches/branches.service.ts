import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateBranchDto } from './dto/create-branch.dto';
import { UpdateBranchDto } from './dto/update-branch.dto';

export interface BranchMetrics {
  studentCount: number;
  staffCount: number;
  facultyCount: number;
  batchCount: number;
  activeBatchCount: number;
  enrolledStudentCount: number;
  feeAgreedTotal: number;
  feeCollectedTotal: number;
}

const ZERO_METRICS: BranchMetrics = {
  studentCount: 0,
  staffCount: 0,
  facultyCount: 0,
  batchCount: 0,
  activeBatchCount: 0,
  enrolledStudentCount: 0,
  feeAgreedTotal: 0,
  feeCollectedTotal: 0,
};

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(actor: AuthenticatedUser) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        let allowedBranchIds: string[] | null = null;
        if (actor.roleCode !== 'SUPER_ADMIN') {
          const idSet = new Set<string>();
          if (actor.branchId) idSet.add(actor.branchId);
          if (actor.roleCode === 'FACULTY') {
            const faculty = await tx.facultyProfile.findFirst({
              where: { tenantId: actor.tenantId, userId: actor.userId },
              select: {
                isMultiBranchApproved: true,
                branchAssignments: {
                  where: { isApproved: true },
                  select: { branchId: true },
                },
              },
            });
            if (faculty?.isMultiBranchApproved) {
              for (const assignment of faculty.branchAssignments) {
                idSet.add(assignment.branchId);
              }
            }
          }
          allowedBranchIds = [...idSet];
        }

        const branches = await tx.branch.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(allowedBranchIds ? { id: { in: allowedBranchIds } } : {}),
          },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
          select: {
            id: true,
            tenantId: true,
            name: true,
            code: true,
            city: true,
            state: true,
            address: true,
            phone: true,
            email: true,
            isPrimary: true,
            isActive: true,
            createdAt: true,
            updatedAt: true,
          },
        });

        const branchIds = branches.map((b) => b.id);
        if (branchIds.length === 0) return [];

        const metricsMap = new Map<string, BranchMetrics>();
        for (const id of branchIds) {
          metricsMap.set(id, { ...ZERO_METRICS });
        }

        const usersByBranch = await tx.user.findMany({
          where: {
            tenantId: actor.tenantId,
            branchId: { in: branchIds },
            status: 'ACTIVE',
          },
          select: {
            branchId: true,
            role: { select: { code: true } },
          },
        });
        const facultyByBranch = await tx.facultyBranchAssignment.groupBy({
          by: ['branchId'],
          where: {
            tenantId: actor.tenantId,
            branchId: { in: branchIds },
            isApproved: true,
          },
          _count: { _all: true },
        });
        const batches = await tx.batch.findMany({
          where: {
            tenantId: actor.tenantId,
            branchId: { in: branchIds },
          },
          select: { branchId: true, status: true },
        });
        const enrollmentAggs = await tx.batchEnrollment.groupBy({
          by: ['branchId'],
          where: {
            tenantId: actor.tenantId,
            branchId: { in: branchIds },
            status: { in: ['ACTIVE', 'COMPLETED'] },
          },
          _count: { _all: true },
          _sum: { feeAgreed: true, feePaid: true },
        });

        for (const u of usersByBranch) {
          if (!u.branchId) continue;
          const m = metricsMap.get(u.branchId);
          if (!m) continue;
          if (u.role.code === 'STUDENT') m.studentCount += 1;
          else m.staffCount += 1;
        }

        for (const row of facultyByBranch) {
          const m = metricsMap.get(row.branchId);
          if (m) m.facultyCount = row._count._all;
        }

        for (const b of batches) {
          const m = metricsMap.get(b.branchId);
          if (!m) continue;
          m.batchCount += 1;
          if (b.status === 'UPCOMING' || b.status === 'ONGOING') {
            m.activeBatchCount += 1;
          }
        }

        for (const row of enrollmentAggs) {
          const m = metricsMap.get(row.branchId);
          if (!m) continue;
          m.enrolledStudentCount = row._count._all;
          m.feeAgreedTotal = Number(row._sum.feeAgreed ?? 0);
          m.feeCollectedTotal = Number(row._sum.feePaid ?? 0);
        }

        return branches.map((b) => ({
          ...b,
          stats: metricsMap.get(b.id) ?? { ...ZERO_METRICS },
        }));
      },
    );
  }

  async getProfile(actor: AuthenticatedUser, branchId: string) {
    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      actor.branchId &&
      actor.branchId !== branchId
    ) {
      // Allow multi-branch approved faculty to inspect assigned branch profile
      if (actor.roleCode !== 'FACULTY') {
        throw new ForbiddenException('Cannot view a different branch profile');
      }
    }

    const listWithMetrics = await this.list(actor);
    const branchSummary = listWithMetrics.find((b) => b.id === branchId);
    if (!branchSummary) {
      throw new NotFoundException('Branch not found or outside permitted scope');
    }

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const batches = await tx.batch.findMany({
          where: { tenantId: actor.tenantId, branchId },
          orderBy: { startDate: 'desc' },
          select: {
            id: true,
            code: true,
            name: true,
            timingLabel: true,
            daysOfWeek: true,
            startDate: true,
            endDate: true,
            capacity: true,
            status: true,
            course: { select: { id: true, code: true, name: true } },
            facultyProfile: {
              select: {
                id: true,
                employeeCode: true,
                user: { select: { fullName: true } },
              },
            },
            _count: { select: { enrollments: true } },
          },
        });
        const facultyAssignments = await tx.facultyBranchAssignment.findMany({
          where: { tenantId: actor.tenantId, branchId, isApproved: true },
          select: {
            isPrimary: true,
            assignedAt: true,
            facultyProfile: {
              select: {
                id: true,
                employeeCode: true,
                specialization: true,
                status: true,
                isMultiBranchApproved: true,
                user: {
                  select: { id: true, fullName: true, email: true, phone: true },
                },
              },
            },
          },
        });
        const staff = await tx.user.findMany({
          where: {
            tenantId: actor.tenantId,
            branchId,
            role: { code: { not: 'STUDENT' } },
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            status: true,
            role: { select: { id: true, code: true, name: true } },
          },
        });

        return {
          ...branchSummary,
          batches,
          faculty: facultyAssignments.map((a) => ({
            ...a.facultyProfile,
            isPrimaryAssignment: a.isPrimary,
            assignedAt: a.assignedAt,
          })),
          staff,
        };
      },
    );
  }

  async create(
    actor: AuthenticatedUser,
    dto: CreateBranchDto,
    ipAddress?: string,
  ) {
    if (actor.roleCode !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only SUPER_ADMIN can create branches');
    }

    const normalizedCode = dto.code.trim().toUpperCase();

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const existing = await tx.branch.findUnique({
          where: {
            tenantId_code: {
              tenantId: actor.tenantId,
              code: normalizedCode,
            },
          },
          select: { id: true },
        });
        if (existing) {
          throw new ConflictException(
            `Branch with code "${normalizedCode}" already exists`,
          );
        }

        if (dto.isPrimary) {
          await tx.branch.updateMany({
            where: { tenantId: actor.tenantId, isPrimary: true },
            data: { isPrimary: false },
          });
        }

        const branch = await tx.branch.create({
          data: {
            tenantId: actor.tenantId,
            name: dto.name.trim(),
            code: normalizedCode,
            city: dto.city?.trim() || null,
            state: dto.state?.trim() || null,
            address: dto.address?.trim() || null,
            phone: dto.phone?.trim() || null,
            email: dto.email?.trim().toLowerCase() || null,
            isPrimary: dto.isPrimary ?? false,
          },
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: branch.id,
          actorUserId: actor.userId,
          action: 'BRANCH_CREATED',
          resourceType: 'branch',
          resourceId: branch.id,
          metadata: { code: branch.code, name: branch.name },
          ipAddress,
        });

        return { ...branch, stats: { ...ZERO_METRICS } };
      },
    );
  }

  async update(
    actor: AuthenticatedUser,
    branchId: string,
    dto: UpdateBranchDto,
    ipAddress?: string,
  ) {
    if (actor.roleCode !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only SUPER_ADMIN can update branch master settings');
    }

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const existing = await tx.branch.findFirst({
          where: { id: branchId, tenantId: actor.tenantId },
        });
        if (!existing) {
          throw new NotFoundException('Branch not found');
        }
        if (existing.isPrimary && dto.isActive === false) {
          throw new BadRequestException(
            'Cannot deactivate the primary branch of the institute',
          );
        }

        const updated = await tx.branch.update({
          where: { id: existing.id },
          data: {
            ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
            ...(dto.city !== undefined ? { city: dto.city.trim() || null } : {}),
            ...(dto.state !== undefined ? { state: dto.state.trim() || null } : {}),
            ...(dto.address !== undefined ? { address: dto.address.trim() || null } : {}),
            ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
            ...(dto.email !== undefined
              ? { email: dto.email.trim().toLowerCase() || null }
              : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
        });

        const statusChanged =
          dto.isActive !== undefined && dto.isActive !== existing.isActive;

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: updated.id,
          actorUserId: actor.userId,
          action: statusChanged ? 'BRANCH_STATUS_UPDATED' : 'BRANCH_UPDATED',
          resourceType: 'branch',
          resourceId: updated.id,
          metadata: { isActive: updated.isActive, name: updated.name },
          ipAddress,
        });

        return updated;
      },
    );
  }
}
