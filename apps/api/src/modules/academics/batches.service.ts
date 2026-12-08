import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaClient } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateBatchDto } from './dto/create-batch.dto';
import { EnrollStudentDto, UpdateEnrollmentDto } from './dto/enrollment.dto';
import { ListBatchesQueryDto } from './dto/list-academics-query.dto';
import { UpdateBatchDto } from './dto/update-batch.dto';

const BATCH_SELECT = {
  id: true,
  tenantId: true,
  branchId: true,
  courseId: true,
  facultyProfileId: true,
  code: true,
  name: true,
  timingLabel: true,
  daysOfWeek: true,
  roomOrLab: true,
  startDate: true,
  endDate: true,
  capacity: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  branch: { select: { id: true, code: true, name: true, city: true } },
  course: {
    select: {
      id: true,
      code: true,
      name: true,
      durationLabel: true,
      defaultFee: true,
      status: true,
    },
  },
  facultyProfile: {
    select: {
      id: true,
      employeeCode: true,
      specialization: true,
      isMultiBranchApproved: true,
      user: { select: { id: true, fullName: true, email: true } },
    },
  },
  _count: {
    select: { enrollments: true },
  },
} as const;

type TxClient = Pick<
  PrismaClient,
  'facultyProfile' | 'facultyBranchAssignment' | 'batchEnrollment'
>;

@Injectable()
export class BatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(actor: AuthenticatedUser, query?: ListBatchesQueryDto) {
    const search = query?.search?.trim();

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const batches = await tx.batch.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(query?.branchId ? { branchId: query.branchId } : {}),
            ...(query?.courseId ? { courseId: query.courseId } : {}),
            ...(query?.facultyProfileId
              ? { facultyProfileId: query.facultyProfileId }
              : {}),
            ...(query?.status ? { status: query.status } : {}),
            ...(search
              ? {
                  OR: [
                    { code: { contains: search, mode: 'insensitive' } },
                    { name: { contains: search, mode: 'insensitive' } },
                    { timingLabel: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
          select: BATCH_SELECT,
        });

        const batchIds = batches.map((b) => b.id);
        const activeCounts =
          batchIds.length > 0
            ? await tx.batchEnrollment.groupBy({
                by: ['batchId'],
                where: {
                  tenantId: actor.tenantId,
                  batchId: { in: batchIds },
                  status: 'ACTIVE',
                },
                _count: { _all: true },
              })
            : [];
        const activeMap = new Map(
          activeCounts.map((r) => [r.batchId, r._count._all]),
        );

        return batches.map((b) => ({
          ...b,
          course: { ...b.course, defaultFee: Number(b.course.defaultFee) },
          activeEnrollmentCount: activeMap.get(b.id) ?? 0,
        }));
      },
    );
  }

  async getOne(actor: AuthenticatedUser, batchId: string) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const batch = await tx.batch.findFirst({
          where: { id: batchId, tenantId: actor.tenantId },
          select: {
            ...BATCH_SELECT,
            enrollments: {
              orderBy: { enrolledAt: 'desc' },
              select: {
                id: true,
                enrollmentNumber: true,
                enrolledAt: true,
                feeAgreed: true,
                feePaid: true,
                status: true,
                notes: true,
                studentUser: {
                  select: {
                    id: true,
                    fullName: true,
                    email: true,
                    phone: true,
                    status: true,
                  },
                },
              },
            },
          },
        });
        if (!batch) {
          throw new NotFoundException('Batch not found');
        }
        return {
          ...batch,
          course: {
            ...batch.course,
            defaultFee: Number(batch.course.defaultFee),
          },
          enrollments: batch.enrollments.map((e) => ({
            ...e,
            feeAgreed: Number(e.feeAgreed),
            feePaid: Number(e.feePaid),
          })),
        };
      },
    );
  }

  async create(
    actor: AuthenticatedUser,
    dto: CreateBatchDto,
    ipAddress?: string,
  ) {
    const targetBranchId =
      actor.roleCode === 'SUPER_ADMIN'
        ? (dto.branchId ?? actor.branchId)
        : actor.branchId;

    if (!targetBranchId) {
      throw new BadRequestException('branchId is required');
    }
    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      dto.branchId &&
      dto.branchId !== actor.branchId
    ) {
      throw new ForbiddenException(
        'Cannot create batches outside your assigned branch',
      );
    }

    const start = new Date(dto.startDate);
    const end = new Date(dto.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new BadRequestException('Invalid startDate or endDate');
    }
    if (end < start) {
      throw new BadRequestException('endDate must be on or after startDate');
    }

    const code = dto.code.trim().toUpperCase();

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
        const course = await tx.course.findFirst({
          where: {
            id: dto.courseId,
            tenantId: actor.tenantId,
            status: 'ACTIVE',
          },
          select: { id: true },
        });
        const dup = await tx.batch.findUnique({
          where: {
            tenantId_branchId_code: {
              tenantId: actor.tenantId,
              branchId: targetBranchId,
              code,
            },
          },
          select: { id: true },
        });

        if (!branch) {
          throw new NotFoundException('Active branch not found');
        }
        if (!course) {
          throw new NotFoundException('Active course not found');
        }
        if (dup) {
          throw new ConflictException(
            `Batch code "${code}" already exists in this branch`,
          );
        }

        if (dto.facultyProfileId) {
          await this.validateFacultyForBranch(
            tx,
            actor.tenantId,
            dto.facultyProfileId,
            branch.id,
          );
        }

        const created = await tx.batch.create({
          data: {
            tenantId: actor.tenantId,
            branchId: branch.id,
            courseId: course.id,
            facultyProfileId: dto.facultyProfileId ?? null,
            code,
            name: dto.name.trim(),
            timingLabel: dto.timingLabel.trim(),
            daysOfWeek: [...new Set(dto.daysOfWeek)],
            roomOrLab: dto.roomOrLab?.trim() || null,
            startDate: start,
            endDate: end,
            capacity: dto.capacity,
            status: dto.status ?? 'UPCOMING',
          },
          select: BATCH_SELECT,
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: created.branchId,
          actorUserId: actor.userId,
          action: 'BATCH_CREATED',
          resourceType: 'batch',
          resourceId: created.id,
          metadata: {
            code: created.code,
            courseId: created.courseId,
            facultyProfileId: created.facultyProfileId,
          },
          ipAddress,
        });

        return {
          ...created,
          course: { ...created.course, defaultFee: Number(created.course.defaultFee) },
          activeEnrollmentCount: 0,
        };
      },
    );
  }

  async update(
    actor: AuthenticatedUser,
    batchId: string,
    dto: UpdateBatchDto,
    ipAddress?: string,
  ) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const existing = await tx.batch.findFirst({
          where: { id: batchId, tenantId: actor.tenantId },
          select: {
            id: true,
            branchId: true,
            startDate: true,
            endDate: true,
          },
        });
        if (!existing) {
          throw new NotFoundException('Batch not found');
        }
        if (
          actor.roleCode !== 'SUPER_ADMIN' &&
          existing.branchId !== actor.branchId
        ) {
          throw new ForbiddenException(
            'Cannot modify batches belonging to another branch',
          );
        }

        const nextStart = dto.startDate ? new Date(dto.startDate) : existing.startDate;
        const nextEnd = dto.endDate ? new Date(dto.endDate) : existing.endDate;
        if (nextEnd < nextStart) {
          throw new BadRequestException('endDate must be on or after startDate');
        }

        if (dto.capacity !== undefined) {
          const activeEnrolled = await tx.batchEnrollment.count({
            where: {
              tenantId: actor.tenantId,
              batchId: existing.id,
              status: 'ACTIVE',
            },
          });
          if (dto.capacity < activeEnrolled) {
            throw new BadRequestException(
              `Capacity (${dto.capacity}) cannot be less than active enrolled students (${activeEnrolled})`,
            );
          }
        }

        if (dto.facultyProfileId) {
          await this.validateFacultyForBranch(
            tx,
            actor.tenantId,
            dto.facultyProfileId,
            existing.branchId,
          );
        }

        const updated = await tx.batch.update({
          where: { id: existing.id },
          data: {
            ...(dto.facultyProfileId !== undefined
              ? { facultyProfileId: dto.facultyProfileId }
              : {}),
            ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
            ...(dto.timingLabel !== undefined
              ? { timingLabel: dto.timingLabel.trim() }
              : {}),
            ...(dto.daysOfWeek !== undefined
              ? { daysOfWeek: [...new Set(dto.daysOfWeek)] }
              : {}),
            ...(dto.roomOrLab !== undefined
              ? { roomOrLab: dto.roomOrLab.trim() || null }
              : {}),
            ...(dto.startDate !== undefined ? { startDate: nextStart } : {}),
            ...(dto.endDate !== undefined ? { endDate: nextEnd } : {}),
            ...(dto.capacity !== undefined ? { capacity: dto.capacity } : {}),
            ...(dto.status !== undefined ? { status: dto.status } : {}),
          },
          select: BATCH_SELECT,
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: updated.branchId,
          actorUserId: actor.userId,
          action: 'BATCH_UPDATED',
          resourceType: 'batch',
          resourceId: updated.id,
          metadata: {
            code: updated.code,
            status: updated.status,
            facultyProfileId: updated.facultyProfileId,
          },
          ipAddress,
        });

        return {
          ...updated,
          course: { ...updated.course, defaultFee: Number(updated.course.defaultFee) },
        };
      },
    );
  }

  async enrollStudent(
    actor: AuthenticatedUser,
    batchId: string,
    dto: EnrollStudentDto,
    ipAddress?: string,
  ) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const batch = await tx.batch.findFirst({
          where: { id: batchId, tenantId: actor.tenantId },
          select: {
            id: true,
            branchId: true,
            code: true,
            capacity: true,
            status: true,
            course: { select: { defaultFee: true } },
          },
        });
        if (!batch) {
          throw new NotFoundException('Batch not found');
        }
        if (
          actor.roleCode !== 'SUPER_ADMIN' &&
          batch.branchId !== actor.branchId
        ) {
          throw new ForbiddenException(
            'Cannot enroll students in a batch outside your branch',
          );
        }
        if (batch.status === 'CANCELLED' || batch.status === 'COMPLETED') {
          throw new BadRequestException(
            `Cannot enroll into a ${batch.status} batch`,
          );
        }

        const student = await tx.user.findFirst({
          where: {
            id: dto.studentUserId,
            tenantId: actor.tenantId,
            status: 'ACTIVE',
          },
          select: {
            id: true,
            branchId: true,
            role: { select: { code: true } },
          },
        });
        if (!student) {
          throw new NotFoundException('Active student user not found');
        }
        if (student.role.code !== 'STUDENT') {
          throw new BadRequestException('Selected user does not have STUDENT role');
        }
        if (student.branchId !== batch.branchId) {
          throw new BadRequestException(
            'Student belongs to a different branch than this batch',
          );
        }

        const globalDefaultFee = Number(batch.course.defaultFee);
        const resolvedFeeAgreed =
          dto.feeAgreed !== undefined ? dto.feeAgreed : globalDefaultFee;
        if (
          dto.feeAgreed !== undefined &&
          dto.feeAgreed !== globalDefaultFee &&
          actor.roleCode !== 'SUPER_ADMIN'
        ) {
          throw new ForbiddenException(
            'Only SUPER_ADMIN can customize fee structure beyond the global course fee',
          );
        }

        const feePaid = dto.feePaid ?? 0;
        if (feePaid > resolvedFeeAgreed) {
          throw new BadRequestException('feePaid cannot exceed feeAgreed');
        }

        const dupEnrollment = await tx.batchEnrollment.findUnique({
          where: {
            batchId_studentUserId: {
              batchId: batch.id,
              studentUserId: student.id,
            },
          },
          select: { id: true },
        });
        if (dupEnrollment) {
          throw new ConflictException('Student is already enrolled in this batch');
        }

        const activeCount = await tx.batchEnrollment.count({
          where: {
            tenantId: actor.tenantId,
            batchId: batch.id,
            status: 'ACTIVE',
          },
        });
        if (activeCount >= batch.capacity) {
          throw new BadRequestException(
            `Batch capacity (${batch.capacity}) is full`,
          );
        }

        const enrollmentNumber =
          dto.enrollmentNumber?.trim().toUpperCase() ||
          `ENR-${batch.code.slice(0, 12)}-${Date.now().toString(36).toUpperCase()}`;

        const dupNum = await tx.batchEnrollment.findUnique({
          where: {
            tenantId_enrollmentNumber: {
              tenantId: actor.tenantId,
              enrollmentNumber,
            },
          },
          select: { id: true },
        });
        if (dupNum) {
          throw new ConflictException(
            `Enrollment number "${enrollmentNumber}" already exists`,
          );
        }

        const created = await tx.batchEnrollment.create({
          data: {
            tenantId: actor.tenantId,
            branchId: batch.branchId,
            batchId: batch.id,
            studentUserId: student.id,
            enrollmentNumber,
            feeAgreed: resolvedFeeAgreed,
            feePaid,
            notes: dto.notes?.trim() || null,
          },
          select: {
            id: true,
            enrollmentNumber: true,
            enrolledAt: true,
            feeAgreed: true,
            feePaid: true,
            status: true,
            notes: true,
            studentUser: {
              select: { id: true, fullName: true, email: true, phone: true },
            },
          },
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: batch.branchId,
          actorUserId: actor.userId,
          action: 'BATCH_STUDENT_ENROLLED',
          resourceType: 'batch_enrollment',
          resourceId: created.id,
          metadata: {
            batchId: batch.id,
            studentUserId: student.id,
            enrollmentNumber: created.enrollmentNumber,
            feeAgreed: Number(created.feeAgreed),
          },
          ipAddress,
        });

        return {
          ...created,
          feeAgreed: Number(created.feeAgreed),
          feePaid: Number(created.feePaid),
        };
      },
    );
  }

  async updateEnrollment(
    actor: AuthenticatedUser,
    batchId: string,
    enrollmentId: string,
    dto: UpdateEnrollmentDto,
    ipAddress?: string,
  ) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const enrollment = await tx.batchEnrollment.findFirst({
          where: {
            id: enrollmentId,
            batchId,
            tenantId: actor.tenantId,
          },
          include: {
            batch: { select: { capacity: true } },
          },
        });
        if (!enrollment) {
          throw new NotFoundException('Batch enrollment record not found');
        }
        if (
          actor.roleCode !== 'SUPER_ADMIN' &&
          enrollment.branchId !== actor.branchId
        ) {
          throw new ForbiddenException(
            'Cannot update enrollments outside your branch',
          );
        }

        if (dto.status === 'ACTIVE' && enrollment.status !== 'ACTIVE') {
          const activeCount = await tx.batchEnrollment.count({
            where: {
              tenantId: actor.tenantId,
              batchId,
              status: 'ACTIVE',
            },
          });
          if (activeCount >= enrollment.batch.capacity) {
            throw new BadRequestException(
              'Batch capacity is full; cannot reactivate enrollment',
            );
          }
        }

        const feeAgreedNum = Number(enrollment.feeAgreed);
        if (dto.feePaid !== undefined && dto.feePaid > feeAgreedNum) {
          throw new BadRequestException('feePaid cannot exceed feeAgreed');
        }

        const updated = await tx.batchEnrollment.update({
          where: { id: enrollment.id },
          data: {
            ...(dto.status !== undefined ? { status: dto.status } : {}),
            ...(dto.feePaid !== undefined ? { feePaid: dto.feePaid } : {}),
            ...(dto.notes !== undefined
              ? { notes: dto.notes.trim() || null }
              : {}),
          },
          select: {
            id: true,
            enrollmentNumber: true,
            enrolledAt: true,
            feeAgreed: true,
            feePaid: true,
            status: true,
            notes: true,
            studentUser: {
              select: { id: true, fullName: true, email: true, phone: true },
            },
          },
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: enrollment.branchId,
          actorUserId: actor.userId,
          action: 'BATCH_ENROLLMENT_UPDATED',
          resourceType: 'batch_enrollment',
          resourceId: updated.id,
          metadata: {
            batchId,
            status: updated.status,
            feePaid: Number(updated.feePaid),
          },
          ipAddress,
        });

        return {
          ...updated,
          feeAgreed: Number(updated.feeAgreed),
          feePaid: Number(updated.feePaid),
        };
      },
    );
  }

  async getDashboardSummary(actor: AuthenticatedUser, branchId?: string) {
    const scopedBranchId =
      actor.roleCode === 'SUPER_ADMIN'
        ? branchId
        : (actor.branchId ?? undefined);

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const batches = await tx.batch.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
          },
          select: { id: true, status: true, courseId: true },
        });
        const enrollmentAgg = await tx.batchEnrollment.aggregate({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            status: { in: ['ACTIVE', 'COMPLETED'] },
          },
          _count: { _all: true },
          _sum: { feeAgreed: true, feePaid: true },
        });
        const enrollmentRows = await tx.batchEnrollment.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            status: { in: ['ACTIVE', 'COMPLETED'] },
          },
          select: {
            studentUserId: true,
            batch: {
              select: {
                course: { select: { code: true } },
              },
            },
          },
        });
        const activeCoursesCount = await tx.course.count({
          where: { tenantId: actor.tenantId, status: 'ACTIVE' },
        });

        const uniqueStudents = new Set(
          enrollmentRows.map((r) => r.studentUserId),
        );
        const courseCounts = new Map<string, number>();
        for (const row of enrollmentRows) {
          const code = row.batch.course.code;
          courseCounts.set(code, (courseCounts.get(code) ?? 0) + 1);
        }

        const courseEnrollment = [...courseCounts.entries()]
          .map(([code, count]) => ({ code, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 6);

        return {
          totalStudents: uniqueStudents.size,
          totalEnrollments: enrollmentAgg._count._all,
          feeCollectedTotal: Number(enrollmentAgg._sum.feePaid ?? 0),
          feeAgreedTotal: Number(enrollmentAgg._sum.feeAgreed ?? 0),
          activeCoursesCount,
          totalBatchesCount: batches.length,
          activeBatchesCount: batches.filter(
            (b) => b.status === 'ONGOING' || b.status === 'UPCOMING',
          ).length,
          courseEnrollment,
        };
      },
    );
  }

  async listOpenBatchesForStudent(actor: AuthenticatedUser) {
    if (actor.roleCode !== 'STUDENT' || !actor.branchId) {
      throw new ForbiddenException(
        'Only branch-assigned students can browse self-enrollment batches',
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
        const batches = await tx.batch.findMany({
          where: {
            tenantId: actor.tenantId,
            branchId: actor.branchId!,
            status: { in: ['UPCOMING', 'ONGOING'] },
          },
          orderBy: { startDate: 'asc' },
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
            course: {
              select: {
                id: true,
                code: true,
                name: true,
                durationLabel: true,
                defaultFee: true,
              },
            },
            branch: { select: { id: true, code: true, name: true } },
            enrollments: {
              where: { status: { in: ['ACTIVE', 'COMPLETED'] } },
              select: { studentUserId: true },
            },
          },
        });

        return batches.map((b) => {
          const enrolledCount = b.enrollments.length;
          const alreadyEnrolled = b.enrollments.some(
            (e) => e.studentUserId === actor.userId,
          );
          return {
            id: b.id,
            code: b.code,
            name: b.name,
            timingLabel: b.timingLabel,
            daysOfWeek: b.daysOfWeek,
            startDate: b.startDate,
            endDate: b.endDate,
            capacity: b.capacity,
            enrolledCount,
            seatsLeft: Math.max(0, b.capacity - enrolledCount),
            alreadyEnrolled,
            status: b.status,
            course: {
              ...b.course,
              defaultFee: Number(b.course.defaultFee),
            },
            branch: b.branch,
          };
        });
      },
    );
  }

  async selfEnrollStudent(
    actor: AuthenticatedUser,
    batchId: string,
    ipAddress?: string,
  ) {
    if (actor.roleCode !== 'STUDENT' || !actor.branchId) {
      throw new ForbiddenException(
        'Only branch-assigned students can self-enroll',
      );
    }

    const enrollment = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const batch = await tx.batch.findFirst({
          where: {
            id: batchId,
            tenantId: actor.tenantId,
            branchId: actor.branchId!,
          },
          select: {
            id: true,
            branchId: true,
            code: true,
            name: true,
            capacity: true,
            status: true,
            course: { select: { defaultFee: true, name: true } },
          },
        });
        if (!batch) {
          throw new NotFoundException(
            'Batch not found in your assigned branch',
          );
        }
        if (batch.status === 'CANCELLED' || batch.status === 'COMPLETED') {
          throw new BadRequestException(
            `Cannot self-enroll into a ${batch.status} batch`,
          );
        }

        const existing = await tx.batchEnrollment.findUnique({
          where: {
            batchId_studentUserId: {
              batchId: batch.id,
              studentUserId: actor.userId,
            },
          },
          select: { id: true },
        });
        if (existing) {
          throw new ConflictException(
            'You are already enrolled in this batch',
          );
        }

        const activeCount = await tx.batchEnrollment.count({
          where: {
            tenantId: actor.tenantId,
            batchId: batch.id,
            status: { in: ['ACTIVE', 'COMPLETED'] },
          },
        });
        if (activeCount >= batch.capacity) {
          throw new BadRequestException(
            `Batch "${batch.code}" is already at full capacity`,
          );
        }

        const enrollmentNumber = `ENR-${batch.code.slice(0, 6).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
        const created = await tx.batchEnrollment.create({
          data: {
            tenantId: actor.tenantId,
            branchId: batch.branchId,
            batchId: batch.id,
            studentUserId: actor.userId,
            enrollmentNumber,
            status: 'ACTIVE',
            feeAgreed: batch.course.defaultFee,
            feePaid: 0,
          },
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: batch.branchId,
          actorUserId: actor.userId,
          action: 'STUDENT_SELF_ENROLLED_BATCH',
          resourceType: 'batch_enrollments',
          resourceId: created.id,
          metadata: {
            batchId: batch.id,
            batchCode: batch.code,
            courseName: batch.course.name,
          },
          ipAddress,
        });

        return created;
      },
    );

    return enrollment;
  }

  private async validateFacultyForBranch(
    tx: TxClient,
    tenantId: string,
    facultyProfileId: string,
    branchId: string,
  ) {
    const faculty = await tx.facultyProfile.findFirst({
      where: { id: facultyProfileId, tenantId },
      select: {
        id: true,
        primaryBranchId: true,
        isMultiBranchApproved: true,
        status: true,
      },
    });
    if (!faculty || faculty.status !== 'ACTIVE') {
      throw new NotFoundException('Active faculty profile not found');
    }

    if (faculty.primaryBranchId === branchId) {
      return;
    }

    if (!faculty.isMultiBranchApproved) {
      throw new BadRequestException(
        'Selected faculty is not approved for multi-branch teaching',
      );
    }

    const assignment = await tx.facultyBranchAssignment.findUnique({
      where: {
        facultyProfileId_branchId: {
          facultyProfileId: faculty.id,
          branchId,
        },
      },
      select: { isApproved: true },
    });
    if (!assignment?.isApproved) {
      throw new BadRequestException(
        'Selected faculty is not assigned to this branch',
      );
    }
  }
}
