import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService, RecordAuditEntry } from '../audit/audit.service';
import {
  AttendanceDecisionDto,
  ListAttendanceQueryDto,
  RequestAttendanceCorrectionDto,
  SubmitAttendanceSessionDto,
} from './dto/attendance.dto';

function toUtcDateOnly(isoOrDate: string): Date {
  const datePart = isoOrDate.slice(0, 10);
  const parsed = new Date(`${datePart}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException('Invalid sessionDate format');
  }
  return parsed;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isApproverRole(roleCode: string): boolean {
  return roleCode === 'SUPER_ADMIN' || roleCode === 'BRANCH_ADMIN';
}

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private async recordAudit(actor: AuthenticatedUser, entry: RecordAuditEntry) {
    await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        await this.auditService.recordWithClient(tx, entry);
      },
    );
  }

  private assertBranchScope(actor: AuthenticatedUser, branchId?: string) {
    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      branchId &&
      branchId !== actor.branchId
    ) {
      throw new ForbiddenException(
        'Cannot access attendance records outside your permitted branch',
      );
    }
  }

  private async getFacultyProfileIdIfFaculty(
    tx: Parameters<Parameters<PrismaService['withRlsContext']>[1]>[0],
    actor: AuthenticatedUser,
  ): Promise<string | null> {
    if (actor.roleCode !== 'FACULTY') return null;
    const profile = await tx.facultyProfile.findFirst({
      where: { tenantId: actor.tenantId, userId: actor.userId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!profile) {
      throw new ForbiddenException('Active faculty profile not found for user');
    }
    return profile.id;
  }

  async listAssignedBatches(actor: AuthenticatedUser, branchId?: string) {
    this.assertBranchScope(actor, branchId);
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
        const facultyProfileId = await this.getFacultyProfileIdIfFaculty(
          tx,
          actor,
        );

        return tx.batch.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            ...(facultyProfileId ? { facultyProfileId } : {}),
            status: { not: 'CANCELLED' },
          },
          orderBy: [{ startDate: 'desc' }, { code: 'asc' }],
          select: {
            id: true,
            branchId: true,
            courseId: true,
            code: true,
            name: true,
            timingLabel: true,
            daysOfWeek: true,
            roomOrLab: true,
            startDate: true,
            endDate: true,
            capacity: true,
            status: true,
            branch: { select: { id: true, code: true, name: true } },
            course: {
              select: {
                id: true,
                code: true,
                name: true,
                durationLabel: true,
                syllabus: true,
              },
            },
            facultyProfile: {
              select: {
                id: true,
                employeeCode: true,
                user: { select: { id: true, fullName: true } },
              },
            },
            _count: {
              select: {
                enrollments: { where: { status: 'ACTIVE' } },
              },
            },
          },
        });
      },
    );
  }

  async getBatchRoster(actor: AuthenticatedUser, batchId: string) {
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
          select: { id: true, branchId: true, facultyProfileId: true, code: true, name: true },
        });
        if (!batch) {
          throw new NotFoundException('Batch not found');
        }
        this.assertBranchScope(actor, batch.branchId);

        const facultyProfileId = await this.getFacultyProfileIdIfFaculty(
          tx,
          actor,
        );
        if (facultyProfileId && batch.facultyProfileId !== facultyProfileId) {
          throw new ForbiddenException(
            'Faculty can only view students in their assigned batches',
          );
        }

        // Explicitly omit all fee fields (Faculty cannot view fee information)
        return tx.batchEnrollment.findMany({
          where: {
            tenantId: actor.tenantId,
            batchId: batch.id,
            status: 'ACTIVE',
          },
          orderBy: { studentUser: { fullName: 'asc' } },
          select: {
            id: true,
            enrollmentNumber: true,
            enrolledAt: true,
            studentUser: {
              select: {
                id: true,
                fullName: true,
                email: true,
                phone: true,
              },
            },
          },
        });
      },
    );
  }

  async submitSession(
    actor: AuthenticatedUser,
    dto: SubmitAttendanceSessionDto,
    ipAddress?: string,
  ) {
    const requestedDateStr = dto.sessionDate.slice(0, 10);
    const todayStr = getTodayDateString();
    if (requestedDateStr > todayStr) {
      throw new BadRequestException(
        'Cannot mark attendance for a future date',
      );
    }
    const isBackdated = requestedDateStr < todayStr;
    const sessionDate = toUtcDateOnly(requestedDateStr);

    const session = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const batch = await tx.batch.findFirst({
          where: { id: dto.batchId, tenantId: actor.tenantId },
          select: {
            id: true,
            branchId: true,
            facultyProfileId: true,
            status: true,
          },
        });
        if (!batch) {
          throw new NotFoundException('Batch not found');
        }
        this.assertBranchScope(actor, batch.branchId);
        if (batch.status === 'CANCELLED') {
          throw new BadRequestException(
            'Cannot mark attendance for a cancelled batch',
          );
        }

        const facultyProfileId = await this.getFacultyProfileIdIfFaculty(
          tx,
          actor,
        );
        if (facultyProfileId && batch.facultyProfileId !== facultyProfileId) {
          throw new ForbiddenException(
            'Faculty can only mark attendance for assigned batches',
          );
        }

        // Validate every student belongs to this batch (prevents modifying outside students)
        const activeEnrollments = await tx.batchEnrollment.findMany({
          where: {
            tenantId: actor.tenantId,
            batchId: batch.id,
            status: 'ACTIVE',
          },
          select: { studentUserId: true },
        });
        const allowedStudentIds = new Set(
          activeEnrollments.map((e) => e.studentUserId),
        );
        for (const m of dto.marks) {
          if (!allowedStudentIds.has(m.studentUserId)) {
            throw new ForbiddenException(
              `Student ${m.studentUserId} is not actively enrolled in this batch`,
            );
          }
        }

        const existing = await tx.attendanceSession.findUnique({
          where: {
            batchId_sessionDate: {
              batchId: batch.id,
              sessionDate,
            },
          },
          select: { id: true, approvalStatus: true },
        });

        const adminActor = isApproverRole(actor.roleCode);
        const approvalStatus =
          !isBackdated || adminActor ? 'APPROVED' : 'PENDING_APPROVAL';

        if (existing) {
          if (
            isBackdated &&
            existing.approvalStatus === 'APPROVED' &&
            !adminActor
          ) {
            throw new ForbiddenException(
              'Backdated approved sessions require an attendance correction request or admin approval',
            );
          }

          await tx.attendanceSession.update({
            where: { id: existing.id },
            data: {
              topicCovered: dto.topicCovered?.trim() || null,
              notes: dto.notes?.trim() || null,
              markedByUserId: actor.userId,
              isBackdated,
              approvalStatus,
              approvedByUserId: approvalStatus === 'APPROVED' ? actor.userId : null,
              approvedAt: approvalStatus === 'APPROVED' ? new Date() : null,
            },
          });

          for (const mark of dto.marks) {
            await tx.attendanceRecord.upsert({
              where: {
                sessionId_studentUserId: {
                  sessionId: existing.id,
                  studentUserId: mark.studentUserId,
                },
              },
              update: {
                status: mark.status,
                remarks: mark.remarks?.trim() || null,
                markedAt: new Date(),
              },
              create: {
                tenantId: actor.tenantId,
                branchId: batch.branchId,
                sessionId: existing.id,
                batchId: batch.id,
                studentUserId: mark.studentUserId,
                status: mark.status,
                remarks: mark.remarks?.trim() || null,
              },
            });
          }

          return tx.attendanceSession.findUniqueOrThrow({
            where: { id: existing.id },
            include: {
              batch: { select: { id: true, code: true, name: true } },
              records: {
                select: {
                  id: true,
                  studentUserId: true,
                  status: true,
                  remarks: true,
                  studentUser: { select: { id: true, fullName: true } },
                },
              },
            },
          });
        }

        return tx.attendanceSession.create({
          data: {
            tenantId: actor.tenantId,
            branchId: batch.branchId,
            batchId: batch.id,
            markedByUserId: actor.userId,
            approvedByUserId: approvalStatus === 'APPROVED' ? actor.userId : null,
            sessionDate,
            topicCovered: dto.topicCovered?.trim() || null,
            notes: dto.notes?.trim() || null,
            isBackdated,
            approvalStatus,
            approvedAt: approvalStatus === 'APPROVED' ? new Date() : null,
            records: {
              create: dto.marks.map((mark) => ({
                tenantId: actor.tenantId,
                branchId: batch.branchId,
                batchId: batch.id,
                studentUserId: mark.studentUserId,
                status: mark.status,
                remarks: mark.remarks?.trim() || null,
              })),
            },
          },
          include: {
            batch: { select: { id: true, code: true, name: true } },
            records: {
              select: {
                id: true,
                studentUserId: true,
                status: true,
                remarks: true,
                studentUser: { select: { id: true, fullName: true } },
              },
            },
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: session.branchId,
      actorUserId: actor.userId,
      action:
        session.approvalStatus === 'PENDING_APPROVAL'
          ? 'ATTENDANCE_BACKDATED_SUBMITTED'
          : 'ATTENDANCE_SESSION_RECORDED',
      resourceType: 'attendance_sessions',
      resourceId: session.id,
      metadata: {
        batchId: session.batchId,
        sessionDate: requestedDateStr,
        isBackdated: session.isBackdated,
        recordsCount: session.records.length,
      },
      ipAddress,
    });

    return session;
  }

  async listSessions(actor: AuthenticatedUser, query?: ListAttendanceQueryDto) {
    this.assertBranchScope(actor, query?.branchId);
    const scopedBranchId =
      actor.roleCode === 'SUPER_ADMIN'
        ? query?.branchId
        : (actor.branchId ?? undefined);

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const facultyProfileId = await this.getFacultyProfileIdIfFaculty(
          tx,
          actor,
        );

        let dateFilter: Record<string, Date> | undefined;
        if (query?.date) {
          const d = toUtcDateOnly(query.date);
          dateFilter = { equals: d };
        } else if (query?.month && /^\d{4}-\d{2}$/.test(query.month)) {
          const [y, m] = query.month.split('-').map(Number);
          const start = new Date(Date.UTC(y, m - 1, 1));
          const end = new Date(Date.UTC(y, m, 0));
          dateFilter = { gte: start, lte: end };
        }

        return tx.attendanceSession.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            ...(query?.batchId ? { batchId: query.batchId } : {}),
            ...(facultyProfileId ? { batch: { facultyProfileId } } : {}),
            ...(dateFilter ? { sessionDate: dateFilter } : {}),
          },
          orderBy: [{ sessionDate: 'desc' }, { createdAt: 'desc' }],
          select: {
            id: true,
            branchId: true,
            batchId: true,
            sessionDate: true,
            topicCovered: true,
            notes: true,
            isBackdated: true,
            approvalStatus: true,
            rejectionReason: true,
            createdAt: true,
            batch: {
              select: {
                id: true,
                code: true,
                name: true,
                course: { select: { id: true, code: true, name: true } },
              },
            },
            markedBy: { select: { id: true, fullName: true } },
            approvedBy: { select: { id: true, fullName: true } },
            records: {
              orderBy: { studentUser: { fullName: 'asc' } },
              select: {
                id: true,
                studentUserId: true,
                status: true,
                remarks: true,
                studentUser: {
                  select: { id: true, fullName: true, email: true },
                },
              },
            },
          },
        });
      },
    );
  }

  async decideSession(
    actor: AuthenticatedUser,
    sessionId: string,
    dto: AttendanceDecisionDto,
    ipAddress?: string,
  ) {
    if (!isApproverRole(actor.roleCode)) {
      throw new ForbiddenException(
        'Only Super Admin or Branch Manager can approve backdated attendance sessions',
      );
    }

    const updated = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const existing = await tx.attendanceSession.findFirst({
          where: { id: sessionId, tenantId: actor.tenantId },
          select: { id: true, branchId: true, approvalStatus: true },
        });
        if (!existing) {
          throw new NotFoundException('Attendance session not found');
        }
        this.assertBranchScope(actor, existing.branchId);
        if (existing.approvalStatus !== 'PENDING_APPROVAL') {
          throw new ConflictException(
            `Session is already ${existing.approvalStatus}`,
          );
        }

        return tx.attendanceSession.update({
          where: { id: existing.id },
          data: {
            approvalStatus: dto.decision,
            approvedByUserId: actor.userId,
            approvedAt: new Date(),
            rejectionReason:
              dto.decision === 'REJECTED'
                ? dto.rejectionReason?.trim() || 'Backdated attendance rejected'
                : null,
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: updated.branchId,
      actorUserId: actor.userId,
      action:
        dto.decision === 'APPROVED'
          ? 'ATTENDANCE_BACKDATED_APPROVED'
          : 'ATTENDANCE_BACKDATED_REJECTED',
      resourceType: 'attendance_sessions',
      resourceId: updated.id,
      metadata: { decision: dto.decision },
      ipAddress,
    });

    return updated;
  }

  async listCorrections(actor: AuthenticatedUser, branchId?: string) {
    this.assertBranchScope(actor, branchId);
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
        const facultyProfileId = await this.getFacultyProfileIdIfFaculty(
          tx,
          actor,
        );

        return tx.attendanceCorrectionRequest.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            ...(facultyProfileId ? { batch: { facultyProfileId } } : {}),
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            fromStatus: true,
            toStatus: true,
            reason: true,
            status: true,
            rejectionReason: true,
            createdAt: true,
            batch: { select: { id: true, code: true, name: true } },
            session: { select: { id: true, sessionDate: true } },
            studentUser: { select: { id: true, fullName: true } },
            requestedBy: { select: { id: true, fullName: true } },
            approvedBy: { select: { id: true, fullName: true } },
          },
        });
      },
    );
  }

  async requestCorrection(
    actor: AuthenticatedUser,
    dto: RequestAttendanceCorrectionDto,
    ipAddress?: string,
  ) {
    const corr = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const rec = await tx.attendanceRecord.findFirst({
          where: { id: dto.recordId, tenantId: actor.tenantId },
          include: {
            batch: { select: { id: true, branchId: true, facultyProfileId: true } },
          },
        });
        if (!rec) {
          throw new NotFoundException('Attendance record not found');
        }
        this.assertBranchScope(actor, rec.branchId);

        const facultyProfileId = await this.getFacultyProfileIdIfFaculty(
          tx,
          actor,
        );
        if (facultyProfileId && rec.batch.facultyProfileId !== facultyProfileId) {
          throw new ForbiddenException(
            'Faculty can only request corrections for assigned batches',
          );
        }

        if (rec.status === dto.toStatus) {
          throw new BadRequestException(
            `Student is already marked ${dto.toStatus}`,
          );
        }

        const existingPending = await tx.attendanceCorrectionRequest.findFirst({
          where: {
            tenantId: actor.tenantId,
            recordId: rec.id,
            status: 'PENDING',
          },
        });
        if (existingPending) {
          throw new ConflictException(
            'A correction request is already pending for this record',
          );
        }

        return tx.attendanceCorrectionRequest.create({
          data: {
            tenantId: actor.tenantId,
            branchId: rec.branchId,
            sessionId: rec.sessionId,
            recordId: rec.id,
            batchId: rec.batchId,
            studentUserId: rec.studentUserId,
            requestedByUserId: actor.userId,
            fromStatus: rec.status,
            toStatus: dto.toStatus,
            reason: dto.reason.trim(),
            status: 'PENDING',
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: corr.branchId,
      actorUserId: actor.userId,
      action: 'ATTENDANCE_CORRECTION_REQUESTED',
      resourceType: 'attendance_correction_requests',
      resourceId: corr.id,
      metadata: { fromStatus: corr.fromStatus, toStatus: corr.toStatus },
      ipAddress,
    });

    return corr;
  }

  async decideCorrection(
    actor: AuthenticatedUser,
    correctionId: string,
    dto: AttendanceDecisionDto,
    ipAddress?: string,
  ) {
    if (!isApproverRole(actor.roleCode)) {
      throw new ForbiddenException(
        'Only Super Admin or Branch Manager can approve attendance corrections',
      );
    }

    const updated = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const corr = await tx.attendanceCorrectionRequest.findFirst({
          where: { id: correctionId, tenantId: actor.tenantId },
        });
        if (!corr) {
          throw new NotFoundException('Correction request not found');
        }
        this.assertBranchScope(actor, corr.branchId);
        if (corr.status !== 'PENDING') {
          throw new ConflictException(`Correction is already ${corr.status}`);
        }

        if (dto.decision === 'APPROVED') {
          await tx.attendanceRecord.update({
            where: { id: corr.recordId },
            data: { status: corr.toStatus, markedAt: new Date() },
          });
        }

        return tx.attendanceCorrectionRequest.update({
          where: { id: corr.id },
          data: {
            status: dto.decision,
            approvedByUserId: actor.userId,
            approvedAt: new Date(),
            rejectionReason:
              dto.decision === 'REJECTED'
                ? dto.rejectionReason?.trim() || 'Correction request declined'
                : null,
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: updated.branchId,
      actorUserId: actor.userId,
      action:
        dto.decision === 'APPROVED'
          ? 'ATTENDANCE_CORRECTION_APPROVED'
          : 'ATTENDANCE_CORRECTION_REJECTED',
      resourceType: 'attendance_correction_requests',
      resourceId: updated.id,
      metadata: { decision: dto.decision, toStatus: updated.toStatus },
      ipAddress,
    });

    return updated;
  }

  async getReports(actor: AuthenticatedUser, query?: ListAttendanceQueryDto) {
    this.assertBranchScope(actor, query?.branchId);
    const scopedBranchId =
      actor.roleCode === 'SUPER_ADMIN'
        ? query?.branchId
        : (actor.branchId ?? undefined);

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const facultyProfileId = await this.getFacultyProfileIdIfFaculty(
          tx,
          actor,
        );

        let dateFilter: Record<string, Date> | undefined;
        if (query?.month && /^\d{4}-\d{2}$/.test(query.month)) {
          const [y, m] = query.month.split('-').map(Number);
          dateFilter = {
            gte: new Date(Date.UTC(y, m - 1, 1)),
            lte: new Date(Date.UTC(y, m, 0)),
          };
        }

        const records = await tx.attendanceRecord.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            ...(query?.batchId ? { batchId: query.batchId } : {}),
            ...(query?.studentUserId
              ? { studentUserId: query.studentUserId }
              : {}),
            session: {
              approvalStatus: 'APPROVED',
              ...(dateFilter ? { sessionDate: dateFilter } : {}),
            },
            ...(facultyProfileId ? { batch: { facultyProfileId } } : {}),
          },
          select: {
            status: true,
            batchId: true,
            studentUserId: true,
            session: { select: { sessionDate: true } },
            batch: { select: { id: true, code: true, name: true } },
            studentUser: { select: { id: true, fullName: true } },
          },
        });

        let presentCount = 0;
        let absentCount = 0;
        let leaveCount = 0;

        const monthlyMap = new Map<
          string,
          { month: string; present: number; absent: number; leave: number }
        >();
        const batchMap = new Map<
          string,
          {
            batchId: string;
            batchCode: string;
            batchName: string;
            present: number;
            absent: number;
            leave: number;
          }
        >();
        const studentMap = new Map<
          string,
          {
            studentUserId: string;
            studentName: string;
            present: number;
            absent: number;
            leave: number;
          }
        >();

        for (const r of records) {
          if (r.status === 'PRESENT') presentCount += 1;
          else if (r.status === 'ABSENT') absentCount += 1;
          else if (r.status === 'LEAVE') leaveCount += 1;

          const mKey = r.session.sessionDate.toISOString().slice(0, 7);
          const mObj = monthlyMap.get(mKey) ?? {
            month: mKey,
            present: 0,
            absent: 0,
            leave: 0,
          };
          if (r.status === 'PRESENT') mObj.present += 1;
          else if (r.status === 'ABSENT') mObj.absent += 1;
          else mObj.leave += 1;
          monthlyMap.set(mKey, mObj);

          const bObj = batchMap.get(r.batchId) ?? {
            batchId: r.batch.id,
            batchCode: r.batch.code,
            batchName: r.batch.name,
            present: 0,
            absent: 0,
            leave: 0,
          };
          if (r.status === 'PRESENT') bObj.present += 1;
          else if (r.status === 'ABSENT') bObj.absent += 1;
          else bObj.leave += 1;
          batchMap.set(r.batchId, bObj);

          const sObj = studentMap.get(r.studentUserId) ?? {
            studentUserId: r.studentUserId,
            studentName: r.studentUser.fullName,
            present: 0,
            absent: 0,
            leave: 0,
          };
          if (r.status === 'PRESENT') sObj.present += 1;
          else if (r.status === 'ABSENT') sObj.absent += 1;
          else sObj.leave += 1;
          studentMap.set(r.studentUserId, sObj);
        }

        const totalRecords = presentCount + absentCount + leaveCount;
        const attendancePercentage =
          totalRecords > 0
            ? Number(((presentCount / totalRecords) * 100).toFixed(1))
            : 0;

        return {
          presentCount,
          absentCount,
          leaveCount,
          totalRecords,
          attendancePercentage,
          monthlySummary: Array.from(monthlyMap.values())
            .sort((a, b) => a.month.localeCompare(b.month))
            .map((m) => {
              const t = m.present + m.absent + m.leave;
              return {
                ...m,
                total: t,
                attendancePercentage:
                  t > 0 ? Number(((m.present / t) * 100).toFixed(1)) : 0,
              };
            }),
          batchAbsenteeism: Array.from(batchMap.values()).map((b) => {
            const t = b.present + b.absent + b.leave;
            return {
              ...b,
              total: t,
              attendancePercentage:
                t > 0 ? Number(((b.present / t) * 100).toFixed(1)) : 0,
              absenteeismRate:
                t > 0 ? Number(((b.absent / t) * 100).toFixed(1)) : 0,
            };
          }),
          studentSummary: Array.from(studentMap.values()).map((s) => {
            const t = s.present + s.absent + s.leave;
            return {
              ...s,
              total: t,
              attendancePercentage:
                t > 0 ? Number(((s.present / t) * 100).toFixed(1)) : 0,
            };
          }),
        };
      },
    );
  }

  async getMyAttendance(actor: AuthenticatedUser) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const records = await tx.attendanceRecord.findMany({
          where: {
            tenantId: actor.tenantId,
            studentUserId: actor.userId,
            session: { approvalStatus: 'APPROVED' },
          },
          orderBy: { session: { sessionDate: 'desc' } },
          select: {
            id: true,
            status: true,
            remarks: true,
            session: {
              select: {
                id: true,
                sessionDate: true,
                topicCovered: true,
              },
            },
            batch: {
              select: {
                id: true,
                code: true,
                name: true,
                course: { select: { code: true, name: true } },
              },
            },
          },
        });

        let presentCount = 0;
        let absentCount = 0;
        let leaveCount = 0;
        for (const r of records) {
          if (r.status === 'PRESENT') presentCount += 1;
          else if (r.status === 'ABSENT') absentCount += 1;
          else if (r.status === 'LEAVE') leaveCount += 1;
        }
        const total = presentCount + absentCount + leaveCount;

        return {
          presentCount,
          absentCount,
          leaveCount,
          totalRecords: total,
          attendancePercentage:
            total > 0 ? Number(((presentCount / total) * 100).toFixed(1)) : 0,
          records,
        };
      },
    );
  }
}
