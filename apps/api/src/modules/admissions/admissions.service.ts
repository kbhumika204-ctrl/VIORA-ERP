import { randomBytes, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import {
  LocalPrivateStorageAdapter,
  validateAdmissionUpload,
} from '../../common/storage/local-private-storage.adapter';
import { STORAGE_PORT } from '../../common/storage/storage.port';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  ADMISSION_DOCUMENT_TYPES,
  PayInstallmentDto,
  UpdateAdmissionStatusDto,
} from './dto/admission-actions.dto';
import { CreateAdmissionDto } from './dto/create-admission.dto';
import { ListAdmissionsQueryDto } from './dto/list-admissions-query.dto';

export interface UploadedAdmissionFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const ADMISSION_SELECT = {
  id: true,
  tenantId: true,
  branchId: true,
  inquiryId: true,
  studentUserId: true,
  courseId: true,
  batchId: true,
  batchEnrollmentId: true,
  counselorUserId: true,
  admissionNumber: true,
  admissionDate: true,
  status: true,
  studentName: true,
  phone: true,
  email: true,
  dateOfBirth: true,
  gender: true,
  guardianName: true,
  guardianPhone: true,
  address: true,
  qualification: true,
  notes: true,
  tuitionFee: true,
  registrationFee: true,
  discountAmount: true,
  netFeeTotal: true,
  upfrontPaid: true,
  installmentCount: true,
  createdAt: true,
  updatedAt: true,
  branch: { select: { id: true, code: true, name: true } },
  course: { select: { id: true, code: true, name: true, durationLabel: true } },
  batch: { select: { id: true, code: true, name: true, timingLabel: true } },
  counselorUser: { select: { id: true, fullName: true, email: true } },
  inquiry: { select: { id: true, inquiryNumber: true, source: true } },
  installments: {
    orderBy: { installmentNumber: 'asc' as const },
    select: {
      id: true,
      installmentNumber: true,
      title: true,
      dueDate: true,
      amount: true,
      paidAmount: true,
      status: true,
      paidAt: true,
    },
  },
  documents: {
    orderBy: { createdAt: 'desc' as const },
    select: {
      id: true,
      documentType: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
  },
};

function formatAdmission<
  T extends {
    tuitionFee: unknown;
    registrationFee: unknown;
    discountAmount: unknown;
    netFeeTotal: unknown;
    upfrontPaid: unknown;
    installments: Array<{ amount: unknown; paidAmount: unknown }>;
  },
>(adm: T) {
  const installments = adm.installments.map((inst) => ({
    ...inst,
    amount: Number(inst.amount),
    paidAmount: Number(inst.paidAmount),
  }));
  const netFeeTotal = Number(adm.netFeeTotal);
  const totalPaid = Number(
    installments.reduce((sum, i) => sum + i.paidAmount, 0).toFixed(2),
  );
  return {
    ...adm,
    tuitionFee: Number(adm.tuitionFee),
    registrationFee: Number(adm.registrationFee),
    discountAmount: Number(adm.discountAmount),
    netFeeTotal,
    upfrontPaid: Number(adm.upfrontPaid),
    totalPaid,
    balanceDue: Number(Math.max(0, netFeeTotal - totalPaid).toFixed(2)),
    installments,
  };
}

@Injectable()
export class AdmissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Inject(STORAGE_PORT)
    private readonly storage: LocalPrivateStorageAdapter,
  ) {}

  async list(actor: AuthenticatedUser, query?: ListAdmissionsQueryDto) {
    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      query?.branchId &&
      query.branchId !== actor.branchId
    ) {
      throw new ForbiddenException(
        'Cannot inspect admissions outside your permitted branch',
      );
    }

    const search = query?.search?.trim();

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const rows = await tx.admission.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(query?.branchId ? { branchId: query.branchId } : {}),
            ...(query?.courseId ? { courseId: query.courseId } : {}),
            ...(query?.batchId ? { batchId: query.batchId } : {}),
            ...(query?.status ? { status: query.status } : {}),
            ...(search
              ? {
                  OR: [
                    {
                      admissionNumber: {
                        contains: search,
                        mode: 'insensitive',
                      },
                    },
                    { studentName: { contains: search, mode: 'insensitive' } },
                    { phone: { contains: search, mode: 'insensitive' } },
                    { email: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          orderBy: [{ createdAt: 'desc' }],
          select: ADMISSION_SELECT,
        });

        return rows.map((row) => formatAdmission(row));
      },
    );
  }

  async getOne(actor: AuthenticatedUser, admissionId: string) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const adm = await tx.admission.findFirst({
          where: { id: admissionId, tenantId: actor.tenantId },
          select: ADMISSION_SELECT,
        });
        if (!adm) {
          throw new NotFoundException('Admission not found');
        }
        return formatAdmission(adm);
      },
    );
  }

  async create(
    actor: AuthenticatedUser,
    dto: CreateAdmissionDto,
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
        'Cannot create admissions outside your permitted branch',
      );
    }
    if ((dto.discountAmount ?? 0) > 0 && actor.roleCode !== 'SUPER_ADMIN') {
      throw new ForbiddenException(
        'Only SUPER_ADMIN can apply discounts or alter global fee structures',
      );
    }

    const rawPassword =
      dto.studentPassword ?? randomBytes(16).toString('base64url');
    const preHashedPassword = !dto.studentUserId
      ? await argon2.hash(rawPassword, { type: argon2.argon2id })
      : null;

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

        let sourceInquiry: {
          id: string;
          branchId: string;
          status: 'NEW' | 'CONTACTED' | 'INTERESTED' | 'CONVERTED' | 'LOST';
          studentName: string;
          phone: string;
          email: string | null;
          assignedCounselorId: string | null;
        } | null = null;

        if (dto.inquiryId) {
          sourceInquiry = await tx.inquiry.findFirst({
            where: { id: dto.inquiryId, tenantId: actor.tenantId },
            select: {
              id: true,
              branchId: true,
              status: true,
              studentName: true,
              phone: true,
              email: true,
              assignedCounselorId: true,
            },
          });
          if (!sourceInquiry) {
            throw new NotFoundException('Source inquiry not found');
          }
          if (sourceInquiry.branchId !== branch.id) {
            throw new BadRequestException(
              'Inquiry belongs to a different branch',
            );
          }
          if (sourceInquiry.status === 'CONVERTED') {
            throw new ConflictException(
              'This inquiry has already been converted into an admission',
            );
          }
        }

        const studentName = (
          dto.studentName ??
          sourceInquiry?.studentName ??
          ''
        ).trim();
        const phone = (dto.phone ?? sourceInquiry?.phone ?? '').trim();
        const email = (dto.email ?? sourceInquiry?.email ?? '')
          .trim()
          .toLowerCase();

        if (!dto.studentUserId && (!studentName || !phone || !email)) {
          throw new BadRequestException(
            'studentName, phone, and email are required to create student admission',
          );
        }

        const course = await tx.course.findFirst({
          where: {
            id: dto.courseId,
            tenantId: actor.tenantId,
            status: 'ACTIVE',
          },
          select: {
            id: true,
            code: true,
            defaultFee: true,
            registrationFee: true,
          },
        });
        if (!course) {
          throw new NotFoundException('Active course not found');
        }

        const batch = await tx.batch.findFirst({
          where: {
            id: dto.batchId,
            tenantId: actor.tenantId,
            branchId: branch.id,
            courseId: course.id,
          },
          select: { id: true, code: true, capacity: true, status: true },
        });
        if (!batch) {
          throw new NotFoundException(
            'Batch not found for selected branch and course',
          );
        }
        if (batch.status === 'CANCELLED' || batch.status === 'COMPLETED') {
          throw new BadRequestException(
            `Cannot admit into a ${batch.status} batch`,
          );
        }

        const activeSeats = await tx.batchEnrollment.count({
          where: {
            tenantId: actor.tenantId,
            batchId: batch.id,
            status: 'ACTIVE',
          },
        });
        if (activeSeats >= batch.capacity) {
          throw new BadRequestException(
            `Selected batch "${batch.code}" has reached capacity (${batch.capacity})`,
          );
        }

        // Resolve or create STUDENT user
        let studentUser: {
          id: string;
          fullName: string;
          email: string;
          phone: string | null;
        };

        if (dto.studentUserId) {
          const existingUser = await tx.user.findFirst({
            where: {
              id: dto.studentUserId,
              tenantId: actor.tenantId,
              status: 'ACTIVE',
            },
            select: {
              id: true,
              branchId: true,
              fullName: true,
              email: true,
              phone: true,
              role: { select: { code: true } },
            },
          });
          if (!existingUser) {
            throw new NotFoundException('Active student user not found');
          }
          if (existingUser.role.code !== 'STUDENT') {
            throw new BadRequestException('User must have STUDENT role');
          }
          if (existingUser.branchId !== branch.id) {
            throw new BadRequestException(
              'Student user belongs to a different branch',
            );
          }
          studentUser = existingUser;
        } else {
          const existingByEmail = await tx.user.findUnique({
            where: { tenantId_email: { tenantId: actor.tenantId, email } },
            select: {
              id: true,
              branchId: true,
              fullName: true,
              email: true,
              phone: true,
              role: { select: { code: true } },
            },
          });

          if (existingByEmail) {
            if (
              existingByEmail.role.code === 'STUDENT' &&
              existingByEmail.branchId === branch.id
            ) {
              studentUser = existingByEmail;
            } else {
              throw new ConflictException(
                `An account with email "${email}" already exists in this institute with role ${existingByEmail.role.code}`,
              );
            }
          } else {
            const studentRole = await tx.role.findUnique({
              where: {
                tenantId_code: { tenantId: actor.tenantId, code: 'STUDENT' },
              },
              select: { id: true },
            });
            if (!studentRole) {
              throw new NotFoundException('System STUDENT role not found');
            }
            studentUser = await tx.user.create({
              data: {
                tenantId: actor.tenantId,
                branchId: branch.id,
                roleId: studentRole.id,
                email,
                fullName: studentName,
                phone: phone || null,
                passwordHash: preHashedPassword!,
              },
              select: { id: true, fullName: true, email: true, phone: true },
            });
          }
        }

        const alreadyEnrolled = await tx.batchEnrollment.findUnique({
          where: {
            batchId_studentUserId: {
              batchId: batch.id,
              studentUserId: studentUser.id,
            },
          },
          select: { id: true },
        });
        if (alreadyEnrolled) {
          throw new ConflictException(
            'Student is already enrolled in the selected batch',
          );
        }

        // Compute Fee Plan & Installment Schedule cleanly in integer cents
        const tuitionFee = Number(course.defaultFee);
        const registrationFee = Number(course.registrationFee);
        const discountAmount = dto.discountAmount ?? 0;
        const grossFee = tuitionFee + registrationFee;
        if (discountAmount > grossFee) {
          throw new BadRequestException(
            'Discount amount cannot exceed total course + registration fee',
          );
        }
        const netFeeTotal = Number((grossFee - discountAmount).toFixed(2));
        const upfrontPaid = Number((dto.upfrontPaid ?? 0).toFixed(2));
        if (upfrontPaid > netFeeTotal) {
          throw new BadRequestException(
            'Upfront payment cannot exceed net fee total',
          );
        }

        const installmentCount = dto.installmentCount ?? 1;
        const intervalDays = dto.installmentIntervalDays ?? 30;
        const admissionDate = dto.admissionDate
          ? new Date(dto.admissionDate)
          : new Date();
        const firstDue = dto.firstDueDate
          ? new Date(dto.firstDueDate)
          : new Date(admissionDate);

        const totalCents = Math.round(netFeeTotal * 100);
        const baseCents = Math.floor(totalCents / installmentCount);
        const remainderCents = totalCents - baseCents * installmentCount;
        let remainingUpfrontCents = Math.round(upfrontPaid * 100);
        const todayMidnight = new Date();
        todayMidnight.setHours(0, 0, 0, 0);

        const installmentRows = Array.from(
          { length: installmentCount },
          (_, idx) => {
            const amountCents =
              idx === installmentCount - 1
                ? baseCents + remainderCents
                : baseCents;
            const paidCents = Math.min(amountCents, remainingUpfrontCents);
            remainingUpfrontCents -= paidCents;

            const due = new Date(firstDue);
            due.setDate(due.getDate() + idx * intervalDays);

            const isFullyPaid = paidCents >= amountCents && amountCents >= 0;
            const isPartial = paidCents > 0 && paidCents < amountCents;
            const instStatus = isFullyPaid
              ? ('PAID' as const)
              : isPartial
                ? ('PARTIAL' as const)
                : due < todayMidnight
                  ? ('OVERDUE' as const)
                  : ('PENDING' as const);

            return {
              tenantId: actor.tenantId,
              branchId: branch.id,
              installmentNumber: idx + 1,
              title:
                idx === 0 && installmentCount > 1
                  ? 'Admission Down Payment / Inst 1'
                  : `Installment ${idx + 1}`,
              dueDate: due,
              amount: Number((amountCents / 100).toFixed(2)),
              paidAmount: Number((paidCents / 100).toFixed(2)),
              amountPaise: BigInt(amountCents),
              paidAmountPaise: BigInt(paidCents),
              status: instStatus,
              paidAt: paidCents > 0 ? new Date() : null,
            };
          },
        );

        const suffix = Date.now().toString(36).toUpperCase();
        const enrollmentNumber = `ENR-${batch.code.slice(0, 10)}-${suffix}`;
        const admissionNumber = `ADM-${branch.code.slice(0, 6)}-${suffix}`;

        const enrollment = await tx.batchEnrollment.create({
          data: {
            tenantId: actor.tenantId,
            branchId: branch.id,
            batchId: batch.id,
            studentUserId: studentUser.id,
            enrollmentNumber,
            feeAgreed: netFeeTotal,
            feePaid: upfrontPaid,
            status: 'ACTIVE',
          },
          select: { id: true },
        });

        const createdAdmission = await tx.admission.create({
          data: {
            tenantId: actor.tenantId,
            branchId: branch.id,
            inquiryId: sourceInquiry?.id ?? null,
            studentUserId: studentUser.id,
            courseId: course.id,
            batchId: batch.id,
            batchEnrollmentId: enrollment.id,
            counselorUserId:
              sourceInquiry?.assignedCounselorId ?? actor.userId,
            admissionNumber,
            admissionDate,
            status: dto.status ?? 'CONFIRMED',
            studentName: studentName || studentUser.fullName,
            phone: phone || studentUser.phone || 'N/A',
            email: email || studentUser.email,
            dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
            gender: dto.gender?.trim() || null,
            guardianName: dto.guardianName?.trim() || null,
            guardianPhone: dto.guardianPhone?.trim() || null,
            address: dto.address?.trim() || null,
            qualification: dto.qualification?.trim() || null,
            notes: dto.notes?.trim() || null,
            tuitionFee,
            registrationFee,
            discountAmount,
            netFeeTotal,
            upfrontPaid,
            installmentCount,
            installments: {
              create: installmentRows,
            },
          },
          select: ADMISSION_SELECT,
        });

        await tx.feeLedgerEntry.create({
          data: {
            tenantId: actor.tenantId,
            branchId: branch.id,
            admissionId: createdAdmission.id,
            createdByUserId: actor.userId,
            entryType: 'FEE_ASSESSED',
            direction: 'DEBIT',
            amountPaise: BigInt(totalCents),
            runningBalancePaise: BigInt(totalCents),
            description: `Course fee assessed for ${course.code} (${admissionNumber})`,
            referenceCode: admissionNumber,
          },
        });

        const upfrontCents = Math.round(upfrontPaid * 100);
        if (upfrontCents > 0) {
          await tx.feeLedgerEntry.create({
            data: {
              tenantId: actor.tenantId,
              branchId: branch.id,
              admissionId: createdAdmission.id,
              createdByUserId: actor.userId,
              entryType: 'PAYMENT_CREDIT',
              direction: 'CREDIT',
              amountPaise: BigInt(upfrontCents),
              runningBalancePaise: BigInt(totalCents - upfrontCents),
              description: `Upfront admission payment recorded (${admissionNumber})`,
              referenceCode: admissionNumber,
            },
          });
        }

        if (sourceInquiry) {
          await tx.inquiryFollowUp.updateMany({
            where: {
              tenantId: actor.tenantId,
              inquiryId: sourceInquiry.id,
              isCompleted: false,
            },
            data: { isCompleted: true },
          });

          await tx.inquiry.update({
            where: { id: sourceInquiry.id },
            data: {
              status: 'CONVERTED',
              convertedAt: new Date(),
              nextFollowUpAt: null,
              outcome: `Converted to Admission ${createdAdmission.admissionNumber}`,
            },
          });

          await tx.inquiryFollowUp.create({
            data: {
              tenantId: actor.tenantId,
              branchId: branch.id,
              inquiryId: sourceInquiry.id,
              actorUserId: actor.userId,
              actionType: 'CONVERTED',
              fromStatus: sourceInquiry.status,
              toStatus: 'CONVERTED',
              notes: `Converted into Admission ${createdAdmission.admissionNumber} (Batch: ${batch.code})`,
              outcome: 'Converted to Admission',
              isCompleted: true,
            },
          });
        }

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: branch.id,
          actorUserId: actor.userId,
          action: sourceInquiry
            ? 'INQUIRY_CONVERTED_TO_ADMISSION'
            : 'ADMISSION_CREATED',
          resourceType: 'admission',
          resourceId: createdAdmission.id,
          metadata: {
            admissionNumber: createdAdmission.admissionNumber,
            inquiryId: sourceInquiry?.id ?? null,
            courseId: course.id,
            batchId: batch.id,
            netFeeTotal,
            upfrontPaid,
            installmentCount,
          },
          ipAddress,
        });

        return formatAdmission(createdAdmission);
      },
    );
  }

  async updateStatus(
    actor: AuthenticatedUser,
    admissionId: string,
    dto: UpdateAdmissionStatusDto,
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
        const existing = await tx.admission.findFirst({
          where: { id: admissionId, tenantId: actor.tenantId },
          select: {
            id: true,
            branchId: true,
            status: true,
            batchEnrollmentId: true,
          },
        });
        if (!existing) {
          throw new NotFoundException('Admission not found');
        }
        if (
          actor.roleCode !== 'SUPER_ADMIN' &&
          existing.branchId !== actor.branchId
        ) {
          throw new ForbiddenException(
            'Cannot update admission outside your permitted branch',
          );
        }

        if (dto.status === 'CANCELLED' && existing.batchEnrollmentId) {
          await tx.batchEnrollment.update({
            where: { id: existing.batchEnrollmentId },
            data: { status: 'DROPPED' },
          });
          await tx.feeInstallment.updateMany({
            where: {
              tenantId: actor.tenantId,
              admissionId: existing.id,
              status: { in: ['PENDING', 'OVERDUE'] },
            },
            data: { status: 'WAIVED' },
          });
        }

        const updated = await tx.admission.update({
          where: { id: existing.id },
          data: {
            status: dto.status,
            ...(dto.notes !== undefined
              ? { notes: dto.notes.trim() || null }
              : {}),
          },
          select: ADMISSION_SELECT,
        });

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: existing.branchId,
          actorUserId: actor.userId,
          action: 'ADMISSION_STATUS_UPDATED',
          resourceType: 'admission',
          resourceId: existing.id,
          metadata: { fromStatus: existing.status, toStatus: dto.status },
          ipAddress,
        });

        return formatAdmission(updated);
      },
    );
  }

  async payInstallment(
    actor: AuthenticatedUser,
    admissionId: string,
    installmentId: string,
    dto: PayInstallmentDto,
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
        const adm = await tx.admission.findFirst({
          where: { id: admissionId, tenantId: actor.tenantId },
          select: {
            id: true,
            branchId: true,
            status: true,
            batchEnrollmentId: true,
          },
        });
        if (!adm) {
          throw new NotFoundException('Admission not found');
        }
        if (
          actor.roleCode !== 'SUPER_ADMIN' &&
          adm.branchId !== actor.branchId
        ) {
          throw new ForbiddenException(
            'Cannot collect payments outside your permitted branch',
          );
        }
        if (adm.status === 'CANCELLED') {
          throw new BadRequestException(
            'Cannot pay installment for a cancelled admission',
          );
        }

        const inst = await tx.feeInstallment.findFirst({
          where: {
            id: installmentId,
            admissionId: adm.id,
            tenantId: actor.tenantId,
          },
        });
        if (!inst) {
          throw new NotFoundException('Installment not found');
        }
        if (inst.status === 'WAIVED') {
          throw new BadRequestException('Installment has been waived');
        }

        const totalAmount = Number(inst.amount);
        const alreadyPaid = Number(inst.paidAmount);
        const remaining = Number((totalAmount - alreadyPaid).toFixed(2));
        if (dto.amountPaid > remaining + 0.001) {
          throw new BadRequestException(
            `Payment (${dto.amountPaid}) exceeds installment remaining balance (${remaining})`,
          );
        }

        const nextPaid = Number((alreadyPaid + dto.amountPaid).toFixed(2));
        const nextPaidPaise = Math.round(nextPaid * 100);
        const totalPaise = Math.round(totalAmount * 100);
        const nextStatus =
          nextPaidPaise >= totalPaise
            ? 'PAID'
            : nextPaidPaise > 0
              ? 'PARTIAL'
              : inst.status;

        await tx.feeInstallment.update({
          where: { id: inst.id },
          data: {
            paidAmount: nextPaid,
            paidAmountPaise: BigInt(nextPaidPaise),
            status: nextStatus,
            paidAt: new Date(),
          },
        });

        const allInstallments = await tx.feeInstallment.findMany({
          where: { admissionId: adm.id, tenantId: actor.tenantId },
          select: { paidAmount: true },
        });
        const totalAdmissionPaid = Number(
          allInstallments
            .reduce((sum, r) => sum + Number(r.paidAmount), 0)
            .toFixed(2),
        );

        if (adm.batchEnrollmentId) {
          await tx.batchEnrollment.update({
            where: { id: adm.batchEnrollmentId },
            data: { feePaid: totalAdmissionPaid },
          });
        }

        await this.auditService.recordWithClient(tx, {
          tenantId: actor.tenantId,
          branchId: adm.branchId,
          actorUserId: actor.userId,
          action: 'ADMISSION_INSTALLMENT_PAID',
          resourceType: 'fee_installment',
          resourceId: inst.id,
          metadata: {
            admissionId: adm.id,
            installmentNumber: inst.installmentNumber,
            amountPaid: dto.amountPaid,
            totalAdmissionPaid,
          },
          ipAddress,
        });

        const updatedAdmission = await tx.admission.findUniqueOrThrow({
          where: { id: adm.id },
          select: ADMISSION_SELECT,
        });
        return formatAdmission(updatedAdmission);
      },
    );
  }

  async uploadDocument(
    actor: AuthenticatedUser,
    admissionId: string,
    file: UploadedAdmissionFile | undefined,
    documentType: (typeof ADMISSION_DOCUMENT_TYPES)[number],
    ipAddress?: string,
  ) {
    if (!file) {
      throw new BadRequestException('Document file is required');
    }
    if (!ADMISSION_DOCUMENT_TYPES.includes(documentType)) {
      throw new BadRequestException('Invalid documentType');
    }

    const { ext, sanitizedName, sha256 } = validateAdmissionUpload(file);

    const admission = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) =>
        tx.admission.findFirst({
          where: { id: admissionId, tenantId: actor.tenantId },
          select: { id: true, branchId: true },
        }),
    );

    if (!admission) {
      throw new NotFoundException('Admission not found');
    }
    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      admission.branchId !== actor.branchId
    ) {
      throw new ForbiddenException(
        'Cannot upload documents outside your permitted branch',
      );
    }

    const storageKey = `${actor.tenantId}/${admission.id}/${randomUUID()}.${ext}`;
    await this.storage.uploadPrivateObject({
      key: storageKey,
      body: file.buffer,
      contentType: file.mimetype,
      metadata: {
        tenantId: actor.tenantId,
        admissionId: admission.id,
        sha256,
      },
    });

    try {
      return await this.prisma.withRlsContext(
        {
          tenantId: actor.tenantId,
          userId: actor.userId,
          branchId: actor.branchId,
          role: actor.roleCode,
        },
        async (tx) => {
          const doc = await tx.admissionDocument.create({
            data: {
              tenantId: actor.tenantId,
              branchId: admission.branchId,
              admissionId: admission.id,
              uploadedByUserId: actor.userId,
              documentType,
              originalName: sanitizedName,
              storageKey,
              mimeType: file.mimetype,
              sizeBytes: file.size,
              sha256,
            },
            select: {
              id: true,
              documentType: true,
              originalName: true,
              mimeType: true,
              sizeBytes: true,
              createdAt: true,
            },
          });

          await this.auditService.recordWithClient(tx, {
            tenantId: actor.tenantId,
            branchId: admission.branchId,
            actorUserId: actor.userId,
            action: 'ADMISSION_DOCUMENT_UPLOADED',
            resourceType: 'admission_document',
            resourceId: doc.id,
            metadata: {
              admissionId: admission.id,
              documentType,
              sizeBytes: doc.sizeBytes,
            },
            ipAddress,
          });

          return doc;
        },
      );
    } catch (err) {
      await this.storage.deleteObject(storageKey);
      throw err;
    }
  }

  async downloadDocument(
    actor: AuthenticatedUser,
    admissionId: string,
    documentId: string,
  ) {
    const doc = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) =>
        tx.admissionDocument.findFirst({
          where: {
            id: documentId,
            admissionId,
            tenantId: actor.tenantId,
          },
          select: {
            id: true,
            originalName: true,
            storageKey: true,
            mimeType: true,
            sizeBytes: true,
          },
        }),
    );

    if (!doc) {
      throw new NotFoundException('Admission document not found');
    }

    const buffer = await this.storage.readPrivateObject(doc.storageKey);
    return {
      buffer,
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
    };
  }
}
