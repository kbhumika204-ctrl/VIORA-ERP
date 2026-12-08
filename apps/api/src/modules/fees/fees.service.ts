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
  ApprovalDecisionDto,
  CreateCustomInstallmentDto,
  CreateDiscountRequestDto,
  CreateReversalDto,
  ListFeesQueryDto,
  RecordPaymentDto,
} from './dto/fees.dto';
import { buildFeeReceiptPdf } from './receipt-pdf.util';

export function getIndianFinancialYear(date: Date): string {
  const year = date.getFullYear();
  const month = date.getMonth(); // 0-indexed: 3 = April
  if (month >= 3) {
    return `${year}-${String((year + 1) % 100).padStart(2, '0')}`;
  }
  return `${year - 1}-${String(year % 100).padStart(2, '0')}`;
}

function paiseToRupeesNumber(paise: bigint): number {
  return Number((Number(paise) / 100).toFixed(2));
}

function canApproveFinancialDecisions(roleCode: string): boolean {
  return roleCode === 'SUPER_ADMIN' || roleCode === 'BRANCH_ADMIN';
}

@Injectable()
export class FeesService {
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
        'Cannot inspect or modify financial records outside your permitted branch',
      );
    }
  }

  private async getAdmissionRunningBalancePaise(
    tx: Parameters<Parameters<PrismaService['withRlsContext']>[1]>[0],
    tenantId: string,
    admissionId: string,
  ): Promise<bigint> {
    const latest = await tx.feeLedgerEntry.findFirst({
      where: { tenantId, admissionId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { runningBalancePaise: true },
    });
    if (latest) {
      return latest.runningBalancePaise;
    }

    const installments = await tx.feeInstallment.findMany({
      where: { tenantId, admissionId, status: { not: 'WAIVED' } },
      select: { amountPaise: true, paidAmountPaise: true },
    });
    let balance = 0n;
    for (const inst of installments) {
      balance += inst.amountPaise - inst.paidAmountPaise;
    }
    return balance;
  }

  private async syncBatchEnrollmentFeePaid(
    tx: Parameters<Parameters<PrismaService['withRlsContext']>[1]>[0],
    tenantId: string,
    admissionId: string,
    batchEnrollmentId: string | null,
  ) {
    if (!batchEnrollmentId) return;
    const installments = await tx.feeInstallment.findMany({
      where: { tenantId, admissionId },
      select: { paidAmountPaise: true, amountPaise: true, status: true },
    });
    let paidPaise = 0n;
    let agreedPaise = 0n;
    for (const inst of installments) {
      paidPaise += inst.paidAmountPaise;
      if (inst.status !== 'WAIVED') {
        agreedPaise += inst.amountPaise;
      }
    }
    await tx.batchEnrollment.update({
      where: { id: batchEnrollmentId },
      data: {
        feePaid: paiseToRupeesNumber(paidPaise),
        feeAgreed: paiseToRupeesNumber(agreedPaise),
      },
    });
  }

  private async issueReceiptAndCreditInstallment(
    tx: Parameters<Parameters<PrismaService['withRlsContext']>[1]>[0],
    params: {
      actor: AuthenticatedUser;
      paymentId: string;
      admissionId: string;
      installmentId: string;
      studentUserId: string;
      branchId: string;
      branchCode: string;
      admissionNumber: string;
      installmentTitle: string;
      paymentMethod: 'CASH' | 'CHEQUE' | 'BANK_TRANSFER';
      transactionReference: string | null;
      paymentDate: Date;
      amountPaise: bigint;
      batchEnrollmentId: string | null;
    },
  ) {
    const locked = await tx.$queryRaw<
      Array<{
        id: string;
        amount_paise: bigint;
        paid_amount_paise: bigint;
        status: string;
      }>
    >`
      SELECT id, amount_paise, paid_amount_paise, status::text
      FROM fee_installments
      WHERE id = ${params.installmentId}::uuid
        AND tenant_id = ${params.actor.tenantId}::uuid
      FOR UPDATE
    `;

    const instRow = locked[0];
    if (!instRow) {
      throw new NotFoundException('Installment not found');
    }
    if (instRow.status === 'WAIVED') {
      throw new BadRequestException('Cannot credit a waived installment');
    }

    const amountPaise = BigInt(instRow.amount_paise);
    const alreadyPaidPaise = BigInt(instRow.paid_amount_paise);
    const remainingPaise = amountPaise - alreadyPaidPaise;

    if (params.amountPaise > remainingPaise) {
      throw new BadRequestException(
        `Payment (${paiseToRupeesNumber(params.amountPaise)}) exceeds installment remaining balance (${paiseToRupeesNumber(remainingPaise)})`,
      );
    }

    const nextPaidPaise = alreadyPaidPaise + params.amountPaise;
    const nextStatus =
      nextPaidPaise >= amountPaise
        ? 'PAID'
        : nextPaidPaise > 0n
          ? 'PARTIAL'
          : 'PENDING';

    await tx.feeInstallment.update({
      where: { id: instRow.id },
      data: {
        paidAmountPaise: nextPaidPaise,
        paidAmount: paiseToRupeesNumber(nextPaidPaise),
        status: nextStatus,
        paidAt: params.paymentDate,
      },
    });

    const financialYear = getIndianFinancialYear(params.paymentDate);
    const seqRows = await tx.$queryRaw<Array<{ last_sequence: number }>>`
      INSERT INTO branch_receipt_sequences (tenant_id, branch_id, financial_year, last_sequence, updated_at)
      VALUES (${params.actor.tenantId}::uuid, ${params.branchId}::uuid, ${financialYear}, 1, NOW())
      ON CONFLICT (tenant_id, branch_id, financial_year)
      DO UPDATE SET last_sequence = branch_receipt_sequences.last_sequence + 1, updated_at = NOW()
      RETURNING last_sequence
    `;

    const sequenceNumber = Number(seqRows[0].last_sequence);
    const cleanBranchCode = params.branchCode
      .replace(/[^a-zA-Z0-9-]/g, '')
      .toUpperCase()
      .slice(0, 10);
    const receiptNumber = `RCPT-${cleanBranchCode}-${financialYear}-${String(sequenceNumber).padStart(4, '0')}`;

    const receipt = await tx.feeReceipt.create({
      data: {
        tenantId: params.actor.tenantId,
        branchId: params.branchId,
        admissionId: params.admissionId,
        paymentId: params.paymentId,
        studentUserId: params.studentUserId,
        issuedByUserId: params.actor.userId,
        receiptNumber,
        financialYear,
        sequenceNumber,
        amountPaise: params.amountPaise,
        paymentMethod: params.paymentMethod,
        transactionReference: params.transactionReference,
        issuedAt: params.paymentDate,
      },
      select: {
        id: true,
        receiptNumber: true,
        financialYear: true,
        sequenceNumber: true,
        amountPaise: true,
        paymentMethod: true,
        transactionReference: true,
        issuedAt: true,
        isReversed: true,
      },
    });

    const prevBalance = await this.getAdmissionRunningBalancePaise(
      tx,
      params.actor.tenantId,
      params.admissionId,
    );
    const nextBalance = prevBalance - params.amountPaise;

    await tx.feeLedgerEntry.create({
      data: {
        tenantId: params.actor.tenantId,
        branchId: params.branchId,
        admissionId: params.admissionId,
        installmentId: params.installmentId,
        paymentId: params.paymentId,
        createdByUserId: params.actor.userId,
        entryType: 'PAYMENT_CREDIT',
        direction: 'CREDIT',
        amountPaise: params.amountPaise,
        runningBalancePaise: nextBalance,
        description: `Payment received via ${params.paymentMethod} for ${params.installmentTitle} (${params.admissionNumber})`,
        referenceCode: receipt.receiptNumber,
      },
    });

    await this.syncBatchEnrollmentFeePaid(
      tx,
      params.actor.tenantId,
      params.admissionId,
      params.batchEnrollmentId,
    );

    return {
      ...receipt,
      amountPaise: Number(receipt.amountPaise),
      amountRupees: paiseToRupeesNumber(receipt.amountPaise),
    };
  }

  async getDashboard(actor: AuthenticatedUser, branchId?: string) {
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
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const todayMidnight = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          0,
          0,
          0,
          0,
        );

        const payments = await tx.feePayment.findMany({
          where: {
            tenantId: actor.tenantId,
            approvalStatus: 'APPROVED',
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
          },
          select: {
            id: true,
            amountPaise: true,
            paymentDate: true,
            paymentMethod: true,
            branch: { select: { id: true, code: true, name: true } },
            admission: {
              select: {
                course: { select: { id: true, code: true, name: true } },
              },
            },
            receipt: { select: { isReversed: true } },
          },
        });

        let totalCollectionPaise = 0n;
        let todayCollectionPaise = 0n;
        let monthlyCollectionPaise = 0n;

        const branchMap = new Map<
          string,
          { branchId: string; branchCode: string; branchName: string; totalPaise: bigint }
        >();
        const courseMap = new Map<
          string,
          { courseId: string; courseCode: string; courseName: string; totalPaise: bigint }
        >();
        const monthlySeriesMap = new Map<string, bigint>();
        for (let i = 5; i >= 0; i -= 1) {
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          monthlySeriesMap.set(key, 0n);
        }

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

          const mKey = `${p.paymentDate.getFullYear()}-${String(p.paymentDate.getMonth() + 1).padStart(2, '0')}`;
          if (monthlySeriesMap.has(mKey)) {
            monthlySeriesMap.set(mKey, (monthlySeriesMap.get(mKey) ?? 0n) + amt);
          }

          const bPrev = branchMap.get(p.branch.id) ?? {
            branchId: p.branch.id,
            branchCode: p.branch.code,
            branchName: p.branch.name,
            totalPaise: 0n,
          };
          bPrev.totalPaise += amt;
          branchMap.set(p.branch.id, bPrev);

          const c = p.admission.course;
          const cPrev = courseMap.get(c.id) ?? {
            courseId: c.id,
            courseCode: c.code,
            courseName: c.name,
            totalPaise: 0n,
          };
          cPrev.totalPaise += amt;
          courseMap.set(c.id, cPrev);
        }

        const pendingInstallments = await tx.feeInstallment.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            status: { in: ['PENDING', 'PARTIAL', 'OVERDUE'] },
            admission: { status: { not: 'CANCELLED' } },
          },
          select: {
            amountPaise: true,
            paidAmountPaise: true,
            dueDate: true,
            status: true,
          },
        });

        let pendingFeesPaise = 0n;
        let overdueFeesPaise = 0n;
        let overdueInstallmentsCount = 0;

        for (const inst of pendingInstallments) {
          const rem = inst.amountPaise - inst.paidAmountPaise;
          if (rem > 0n) {
            pendingFeesPaise += rem;
            if (inst.dueDate < todayMidnight || inst.status === 'OVERDUE') {
              overdueInstallmentsCount += 1;
              overdueFeesPaise += rem;
            }
          }
        }

        const pendingApprovalsCount = await tx.feePayment.count({
          where: {
            tenantId: actor.tenantId,
            approvalStatus: 'PENDING_APPROVAL',
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
          },
        });

        const pendingReversalsCount = await tx.paymentReversal.count({
          where: {
            tenantId: actor.tenantId,
            status: 'PENDING',
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
          },
        });

        const pendingDiscountsCount = await tx.discountApprovalRequest.count({
          where: {
            tenantId: actor.tenantId,
            status: 'PENDING',
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
          },
        });

        return {
          totalCollectionPaise: Number(totalCollectionPaise),
          totalCollectionRupees: paiseToRupeesNumber(totalCollectionPaise),
          todayCollectionPaise: Number(todayCollectionPaise),
          todayCollectionRupees: paiseToRupeesNumber(todayCollectionPaise),
          monthlyCollectionPaise: Number(monthlyCollectionPaise),
          monthlyCollectionRupees: paiseToRupeesNumber(monthlyCollectionPaise),
          pendingFeesPaise: Number(pendingFeesPaise),
          pendingFeesRupees: paiseToRupeesNumber(pendingFeesPaise),
          overdueInstallmentsCount,
          overdueFeesPaise: Number(overdueFeesPaise),
          overdueFeesRupees: paiseToRupeesNumber(overdueFeesPaise),
          pendingApprovalsCount,
          pendingReversalsCount,
          pendingDiscountsCount,
          branchCollection: Array.from(branchMap.values()).map((b) => ({
            branchId: b.branchId,
            branchCode: b.branchCode,
            branchName: b.branchName,
            totalPaise: Number(b.totalPaise),
            totalRupees: paiseToRupeesNumber(b.totalPaise),
          })),
          courseCollection: Array.from(courseMap.values()).map((c) => ({
            courseId: c.courseId,
            courseCode: c.courseCode,
            courseName: c.courseName,
            totalPaise: Number(c.totalPaise),
            totalRupees: paiseToRupeesNumber(c.totalPaise),
          })),
          monthlyTrend: Array.from(monthlySeriesMap.entries()).map(
            ([month, total]) => ({
              month,
              totalPaise: Number(total),
              totalRupees: paiseToRupeesNumber(total),
            }),
          ),
          onlinePayments: {
            enabled: false,
            status: 'PENDING_CLIENT_APPROVAL',
            supportedGateways: ['RAZORPAY', 'CASHFREE'],
            message:
              'Online payments remain disabled until client approves gateway, ownership, and bank-account settlement decisions.',
          },
        };
      },
    );
  }

  async listPendingInstallments(
    actor: AuthenticatedUser,
    query?: ListFeesQueryDto,
  ) {
    this.assertBranchScope(actor, query?.branchId);
    const scopedBranchId =
      actor.roleCode === 'SUPER_ADMIN'
        ? query?.branchId
        : (actor.branchId ?? undefined);
    const search = query?.search?.trim();

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const todayMidnight = new Date();
        todayMidnight.setHours(0, 0, 0, 0);

        const rows = await tx.feeInstallment.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            status: { in: ['PENDING', 'PARTIAL', 'OVERDUE'] },
            ...(query?.overdueOnly === 'true'
              ? { dueDate: { lt: todayMidnight } }
              : {}),
            admission: {
              status: { not: 'CANCELLED' },
              ...(query?.courseId ? { courseId: query.courseId } : {}),
              ...(search
                ? {
                    OR: [
                      { studentName: { contains: search, mode: 'insensitive' } },
                      { phone: { contains: search, mode: 'insensitive' } },
                      {
                        admissionNumber: {
                          contains: search,
                          mode: 'insensitive',
                        },
                      },
                    ],
                  }
                : {}),
            },
          },
          orderBy: [{ dueDate: 'asc' }, { installmentNumber: 'asc' }],
          select: {
            id: true,
            admissionId: true,
            installmentNumber: true,
            title: true,
            dueDate: true,
            amountPaise: true,
            paidAmountPaise: true,
            status: true,
            branch: { select: { id: true, code: true, name: true } },
            admission: {
              select: {
                id: true,
                admissionNumber: true,
                studentName: true,
                phone: true,
                course: { select: { id: true, code: true, name: true } },
                batch: { select: { id: true, code: true, name: true } },
              },
            },
          },
        });

        return rows.map((r) => {
          const remainingPaise = r.amountPaise - r.paidAmountPaise;
          return {
            ...r,
            amountPaise: Number(r.amountPaise),
            amountRupees: paiseToRupeesNumber(r.amountPaise),
            paidAmountPaise: Number(r.paidAmountPaise),
            paidAmountRupees: paiseToRupeesNumber(r.paidAmountPaise),
            remainingPaise: Number(remainingPaise),
            remainingRupees: paiseToRupeesNumber(remainingPaise),
            isOverdue: r.dueDate < todayMidnight || r.status === 'OVERDUE',
          };
        });
      },
    );
  }

  async listPayments(actor: AuthenticatedUser, query?: ListFeesQueryDto) {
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
        const rows = await tx.feePayment.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            ...(query?.admissionId ? { admissionId: query.admissionId } : {}),
            ...(query?.approvalStatus
              ? {
                  approvalStatus: query.approvalStatus as
                    | 'APPROVED'
                    | 'PENDING_APPROVAL'
                    | 'REJECTED',
                }
              : {}),
            ...(query?.paymentMethod
              ? {
                  paymentMethod: query.paymentMethod as
                    | 'CASH'
                    | 'CHEQUE'
                    | 'BANK_TRANSFER',
                }
              : {}),
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            admissionId: true,
            installmentId: true,
            amountPaise: true,
            paymentMethod: true,
            transactionReference: true,
            paymentDate: true,
            approvalStatus: true,
            rejectionReason: true,
            notes: true,
            approvedAt: true,
            createdAt: true,
            branch: { select: { id: true, code: true, name: true } },
            admission: {
              select: {
                id: true,
                admissionNumber: true,
                studentName: true,
                phone: true,
                course: { select: { id: true, code: true, name: true } },
              },
            },
            installment: {
              select: { id: true, installmentNumber: true, title: true },
            },
            recordedBy: { select: { id: true, fullName: true } },
            approvedBy: { select: { id: true, fullName: true } },
            receipt: {
              select: {
                id: true,
                receiptNumber: true,
                financialYear: true,
                isReversed: true,
              },
            },
          },
        });

        return rows.map((p) => ({
          ...p,
          amountPaise: Number(p.amountPaise),
          amountRupees: paiseToRupeesNumber(p.amountPaise),
        }));
      },
    );
  }

  async recordPayment(
    actor: AuthenticatedUser,
    dto: RecordPaymentDto,
    ipAddress?: string,
  ) {
    const paymentPaise = BigInt(dto.amountPaise);
    if (paymentPaise <= 0n) {
      throw new BadRequestException('Payment amount must be positive');
    }

    if (
      (dto.paymentMethod === 'CHEQUE' ||
        dto.paymentMethod === 'BANK_TRANSFER') &&
      !dto.transactionReference?.trim()
    ) {
      throw new BadRequestException(
        `Transaction / instrument reference is required for ${dto.paymentMethod}`,
      );
    }

    if (dto.approveImmediately && !canApproveFinancialDecisions(actor.roleCode)) {
      throw new ForbiddenException(
        'Only Super Admin or Branch Manager can immediately approve non-cash payments',
      );
    }

    const shouldApproveImmediately =
      dto.paymentMethod === 'CASH' ||
      (dto.approveImmediately === true &&
        canApproveFinancialDecisions(actor.roleCode));

    const result = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        if (dto.idempotencyKey?.trim()) {
          const existing = await tx.feePayment.findUnique({
            where: {
              tenantId_idempotencyKey: {
                tenantId: actor.tenantId,
                idempotencyKey: dto.idempotencyKey.trim(),
              },
            },
            include: {
              receipt: true,
            },
          });
          if (existing) {
            const { receipt: existingReceipt, ...paymentFields } = existing;
            return {
              duplicate: true,
              payment: {
                ...paymentFields,
                amountPaise: Number(paymentFields.amountPaise),
                amountRupees: paiseToRupeesNumber(paymentFields.amountPaise),
              },
              receipt: existingReceipt
                ? {
                    ...existingReceipt,
                    amountPaise: Number(existingReceipt.amountPaise),
                    amountRupees: paiseToRupeesNumber(
                      existingReceipt.amountPaise,
                    ),
                  }
                : null,
            };
          }
        }

        const admission = await tx.admission.findFirst({
          where: { id: dto.admissionId, tenantId: actor.tenantId },
          select: {
            id: true,
            branchId: true,
            studentUserId: true,
            admissionNumber: true,
            status: true,
            batchEnrollmentId: true,
            branch: { select: { id: true, code: true, name: true } },
          },
        });
        if (!admission) {
          throw new NotFoundException('Admission not found');
        }
        this.assertBranchScope(actor, admission.branchId);

        if (admission.status === 'CANCELLED') {
          throw new BadRequestException(
            'Cannot record payment for a cancelled admission',
          );
        }

        // Lock installment row BEFORE inserting fee_payments to guarantee
        // deadlock-free serialization under concurrent payment requests.
        const lockedRows = await tx.$queryRaw<
          Array<{
            id: string;
            title: string;
            amount_paise: bigint;
            paid_amount_paise: bigint;
            status: string;
          }>
        >`
          SELECT id, title, amount_paise, paid_amount_paise, status::text
          FROM fee_installments
          WHERE id = ${dto.installmentId}::uuid
            AND admission_id = ${admission.id}::uuid
            AND tenant_id = ${actor.tenantId}::uuid
          FOR UPDATE
        `;
        const inst = lockedRows[0];
        if (!inst) {
          throw new NotFoundException('Installment not found for admission');
        }
        if (inst.status === 'WAIVED') {
          throw new BadRequestException('Cannot credit a waived installment');
        }
        const remainingPaise =
          BigInt(inst.amount_paise) - BigInt(inst.paid_amount_paise);
        if (paymentPaise > remainingPaise) {
          throw new BadRequestException(
            `Payment (${paiseToRupeesNumber(paymentPaise)}) exceeds installment remaining balance (${paiseToRupeesNumber(remainingPaise)})`,
          );
        }

        const paymentDate = dto.paymentDate
          ? new Date(dto.paymentDate)
          : new Date();

        const payment = await tx.feePayment.create({
          data: {
            tenantId: actor.tenantId,
            branchId: admission.branchId,
            admissionId: admission.id,
            installmentId: inst.id,
            studentUserId: admission.studentUserId,
            recordedByUserId: actor.userId,
            approvedByUserId: shouldApproveImmediately ? actor.userId : null,
            amountPaise: paymentPaise,
            paymentMethod: dto.paymentMethod,
            transactionReference: dto.transactionReference?.trim() || null,
            paymentDate,
            approvalStatus: shouldApproveImmediately
              ? 'APPROVED'
              : 'PENDING_APPROVAL',
            idempotencyKey: dto.idempotencyKey?.trim() || null,
            notes: dto.notes?.trim() || null,
            approvedAt: shouldApproveImmediately ? new Date() : null,
          },
        });

        let receipt = null;
        if (shouldApproveImmediately) {
          receipt = await this.issueReceiptAndCreditInstallment(tx, {
            actor,
            paymentId: payment.id,
            admissionId: admission.id,
            installmentId: inst.id,
            studentUserId: admission.studentUserId,
            branchId: admission.branchId,
            branchCode: admission.branch.code,
            admissionNumber: admission.admissionNumber,
            installmentTitle: inst.title,
            paymentMethod: dto.paymentMethod,
            transactionReference: payment.transactionReference,
            paymentDate,
            amountPaise: paymentPaise,
            batchEnrollmentId: admission.batchEnrollmentId,
          });
        }

        return {
          duplicate: false,
          payment: {
            ...payment,
            amountPaise: Number(payment.amountPaise),
            amountRupees: paiseToRupeesNumber(payment.amountPaise),
          },
          receipt,
        };
      },
    );

    if (!result.duplicate) {
      await this.recordAudit(actor, {
        tenantId: actor.tenantId,
        branchId: result.payment.branchId,
        actorUserId: actor.userId,
        action: shouldApproveImmediately
          ? 'FINANCE_PAYMENT_RECORDED'
          : 'FINANCE_PAYMENT_SUBMITTED_FOR_APPROVAL',
        resourceType: 'fee_payments',
        resourceId: result.payment.id,
        metadata: {
          amountPaise: result.payment.amountPaise,
          paymentMethod: result.payment.paymentMethod,
          receiptNumber: result.receipt?.receiptNumber ?? null,
        },
        ipAddress,
      });
    }

    return result;
  }

  async decidePayment(
    actor: AuthenticatedUser,
    paymentId: string,
    dto: ApprovalDecisionDto,
    ipAddress?: string,
  ) {
    if (!canApproveFinancialDecisions(actor.roleCode)) {
      throw new ForbiddenException(
        'Only Super Admin or Branch Manager can approve or reject payments',
      );
    }

    const result = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const payment = await tx.feePayment.findFirst({
          where: { id: paymentId, tenantId: actor.tenantId },
          include: {
            branch: { select: { id: true, code: true } },
            admission: {
              select: {
                id: true,
                admissionNumber: true,
                batchEnrollmentId: true,
              },
            },
            installment: { select: { id: true, title: true } },
          },
        });
        if (!payment) {
          throw new NotFoundException('Payment record not found');
        }
        this.assertBranchScope(actor, payment.branchId);

        if (payment.approvalStatus !== 'PENDING_APPROVAL') {
          throw new ConflictException(
            `Payment is already ${payment.approvalStatus}`,
          );
        }

        if (dto.decision === 'REJECTED') {
          const rejected = await tx.feePayment.update({
            where: { id: payment.id },
            data: {
              approvalStatus: 'REJECTED',
              approvedByUserId: actor.userId,
              approvedAt: new Date(),
              rejectionReason:
                dto.rejectionReason?.trim() || 'Rejected by finance approver',
            },
          });
          return {
            payment: {
              ...rejected,
              amountPaise: Number(rejected.amountPaise),
              amountRupees: paiseToRupeesNumber(rejected.amountPaise),
            },
            receipt: null,
          };
        }

        const approved = await tx.feePayment.update({
          where: { id: payment.id },
          data: {
            approvalStatus: 'APPROVED',
            approvedByUserId: actor.userId,
            approvedAt: new Date(),
          },
        });

        const receipt = await this.issueReceiptAndCreditInstallment(tx, {
          actor,
          paymentId: payment.id,
          admissionId: payment.admissionId,
          installmentId: payment.installmentId,
          studentUserId: payment.studentUserId,
          branchId: payment.branchId,
          branchCode: payment.branch.code,
          admissionNumber: payment.admission.admissionNumber,
          installmentTitle: payment.installment.title,
          paymentMethod: payment.paymentMethod,
          transactionReference: payment.transactionReference,
          paymentDate: payment.paymentDate,
          amountPaise: payment.amountPaise,
          batchEnrollmentId: payment.admission.batchEnrollmentId,
        });

        return {
          payment: {
            ...approved,
            amountPaise: Number(approved.amountPaise),
            amountRupees: paiseToRupeesNumber(approved.amountPaise),
          },
          receipt,
        };
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: result.payment.branchId,
      actorUserId: actor.userId,
      action:
        dto.decision === 'APPROVED'
          ? 'FINANCE_PAYMENT_APPROVED'
          : 'FINANCE_PAYMENT_REJECTED',
      resourceType: 'fee_payments',
      resourceId: result.payment.id,
      metadata: {
        decision: dto.decision,
        receiptNumber: result.receipt?.receiptNumber ?? null,
      },
      ipAddress,
    });

    return result;
  }

  async listReceipts(actor: AuthenticatedUser, query?: ListFeesQueryDto) {
    this.assertBranchScope(actor, query?.branchId);
    const scopedBranchId =
      actor.roleCode === 'SUPER_ADMIN'
        ? query?.branchId
        : (actor.branchId ?? undefined);
    const search = query?.search?.trim();

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const rows = await tx.feeReceipt.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            ...(query?.financialYear
              ? { financialYear: query.financialYear }
              : {}),
            ...(query?.admissionId ? { admissionId: query.admissionId } : {}),
            ...(search
              ? {
                  OR: [
                    {
                      receiptNumber: { contains: search, mode: 'insensitive' },
                    },
                    {
                      admission: {
                        studentName: { contains: search, mode: 'insensitive' },
                      },
                    },
                    {
                      admission: {
                        admissionNumber: {
                          contains: search,
                          mode: 'insensitive',
                        },
                      },
                    },
                  ],
                }
              : {}),
          },
          orderBy: { issuedAt: 'desc' },
          select: {
            id: true,
            receiptNumber: true,
            financialYear: true,
            sequenceNumber: true,
            amountPaise: true,
            paymentMethod: true,
            transactionReference: true,
            issuedAt: true,
            isReversed: true,
            branch: { select: { id: true, code: true, name: true } },
            issuedBy: { select: { id: true, fullName: true } },
            admission: {
              select: {
                id: true,
                admissionNumber: true,
                studentName: true,
                phone: true,
                course: { select: { id: true, code: true, name: true } },
                batch: { select: { id: true, code: true, name: true } },
              },
            },
            payment: {
              select: {
                id: true,
                installment: { select: { id: true, title: true } },
              },
            },
          },
        });

        return rows.map((r) => ({
          ...r,
          amountPaise: Number(r.amountPaise),
          amountRupees: paiseToRupeesNumber(r.amountPaise),
        }));
      },
    );
  }

  async getReceiptPdf(actor: AuthenticatedUser, receiptId: string) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const receipt = await tx.feeReceipt.findFirst({
          where: {
            id: receiptId,
            tenantId: actor.tenantId,
            ...(actor.roleCode === 'STUDENT'
              ? { studentUserId: actor.userId }
              : {}),
          },
          select: {
            id: true,
            receiptNumber: true,
            financialYear: true,
            amountPaise: true,
            paymentMethod: true,
            transactionReference: true,
            issuedAt: true,
            isReversed: true,
            tenant: { select: { name: true } },
            branch: { select: { code: true, name: true, address: true } },
            issuedBy: { select: { fullName: true } },
            admission: {
              select: {
                admissionNumber: true,
                studentName: true,
                phone: true,
                course: { select: { name: true } },
                batch: { select: { name: true } },
              },
            },
            payment: {
              select: {
                installment: { select: { title: true } },
              },
            },
          },
        });

        if (!receipt) {
          throw new NotFoundException('Fee receipt not found');
        }

        const buffer = buildFeeReceiptPdf({
          tenantName: receipt.tenant.name,
          branchName: receipt.branch.name,
          branchCode: receipt.branch.code,
          branchAddress: receipt.branch.address,
          receiptNumber: receipt.receiptNumber,
          financialYear: receipt.financialYear,
          issuedAt: receipt.issuedAt,
          studentName: receipt.admission.studentName,
          studentPhone: receipt.admission.phone,
          admissionNumber: receipt.admission.admissionNumber,
          courseName: receipt.admission.course.name,
          batchName: receipt.admission.batch.name,
          installmentTitle: receipt.payment.installment.title,
          paymentMethod: receipt.paymentMethod,
          transactionReference: receipt.transactionReference,
          amountPaise: receipt.amountPaise,
          issuedByName: receipt.issuedBy.fullName,
          isReversed: receipt.isReversed,
        });

        return {
          filename: `${receipt.receiptNumber}.pdf`,
          buffer,
        };
      },
    );
  }

  async listLedger(actor: AuthenticatedUser, query?: ListFeesQueryDto) {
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
        const rows = await tx.feeLedgerEntry.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            ...(query?.admissionId ? { admissionId: query.admissionId } : {}),
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 250,
          select: {
            id: true,
            admissionId: true,
            entryType: true,
            direction: true,
            amountPaise: true,
            runningBalancePaise: true,
            description: true,
            referenceCode: true,
            createdAt: true,
            branch: { select: { id: true, code: true, name: true } },
            admission: {
              select: {
                id: true,
                admissionNumber: true,
                studentName: true,
              },
            },
            createdBy: { select: { id: true, fullName: true } },
          },
        });

        return rows.map((entry) => ({
          ...entry,
          amountPaise: Number(entry.amountPaise),
          amountRupees: paiseToRupeesNumber(entry.amountPaise),
          runningBalancePaise: Number(entry.runningBalancePaise),
          runningBalanceRupees: paiseToRupeesNumber(entry.runningBalancePaise),
        }));
      },
    );
  }

  async listReversals(actor: AuthenticatedUser, branchId?: string) {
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
        const rows = await tx.paymentReversal.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            amountPaise: true,
            reason: true,
            status: true,
            rejectionReason: true,
            approvedAt: true,
            createdAt: true,
            branch: { select: { id: true, code: true, name: true } },
            admission: {
              select: {
                id: true,
                admissionNumber: true,
                studentName: true,
              },
            },
            payment: {
              select: {
                id: true,
                paymentMethod: true,
                transactionReference: true,
                receipt: { select: { receiptNumber: true } },
              },
            },
            requestedBy: { select: { id: true, fullName: true } },
            approvedBy: { select: { id: true, fullName: true } },
          },
        });

        return rows.map((r) => ({
          ...r,
          amountPaise: Number(r.amountPaise),
          amountRupees: paiseToRupeesNumber(r.amountPaise),
        }));
      },
    );
  }

  async requestReversal(
    actor: AuthenticatedUser,
    dto: CreateReversalDto,
    ipAddress?: string,
  ) {
    const reversal = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const payment = await tx.feePayment.findFirst({
          where: { id: dto.paymentId, tenantId: actor.tenantId },
          include: { receipt: { select: { isReversed: true } } },
        });
        if (!payment) {
          throw new NotFoundException('Payment not found');
        }
        this.assertBranchScope(actor, payment.branchId);

        if (payment.approvalStatus !== 'APPROVED') {
          throw new BadRequestException(
            'Only approved payments can be reversed',
          );
        }
        if (payment.receipt?.isReversed) {
          throw new ConflictException('Payment has already been reversed');
        }

        const existingPending = await tx.paymentReversal.findFirst({
          where: {
            tenantId: actor.tenantId,
            paymentId: payment.id,
            status: { in: ['PENDING', 'APPROVED'] },
          },
        });
        if (existingPending) {
          throw new ConflictException(
            'A reversal request already exists or was approved for this payment',
          );
        }

        return tx.paymentReversal.create({
          data: {
            tenantId: actor.tenantId,
            branchId: payment.branchId,
            admissionId: payment.admissionId,
            paymentId: payment.id,
            installmentId: payment.installmentId,
            requestedByUserId: actor.userId,
            amountPaise: payment.amountPaise,
            reason: dto.reason.trim(),
            status: 'PENDING',
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: reversal.branchId,
      actorUserId: actor.userId,
      action: 'FINANCE_REVERSAL_REQUESTED',
      resourceType: 'payment_reversals',
      resourceId: reversal.id,
      metadata: {
        paymentId: reversal.paymentId,
        amountPaise: Number(reversal.amountPaise),
        reason: reversal.reason,
      },
      ipAddress,
    });

    return {
      ...reversal,
      amountPaise: Number(reversal.amountPaise),
      amountRupees: paiseToRupeesNumber(reversal.amountPaise),
    };
  }

  async decideReversal(
    actor: AuthenticatedUser,
    reversalId: string,
    dto: ApprovalDecisionDto,
    ipAddress?: string,
  ) {
    if (!canApproveFinancialDecisions(actor.roleCode)) {
      throw new ForbiddenException(
        'Only Super Admin or Branch Manager can approve or reject payment reversals',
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
        const reversal = await tx.paymentReversal.findFirst({
          where: { id: reversalId, tenantId: actor.tenantId },
          include: {
            admission: {
              select: {
                id: true,
                admissionNumber: true,
                batchEnrollmentId: true,
              },
            },
            payment: {
              include: { receipt: true },
            },
          },
        });
        if (!reversal) {
          throw new NotFoundException('Reversal request not found');
        }
        this.assertBranchScope(actor, reversal.branchId);

        if (reversal.status !== 'PENDING') {
          throw new ConflictException(
            `Reversal is already ${reversal.status}`,
          );
        }

        if (dto.decision === 'REJECTED') {
          return tx.paymentReversal.update({
            where: { id: reversal.id },
            data: {
              status: 'REJECTED',
              approvedByUserId: actor.userId,
              approvedAt: new Date(),
              rejectionReason:
                dto.rejectionReason?.trim() || 'Reversal request rejected',
            },
          });
        }

        const locked = await tx.$queryRaw<
          Array<{
            id: string;
            amount_paise: bigint;
            paid_amount_paise: bigint;
            due_date: Date;
          }>
        >`
          SELECT id, amount_paise, paid_amount_paise, due_date
          FROM fee_installments
          WHERE id = ${reversal.installmentId}::uuid
            AND tenant_id = ${actor.tenantId}::uuid
          FOR UPDATE
        `;
        const inst = locked[0];
        if (!inst) {
          throw new NotFoundException('Linked installment not found');
        }

        const currentPaid = BigInt(inst.paid_amount_paise);
        const revAmount = reversal.amountPaise;
        if (revAmount > currentPaid) {
          throw new BadRequestException(
            'Cannot reverse more than currently credited paid amount on installment',
          );
        }

        const nextPaid = currentPaid - revAmount;
        const todayMidnight = new Date();
        todayMidnight.setHours(0, 0, 0, 0);
        const nextStatus =
          nextPaid === 0n
            ? new Date(inst.due_date) < todayMidnight
              ? 'OVERDUE'
              : 'PENDING'
            : 'PARTIAL';

        await tx.feeInstallment.update({
          where: { id: inst.id },
          data: {
            paidAmountPaise: nextPaid,
            paidAmount: paiseToRupeesNumber(nextPaid),
            status: nextStatus,
            paidAt: nextPaid > 0n ? new Date() : null,
          },
        });

        if (reversal.payment.receipt) {
          await tx.feeReceipt.update({
            where: { id: reversal.payment.receipt.id },
            data: { isReversed: true },
          });
        }

        const prevBalance = await this.getAdmissionRunningBalancePaise(
          tx,
          actor.tenantId,
          reversal.admissionId,
        );
        const nextBalance = prevBalance + revAmount;

        await tx.feeLedgerEntry.create({
          data: {
            tenantId: actor.tenantId,
            branchId: reversal.branchId,
            admissionId: reversal.admissionId,
            installmentId: reversal.installmentId,
            paymentId: reversal.paymentId,
            reversalId: reversal.id,
            createdByUserId: actor.userId,
            entryType: 'PAYMENT_REVERSAL',
            direction: 'DEBIT',
            amountPaise: revAmount,
            runningBalancePaise: nextBalance,
            description: `Reversal approved: ${reversal.reason}`,
            referenceCode:
              reversal.payment.receipt?.receiptNumber ?? reversal.id,
          },
        });

        await this.syncBatchEnrollmentFeePaid(
          tx,
          actor.tenantId,
          reversal.admissionId,
          reversal.admission.batchEnrollmentId,
        );

        return tx.paymentReversal.update({
          where: { id: reversal.id },
          data: {
            status: 'APPROVED',
            approvedByUserId: actor.userId,
            approvedAt: new Date(),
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
          ? 'FINANCE_PAYMENT_REVERSED'
          : 'FINANCE_REVERSAL_REJECTED',
      resourceType: 'payment_reversals',
      resourceId: updated.id,
      metadata: {
        decision: dto.decision,
        amountPaise: Number(updated.amountPaise),
      },
      ipAddress,
    });

    return {
      ...updated,
      amountPaise: Number(updated.amountPaise),
      amountRupees: paiseToRupeesNumber(updated.amountPaise),
    };
  }

  async listDiscounts(actor: AuthenticatedUser, branchId?: string) {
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
        const rows = await tx.discountApprovalRequest.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            amountPaise: true,
            reason: true,
            status: true,
            rejectionReason: true,
            approvedAt: true,
            createdAt: true,
            branch: { select: { id: true, code: true, name: true } },
            admission: {
              select: {
                id: true,
                admissionNumber: true,
                studentName: true,
                netFeeTotal: true,
              },
            },
            requestedBy: { select: { id: true, fullName: true } },
            approvedBy: { select: { id: true, fullName: true } },
          },
        });

        return rows.map((r) => ({
          ...r,
          amountPaise: Number(r.amountPaise),
          amountRupees: paiseToRupeesNumber(r.amountPaise),
          admission: {
            ...r.admission,
            netFeeTotal: Number(r.admission.netFeeTotal),
          },
        }));
      },
    );
  }

  async requestDiscount(
    actor: AuthenticatedUser,
    dto: CreateDiscountRequestDto,
    ipAddress?: string,
  ) {
    const req = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const adm = await tx.admission.findFirst({
          where: { id: dto.admissionId, tenantId: actor.tenantId },
          select: { id: true, branchId: true, status: true },
        });
        if (!adm) {
          throw new NotFoundException('Admission not found');
        }
        this.assertBranchScope(actor, adm.branchId);
        if (adm.status === 'CANCELLED') {
          throw new BadRequestException(
            'Cannot apply discount to a cancelled admission',
          );
        }

        return tx.discountApprovalRequest.create({
          data: {
            tenantId: actor.tenantId,
            branchId: adm.branchId,
            admissionId: adm.id,
            requestedByUserId: actor.userId,
            amountPaise: BigInt(dto.amountPaise),
            reason: dto.reason.trim(),
            status: 'PENDING',
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: req.branchId,
      actorUserId: actor.userId,
      action: 'FINANCE_DISCOUNT_REQUESTED',
      resourceType: 'discount_approval_requests',
      resourceId: req.id,
      metadata: {
        admissionId: req.admissionId,
        amountPaise: Number(req.amountPaise),
      },
      ipAddress,
    });

    return {
      ...req,
      amountPaise: Number(req.amountPaise),
      amountRupees: paiseToRupeesNumber(req.amountPaise),
    };
  }

  async decideDiscount(
    actor: AuthenticatedUser,
    requestId: string,
    dto: ApprovalDecisionDto,
    ipAddress?: string,
  ) {
    if (actor.roleCode !== 'SUPER_ADMIN') {
      throw new ForbiddenException(
        'Only Super Admin can approve or reject student fee discounts',
      );
    }

    const result = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const req = await tx.discountApprovalRequest.findFirst({
          where: { id: requestId, tenantId: actor.tenantId },
          include: {
            admission: {
              select: {
                id: true,
                admissionNumber: true,
                discountAmount: true,
                netFeeTotal: true,
                batchEnrollmentId: true,
              },
            },
          },
        });
        if (!req) {
          throw new NotFoundException('Discount request not found');
        }
        if (req.status !== 'PENDING') {
          throw new ConflictException(`Discount request is already ${req.status}`);
        }

        if (dto.decision === 'REJECTED') {
          return tx.discountApprovalRequest.update({
            where: { id: req.id },
            data: {
              status: 'REJECTED',
              approvedByUserId: actor.userId,
              approvedAt: new Date(),
              rejectionReason:
                dto.rejectionReason?.trim() || 'Discount request declined',
            },
          });
        }

        const installments = await tx.feeInstallment.findMany({
          where: {
            tenantId: actor.tenantId,
            admissionId: req.admissionId,
            status: { in: ['PENDING', 'PARTIAL', 'OVERDUE'] },
          },
          orderBy: { installmentNumber: 'desc' },
        });

        let totalUnpaidPaise = 0n;
        for (const i of installments) {
          totalUnpaidPaise += i.amountPaise - i.paidAmountPaise;
        }
        if (req.amountPaise > totalUnpaidPaise) {
          throw new BadRequestException(
            `Discount (${paiseToRupeesNumber(req.amountPaise)}) exceeds unpaid balance (${paiseToRupeesNumber(totalUnpaidPaise)})`,
          );
        }

        // Reduce unpaid installments from the last installment backwards
        let remDiscount = req.amountPaise;
        for (const inst of installments) {
          if (remDiscount <= 0n) break;
          const unpaid = inst.amountPaise - inst.paidAmountPaise;
          const cut = unpaid < remDiscount ? unpaid : remDiscount;
          const nextAmount = inst.amountPaise - cut;
          remDiscount -= cut;

          const nextStatus =
            nextAmount === inst.paidAmountPaise
              ? nextAmount === 0n
                ? 'WAIVED'
                : 'PAID'
              : inst.status;

          await tx.feeInstallment.update({
            where: { id: inst.id },
            data: {
              amountPaise: nextAmount,
              amount: paiseToRupeesNumber(nextAmount),
              status: nextStatus,
            },
          });
        }

        const prevDiscountPaise = BigInt(
          Math.round(Number(req.admission.discountAmount) * 100),
        );
        const prevNetPaise = BigInt(
          Math.round(Number(req.admission.netFeeTotal) * 100),
        );
        await tx.admission.update({
          where: { id: req.admissionId },
          data: {
            discountAmount: paiseToRupeesNumber(
              prevDiscountPaise + req.amountPaise,
            ),
            netFeeTotal: paiseToRupeesNumber(prevNetPaise - req.amountPaise),
          },
        });

        const prevBalance = await this.getAdmissionRunningBalancePaise(
          tx,
          actor.tenantId,
          req.admissionId,
        );
        await tx.feeLedgerEntry.create({
          data: {
            tenantId: actor.tenantId,
            branchId: req.branchId,
            admissionId: req.admissionId,
            discountRequestId: req.id,
            createdByUserId: actor.userId,
            entryType: 'DISCOUNT_APPLIED',
            direction: 'CREDIT',
            amountPaise: req.amountPaise,
            runningBalancePaise: prevBalance - req.amountPaise,
            description: `Approved discount: ${req.reason}`,
            referenceCode: req.admission.admissionNumber,
          },
        });

        await this.syncBatchEnrollmentFeePaid(
          tx,
          actor.tenantId,
          req.admissionId,
          req.admission.batchEnrollmentId,
        );

        return tx.discountApprovalRequest.update({
          where: { id: req.id },
          data: {
            status: 'APPROVED',
            approvedByUserId: actor.userId,
            approvedAt: new Date(),
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: result.branchId,
      actorUserId: actor.userId,
      action:
        dto.decision === 'APPROVED'
          ? 'FINANCE_DISCOUNT_APPROVED'
          : 'FINANCE_DISCOUNT_REJECTED',
      resourceType: 'discount_approval_requests',
      resourceId: result.id,
      metadata: {
        decision: dto.decision,
        amountPaise: Number(result.amountPaise),
      },
      ipAddress,
    });

    return {
      ...result,
      amountPaise: Number(result.amountPaise),
      amountRupees: paiseToRupeesNumber(result.amountPaise),
    };
  }

  async createCustomInstallment(
    actor: AuthenticatedUser,
    dto: CreateCustomInstallmentDto,
    ipAddress?: string,
  ) {
    const inst = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const adm = await tx.admission.findFirst({
          where: { id: dto.admissionId, tenantId: actor.tenantId },
          select: {
            id: true,
            branchId: true,
            admissionNumber: true,
            netFeeTotal: true,
            installmentCount: true,
            batchEnrollmentId: true,
            status: true,
          },
        });
        if (!adm) {
          throw new NotFoundException('Admission not found');
        }
        this.assertBranchScope(actor, adm.branchId);
        if (adm.status === 'CANCELLED') {
          throw new BadRequestException(
            'Cannot add installments to a cancelled admission',
          );
        }

        const maxInst = await tx.feeInstallment.aggregate({
          where: { tenantId: actor.tenantId, admissionId: adm.id },
          _max: { installmentNumber: true },
        });
        const nextNum = (maxInst._max.installmentNumber ?? 0) + 1;
        const addPaise = BigInt(dto.amountPaise);
        const dueDate = new Date(dto.dueDate);
        const todayMidnight = new Date();
        todayMidnight.setHours(0, 0, 0, 0);

        const created = await tx.feeInstallment.create({
          data: {
            tenantId: actor.tenantId,
            branchId: adm.branchId,
            admissionId: adm.id,
            installmentNumber: nextNum,
            title: dto.title.trim(),
            dueDate,
            amountPaise: addPaise,
            amount: paiseToRupeesNumber(addPaise),
            paidAmountPaise: 0n,
            paidAmount: 0,
            status: dueDate < todayMidnight ? 'OVERDUE' : 'PENDING',
          },
        });

        const prevNetPaise = BigInt(
          Math.round(Number(adm.netFeeTotal) * 100),
        );
        await tx.admission.update({
          where: { id: adm.id },
          data: {
            netFeeTotal: paiseToRupeesNumber(prevNetPaise + addPaise),
            installmentCount: adm.installmentCount + 1,
          },
        });

        const prevBal = await this.getAdmissionRunningBalancePaise(
          tx,
          actor.tenantId,
          adm.id,
        );
        await tx.feeLedgerEntry.create({
          data: {
            tenantId: actor.tenantId,
            branchId: adm.branchId,
            admissionId: adm.id,
            installmentId: created.id,
            createdByUserId: actor.userId,
            entryType: 'FEE_ASSESSED',
            direction: 'DEBIT',
            amountPaise: addPaise,
            runningBalancePaise: prevBal + addPaise,
            description: `Additional installment created: ${created.title}`,
            referenceCode: adm.admissionNumber,
          },
        });

        await this.syncBatchEnrollmentFeePaid(
          tx,
          actor.tenantId,
          adm.id,
          adm.batchEnrollmentId,
        );

        return created;
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: inst.branchId,
      actorUserId: actor.userId,
      action: 'FINANCE_INSTALLMENT_CREATED',
      resourceType: 'fee_installments',
      resourceId: inst.id,
      metadata: {
        admissionId: inst.admissionId,
        amountPaise: Number(inst.amountPaise),
      },
      ipAddress,
    });

    return {
      ...inst,
      amountPaise: Number(inst.amountPaise),
      amountRupees: paiseToRupeesNumber(inst.amountPaise),
      paidAmountPaise: Number(inst.paidAmountPaise),
      paidAmountRupees: paiseToRupeesNumber(inst.paidAmountPaise),
    };
  }

  async getMyFees(actor: AuthenticatedUser) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const admissions = await tx.admission.findMany({
          where: {
            tenantId: actor.tenantId,
            studentUserId: actor.userId,
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            admissionNumber: true,
            admissionDate: true,
            status: true,
            netFeeTotal: true,
            discountAmount: true,
            course: { select: { id: true, code: true, name: true } },
            batch: { select: { id: true, code: true, name: true } },
            branch: { select: { id: true, code: true, name: true } },
            installments: {
              orderBy: { installmentNumber: 'asc' },
              select: {
                id: true,
                installmentNumber: true,
                title: true,
                dueDate: true,
                amountPaise: true,
                paidAmountPaise: true,
                status: true,
                paidAt: true,
              },
            },
            receipts: {
              orderBy: { issuedAt: 'desc' },
              select: {
                id: true,
                receiptNumber: true,
                financialYear: true,
                amountPaise: true,
                paymentMethod: true,
                transactionReference: true,
                issuedAt: true,
                isReversed: true,
              },
            },
          },
        });

        return admissions.map((a) => ({
          ...a,
          netFeeTotal: Number(a.netFeeTotal),
          discountAmount: Number(a.discountAmount),
          installments: a.installments.map((i) => ({
            ...i,
            amountPaise: Number(i.amountPaise),
            amountRupees: paiseToRupeesNumber(i.amountPaise),
            paidAmountPaise: Number(i.paidAmountPaise),
            paidAmountRupees: paiseToRupeesNumber(i.paidAmountPaise),
          })),
          receipts: a.receipts.map((r) => ({
            ...r,
            amountPaise: Number(r.amountPaise),
            amountRupees: paiseToRupeesNumber(r.amountPaise),
          })),
        }));
      },
    );
  }
}
