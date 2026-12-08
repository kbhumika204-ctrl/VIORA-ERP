import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ReportExportQueryDto, ReportFilterQueryDto } from './dto/reports.dto';
import { buildReportPdf } from './report-pdf.util';
import { buildReportXlsx } from './report-xlsx.util';
import type {
  AdmissionsAnalyticsSection,
  AdmissionSourceRow,
  AttendanceAnalyticsSection,
  BatchAttendanceRow,
  BatchProgressRow,
  BranchCollectionRow,
  BranchComparisonRow,
  BranchHighlights,
  CounselorAdmissionRow,
  CourseCollectionRow,
  DailyCollectionPoint,
  EnquiryVsAdmissionPoint,
  ExecutiveOverviewKpis,
  FacultyAnalyticsSection,
  FacultyWorkloadRow,
  FinanceAnalyticsSection,
  MonthlyCollectionPoint,
  PendingDueRow,
  ReportExportJobStatus,
  ReportsOverviewResponse,
  StudentAbsenteeismRow,
  StudentDistributionRow,
  StudentProgressSection,
} from './reports.types';

interface StoredExportJob extends ReportExportJobStatus {
  tenantId: string;
  actorUserId: string;
  buffer: Buffer | null;
  expiresAtMs: number;
}

function paiseToRupeesNumber(paise: bigint): number {
  return Number(paise) / 100;
}

function parseAcademicYearBounds(
  academicYear: string | undefined,
): { start?: Date; end?: Date } {
  if (!academicYear?.trim() || academicYear.trim() === 'ALL') return {};
  const match = /^(\d{4})-(\d{2})$/.exec(academicYear.trim());
  if (!match) {
    throw new BadRequestException(
      `Invalid academicYear format "${academicYear}". Expected YYYY-YY (e.g. 2026-27).`,
    );
  }
  const startYear = Number(match[1]);
  return {
    start: new Date(`${startYear}-04-01T00:00:00.000Z`),
    end: new Date(`${startYear + 1}-03-31T23:59:59.999Z`),
  };
}

function parseDateBound(
  raw: string | undefined,
  endOfDay: boolean,
): Date | undefined {
  if (!raw?.trim()) return undefined;
  const trimmed = raw.trim();
  const d = new Date(
    trimmed.length === 10
      ? `${trimmed}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`
      : trimmed,
  );
  if (Number.isNaN(d.getTime())) {
    throw new BadRequestException(`Invalid date filter: ${raw}`);
  }
  return d;
}

function paginateArray<T>(items: T[], page: number, pageSize: number) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page: safePage,
    pageSize,
    total,
    totalPages,
  };
}

@Injectable()
export class ReportsService {
  private readonly exportJobs = new Map<string, StoredExportJob>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private resolveCapabilities(roleCode: string) {
    switch (roleCode) {
      case 'SUPER_ADMIN':
        return {
          canViewFinance: true,
          canViewAdmissions: true,
          canViewAttendance: true,
          canFilterAllBranches: true,
          scopeDescription: 'All-branch executive analytics',
        };
      case 'BRANCH_ADMIN':
        return {
          canViewFinance: true,
          canViewAdmissions: true,
          canViewAttendance: true,
          canFilterAllBranches: false,
          scopeDescription: 'Authorized branch analytics',
        };
      case 'ACCOUNTANT':
        return {
          canViewFinance: true,
          canViewAdmissions: false,
          canViewAttendance: false,
          canFilterAllBranches: false,
          scopeDescription: 'Authorized branch financial analytics',
        };
      case 'FACULTY':
        return {
          canViewFinance: false,
          canViewAdmissions: false,
          canViewAttendance: true,
          canFilterAllBranches: false,
          scopeDescription: 'Assigned-batch attendance & absenteeism analytics',
        };
      case 'COUNSELOR':
        return {
          canViewFinance: true,
          canViewAdmissions: true,
          canViewAttendance: true,
          canFilterAllBranches: false,
          scopeDescription:
            'Counselor pipeline, branch fee outstanding & overall attendance reports',
        };
      default:
        throw new ForbiddenException(
          'Your role does not have access to Business Intelligence reports',
        );
    }
  }

  private assertScopeFilters(
    actor: AuthenticatedUser,
    query: ReportFilterQueryDto,
  ): {
    scopedBranchId: string | undefined;
    forcedCounselorId: string | undefined;
  } {
    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      query.branchId &&
      query.branchId !== actor.branchId
    ) {
      throw new ForbiddenException(
        'Cannot view analytics for another branch outside your assigned branch',
      );
    }

    const scopedBranchId =
      actor.roleCode === 'SUPER_ADMIN'
        ? query.branchId
        : (actor.branchId ?? undefined);

    if (
      actor.roleCode === 'COUNSELOR' &&
      query.counselorId &&
      query.counselorId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Counselors can only view their own inquiry and admission pipeline reports',
      );
    }

    const forcedCounselorId =
      actor.roleCode === 'COUNSELOR' ? actor.userId : query.counselorId;

    return { scopedBranchId, forcedCounselorId };
  }

  async getOverview(
    actor: AuthenticatedUser,
    query: ReportFilterQueryDto,
    options?: { unpaginated?: boolean },
  ): Promise<ReportsOverviewResponse> {
    const capabilities = this.resolveCapabilities(actor.roleCode);
    const { scopedBranchId, forcedCounselorId } = this.assertScopeFilters(
      actor,
      query,
    );

    const rawDateFrom = parseDateBound(query.dateFrom, false);
    const rawDateTo = parseDateBound(query.dateTo, true);
    if (rawDateFrom && rawDateTo && rawDateFrom > rawDateTo) {
      throw new BadRequestException('dateFrom cannot be after dateTo');
    }

    const ayBounds = parseAcademicYearBounds(query.academicYear);
    const dateFrom =
      rawDateFrom && ayBounds.start
        ? new Date(Math.max(rawDateFrom.getTime(), ayBounds.start.getTime()))
        : (rawDateFrom ?? ayBounds.start);
    const dateTo =
      rawDateTo && ayBounds.end
        ? new Date(Math.min(rawDateTo.getTime(), ayBounds.end.getTime()))
        : (rawDateTo ?? ayBounds.end);

    const compareBranchIds =
      actor.roleCode === 'SUPER_ADMIN' && query.compareBranchIds?.trim()
        ? query.compareBranchIds
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

    const absenteeismPage = query.absenteeismPage ?? 1;
    const absenteeismPageSize = query.absenteeismPageSize ?? 10;
    const duesPage = query.duesPage ?? 1;
    const duesPageSize = query.duesPageSize ?? 10;

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const tenant = await tx.tenant.findUnique({
          where: { id: actor.tenantId },
          select: { name: true },
        });

        // Faculty assigned batches isolation
        let assignedBatchIds: string[] | undefined;
        let actorFacultyProfileId: string | undefined;
        if (actor.roleCode === 'FACULTY') {
          const profile = await tx.facultyProfile.findFirst({
            where: { tenantId: actor.tenantId, userId: actor.userId },
            select: { id: true },
          });
          actorFacultyProfileId = profile?.id;
          if (profile) {
            const facultyBatches = await tx.batch.findMany({
              where: {
                tenantId: actor.tenantId,
                facultyProfileId: profile.id,
                ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
              },
              select: { id: true },
            });
            assignedBatchIds = facultyBatches.map((b) => b.id);
          } else {
            assignedBatchIds = [];
          }

          if (query.batchId && !assignedBatchIds.includes(query.batchId)) {
            throw new ForbiddenException(
              'Faculty can only view reports for assigned batches',
            );
          }
          if (query.facultyId && query.facultyId !== actorFacultyProfileId) {
            throw new ForbiddenException(
              'Faculty can only view their own assigned-batch reports',
            );
          }
        }

        // Filter dropdown options scoped to actor
        const [branches, courses, batches, counselors, facultyList] =
          await Promise.all([
            tx.branch.findMany({
              where: {
                tenantId: actor.tenantId,
                isActive: true,
                ...(scopedBranchId ? { id: scopedBranchId } : {}),
              },
              orderBy: { name: 'asc' },
              select: { id: true, code: true, name: true },
            }),
            tx.course.findMany({
              where: { tenantId: actor.tenantId, status: 'ACTIVE' },
              orderBy: { name: 'asc' },
              select: { id: true, code: true, name: true },
            }),
            tx.batch.findMany({
              where: {
                tenantId: actor.tenantId,
                ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
                ...(query.courseId ? { courseId: query.courseId } : {}),
                ...(assignedBatchIds ? { id: { in: assignedBatchIds } } : {}),
              },
              orderBy: { startDate: 'desc' },
              select: { id: true, code: true, name: true },
            }),
            capabilities.canViewAdmissions
              ? tx.user.findMany({
                  where: {
                    tenantId: actor.tenantId,
                    ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
                    role: {
                      code: { in: ['COUNSELOR', 'BRANCH_ADMIN', 'SUPER_ADMIN'] },
                    },
                    ...(actor.roleCode === 'COUNSELOR'
                      ? { id: actor.userId }
                      : {}),
                  },
                  orderBy: { fullName: 'asc' },
                  select: { id: true, fullName: true },
                })
              : Promise.resolve([]),
            capabilities.canViewAttendance
              ? tx.facultyProfile.findMany({
                  where: {
                    tenantId: actor.tenantId,
                    ...(actorFacultyProfileId
                      ? { id: actorFacultyProfileId }
                      : {}),
                    user: { status: 'ACTIVE' },
                  },
                  include: {
                    user: { select: { fullName: true } },
                  },
                })
              : Promise.resolve([]),
          ]);

        // 1. FINANCE ANALYTICS
        let finance: FinanceAnalyticsSection | null = null;
        if (capabilities.canViewFinance) {
          const paymentDateFilter =
            dateFrom || dateTo
              ? {
                  paymentDate: {
                    ...(dateFrom ? { gte: dateFrom } : {}),
                    ...(dateTo ? { lte: dateTo } : {}),
                  },
                }
              : {};

          const admissionFilter = {
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            ...(query.courseId ? { courseId: query.courseId } : {}),
            ...(query.batchId ? { batchId: query.batchId } : {}),
            ...(forcedCounselorId ? { counselorUserId: forcedCounselorId } : {}),
            ...(query.facultyId
              ? { batch: { facultyProfileId: query.facultyId } }
              : {}),
          };

          const [payments, installments] = await Promise.all([
            tx.feePayment.findMany({
              where: {
                tenantId: actor.tenantId,
                approvalStatus: 'APPROVED',
                ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
                ...paymentDateFilter,
                ...(Object.keys(admissionFilter).length > 0
                  ? { admission: admissionFilter }
                  : {}),
              },
              select: {
                amountPaise: true,
                paymentDate: true,
                branchId: true,
                branch: { select: { id: true, code: true, name: true } },
                admission: {
                  select: {
                    courseId: true,
                    course: { select: { id: true, code: true, name: true } },
                  },
                },
                receipt: { select: { isReversed: true } },
              },
              orderBy: { paymentDate: 'asc' },
            }),
            tx.feeInstallment.findMany({
              where: {
                tenantId: actor.tenantId,
                ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
                admission: {
                  status: { not: 'CANCELLED' },
                  ...admissionFilter,
                },
              },
              select: {
                id: true,
                dueDate: true,
                amountPaise: true,
                paidAmountPaise: true,
                status: true,
                branchId: true,
                branch: { select: { id: true, code: true, name: true } },
                admission: {
                  select: {
                    id: true,
                    admissionNumber: true,
                    studentName: true,
                    phone: true,
                    netFeeTotal: true,
                    courseId: true,
                    course: { select: { id: true, code: true, name: true } },
                    batch: { select: { code: true } },
                  },
                },
              },
              orderBy: { dueDate: 'asc' },
            }),
          ]);

          const now = new Date();
          const startOfToday = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
          );
          const startOfMonth = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
          );

          let totalCollectionPaise = 0n;
          let todayCollectionPaise = 0n;
          let monthlyCollectionPaise = 0n;

          const dailyMap = new Map<
            string,
            { totalPaise: bigint; count: number }
          >();
          const monthlyMap = new Map<
            string,
            { label: string; totalPaise: bigint; count: number }
          >();
          const branchColMap = new Map<
            string,
            {
              branchId: string;
              branchCode: string;
              branchName: string;
              totalPaise: bigint;
              paymentCount: number;
              pendingPaise: bigint;
            }
          >();
          const courseColMap = new Map<
            string,
            {
              courseId: string;
              courseCode: string;
              courseName: string;
              totalPaise: bigint;
              admissionIds: Set<string>;
              pendingPaise: bigint;
            }
          >();

          for (const p of payments) {
            if (p.receipt?.isReversed) continue;
            const amt = p.amountPaise;
            totalCollectionPaise += amt;
            if (p.paymentDate >= startOfToday) {
              todayCollectionPaise += amt;
            }
            if (p.paymentDate >= startOfMonth) {
              monthlyCollectionPaise += amt;
            }

            const dKey = p.paymentDate.toISOString().slice(0, 10);
            const dPrev = dailyMap.get(dKey) ?? { totalPaise: 0n, count: 0 };
            dailyMap.set(dKey, {
              totalPaise: dPrev.totalPaise + amt,
              count: dPrev.count + 1,
            });

            const mKey = `${p.paymentDate.getUTCFullYear()}-${String(p.paymentDate.getUTCMonth() + 1).padStart(2, '0')}`;
            const mLabel = p.paymentDate.toLocaleDateString('en-IN', {
              month: 'short',
              year: 'numeric',
              timeZone: 'UTC',
            });
            const mPrev = monthlyMap.get(mKey) ?? {
              label: mLabel,
              totalPaise: 0n,
              count: 0,
            };
            monthlyMap.set(mKey, {
              label: mLabel,
              totalPaise: mPrev.totalPaise + amt,
              count: mPrev.count + 1,
            });

            const bEntry = branchColMap.get(p.branchId) ?? {
              branchId: p.branch.id,
              branchCode: p.branch.code,
              branchName: p.branch.name,
              totalPaise: 0n,
              paymentCount: 0,
              pendingPaise: 0n,
            };
            bEntry.totalPaise += amt;
            bEntry.paymentCount += 1;
            branchColMap.set(p.branchId, bEntry);

            const cId = p.admission.courseId;
            const cEntry = courseColMap.get(cId) ?? {
              courseId: p.admission.course.id,
              courseCode: p.admission.course.code,
              courseName: p.admission.course.name,
              totalPaise: 0n,
              admissionIds: new Set<string>(),
              pendingPaise: 0n,
            };
            cEntry.totalPaise += amt;
            courseColMap.set(cId, cEntry);
          }

          let pendingFeesPaise = 0n;
          let overdueFeesPaise = 0n;
          let overdueInstallmentsCount = 0;

          const pendingByAdmission = new Map<
            string,
            {
              admissionId: string;
              admissionNumber: string;
              studentName: string;
              phone: string;
              branchCode: string;
              courseName: string;
              batchCode: string;
              netFeePaise: bigint;
              paidPaise: bigint;
              pendingPaise: bigint;
              overdueInstallments: number;
              nextDueDate: string | null;
            }
          >();

          for (const inst of installments) {
            const cId = inst.admission.courseId;
            const cEntry = courseColMap.get(cId) ?? {
              courseId: inst.admission.course.id,
              courseCode: inst.admission.course.code,
              courseName: inst.admission.course.name,
              totalPaise: 0n,
              admissionIds: new Set<string>(),
              pendingPaise: 0n,
            };
            cEntry.admissionIds.add(inst.admission.id);

            const bEntry = branchColMap.get(inst.branchId) ?? {
              branchId: inst.branch.id,
              branchCode: inst.branch.code,
              branchName: inst.branch.name,
              totalPaise: 0n,
              paymentCount: 0,
              pendingPaise: 0n,
            };

            const rem = inst.amountPaise - inst.paidAmountPaise;
            if (rem > 0n) {
              pendingFeesPaise += rem;
              cEntry.pendingPaise += rem;
              bEntry.pendingPaise += rem;

              const isOverdue =
                inst.dueDate < startOfToday || inst.status === 'OVERDUE';
              if (isOverdue) {
                overdueFeesPaise += rem;
                overdueInstallmentsCount += 1;
              }

              const admDue = pendingByAdmission.get(inst.admission.id) ?? {
                admissionId: inst.admission.id,
                admissionNumber: inst.admission.admissionNumber,
                studentName: inst.admission.studentName,
                phone: inst.admission.phone,
                branchCode: inst.branch.code,
                courseName: inst.admission.course.name,
                batchCode: inst.admission.batch.code,
                netFeePaise: BigInt(
                  Math.round(Number(inst.admission.netFeeTotal) * 100),
                ),
                paidPaise: 0n,
                pendingPaise: 0n,
                overdueInstallments: 0,
                nextDueDate: null,
              };
              admDue.paidPaise += inst.paidAmountPaise;
              admDue.pendingPaise += rem;
              if (isOverdue) admDue.overdueInstallments += 1;
              const isoDue = inst.dueDate.toISOString().slice(0, 10);
              if (!admDue.nextDueDate || isoDue < admDue.nextDueDate) {
                admDue.nextDueDate = isoDue;
              }
              pendingByAdmission.set(inst.admission.id, admDue);
            }
            courseColMap.set(cId, cEntry);
            branchColMap.set(inst.branchId, bEntry);
          }

          const dailyCollection: DailyCollectionPoint[] = Array.from(
            dailyMap.entries(),
          )
            .sort(([a], [b]) => a.localeCompare(b))
            .slice(-30)
            .map(([date, val]) => ({
              date,
              label: new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                timeZone: 'UTC',
              }),
              totalPaise: Number(val.totalPaise),
              totalRupees: paiseToRupeesNumber(val.totalPaise),
              paymentCount: val.count,
            }));

          const monthlyCollection: MonthlyCollectionPoint[] = Array.from(
            monthlyMap.entries(),
          )
            .sort(([a], [b]) => a.localeCompare(b))
            .slice(-12)
            .map(([monthKey, val]) => ({
              monthKey,
              label: val.label,
              totalPaise: Number(val.totalPaise),
              totalRupees: paiseToRupeesNumber(val.totalPaise),
              paymentCount: val.count,
            }));

          const branchWiseCollection: BranchCollectionRow[] = Array.from(
            branchColMap.values(),
          )
            .map((b) => ({
              branchId: b.branchId,
              branchCode: b.branchCode,
              branchName: b.branchName,
              totalPaise: Number(b.totalPaise),
              totalRupees: paiseToRupeesNumber(b.totalPaise),
              paymentCount: b.paymentCount,
              pendingPaise: Number(b.pendingPaise),
              pendingRupees: paiseToRupeesNumber(b.pendingPaise),
            }))
            .sort((a, b) => b.totalPaise - a.totalPaise);

          const courseWiseCollection: CourseCollectionRow[] = Array.from(
            courseColMap.values(),
          )
            .map((c) => ({
              courseId: c.courseId,
              courseCode: c.courseCode,
              courseName: c.courseName,
              totalPaise: Number(c.totalPaise),
              totalRupees: paiseToRupeesNumber(c.totalPaise),
              admissionCount: c.admissionIds.size,
              pendingPaise: Number(c.pendingPaise),
              pendingRupees: paiseToRupeesNumber(c.pendingPaise),
            }))
            .sort((a, b) => b.totalPaise - a.totalPaise);

          const allPendingRows: PendingDueRow[] = Array.from(
            pendingByAdmission.values(),
          )
            .map((d) => ({
              admissionId: d.admissionId,
              admissionNumber: d.admissionNumber,
              studentName: d.studentName,
              phone: d.phone,
              branchCode: d.branchCode,
              courseName: d.courseName,
              batchCode: d.batchCode,
              netFeePaise: Number(d.netFeePaise),
              paidPaise: Number(d.paidPaise),
              pendingPaise: Number(d.pendingPaise),
              pendingRupees: paiseToRupeesNumber(d.pendingPaise),
              overdueInstallments: d.overdueInstallments,
              nextDueDate: d.nextDueDate,
            }))
            .sort((a, b) => b.pendingPaise - a.pendingPaise);

          finance = {
            totalCollectionPaise: Number(totalCollectionPaise),
            totalCollectionRupees: paiseToRupeesNumber(totalCollectionPaise),
            todayCollectionPaise: Number(todayCollectionPaise),
            todayCollectionRupees: paiseToRupeesNumber(todayCollectionPaise),
            monthlyCollectionPaise: Number(monthlyCollectionPaise),
            monthlyCollectionRupees: paiseToRupeesNumber(monthlyCollectionPaise),
            pendingFeesPaise: Number(pendingFeesPaise),
            pendingFeesRupees: paiseToRupeesNumber(pendingFeesPaise),
            overdueFeesPaise: Number(overdueFeesPaise),
            overdueFeesRupees: paiseToRupeesNumber(overdueFeesPaise),
            overdueInstallmentsCount,
            dailyCollection,
            monthlyCollection,
            branchWiseCollection,
            courseWiseCollection,
            pendingDues: options?.unpaginated
              ? paginateArray(allPendingRows, 1, Math.max(1, allPendingRows.length))
              : paginateArray(allPendingRows, duesPage, duesPageSize),
          };
        }

        // 2. ADMISSIONS & CRM PIPELINE ANALYTICS
        let admissionsSection: AdmissionsAnalyticsSection | null = null;
        if (capabilities.canViewAdmissions) {
          const inquiryDateFilter =
            dateFrom || dateTo
              ? {
                  inquiryDate: {
                    ...(dateFrom ? { gte: dateFrom } : {}),
                    ...(dateTo ? { lte: dateTo } : {}),
                  },
                }
              : {};
          const admissionDateFilter =
            dateFrom || dateTo
              ? {
                  admissionDate: {
                    ...(dateFrom ? { gte: dateFrom } : {}),
                    ...(dateTo ? { lte: dateTo } : {}),
                  },
                }
              : {};

          const [inquiries, admissions, enrollments] = await Promise.all([
            tx.inquiry.findMany({
              where: {
                tenantId: actor.tenantId,
                ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
                ...(query.courseId
                  ? { interestedCourseId: query.courseId }
                  : {}),
                ...(forcedCounselorId
                  ? {
                      OR: [
                        { assignedCounselorId: forcedCounselorId },
                        { createdByUserId: forcedCounselorId },
                      ],
                    }
                  : {}),
                ...inquiryDateFilter,
              },
              select: {
                id: true,
                branchId: true,
                status: true,
                source: true,
                inquiryDate: true,
                nextFollowUpAt: true,
                assignedCounselorId: true,
                assignedCounselor: { select: { id: true, fullName: true } },
                followUps: {
                  select: { isCompleted: true, actorUserId: true },
                },
              },
            }),
            tx.admission.findMany({
              where: {
                tenantId: actor.tenantId,
                ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
                ...(query.courseId ? { courseId: query.courseId } : {}),
                ...(query.batchId ? { batchId: query.batchId } : {}),
                ...(forcedCounselorId
                  ? { counselorUserId: forcedCounselorId }
                  : {}),
                ...(query.facultyId
                  ? { batch: { facultyProfileId: query.facultyId } }
                  : {}),
                ...admissionDateFilter,
              },
              select: {
                id: true,
                branchId: true,
                status: true,
                admissionDate: true,
                counselorUserId: true,
                counselorUser: { select: { id: true, fullName: true } },
                payments: {
                  where: { approvalStatus: 'APPROVED' },
                  select: {
                    amountPaise: true,
                    receipt: { select: { isReversed: true } },
                  },
                },
                installments: {
                  select: { amountPaise: true, paidAmountPaise: true },
                },
              },
            }),
            tx.batchEnrollment.findMany({
              where: {
                tenantId: actor.tenantId,
                ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
                ...(query.batchId ? { batchId: query.batchId } : {}),
                ...(query.courseId
                  ? { batch: { courseId: query.courseId } }
                  : {}),
                ...(query.facultyId
                  ? { batch: { facultyProfileId: query.facultyId } }
                  : {}),
                ...(forcedCounselorId
                  ? { admission: { counselorUserId: forcedCounselorId } }
                  : {}),
              },
              select: {
                status: true,
                studentUserId: true,
                branchId: true,
                batch: {
                  select: {
                    courseId: true,
                    course: { select: { id: true, code: true, name: true } },
                  },
                },
              },
            }),
          ]);

          const totalInquiries = inquiries.length;
          const statusCounts = {
            NEW: 0,
            CONTACTED: 0,
            INTERESTED: 0,
            CONVERTED: 0,
            LOST: 0,
          };
          const counselorMap = new Map<
            string,
            {
              counselorId: string;
              counselorName: string;
              totalInquiries: number;
              enquiriesHandled: number;
              followUpsCompleted: number;
              pendingFollowUps: number;
              convertedInquiries: number;
              admissionsCount: number;
              feesCollectedPaise: bigint;
              outstandingFeesPaise: bigint;
            }
          >();

          const sourceMap = new Map<
            string,
            { source: string; enquiriesCount: number; convertedCount: number }
          >();
          const monthlyTrendMap = new Map<
            string,
            { label: string; enquiries: number; admissions: number }
          >();
          const yearlyTrendMap = new Map<
            string,
            { label: string; enquiries: number; admissions: number }
          >();

          const nowRef = new Date();
          for (const inq of inquiries) {
            statusCounts[inq.status] += 1;
            const cId = inq.assignedCounselorId ?? 'unassigned';
            const cName = inq.assignedCounselor?.fullName ?? 'Unassigned';
            const entry = counselorMap.get(cId) ?? {
              counselorId: cId,
              counselorName: cName,
              totalInquiries: 0,
              enquiriesHandled: 0,
              followUpsCompleted: 0,
              pendingFollowUps: 0,
              convertedInquiries: 0,
              admissionsCount: 0,
              feesCollectedPaise: 0n,
              outstandingFeesPaise: 0n,
            };
            entry.totalInquiries += 1;
            if (inq.status !== 'NEW' || inq.followUps.length > 0) {
              entry.enquiriesHandled += 1;
            }
            entry.followUpsCompleted += inq.followUps.filter(
              (f) => f.isCompleted,
            ).length;
            if (
              inq.nextFollowUpAt &&
              inq.nextFollowUpAt <= nowRef &&
              inq.status !== 'CONVERTED' &&
              inq.status !== 'LOST'
            ) {
              entry.pendingFollowUps += 1;
            }
            if (inq.status === 'CONVERTED') entry.convertedInquiries += 1;
            counselorMap.set(cId, entry);

            const srcEntry = sourceMap.get(inq.source) ?? {
              source: inq.source,
              enquiriesCount: 0,
              convertedCount: 0,
            };
            srcEntry.enquiriesCount += 1;
            if (inq.status === 'CONVERTED') srcEntry.convertedCount += 1;
            sourceMap.set(inq.source, srcEntry);

            const mKey = `${inq.inquiryDate.getUTCFullYear()}-${String(inq.inquiryDate.getUTCMonth() + 1).padStart(2, '0')}`;
            const mLabel = inq.inquiryDate.toLocaleDateString('en-IN', {
              month: 'short',
              year: 'numeric',
              timeZone: 'UTC',
            });
            const mTrend = monthlyTrendMap.get(mKey) ?? {
              label: mLabel,
              enquiries: 0,
              admissions: 0,
            };
            mTrend.enquiries += 1;
            monthlyTrendMap.set(mKey, mTrend);

            const yKey = String(inq.inquiryDate.getUTCFullYear());
            const yTrend = yearlyTrendMap.get(yKey) ?? {
              label: yKey,
              enquiries: 0,
              admissions: 0,
            };
            yTrend.enquiries += 1;
            yearlyTrendMap.set(yKey, yTrend);
          }

          for (const adm of admissions) {
            const cId = adm.counselorUserId ?? 'direct';
            const cName = adm.counselorUser?.fullName ?? 'Direct / Walk-In';
            const entry = counselorMap.get(cId) ?? {
              counselorId: cId,
              counselorName: cName,
              totalInquiries: 0,
              enquiriesHandled: 0,
              followUpsCompleted: 0,
              pendingFollowUps: 0,
              convertedInquiries: 0,
              admissionsCount: 0,
              feesCollectedPaise: 0n,
              outstandingFeesPaise: 0n,
            };
            entry.admissionsCount += 1;
            for (const p of adm.payments) {
              if (!p.receipt?.isReversed) {
                entry.feesCollectedPaise += p.amountPaise;
              }
            }
            if (adm.status !== 'CANCELLED') {
              for (const inst of adm.installments) {
                const rem = inst.amountPaise - inst.paidAmountPaise;
                if (rem > 0n) entry.outstandingFeesPaise += rem;
              }
            }
            counselorMap.set(cId, entry);

            const mKey = `${adm.admissionDate.getUTCFullYear()}-${String(adm.admissionDate.getUTCMonth() + 1).padStart(2, '0')}`;
            const mLabel = adm.admissionDate.toLocaleDateString('en-IN', {
              month: 'short',
              year: 'numeric',
              timeZone: 'UTC',
            });
            const mTrend = monthlyTrendMap.get(mKey) ?? {
              label: mLabel,
              enquiries: 0,
              admissions: 0,
            };
            mTrend.admissions += 1;
            monthlyTrendMap.set(mKey, mTrend);

            const yKey = String(adm.admissionDate.getUTCFullYear());
            const yTrend = yearlyTrendMap.get(yKey) ?? {
              label: yKey,
              enquiries: 0,
              admissions: 0,
            };
            yTrend.admissions += 1;
            yearlyTrendMap.set(yKey, yTrend);
          }

          const openInquiries =
            statusCounts.NEW + statusCounts.CONTACTED + statusCounts.INTERESTED;
          const convertedInquiries = statusCounts.CONVERTED;
          const lostInquiries = statusCounts.LOST;
          const conversionRatioPct =
            totalInquiries > 0
              ? Number(((convertedInquiries / totalInquiries) * 100).toFixed(1))
              : 0;

          const pct = (count: number) =>
            totalInquiries > 0
              ? Number(((count / totalInquiries) * 100).toFixed(1))
              : 0;

          const reachedContacted =
            statusCounts.CONTACTED +
            statusCounts.INTERESTED +
            statusCounts.CONVERTED;
          const reachedInterested =
            statusCounts.INTERESTED + statusCounts.CONVERTED;

          const funnel = [
            {
              stage: 'NEW',
              label: 'Enquiry (New Leads)',
              count: totalInquiries,
              percentage: pct(totalInquiries),
              dropOffCount: statusCounts.NEW,
            },
            {
              stage: 'CONTACTED',
              label: 'Follow-Up (Contacted)',
              count: reachedContacted,
              percentage: pct(reachedContacted),
              dropOffCount: Math.max(0, totalInquiries - reachedContacted),
            },
            {
              stage: 'INTERESTED',
              label: 'Interested / Counseling',
              count: reachedInterested,
              percentage: pct(reachedInterested),
              dropOffCount: Math.max(0, reachedContacted - reachedInterested),
            },
            {
              stage: 'CONVERTED',
              label: 'Converted Admission',
              count: statusCounts.CONVERTED,
              percentage: pct(statusCounts.CONVERTED),
              dropOffCount: Math.max(
                0,
                reachedInterested - statusCounts.CONVERTED,
              ),
            },
            {
              stage: 'LOST',
              label: 'Lost / Dropped',
              count: statusCounts.LOST,
              percentage: pct(statusCounts.LOST),
              dropOffCount: statusCounts.LOST,
            },
          ];

          const monthlyTrends: EnquiryVsAdmissionPoint[] = Array.from(
            monthlyTrendMap.entries(),
          )
            .sort(([a], [b]) => a.localeCompare(b))
            .slice(-12)
            .map(([periodKey, val]) => ({
              periodKey,
              label: val.label,
              enquiries: val.enquiries,
              admissions: val.admissions,
              conversionPct:
                val.enquiries > 0
                  ? Number(((val.admissions / val.enquiries) * 100).toFixed(1))
                  : 0,
            }));

          const yearlyTrends: EnquiryVsAdmissionPoint[] = Array.from(
            yearlyTrendMap.entries(),
          )
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([periodKey, val]) => ({
              periodKey,
              label: val.label,
              enquiries: val.enquiries,
              admissions: val.admissions,
              conversionPct:
                val.enquiries > 0
                  ? Number(((val.admissions / val.enquiries) * 100).toFixed(1))
                  : 0,
            }));

          const sourceAnalysis: AdmissionSourceRow[] = Array.from(
            sourceMap.values(),
          )
            .map((s) => ({
              source: s.source,
              label: s.source.replace(/_/g, ' '),
              enquiriesCount: s.enquiriesCount,
              convertedCount: s.convertedCount,
              conversionRatePct:
                s.enquiriesCount > 0
                  ? Number(
                      ((s.convertedCount / s.enquiriesCount) * 100).toFixed(1),
                    )
                  : 0,
            }))
            .sort((a, b) => b.enquiriesCount - a.enquiriesCount);

          const counselorWise: CounselorAdmissionRow[] = Array.from(
            counselorMap.values(),
          )
            .map((c) => ({
              counselorId: c.counselorId,
              counselorName: c.counselorName,
              totalInquiries: c.totalInquiries,
              enquiriesHandled: c.enquiriesHandled,
              followUpsCompleted: c.followUpsCompleted,
              pendingFollowUps: c.pendingFollowUps,
              convertedInquiries: c.convertedInquiries,
              admissionsCount: c.admissionsCount,
              conversionRatePct:
                c.totalInquiries > 0
                  ? Number(
                      ((c.convertedInquiries / c.totalInquiries) * 100).toFixed(
                        1,
                      ),
                    )
                  : 0,
              feesCollectedRupees: paiseToRupeesNumber(c.feesCollectedPaise),
              outstandingFeesRupees: paiseToRupeesNumber(c.outstandingFeesPaise),
            }))
            .sort((a, b) => b.admissionsCount - a.admissionsCount);

          const distMap = new Map<
            string,
            {
              courseId: string;
              courseCode: string;
              courseName: string;
              activeStudents: number;
              completedStudents: number;
              droppedStudents: number;
            }
          >();
          for (const enr of enrollments) {
            const c = enr.batch.course;
            const entry = distMap.get(c.id) ?? {
              courseId: c.id,
              courseCode: c.code,
              courseName: c.name,
              activeStudents: 0,
              completedStudents: 0,
              droppedStudents: 0,
            };
            if (enr.status === 'ACTIVE') entry.activeStudents += 1;
            else if (enr.status === 'COMPLETED') entry.completedStudents += 1;
            else if (enr.status === 'DROPPED') entry.droppedStudents += 1;
            distMap.set(c.id, entry);
          }
          const totalEnrolled = enrollments.length;
          const studentDistribution: StudentDistributionRow[] = Array.from(
            distMap.values(),
          )
            .map((d) => {
              const totalStudents =
                d.activeStudents + d.completedStudents + d.droppedStudents;
              return {
                ...d,
                totalStudents,
                sharePct:
                  totalEnrolled > 0
                    ? Number(((totalStudents / totalEnrolled) * 100).toFixed(1))
                    : 0,
              };
            })
            .sort((a, b) => b.totalStudents - a.totalStudents);

          admissionsSection = {
            totalInquiries,
            openInquiries,
            convertedInquiries,
            lostInquiries,
            conversionRatioPct,
            totalAdmissions: admissions.length,
            confirmedAdmissions: admissions.filter(
              (a) => a.status === 'CONFIRMED',
            ).length,
            pendingDocsAdmissions: admissions.filter(
              (a) => a.status === 'PENDING_DOCUMENTS',
            ).length,
            cancelledAdmissions: admissions.filter(
              (a) => a.status === 'CANCELLED',
            ).length,
            funnel,
            monthlyTrends,
            yearlyTrends,
            sourceAnalysis,
            counselorWise,
            studentDistribution,
          };
        }

        // 3. ATTENDANCE & ABSENTEEISM ANALYTICS
        let attendanceSection: AttendanceAnalyticsSection | null = null;
        if (capabilities.canViewAttendance) {
          const sessionDateFilter =
            dateFrom || dateTo
              ? {
                  sessionDate: {
                    ...(dateFrom ? { gte: dateFrom } : {}),
                    ...(dateTo ? { lte: dateTo } : {}),
                  },
                }
              : {};

          const sessions = await tx.attendanceSession.findMany({
            where: {
              tenantId: actor.tenantId,
              approvalStatus: 'APPROVED',
              ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
              ...(query.batchId ? { batchId: query.batchId } : {}),
              ...(assignedBatchIds
                ? { batchId: { in: assignedBatchIds } }
                : {}),
              ...(query.courseId || query.facultyId
                ? {
                    batch: {
                      ...(query.courseId ? { courseId: query.courseId } : {}),
                      ...(query.facultyId
                        ? { facultyProfileId: query.facultyId }
                        : {}),
                    },
                  }
                : {}),
              ...sessionDateFilter,
            },
            select: {
              id: true,
              batchId: true,
              branch: { select: { code: true } },
              batch: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  course: { select: { name: true } },
                  facultyProfile: {
                    select: { user: { select: { fullName: true } } },
                  },
                },
              },
              records: {
                select: {
                  studentUserId: true,
                  status: true,
                  studentUser: { select: { fullName: true, email: true } },
                },
              },
            },
          });

          let presentCount = 0;
          let absentCount = 0;
          let leaveCount = 0;

          const batchAttMap = new Map<
            string,
            {
              batchId: string;
              batchCode: string;
              batchName: string;
              courseName: string;
              branchCode: string;
              facultyName: string;
              sessionsCount: number;
              presentCount: number;
              absentCount: number;
              leaveCount: number;
            }
          >();

          const studentAbsMap = new Map<
            string,
            {
              studentUserId: string;
              studentName: string;
              email: string;
              batchCode: string;
              batchName: string;
              branchCode: string;
              presentCount: number;
              absentCount: number;
              leaveCount: number;
            }
          >();

          for (const sess of sessions) {
            const bEntry = batchAttMap.get(sess.batchId) ?? {
              batchId: sess.batch.id,
              batchCode: sess.batch.code,
              batchName: sess.batch.name,
              courseName: sess.batch.course.name,
              branchCode: sess.branch.code,
              facultyName:
                sess.batch.facultyProfile?.user.fullName ?? 'Unassigned',
              sessionsCount: 0,
              presentCount: 0,
              absentCount: 0,
              leaveCount: 0,
            };
            bEntry.sessionsCount += 1;

            for (const rec of sess.records) {
              if (rec.status === 'PRESENT') {
                presentCount += 1;
                bEntry.presentCount += 1;
              } else if (rec.status === 'ABSENT') {
                absentCount += 1;
                bEntry.absentCount += 1;
              } else {
                leaveCount += 1;
                bEntry.leaveCount += 1;
              }

              const stuKey = `${rec.studentUserId}:${sess.batchId}`;
              const sEntry = studentAbsMap.get(stuKey) ?? {
                studentUserId: rec.studentUserId,
                studentName: rec.studentUser.fullName,
                email: rec.studentUser.email,
                batchCode: sess.batch.code,
                batchName: sess.batch.name,
                branchCode: sess.branch.code,
                presentCount: 0,
                absentCount: 0,
                leaveCount: 0,
              };
              if (rec.status === 'PRESENT') sEntry.presentCount += 1;
              else if (rec.status === 'ABSENT') sEntry.absentCount += 1;
              else sEntry.leaveCount += 1;
              studentAbsMap.set(stuKey, sEntry);
            }

            batchAttMap.set(sess.batchId, bEntry);
          }

          const totalMarkedRecords = presentCount + absentCount + leaveCount;
          const overallAttendancePct =
            totalMarkedRecords > 0
              ? Number(((presentCount / totalMarkedRecords) * 100).toFixed(1))
              : 0;

          const batchWise: BatchAttendanceRow[] = Array.from(
            batchAttMap.values(),
          )
            .map((b) => {
              const total = b.presentCount + b.absentCount + b.leaveCount;
              return {
                ...b,
                attendanceRatePct:
                  total > 0
                    ? Number(((b.presentCount / total) * 100).toFixed(1))
                    : 0,
              };
            })
            .sort((a, b) => a.attendanceRatePct - b.attendanceRatePct);

          const allAbsenteeismRows: StudentAbsenteeismRow[] = Array.from(
            studentAbsMap.values(),
          )
            .map((s) => {
              const totalSessions =
                s.presentCount + s.absentCount + s.leaveCount;
              return {
                ...s,
                totalSessions,
                absenteeismRatePct:
                  totalSessions > 0
                    ? Number(((s.absentCount / totalSessions) * 100).toFixed(1))
                    : 0,
              };
            })
            .sort((a, b) => b.absenteeismRatePct - a.absenteeismRatePct);

          attendanceSection = {
            totalSessions: sessions.length,
            totalMarkedRecords,
            presentCount,
            absentCount,
            leaveCount,
            overallAttendancePct,
            batchWise,
            studentAbsenteeism: options?.unpaginated
              ? paginateArray(
                  allAbsenteeismRows,
                  1,
                  Math.max(1, allAbsenteeismRows.length),
                )
              : paginateArray(
                  allAbsenteeismRows,
                  absenteeismPage,
                  absenteeismPageSize,
                ),
          };
        }

        // 4. FACULTY & STUDENT PROGRESS ANALYTICS (SUPER_ADMIN, BRANCH_ADMIN, FACULTY)
        let facultyAnalytics: FacultyAnalyticsSection | null = null;
        let studentProgress: StudentProgressSection | null = null;

        if (
          ['SUPER_ADMIN', 'BRANCH_ADMIN', 'FACULTY'].includes(actor.roleCode)
        ) {
          const [faculties, batchRows] = await Promise.all([
            tx.facultyProfile.findMany({
              where: {
                tenantId: actor.tenantId,
                status: 'ACTIVE',
                ...(actorFacultyProfileId ? { id: actorFacultyProfileId } : {}),
                ...(query.facultyId ? { id: query.facultyId } : {}),
              },
              select: {
                id: true,
                specialization: true,
                primaryBranch: { select: { code: true } },
                user: { select: { fullName: true } },
              },
            }),
            tx.batch.findMany({
              where: {
                tenantId: actor.tenantId,
                status: { not: 'CANCELLED' },
                ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
                ...(query.courseId ? { courseId: query.courseId } : {}),
                ...(query.batchId ? { id: query.batchId } : {}),
                ...(assignedBatchIds ? { id: { in: assignedBatchIds } } : {}),
                ...(query.facultyId ? { facultyProfileId: query.facultyId } : {}),
              },
              select: {
                id: true,
                code: true,
                name: true,
                facultyProfileId: true,
                branch: { select: { code: true } },
                course: { select: { name: true } },
                enrollments: {
                  where: { status: 'ACTIVE' },
                  select: { studentUserId: true },
                },
                syllabusProgress: {
                  select: {
                    isCompleted: true,
                    plannedHours: true,
                    completedHours: true,
                  },
                },
              },
            }),
          ]);

          const batchAttLookup = new Map<string, number>();
          for (const ba of attendanceSection?.batchWise ?? []) {
            batchAttLookup.set(ba.batchId, ba.attendanceRatePct);
          }

          const batchProgress: BatchProgressRow[] = batchRows.map((b) => {
            const totalMods = b.syllabusProgress.length;
            const completedMods = b.syllabusProgress.filter(
              (m) => m.isCompleted,
            ).length;
            const courseCompletionPct =
              totalMods > 0
                ? Number(((completedMods / totalMods) * 100).toFixed(1))
                : 0;
            return {
              batchId: b.id,
              batchCode: b.code,
              batchName: b.name,
              courseName: b.course.name,
              branchCode: b.branch.code,
              activeStudents: b.enrollments.length,
              syllabusModulesTotal: totalMods,
              syllabusModulesCompleted: completedMods,
              courseCompletionPct,
              attendanceRatePct: batchAttLookup.get(b.id) ?? 0,
            };
          });

          const facultyWorkload: FacultyWorkloadRow[] = faculties.map((f) => {
            const fBatches = batchRows.filter(
              (b) => b.facultyProfileId === f.id,
            );
            const activeStu = fBatches.reduce(
              (acc, b) => acc + b.enrollments.length,
              0,
            );
            let totalPlannedHours = 0;
            let totalCompletedHours = 0;
            let totalMods = 0;
            let completedMods = 0;
            for (const b of fBatches) {
              for (const m of b.syllabusProgress) {
                totalMods += 1;
                if (m.isCompleted) completedMods += 1;
                totalPlannedHours += m.plannedHours;
                totalCompletedHours += m.completedHours;
              }
            }
            const attVals = fBatches
              .map((b) => batchAttLookup.get(b.id))
              .filter((v): v is number => typeof v === 'number');
            const avgAtt =
              attVals.length > 0
                ? Number(
                    (
                      attVals.reduce((a, b) => a + b, 0) / attVals.length
                    ).toFixed(1),
                  )
                : 0;

            return {
              facultyId: f.id,
              facultyName: f.user.fullName,
              branchCode: f.primaryBranch?.code ?? '—',
              specialization: f.specialization,
              assignedBatchesCount: fBatches.length,
              activeStudentsCount: activeStu,
              avgSyllabusCompletionPct:
                totalMods > 0
                  ? Number(((completedMods / totalMods) * 100).toFixed(1))
                  : 0,
              avgAttendancePct: avgAtt,
              totalPlannedHours,
              totalCompletedHours,
            };
          });

          const totalActiveStudentsSet = new Set<string>();
          for (const b of batchRows) {
            for (const e of b.enrollments) {
              totalActiveStudentsSet.add(e.studentUserId);
            }
          }

          const batchesWithSyllabus = batchProgress.filter(
            (b) => b.syllabusModulesTotal > 0,
          );
          const avgCourseCompletionPct =
            batchesWithSyllabus.length > 0
              ? Number(
                  (
                    batchesWithSyllabus.reduce(
                      (a, b) => a + b.courseCompletionPct,
                      0,
                    ) / batchesWithSyllabus.length
                  ).toFixed(1),
                )
              : 0;

          facultyAnalytics = {
            totalFaculty: faculties.length,
            totalAssignedBatches: batchRows.length,
            avgSyllabusCompletionPct: avgCourseCompletionPct,
            facultyWorkload,
          };

          const lowAttendanceStudents = (
            attendanceSection?.studentAbsenteeism.items ?? []
          ).filter((s) => 100 - s.absenteeismRatePct < 75);

          const behindScheduleBatches = batchesWithSyllabus.filter(
            (b) => b.courseCompletionPct < 50,
          );

          studentProgress = {
            totalActiveStudents: totalActiveStudentsSet.size,
            avgCourseCompletionPct,
            avgAttendancePct: attendanceSection?.overallAttendancePct ?? 0,
            lowAttendanceThresholdPct: 75,
            batchProgress,
            lowAttendanceStudents,
            behindScheduleBatches,
          };
        }

        // 5. CENTRALIZED EXECUTIVE OVERVIEW & BRANCH-WISE COMPARISON (SUPER_ADMIN & BRANCH_ADMIN)
        let executiveOverview: ExecutiveOverviewKpis | null = null;
        let branchComparison: BranchComparisonRow[] = [];
        let branchHighlights: BranchHighlights | null = null;

        if (['SUPER_ADMIN', 'BRANCH_ADMIN'].includes(actor.roleCode)) {
          const targetBranches =
            compareBranchIds.length > 0
              ? branches.filter((b) => compareBranchIds.includes(b.id))
              : branches;

          const nowMs = Date.now();
          const thirtyDaysAgo = new Date(nowMs - 30 * 86_400_000);
          const sixtyDaysAgo = new Date(nowMs - 60 * 86_400_000);

          const [
            branchInquiries,
            branchAdmissions,
            branchEnrollments,
            branchPayments,
            branchInstallments,
            branchAttendance,
          ] = await Promise.all([
            tx.inquiry.groupBy({
              by: ['branchId', 'status'],
              where: {
                tenantId: actor.tenantId,
                ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
                ...(dateFrom || dateTo
                  ? {
                      inquiryDate: {
                        ...(dateFrom ? { gte: dateFrom } : {}),
                        ...(dateTo ? { lte: dateTo } : {}),
                      },
                    }
                  : {}),
              },
              _count: { _all: true },
            }),
            tx.admission.findMany({
              where: {
                tenantId: actor.tenantId,
                ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
                ...(query.courseId ? { courseId: query.courseId } : {}),
                ...(dateFrom || dateTo
                  ? {
                      admissionDate: {
                        ...(dateFrom ? { gte: dateFrom } : {}),
                        ...(dateTo ? { lte: dateTo } : {}),
                      },
                    }
                  : {}),
              },
              select: { branchId: true, admissionDate: true },
            }),
            tx.batchEnrollment.findMany({
              where: {
                tenantId: actor.tenantId,
                status: 'ACTIVE',
                ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
                ...(query.courseId
                  ? { batch: { courseId: query.courseId } }
                  : {}),
              },
              select: { branchId: true, studentUserId: true },
            }),
            tx.feePayment.findMany({
              where: {
                tenantId: actor.tenantId,
                approvalStatus: 'APPROVED',
                ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
                ...(dateFrom || dateTo
                  ? {
                      paymentDate: {
                        ...(dateFrom ? { gte: dateFrom } : {}),
                        ...(dateTo ? { lte: dateTo } : {}),
                      },
                    }
                  : {}),
              },
              select: {
                branchId: true,
                amountPaise: true,
                receipt: { select: { isReversed: true } },
              },
            }),
            tx.feeInstallment.findMany({
              where: {
                tenantId: actor.tenantId,
                ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
                admission: { status: { not: 'CANCELLED' } },
              },
              select: {
                branchId: true,
                amountPaise: true,
                paidAmountPaise: true,
              },
            }),
            tx.attendanceRecord.groupBy({
              by: ['branchId', 'status'],
              where: {
                tenantId: actor.tenantId,
                ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
                session: { approvalStatus: 'APPROVED' },
              },
              _count: { _all: true },
            }),
          ]);

          branchComparison = targetBranches.map((b) => {
            const inqRows = branchInquiries.filter((r) => r.branchId === b.id);
            const enquiriesCount = inqRows.reduce(
              (a, r) => a + r._count._all,
              0,
            );
            const convertedCount = inqRows
              .filter((r) => r.status === 'CONVERTED')
              .reduce((a, r) => a + r._count._all, 0);
            const admRows = branchAdmissions.filter((a) => a.branchId === b.id);
            const admissionsCount = admRows.length;
            const recentAdmissions30d = admRows.filter(
              (a) => a.admissionDate >= thirtyDaysAgo,
            ).length;
            const previousAdmissions30d = admRows.filter(
              (a) =>
                a.admissionDate >= sixtyDaysAgo &&
                a.admissionDate < thirtyDaysAgo,
            ).length;
            const growthPct =
              previousAdmissions30d > 0
                ? Number(
                    (
                      ((recentAdmissions30d - previousAdmissions30d) /
                        previousAdmissions30d) *
                      100
                    ).toFixed(1),
                  )
                : recentAdmissions30d > 0
                  ? 100
                  : 0;

            const conversionRatePct =
              enquiriesCount > 0
                ? Number(((convertedCount / enquiriesCount) * 100).toFixed(1))
                : 0;

            let revenuePaise = 0n;
            for (const p of branchPayments) {
              if (p.branchId === b.id && !p.receipt?.isReversed) {
                revenuePaise += p.amountPaise;
              }
            }
            let pendingFeesPaise = 0n;
            for (const inst of branchInstallments) {
              if (inst.branchId === b.id) {
                const rem = inst.amountPaise - inst.paidAmountPaise;
                if (rem > 0n) pendingFeesPaise += rem;
              }
            }

            const activeStudentsCount = new Set(
              branchEnrollments
                .filter((e) => e.branchId === b.id)
                .map((e) => e.studentUserId),
            ).size;

            const attRows = branchAttendance.filter((r) => r.branchId === b.id);
            const totalAtt = attRows.reduce((a, r) => a + r._count._all, 0);
            const presentAtt = attRows
              .filter((r) => r.status === 'PRESENT')
              .reduce((a, r) => a + r._count._all, 0);
            const attendanceRatePct =
              totalAtt > 0
                ? Number(((presentAtt / totalAtt) * 100).toFixed(1))
                : 0;

            const reasons: string[] = [];
            if (totalAtt > 0 && attendanceRatePct < 75) {
              reasons.push(`Low attendance (${attendanceRatePct}%)`);
            }
            if (pendingFeesPaise > revenuePaise && pendingFeesPaise > 0n) {
              reasons.push('Pending fees exceed collected revenue');
            }
            if (enquiriesCount > 0 && conversionRatePct < 20) {
              reasons.push(`Low conversion (${conversionRatePct}%)`);
            }

            return {
              branchId: b.id,
              branchCode: b.code,
              branchName: b.name,
              enquiriesCount,
              admissionsCount,
              conversionRatePct,
              revenuePaise: Number(revenuePaise),
              revenueRupees: paiseToRupeesNumber(revenuePaise),
              pendingFeesPaise: Number(pendingFeesPaise),
              pendingFeesRupees: paiseToRupeesNumber(pendingFeesPaise),
              activeStudentsCount,
              recentAdmissions30d,
              previousAdmissions30d,
              growthPct,
              attendanceRatePct,
              needsAttention: reasons.length > 0,
              attentionReason: reasons.length > 0 ? reasons.join(' • ') : null,
            };
          });

          const sortedByPerf = [...branchComparison].sort(
            (a, b) =>
              b.revenuePaise - a.revenuePaise ||
              b.admissionsCount - a.admissionsCount,
          );
          branchHighlights = {
            bestPerformingBranch: sortedByPerf[0] ?? null,
            lowestPerformingBranch:
              sortedByPerf.length > 1
                ? (sortedByPerf[sortedByPerf.length - 1] ?? null)
                : null,
            growingBranches: branchComparison.filter((b) => b.growthPct > 0),
            attentionBranches: branchComparison.filter((b) => b.needsAttention),
          };

          executiveOverview = {
            totalBranches: targetBranches.length,
            totalEnquiries: admissionsSection?.totalInquiries ?? 0,
            totalAdmissions: admissionsSection?.totalAdmissions ?? 0,
            totalStudents: studentProgress?.totalActiveStudents ?? 0,
            totalRevenueRupees: finance?.totalCollectionRupees ?? 0,
            pendingFeesRupees: finance?.pendingFeesRupees ?? 0,
            overallConversionRatePct:
              admissionsSection?.conversionRatioPct ?? 0,
            averageAttendancePct: attendanceSection?.overallAttendancePct ?? 0,
          };
        }

        return {
          generatedAt: new Date().toISOString(),
          tenantName: tenant?.name ?? 'Computer Institute ERP',
          viewerRole: actor.roleCode,
          scopeDescription: capabilities.scopeDescription,
          capabilities: {
            canViewFinance: capabilities.canViewFinance,
            canViewAdmissions: capabilities.canViewAdmissions,
            canViewAttendance: capabilities.canViewAttendance,
            canFilterAllBranches: capabilities.canFilterAllBranches,
          },
          filters: {
            dateFrom: query.dateFrom ?? null,
            dateTo: query.dateTo ?? null,
            academicYear: query.academicYear ?? null,
            branchId: scopedBranchId ?? null,
            compareBranchIds,
            courseId: query.courseId ?? null,
            batchId: query.batchId ?? null,
            counselorId: forcedCounselorId ?? null,
            facultyId: query.facultyId ?? actorFacultyProfileId ?? null,
            branches: branches.map((b) => ({
              id: b.id,
              code: b.code,
              label: `${b.code} — ${b.name}`,
            })),
            courses: courses.map((c) => ({
              id: c.id,
              code: c.code,
              label: `${c.code} — ${c.name}`,
            })),
            batches: batches.map((b) => ({
              id: b.id,
              code: b.code,
              label: `${b.code} — ${b.name}`,
            })),
            counselors: counselors.map((u) => ({
              id: u.id,
              label: u.fullName,
            })),
            faculty: facultyList.map((f) => ({
              id: f.id,
              label: f.user.fullName,
            })),
            academicYears: ['2024-25', '2025-26', '2026-27', '2027-28'],
          },
          executiveOverview,
          branchComparison,
          branchHighlights,
          finance,
          admissions: admissionsSection,
          attendance: attendanceSection,
          facultyAnalytics,
          studentProgress,
        };
      },
    );
  }

  async generateDirectExport(
    actor: AuthenticatedUser,
    query: ReportExportQueryDto,
    ipAddress?: string,
  ): Promise<{ buffer: Buffer; filename: string; mimeType: string }> {
    const overview = await this.getOverview(actor, query, {
      unpaginated: true,
    });
    const stamp = new Date().toISOString().slice(0, 10);

    const buffer =
      query.format === 'xlsx'
        ? buildReportXlsx(overview)
        : buildReportPdf(overview);

    const filename = `erp-bi-report-${actor.roleCode.toLowerCase()}-${stamp}.${query.format}`;
    const mimeType =
      query.format === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'application/pdf';

    await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      (tx) =>
        this.audit.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: actor.branchId,
          actorUserId: actor.userId,
          action: 'REPORT_EXPORTED',
          resourceType: 'reports',
          metadata: {
            format: query.format,
            branchId: overview.filters.branchId,
            dateFrom: overview.filters.dateFrom,
            dateTo: overview.filters.dateTo,
          },
          ipAddress,
        }),
    );

    return { buffer, filename, mimeType };
  }

  async createAsyncExportJob(
    actor: AuthenticatedUser,
    query: ReportExportQueryDto,
    ipAddress?: string,
  ): Promise<ReportExportJobStatus> {
    // Validate permissions & filters upfront before queueing background job
    this.resolveCapabilities(actor.roleCode);
    this.assertScopeFilters(actor, query);

    // Prune expired jobs
    const now = Date.now();
    for (const [id, job] of this.exportJobs.entries()) {
      if (job.expiresAtMs < now) this.exportJobs.delete(id);
    }

    const jobId = randomUUID();
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `erp-bi-report-${actor.roleCode.toLowerCase()}-${stamp}.${query.format}`;
    const mimeType =
      query.format === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'application/pdf';

    const job: StoredExportJob = {
      jobId,
      tenantId: actor.tenantId,
      actorUserId: actor.userId,
      format: query.format,
      status: 'QUEUED',
      filename,
      mimeType,
      createdAt: new Date().toISOString(),
      completedAt: null,
      error: null,
      buffer: null,
      expiresAtMs: now + 30 * 60_000,
    };

    this.exportJobs.set(jobId, job);

    // Run heavy aggregation + file generation in background microtask
    setImmediate(async () => {
      const current = this.exportJobs.get(jobId);
      if (!current) return;
      current.status = 'PROCESSING';
      try {
        const overview = await this.getOverview(actor, query, {
          unpaginated: true,
        });
        current.buffer =
          query.format === 'xlsx'
            ? buildReportXlsx(overview)
            : buildReportPdf(overview);
        current.status = 'COMPLETED';
        current.completedAt = new Date().toISOString();

        await this.prisma.withRlsContext(
          {
            tenantId: actor.tenantId,
            userId: actor.userId,
            branchId: actor.branchId,
            role: actor.roleCode,
          },
          (tx) =>
            this.audit.recordWithClient(tx, {
              tenantId: actor.tenantId,
              branchId: actor.branchId,
              actorUserId: actor.userId,
              action: 'REPORT_EXPORT_JOB_COMPLETED',
              resourceType: 'reports',
              resourceId: jobId,
              metadata: { format: query.format, filename },
              ipAddress,
            }),
        );
      } catch (err) {
        current.status = 'FAILED';
        current.error =
          err instanceof Error ? err.message : 'Report export failed';
        current.completedAt = new Date().toISOString();
      }
    });

    const { buffer: _buf, tenantId: _t, actorUserId: _u, expiresAtMs: _e, ...publicStatus } = job;
    return publicStatus;
  }

  getExportJobStatus(
    actor: AuthenticatedUser,
    jobId: string,
  ): ReportExportJobStatus {
    const job = this.exportJobs.get(jobId);
    if (
      !job ||
      job.tenantId !== actor.tenantId ||
      job.actorUserId !== actor.userId
    ) {
      throw new NotFoundException('Export job not found');
    }
    const { buffer: _buf, tenantId: _t, actorUserId: _u, expiresAtMs: _e, ...publicStatus } = job;
    return publicStatus;
  }

  getExportJobFile(
    actor: AuthenticatedUser,
    jobId: string,
  ): { buffer: Buffer; filename: string; mimeType: string } {
    const job = this.exportJobs.get(jobId);
    if (
      !job ||
      job.tenantId !== actor.tenantId ||
      job.actorUserId !== actor.userId
    ) {
      throw new NotFoundException('Export job not found');
    }
    if (job.status !== 'COMPLETED' || !job.buffer) {
      throw new BadRequestException(
        `Export job is not ready (status: ${job.status})`,
      );
    }
    return {
      buffer: job.buffer,
      filename: job.filename,
      mimeType: job.mimeType,
    };
  }
}
