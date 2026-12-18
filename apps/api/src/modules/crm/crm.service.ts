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
import { CreateInquiryDto } from './dto/create-inquiry.dto';
import { ListInquiriesQueryDto } from './dto/list-inquiries-query.dto';
import { LogFollowUpDto } from './dto/log-follow-up.dto';
import { UpdateInquiryDto } from './dto/update-inquiry.dto';

export function normalizeInquiryPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 7) {
    throw new BadRequestException(
      'Phone number must contain at least 7 digits',
    );
  }
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function normalizeOptionalText(value?: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function parseOptionalDateOnly(value?: string | null): Date | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException('Invalid demoScheduledDate');
  }
  return parsed;
}

const INQUIRY_SELECT = {
  id: true,
  tenantId: true,
  branchId: true,
  interestedCourseId: true,
  assignedCounselorId: true,
  createdByUserId: true,
  inquiryNumber: true,
  studentName: true,
  phone: true,
  normalizedPhone: true,
  alternatePhone: true,
  email: true,
  areaLocality: true,
  educationStatus: true,
  preferredBatchTiming: true,
  demoScheduled: true,
  demoScheduledDate: true,
  source: true,
  status: true,
  inquiryDate: true,
  nextFollowUpAt: true,
  notes: true,
  outcome: true,
  lostReason: true,
  convertedAt: true,
  createdAt: true,
  updatedAt: true,
  branch: { select: { id: true, code: true, name: true } },
  interestedCourse: {
    select: { id: true, code: true, name: true, defaultFee: true },
  },
  assignedCounselor: {
    select: { id: true, fullName: true, email: true },
  },
  admission: {
    select: { id: true, admissionNumber: true, status: true },
  },
  _count: { select: { followUps: true } },
} as const;

@Injectable()
export class CrmService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listCounselors(actor: AuthenticatedUser, branchId?: string) {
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
      async (tx) =>
        tx.user.findMany({
          where: {
            tenantId: actor.tenantId,
            status: 'ACTIVE',
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            role: {
              code: { in: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'COUNSELOR'] },
            },
          },
          orderBy: { fullName: 'asc' },
          select: {
            id: true,
            fullName: true,
            email: true,
            branchId: true,
            role: { select: { code: true, name: true } },
            branch: { select: { id: true, code: true, name: true } },
          },
        }),
    );
  }

  async getDashboard(actor: AuthenticatedUser, branchId?: string) {
    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      branchId &&
      branchId !== actor.branchId
    ) {
      throw new ForbiddenException(
        'Cannot inspect CRM dashboard metrics for another branch',
      );
    }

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
        const inquiries = await tx.inquiry.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
          },
          select: {
            id: true,
            status: true,
            nextFollowUpAt: true,
            assignedCounselorId: true,
            assignedCounselor: {
              select: { id: true, fullName: true },
            },
          },
        });

        const now = new Date();
        const startOfToday = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          0,
          0,
          0,
          0,
        );
        const endOfToday = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          23,
          59,
          59,
          999,
        );

        let newCount = 0;
        let contactedCount = 0;
        let interestedCount = 0;
        let convertedCount = 0;
        let lostCount = 0;
        let todayFollowUpsCount = 0;
        let overdueFollowUpsCount = 0;

        const counselorMap = new Map<
          string,
          {
            counselorId: string;
            counselorName: string;
            totalAssigned: number;
            contactedCount: number;
            interestedCount: number;
            convertedCount: number;
            lostCount: number;
          }
        >();

        for (const inq of inquiries) {
          if (inq.status === 'NEW') newCount += 1;
          else if (inq.status === 'CONTACTED') contactedCount += 1;
          else if (inq.status === 'INTERESTED') interestedCount += 1;
          else if (inq.status === 'CONVERTED') convertedCount += 1;
          else if (inq.status === 'LOST') lostCount += 1;

          const isOpen =
            inq.status === 'NEW' ||
            inq.status === 'CONTACTED' ||
            inq.status === 'INTERESTED';

          if (isOpen && inq.nextFollowUpAt) {
            if (inq.nextFollowUpAt < startOfToday) {
              overdueFollowUpsCount += 1;
            } else if (
              inq.nextFollowUpAt >= startOfToday &&
              inq.nextFollowUpAt <= endOfToday
            ) {
              if (inq.nextFollowUpAt < now) {
                overdueFollowUpsCount += 1;
              }
              todayFollowUpsCount += 1;
            }
          }

          const cId = inq.assignedCounselor?.id ?? 'UNASSIGNED';
          const cName = inq.assignedCounselor?.fullName ?? 'Unassigned';
          const entry = counselorMap.get(cId) ?? {
            counselorId: cId,
            counselorName: cName,
            totalAssigned: 0,
            contactedCount: 0,
            interestedCount: 0,
            convertedCount: 0,
            lostCount: 0,
          };
          entry.totalAssigned += 1;
          if (inq.status === 'CONTACTED') entry.contactedCount += 1;
          if (inq.status === 'INTERESTED') entry.interestedCount += 1;
          if (inq.status === 'CONVERTED') entry.convertedCount += 1;
          if (inq.status === 'LOST') entry.lostCount += 1;
          counselorMap.set(cId, entry);
        }

        const totalInquiries = inquiries.length;
        const conversionRate =
          totalInquiries > 0
            ? Number(((convertedCount / totalInquiries) * 100).toFixed(1))
            : 0;

        const counselorPerformance = [...counselorMap.values()]
          .map((c) => ({
            ...c,
            conversionRate:
              c.totalAssigned > 0
                ? Number(((c.convertedCount / c.totalAssigned) * 100).toFixed(1))
                : 0,
          }))
          .sort((a, b) => b.totalAssigned - a.totalAssigned);

        return {
          totalInquiries,
          newCount,
          contactedCount,
          interestedCount,
          convertedCount,
          lostCount,
          todayFollowUpsCount,
          overdueFollowUpsCount,
          followUpsDueCount: todayFollowUpsCount + overdueFollowUpsCount,
          conversionRate,
          counselorPerformance,
        };
      },
    );
  }

  async listInquiries(actor: AuthenticatedUser, query?: ListInquiriesQueryDto) {
    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      query?.branchId &&
      query.branchId !== actor.branchId
    ) {
      throw new ForbiddenException('Cannot list inquiries of another branch');
    }

    const search = query?.search?.trim();
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      0,
      0,
      0,
      0,
    );
    const endOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      59,
      59,
      999,
    );

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const rows = await tx.inquiry.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(query?.branchId ? { branchId: query.branchId } : {}),
            ...(query?.status ? { status: query.status } : {}),
            ...(query?.source ? { source: query.source } : {}),
            ...(query?.assignedCounselorId
              ? { assignedCounselorId: query.assignedCounselorId }
              : {}),
            ...(query?.followUpBucket === 'TODAY'
              ? {
                  status: { in: ['NEW', 'CONTACTED', 'INTERESTED'] },
                  nextFollowUpAt: { gte: startOfToday, lte: endOfToday },
                }
              : query?.followUpBucket === 'OVERDUE'
                ? {
                    status: { in: ['NEW', 'CONTACTED', 'INTERESTED'] },
                    nextFollowUpAt: { lt: now },
                  }
                : query?.followUpBucket === 'UPCOMING'
                  ? {
                      status: { in: ['NEW', 'CONTACTED', 'INTERESTED'] },
                      nextFollowUpAt: { gt: endOfToday },
                    }
                  : {}),
            ...(search
              ? {
                  OR: [
                    { studentName: { contains: search, mode: 'insensitive' } },
                    { phone: { contains: search, mode: 'insensitive' } },
                    {
                      alternatePhone: {
                        contains: search,
                        mode: 'insensitive',
                      },
                    },
                    {
                      areaLocality: { contains: search, mode: 'insensitive' },
                    },
                    {
                      inquiryNumber: { contains: search, mode: 'insensitive' },
                    },
                    { notes: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          orderBy: [{ createdAt: 'desc' }],
          select: INQUIRY_SELECT,
        });

        return rows.map((row) => ({
          ...row,
          interestedCourse: row.interestedCourse
            ? {
                ...row.interestedCourse,
                defaultFee: Number(row.interestedCourse.defaultFee),
              }
            : null,
        }));
      },
    );
  }

  async getInquiry(actor: AuthenticatedUser, inquiryId: string) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const inq = await tx.inquiry.findFirst({
          where: { id: inquiryId, tenantId: actor.tenantId },
          select: {
            ...INQUIRY_SELECT,
            followUps: {
              orderBy: { createdAt: 'desc' },
              select: {
                id: true,
                actionType: true,
                fromStatus: true,
                toStatus: true,
                followUpAt: true,
                nextFollowUpAt: true,
                notes: true,
                outcome: true,
                isCompleted: true,
                createdAt: true,
                actorUser: { select: { id: true, fullName: true } },
              },
            },
          },
        });
        if (!inq) {
          throw new NotFoundException('Inquiry not found');
        }
        return {
          ...inq,
          interestedCourse: inq.interestedCourse
            ? {
                ...inq.interestedCourse,
                defaultFee: Number(inq.interestedCourse.defaultFee),
              }
            : null,
        };
      },
    );
  }

  async createInquiry(
    actor: AuthenticatedUser,
    dto: CreateInquiryDto,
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
        'Cannot create inquiries for another branch',
      );
    }

    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      dto.assignedCounselorId &&
      dto.assignedCounselorId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Only SUPER_ADMIN can assign an inquiry to another counselor',
      );
    }

    const normalizedPhone = normalizeInquiryPhone(dto.phone);
    const assignedCounselorId =
      actor.roleCode === 'SUPER_ADMIN'
        ? (dto.assignedCounselorId ?? actor.userId)
        : actor.userId;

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
          select: { id: true, code: true },
        });
        if (!branch) {
          throw new NotFoundException('Active branch not found');
        }

        const dupPhone = await tx.inquiry.findUnique({
          where: {
            tenantId_branchId_normalizedPhone: {
              tenantId: actor.tenantId,
              branchId: branch.id,
              normalizedPhone,
            },
          },
          select: { id: true, inquiryNumber: true, studentName: true },
        });
        if (dupPhone) {
          throw new ConflictException(
            `Duplicate inquiry phone "${dto.phone}" already exists in branch ${branch.code} (${dupPhone.inquiryNumber} - ${dupPhone.studentName})`,
          );
        }

        if (dto.interestedCourseId) {
          const course = await tx.course.findFirst({
            where: { id: dto.interestedCourseId, tenantId: actor.tenantId },
            select: { id: true },
          });
          if (!course) {
            throw new NotFoundException('Interested course not found');
          }
        }

        if (assignedCounselorId) {
          const counselor = await tx.user.findFirst({
            where: {
              id: assignedCounselorId,
              tenantId: actor.tenantId,
              status: 'ACTIVE',
            },
            select: { id: true, branchId: true, role: { select: { code: true } } },
          });
          if (!counselor) {
            throw new NotFoundException('Assigned counselor user not found');
          }
          if (
            counselor.role.code !== 'SUPER_ADMIN' &&
            counselor.branchId !== branch.id
          ) {
            throw new BadRequestException(
              'Counselor must belong to the same branch',
            );
          }
        }

        const inquiryNumber = `INQ-${branch.code.slice(0, 6)}-${Date.now().toString(36).toUpperCase()}`;
        const nextFollowUpAt = dto.nextFollowUpAt
          ? new Date(dto.nextFollowUpAt)
          : null;
        const demoScheduled = Boolean(dto.demoScheduled);
        const demoScheduledDate = demoScheduled
          ? parseOptionalDateOnly(dto.demoScheduledDate)
          : null;

        const created = await tx.inquiry.create({
          data: {
            tenantId: actor.tenantId,
            branchId: branch.id,
            interestedCourseId: dto.interestedCourseId ?? null,
            assignedCounselorId,
            createdByUserId: actor.userId,
            inquiryNumber,
            studentName: dto.studentName.trim(),
            phone: dto.phone.trim(),
            normalizedPhone,
            alternatePhone: normalizeOptionalText(dto.alternatePhone),
            email: dto.email?.trim().toLowerCase() || null,
            areaLocality: normalizeOptionalText(dto.areaLocality),
            educationStatus: normalizeOptionalText(dto.educationStatus),
            preferredBatchTiming: normalizeOptionalText(dto.preferredBatchTiming),
            demoScheduled,
            demoScheduledDate,
            source: dto.source ?? 'WALK_IN',
            status: 'NEW',
            inquiryDate: dto.inquiryDate
              ? new Date(dto.inquiryDate)
              : new Date(),
            nextFollowUpAt,
            notes: dto.notes?.trim() || null,
            outcome: dto.outcome?.trim() || null,
            followUps: {
              create: {
                tenantId: actor.tenantId,
                branchId: branch.id,
                actorUserId: actor.userId,
                actionType: 'CREATED',
                toStatus: 'NEW',
                nextFollowUpAt,
                notes: dto.notes?.trim() || 'Inquiry logged in CRM',
                outcome: dto.outcome?.trim() || null,
              },
            },
          },
          select: INQUIRY_SELECT,
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: branch.id,
          actorUserId: actor.userId,
          action: 'INQUIRY_CREATED',
          resourceType: 'inquiry',
          resourceId: created.id,
          metadata: {
            inquiryNumber: created.inquiryNumber,
            source: created.source,
            assignedCounselorId: created.assignedCounselorId,
          },
          ipAddress,
        });

        return created;
      },
    );
  }

  async updateInquiry(
    actor: AuthenticatedUser,
    inquiryId: string,
    dto: UpdateInquiryDto,
    ipAddress?: string,
  ) {
    if (dto.status === 'CONVERTED') {
      throw new BadRequestException(
        'Use the Convert to Admission workflow to mark an inquiry as CONVERTED',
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
        const existing = await tx.inquiry.findFirst({
          where: { id: inquiryId, tenantId: actor.tenantId },
          select: {
            id: true,
            branchId: true,
            status: true,
            assignedCounselorId: true,
          },
        });
        if (!existing) {
          throw new NotFoundException('Inquiry not found');
        }
        if (
          actor.roleCode !== 'SUPER_ADMIN' &&
          existing.branchId !== actor.branchId
        ) {
          throw new ForbiddenException(
            'Cannot update inquiry outside your permitted branch',
          );
        }
        if (
          existing.status === 'CONVERTED' &&
          dto.status &&
          dto.status !== 'CONVERTED'
        ) {
          throw new BadRequestException(
            'Converted inquiry stage cannot be reverted manually',
          );
        }
        if (
          actor.roleCode !== 'SUPER_ADMIN' &&
          dto.assignedCounselorId !== undefined &&
          dto.assignedCounselorId !== existing.assignedCounselorId
        ) {
          throw new ForbiddenException(
            'Only SUPER_ADMIN can edit or reassign the assigned counselor',
          );
        }

        if (dto.assignedCounselorId) {
          const counselor = await tx.user.findFirst({
            where: {
              id: dto.assignedCounselorId,
              tenantId: actor.tenantId,
              status: 'ACTIVE',
            },
            select: { id: true, branchId: true, role: { select: { code: true } } },
          });
          if (!counselor) {
            throw new NotFoundException('Target counselor not found');
          }
          if (
            counselor.role.code !== 'SUPER_ADMIN' &&
            counselor.branchId !== existing.branchId
          ) {
            throw new BadRequestException(
              'Counselor must belong to the inquiry branch',
            );
          }
        }

        const updated = await tx.inquiry.update({
          where: { id: existing.id },
          data: {
            ...(dto.studentName !== undefined
              ? { studentName: dto.studentName.trim() }
              : {}),
            ...(dto.alternatePhone !== undefined
              ? { alternatePhone: normalizeOptionalText(dto.alternatePhone) }
              : {}),
            ...(dto.email !== undefined
              ? { email: dto.email ? dto.email.trim().toLowerCase() || null : null }
              : {}),
            ...(dto.areaLocality !== undefined
              ? { areaLocality: normalizeOptionalText(dto.areaLocality) }
              : {}),
            ...(dto.educationStatus !== undefined
              ? { educationStatus: normalizeOptionalText(dto.educationStatus) }
              : {}),
            ...(dto.preferredBatchTiming !== undefined
              ? {
                  preferredBatchTiming: normalizeOptionalText(
                    dto.preferredBatchTiming,
                  ),
                }
              : {}),
            ...(dto.demoScheduled !== undefined
              ? {
                  demoScheduled: dto.demoScheduled,
                  ...(dto.demoScheduled === false
                    ? { demoScheduledDate: null }
                    : {}),
                }
              : {}),
            ...(dto.demoScheduledDate !== undefined &&
            dto.demoScheduled !== false
              ? {
                  demoScheduledDate: parseOptionalDateOnly(
                    dto.demoScheduledDate,
                  ),
                }
              : {}),
            ...(dto.interestedCourseId !== undefined
              ? { interestedCourseId: dto.interestedCourseId }
              : {}),
            ...(dto.source !== undefined ? { source: dto.source } : {}),
            ...(dto.status !== undefined ? { status: dto.status } : {}),
            ...(dto.assignedCounselorId !== undefined
              ? { assignedCounselorId: dto.assignedCounselorId }
              : {}),
            ...(dto.nextFollowUpAt !== undefined
              ? {
                  nextFollowUpAt: dto.nextFollowUpAt
                    ? new Date(dto.nextFollowUpAt)
                    : null,
                }
              : {}),
            ...(dto.notes !== undefined
              ? { notes: dto.notes.trim() || null }
              : {}),
            ...(dto.outcome !== undefined
              ? { outcome: dto.outcome.trim() || null }
              : {}),
            ...(dto.lostReason !== undefined
              ? { lostReason: dto.lostReason.trim() || null }
              : {}),
          },
          select: INQUIRY_SELECT,
        });

        const reassigned =
          dto.assignedCounselorId !== undefined &&
          dto.assignedCounselorId !== existing.assignedCounselorId;
        const statusChanged =
          dto.status !== undefined && dto.status !== existing.status;

        if (reassigned || statusChanged) {
          await tx.inquiryFollowUp.create({
            data: {
              tenantId: actor.tenantId,
              branchId: existing.branchId,
              inquiryId: existing.id,
              actorUserId: actor.userId,
              actionType: reassigned ? 'REASSIGNED' : 'STATUS_CHANGED',
              fromStatus: existing.status,
              toStatus: updated.status,
              notes: reassigned
                ? `Counselor reassigned to ${updated.assignedCounselor?.fullName ?? 'Unassigned'}`
                : dto.notes?.trim() ||
                  dto.lostReason?.trim() ||
                  `Stage moved from ${existing.status} to ${updated.status}`,
              outcome: dto.outcome?.trim() || null,
            },
          });
        }

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: existing.branchId,
          actorUserId: actor.userId,
          action: reassigned ? 'INQUIRY_REASSIGNED' : 'INQUIRY_UPDATED',
          resourceType: 'inquiry',
          resourceId: updated.id,
          metadata: {
            status: updated.status,
            assignedCounselorId: updated.assignedCounselorId,
          },
          ipAddress,
        });

        return updated;
      },
    );
  }

  async logFollowUp(
    actor: AuthenticatedUser,
    inquiryId: string,
    dto: LogFollowUpDto,
    ipAddress?: string,
  ) {
    if (dto.nextStatus === 'CONVERTED') {
      throw new BadRequestException(
        'Use the Convert to Admission workflow to convert an inquiry',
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
        const existing = await tx.inquiry.findFirst({
          where: { id: inquiryId, tenantId: actor.tenantId },
          select: { id: true, branchId: true, status: true },
        });
        if (!existing) {
          throw new NotFoundException('Inquiry not found');
        }
        if (
          actor.roleCode !== 'SUPER_ADMIN' &&
          existing.branchId !== actor.branchId
        ) {
          throw new ForbiddenException(
            'Cannot log follow-ups outside your permitted branch',
          );
        }
        if (existing.status === 'CONVERTED') {
          throw new BadRequestException(
            'Inquiry is already converted to an admission',
          );
        }

        const resolvedNextStatus =
          dto.nextStatus ??
          (existing.status === 'NEW' ? 'CONTACTED' : existing.status);

        await tx.inquiryFollowUp.updateMany({
          where: {
            tenantId: actor.tenantId,
            inquiryId: existing.id,
            isCompleted: false,
          },
          data: { isCompleted: true },
        });

        const nextFollowUpDate =
          resolvedNextStatus === 'LOST'
            ? null
            : dto.nextFollowUpAt
              ? new Date(dto.nextFollowUpAt)
              : undefined;

        await tx.inquiryFollowUp.create({
          data: {
            tenantId: actor.tenantId,
            branchId: existing.branchId,
            inquiryId: existing.id,
            actorUserId: actor.userId,
            actionType: 'FOLLOW_UP',
            fromStatus: existing.status,
            toStatus: resolvedNextStatus,
            followUpAt: new Date(),
            nextFollowUpAt:
              nextFollowUpDate === undefined ? null : nextFollowUpDate,
            notes: dto.notes.trim(),
            outcome: dto.outcome?.trim() || null,
            isCompleted: resolvedNextStatus === 'LOST',
          },
        });

        const updated = await tx.inquiry.update({
          where: { id: existing.id },
          data: {
            status: resolvedNextStatus,
            outcome: dto.outcome?.trim() || undefined,
            ...(dto.lostReason !== undefined
              ? { lostReason: dto.lostReason.trim() || null }
              : {}),
            ...(nextFollowUpDate !== undefined
              ? { nextFollowUpAt: nextFollowUpDate }
              : {}),
          },
          select: INQUIRY_SELECT,
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: existing.branchId,
          actorUserId: actor.userId,
          action: 'INQUIRY_FOLLOW_UP_LOGGED',
          resourceType: 'inquiry',
          resourceId: existing.id,
          metadata: {
            fromStatus: existing.status,
            toStatus: resolvedNextStatus,
            outcome: dto.outcome ?? null,
          },
          ipAddress,
        });

        return updated;
      },
    );
  }
}
