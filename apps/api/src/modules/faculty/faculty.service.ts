import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AssignFacultyBranchDto } from './dto/assign-faculty-branch.dto';
import { CreateFacultyDto } from './dto/create-faculty.dto';
import { ListFacultyQueryDto } from './dto/list-faculty-query.dto';
import { UpdateFacultyDto } from './dto/update-faculty.dto';

const FACULTY_SELECT = {
  id: true,
  tenantId: true,
  userId: true,
  primaryBranchId: true,
  employeeCode: true,
  specialization: true,
  qualification: true,
  experienceYears: true,
  bio: true,
  isMultiBranchApproved: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      status: true,
    },
  },
  primaryBranch: {
    select: { id: true, code: true, name: true, city: true },
  },
  branchAssignments: {
    orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'asc' }],
    select: {
      id: true,
      branchId: true,
      isPrimary: true,
      isApproved: true,
      assignedAt: true,
      branch: {
        select: { id: true, code: true, name: true, city: true, isActive: true },
      },
    },
  },
  _count: {
    select: { batches: true },
  },
} satisfies Prisma.FacultyProfileSelect;

@Injectable()
export class FacultyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(actor: AuthenticatedUser, query?: ListFacultyQueryDto) {
    const search = query?.search?.trim();

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) =>
        tx.facultyProfile.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(query?.status ? { status: query.status } : {}),
            ...(query?.multiBranchOnly ? { isMultiBranchApproved: true } : {}),
            ...(query?.branchId
              ? {
                  branchAssignments: {
                    some: { branchId: query.branchId, isApproved: true },
                  },
                }
              : {}),
            ...(search
              ? {
                  OR: [
                    { employeeCode: { contains: search, mode: 'insensitive' } },
                    { specialization: { contains: search, mode: 'insensitive' } },
                    { user: { fullName: { contains: search, mode: 'insensitive' } } },
                    { user: { email: { contains: search, mode: 'insensitive' } } },
                  ],
                }
              : {}),
          },
          orderBy: { createdAt: 'desc' },
          select: FACULTY_SELECT,
        }),
    );
  }

  async getOne(actor: AuthenticatedUser, facultyId: string) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const profile = await tx.facultyProfile.findFirst({
          where: { id: facultyId, tenantId: actor.tenantId },
          select: {
            ...FACULTY_SELECT,
            batches: {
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
                branch: { select: { id: true, code: true, name: true } },
                course: { select: { id: true, code: true, name: true } },
                _count: { select: { enrollments: true } },
              },
            },
          },
        });
        if (!profile) {
          throw new NotFoundException('Faculty profile not found');
        }
        return profile;
      },
    );
  }

  async create(
    actor: AuthenticatedUser,
    dto: CreateFacultyDto,
    ipAddress?: string,
  ) {
    const targetBranchId =
      actor.roleCode === 'SUPER_ADMIN'
        ? (dto.primaryBranchId ?? actor.branchId)
        : actor.branchId;

    if (!targetBranchId) {
      throw new BadRequestException('primaryBranchId is required');
    }

    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      dto.primaryBranchId &&
      dto.primaryBranchId !== actor.branchId
    ) {
      throw new ForbiddenException(
        'Cannot create faculty profiles for another branch',
      );
    }

    if (dto.isMultiBranchApproved && actor.roleCode !== 'SUPER_ADMIN') {
      throw new ForbiddenException(
        'Only SUPER_ADMIN can approve multi-branch faculty access',
      );
    }

    const employeeCode = dto.employeeCode.trim().toUpperCase();
    let preHashedPassword: string | null = null;
    if (!dto.userId) {
      if (!dto.fullName?.trim() || !dto.email?.trim() || !dto.password) {
        throw new BadRequestException(
          'Provide either userId or fullName, email, and password to create a faculty account',
        );
      }
      preHashedPassword = await argon2.hash(dto.password, {
        type: argon2.argon2id,
      });
    }

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const branch = await tx.branch.findFirst({
          where: {
            id: targetBranchId,
            tenantId: actor.tenantId,
            isActive: true,
          },
          select: { id: true },
        });
        if (!branch) {
          throw new NotFoundException('Active primary branch not found');
        }

        const dupCode = await tx.facultyProfile.findUnique({
          where: {
            tenantId_employeeCode: {
              tenantId: actor.tenantId,
              employeeCode,
            },
          },
          select: { id: true },
        });
        if (dupCode) {
          throw new ConflictException(
            `Faculty employee code "${employeeCode}" already exists`,
          );
        }

        let resolvedUserId: string;
        if (dto.userId) {
          const existingUser = await tx.user.findFirst({
            where: { id: dto.userId, tenantId: actor.tenantId },
            select: {
              id: true,
              branchId: true,
              role: { select: { code: true } },
            },
          });
          if (!existingUser) {
            throw new NotFoundException('User not found in this institute');
          }
          if (existingUser.role.code !== 'FACULTY') {
            throw new BadRequestException(
              'Linked user must have the FACULTY role',
            );
          }
          if (
            actor.roleCode !== 'SUPER_ADMIN' &&
            existingUser.branchId !== actor.branchId
          ) {
            throw new ForbiddenException(
              'Cannot create profile for a user outside your branch',
            );
          }
          const alreadyHasProfile = await tx.facultyProfile.findUnique({
            where: { userId: existingUser.id },
            select: { id: true },
          });
          if (alreadyHasProfile) {
            throw new ConflictException(
              'A faculty profile already exists for this user',
            );
          }
          resolvedUserId = existingUser.id;
        } else {
          if (!dto.fullName?.trim() || !dto.email?.trim() || !dto.password) {
            throw new BadRequestException(
              'Provide either userId or fullName, email, and password to create a faculty account',
            );
          }
          const normalizedEmail = dto.email.trim().toLowerCase();
          const dupEmail = await tx.user.findUnique({
            where: {
              tenantId_email: { tenantId: actor.tenantId, email: normalizedEmail },
            },
            select: { id: true },
          });
          if (dupEmail) {
            throw new ConflictException(
              `User with email "${normalizedEmail}" already exists`,
            );
          }
          const facultyRole = await tx.role.findUnique({
            where: { tenantId_code: { tenantId: actor.tenantId, code: 'FACULTY' } },
            select: { id: true },
          });
          if (!facultyRole) {
            throw new NotFoundException('System FACULTY role not found');
          }
          const newUser = await tx.user.create({
            data: {
              tenantId: actor.tenantId,
              branchId: branch.id,
              roleId: facultyRole.id,
              email: normalizedEmail,
              fullName: dto.fullName!.trim(),
              phone: dto.phone?.trim() || null,
              passwordHash: preHashedPassword!,
            },
            select: { id: true },
          });
          resolvedUserId = newUser.id;
        }

        const created = await tx.facultyProfile.create({
          data: {
            tenantId: actor.tenantId,
            userId: resolvedUserId,
            primaryBranchId: branch.id,
            employeeCode,
            specialization: dto.specialization.trim(),
            qualification: dto.qualification?.trim() || null,
            experienceYears: dto.experienceYears ?? 0,
            bio: dto.bio?.trim() || null,
            isMultiBranchApproved:
              actor.roleCode === 'SUPER_ADMIN'
                ? (dto.isMultiBranchApproved ?? false)
                : false,
            branchAssignments: {
              create: {
                tenantId: actor.tenantId,
                branchId: branch.id,
                isPrimary: true,
                isApproved: true,
                approvedByUserId: actor.userId,
              },
            },
          },
          select: FACULTY_SELECT,
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: branch.id,
          actorUserId: actor.userId,
          action: 'FACULTY_CREATED',
          resourceType: 'faculty_profile',
          resourceId: created.id,
          metadata: {
            employeeCode: created.employeeCode,
            primaryBranchId: created.primaryBranchId,
            isMultiBranchApproved: created.isMultiBranchApproved,
          },
          ipAddress,
        });

        return created;
      },
    );
  }

  async update(
    actor: AuthenticatedUser,
    facultyId: string,
    dto: UpdateFacultyDto,
    ipAddress?: string,
  ) {
    if (
      dto.isMultiBranchApproved !== undefined &&
      actor.roleCode !== 'SUPER_ADMIN'
    ) {
      throw new ForbiddenException(
        'Only SUPER_ADMIN can approve or revoke multi-branch faculty status',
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
        const existing = await tx.facultyProfile.findFirst({
          where: { id: facultyId, tenantId: actor.tenantId },
          select: { id: true, primaryBranchId: true },
        });
        if (!existing) {
          throw new NotFoundException('Faculty profile not found');
        }
        if (
          actor.roleCode !== 'SUPER_ADMIN' &&
          existing.primaryBranchId !== actor.branchId
        ) {
          throw new ForbiddenException(
            'Only primary branch admin or SUPER_ADMIN can edit this faculty profile',
          );
        }

        const updated = await tx.facultyProfile.update({
          where: { id: existing.id },
          data: {
            ...(dto.specialization !== undefined
              ? { specialization: dto.specialization.trim() }
              : {}),
            ...(dto.qualification !== undefined
              ? { qualification: dto.qualification.trim() || null }
              : {}),
            ...(dto.experienceYears !== undefined
              ? { experienceYears: dto.experienceYears }
              : {}),
            ...(dto.bio !== undefined ? { bio: dto.bio.trim() || null } : {}),
            ...(dto.status !== undefined ? { status: dto.status } : {}),
            ...(dto.isMultiBranchApproved !== undefined
              ? { isMultiBranchApproved: dto.isMultiBranchApproved }
              : {}),
          },
          select: FACULTY_SELECT,
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: updated.primaryBranchId,
          actorUserId: actor.userId,
          action: 'FACULTY_UPDATED',
          resourceType: 'faculty_profile',
          resourceId: updated.id,
          metadata: {
            status: updated.status,
            isMultiBranchApproved: updated.isMultiBranchApproved,
          },
          ipAddress,
        });

        return updated;
      },
    );
  }

  async assignBranch(
    actor: AuthenticatedUser,
    facultyId: string,
    dto: AssignFacultyBranchDto,
    ipAddress?: string,
  ) {
    if (actor.roleCode !== 'SUPER_ADMIN') {
      throw new ForbiddenException(
        'Only SUPER_ADMIN can assign faculty across multiple branches',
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
        const faculty = await tx.facultyProfile.findFirst({
          where: { id: facultyId, tenantId: actor.tenantId },
          select: {
            id: true,
            employeeCode: true,
            isMultiBranchApproved: true,
            status: true,
          },
        });
        if (!faculty) {
          throw new NotFoundException('Faculty profile not found');
        }
        if (!faculty.isMultiBranchApproved) {
          throw new BadRequestException(
            'Faculty multi-branch work must be approved before assigning additional branches',
          );
        }

        const branch = await tx.branch.findFirst({
          where: {
            id: dto.branchId,
            tenantId: actor.tenantId,
            isActive: true,
          },
          select: { id: true, code: true },
        });
        if (!branch) {
          throw new NotFoundException('Active target branch not found');
        }

        const existingAssignment =
          await tx.facultyBranchAssignment.findUnique({
            where: {
              facultyProfileId_branchId: {
                facultyProfileId: faculty.id,
                branchId: branch.id,
              },
            },
            select: { id: true },
          });
        if (existingAssignment) {
          throw new ConflictException(
            `Faculty is already assigned to branch "${branch.code}"`,
          );
        }

        await tx.facultyBranchAssignment.create({
          data: {
            tenantId: actor.tenantId,
            facultyProfileId: faculty.id,
            branchId: branch.id,
            isPrimary: false,
            isApproved: true,
            approvedByUserId: actor.userId,
          },
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: branch.id,
          actorUserId: actor.userId,
          action: 'FACULTY_BRANCH_ASSIGNED',
          resourceType: 'faculty_profile',
          resourceId: faculty.id,
          metadata: {
            employeeCode: faculty.employeeCode,
            branchId: branch.id,
            branchCode: branch.code,
          },
          ipAddress,
        });

        return tx.facultyProfile.findUniqueOrThrow({
          where: { id: faculty.id },
          select: FACULTY_SELECT,
        });
      },
    );
  }

  async removeBranch(
    actor: AuthenticatedUser,
    facultyId: string,
    branchId: string,
    ipAddress?: string,
  ) {
    if (actor.roleCode !== 'SUPER_ADMIN') {
      throw new ForbiddenException(
        'Only SUPER_ADMIN can remove cross-branch faculty assignments',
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
        const assignment = await tx.facultyBranchAssignment.findUnique({
          where: {
            facultyProfileId_branchId: {
              facultyProfileId: facultyId,
              branchId,
            },
          },
          select: { id: true, isPrimary: true },
        });
        if (!assignment) {
          throw new NotFoundException('Faculty branch assignment not found');
        }
        if (assignment.isPrimary) {
          throw new BadRequestException(
            'Cannot remove primary branch assignment',
          );
        }

        await tx.facultyBranchAssignment.delete({
          where: { id: assignment.id },
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId,
          actorUserId: actor.userId,
          action: 'FACULTY_BRANCH_REMOVED',
          resourceType: 'faculty_profile',
          resourceId: facultyId,
          metadata: { branchId },
          ipAddress,
        });

        return tx.facultyProfile.findUniqueOrThrow({
          where: { id: facultyId },
          select: FACULTY_SELECT,
        });
      },
    );
  }
}
