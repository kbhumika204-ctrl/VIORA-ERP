import { randomBytes, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { validateTemplateImageUpload } from '../../common/storage/file-security.util';
import { LocalPrivateStorageAdapter } from '../../common/storage/local-private-storage.adapter';
import { AppEnv } from '../../config/env.schema';
import { Prisma, PrismaClient } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService, RecordAuditEntry } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  buildCertificatePdf,
  CertificatePdfImageAsset,
  CertificateTemplateKey,
} from './certificate-pdf.util';

const TEMPLATE_KEYS: readonly CertificateTemplateKey[] = [
  'CLASSIC_FOREST',
  'ROYAL_GOLD',
  'MODERN_EMERALD',
  'CUSTOM_UPLOAD',
];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function maskStudentName(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .map((part) => {
      if (part.length <= 1) return `${part}*`;
      if (part.length === 2) return `${part[0]}*`;
      return `${part[0]}${'*'.repeat(Math.min(4, part.length - 1))}`;
    })
    .join(' ');
}

export class IssueCertificateDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  batchId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  studentUserId!: string;

  @ApiProperty({ example: 'Certificate of Completion - Python Mastery' })
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @ApiPropertyOptional({ example: 'A+' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  grade?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;

  @ApiPropertyOptional({ enum: TEMPLATE_KEYS })
  @IsOptional()
  @IsIn(TEMPLATE_KEYS)
  templateKey?: CertificateTemplateKey;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Optional center certificate template & signature config ID',
  })
  @IsOptional()
  @IsUUID()
  templateConfigId?: string;

  @ApiPropertyOptional({
    description:
      'If true (or issued by FACULTY), creates as PENDING_APPROVAL until approved by Admin.',
  })
  @IsOptional()
  @IsBoolean()
  requireApproval?: boolean;

  @ApiPropertyOptional({
    description:
      'If true, enforces that the student enrollment or batch is marked COMPLETED.',
  })
  @IsOptional()
  @IsBoolean()
  requireCompletedBatch?: boolean;
}

export class BulkIssueCertificatesDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  batchId!: string;

  @ApiProperty({ type: [String], format: 'uuid' })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  studentUserIds!: string[];

  @ApiProperty({ example: 'Certificate of Completion - Python Mastery' })
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @ApiPropertyOptional({ example: 'A+' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  grade?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;

  @ApiPropertyOptional({ enum: TEMPLATE_KEYS })
  @IsOptional()
  @IsIn(TEMPLATE_KEYS)
  templateKey?: CertificateTemplateKey;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Optional center certificate template & signature config ID',
  })
  @IsOptional()
  @IsUUID()
  templateConfigId?: string;

  @ApiPropertyOptional({
    description:
      'If true (or issued by FACULTY), creates as PENDING_APPROVAL until approved by Admin.',
  })
  @IsOptional()
  @IsBoolean()
  requireApproval?: boolean;

  @ApiPropertyOptional({
    description:
      'If true, enforces that each student enrollment or batch is marked COMPLETED.',
  })
  @IsOptional()
  @IsBoolean()
  requireCompletedBatch?: boolean;
}

export class RevokeCertificateDto {
  @ApiProperty({ example: 'Administrative correction: duplicate entry' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class UpsertCertificateTemplateDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiProperty({ example: 'Main Center Official Certificate Format' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ example: 'Dr. Bhumika Kothari' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  signatoryName?: string;

  @ApiPropertyOptional({ example: 'Center Director' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  signatoryTitle?: string;
}

@Injectable()
export class CertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<AppEnv, true>,
    private readonly storage: LocalPrivateStorageAdapter,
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

  async listCertificates(actor: AuthenticatedUser, branchId?: string) {
    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      branchId &&
      branchId !== actor.branchId
    ) {
      throw new ForbiddenException(
        'Cannot inspect certificates outside your permitted branch',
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
        const rows = await tx.certificate.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            ...this.studentCertificateScope(actor),
          },
          orderBy: { issuedAt: 'desc' },
          select: {
            id: true,
            certificateNumber: true,
            verificationToken: true,
            templateKey: true,
            templateConfigId: true,
            status: true,
            title: true,
            grade: true,
            remarks: true,
            issuedAt: true,
            approvedAt: true,
            revokedAt: true,
            revocationReason: true,
            branch: { select: { id: true, code: true, name: true } },
            course: {
              select: { id: true, code: true, name: true, durationLabel: true },
            },
            batch: { select: { id: true, code: true, name: true } },
            studentUser: { select: { id: true, fullName: true, email: true } },
            issuedBy: { select: { id: true, fullName: true } },
            approvedBy: { select: { id: true, fullName: true } },
            revokedBy: { select: { id: true, fullName: true } },
            templateConfig: {
              select: {
                id: true,
                name: true,
                templateObjectKey: true,
                signatureObjectKey: true,
                signatoryName: true,
                signatoryTitle: true,
              },
            },
          },
        });
        return rows.map(({ templateConfig, ...rest }) => ({
          ...rest,
          templateConfig: templateConfig
            ? {
                id: templateConfig.id,
                name: templateConfig.name,
                hasTemplateImage: Boolean(templateConfig.templateObjectKey),
                hasSignatureImage: Boolean(templateConfig.signatureObjectKey),
                signatoryName: templateConfig.signatoryName,
                signatoryTitle: templateConfig.signatoryTitle,
              }
            : null,
        }));
      },
    );
  }

  async issueCertificate(
    actor: AuthenticatedUser,
    dto: IssueCertificateDto,
    ipAddress?: string,
  ) {
    const needsApproval =
      dto.requireApproval === true || actor.roleCode === 'FACULTY';

    const cert = await this.prisma.withRlsContext(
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
            courseId: true,
            status: true,
            branch: { select: { code: true } },
            course: { select: { name: true } },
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
            'Cannot issue certificate for another branch',
          );
        }

        const enrollment = await tx.batchEnrollment.findFirst({
          where: {
            tenantId: actor.tenantId,
            batchId: batch.id,
            studentUserId: dto.studentUserId,
            status: { in: ['ACTIVE', 'COMPLETED'] },
          },
          select: { id: true, status: true },
        });
        if (!enrollment) {
          throw new NotFoundException(
            'Student is not enrolled in the selected batch',
          );
        }

        if (
          dto.requireCompletedBatch &&
          enrollment.status !== 'COMPLETED' &&
          batch.status !== 'COMPLETED'
        ) {
          throw new BadRequestException(
            'Course completion validation failed: student enrollment or batch must be COMPLETED',
          );
        }

        const existing = await tx.certificate.findUnique({
          where: {
            batchId_studentUserId: {
              batchId: batch.id,
              studentUserId: dto.studentUserId,
            },
          },
        });
        if (existing) {
          throw new ConflictException(
            'Certificate already issued to this student for this batch',
          );
        }

        // Resolve center certificate template & signature config if applicable
        const { resolvedTemplateConfigId, resolvedTemplateKey } =
          await this.resolveTemplateSelection(tx, {
            tenantId: actor.tenantId,
            branchId: batch.branchId,
            courseId: batch.courseId,
            templateKey: dto.templateKey,
            templateConfigId: dto.templateConfigId,
          });

        const suffix = `${Date.now().toString(36).toUpperCase()}${randomBytes(2).toString('hex').toUpperCase()}`;
        const certificateNumber = `CERT-${batch.branch.code.slice(0, 6).toUpperCase()}-${suffix}`;

        return tx.certificate.create({
          data: {
            tenantId: actor.tenantId,
            branchId: batch.branchId,
            courseId: batch.courseId,
            batchId: batch.id,
            studentUserId: dto.studentUserId,
            issuedByUserId: actor.userId,
            approvedByUserId: needsApproval ? null : actor.userId,
            approvedAt: needsApproval ? null : new Date(),
            certificateNumber,
            templateKey: resolvedTemplateKey,
            templateConfigId: resolvedTemplateConfigId,
            status: needsApproval ? 'PENDING_APPROVAL' : 'ISSUED',
            title: dto.title.trim(),
            grade: dto.grade?.trim() || null,
            remarks: dto.remarks?.trim() || null,
          },
          select: {
            id: true,
            branchId: true,
            certificateNumber: true,
            verificationToken: true,
            templateKey: true,
            templateConfigId: true,
            status: true,
            title: true,
            grade: true,
            issuedAt: true,
            approvedAt: true,
            course: { select: { code: true, name: true } },
            batch: { select: { code: true, name: true } },
            studentUser: { select: { id: true, fullName: true } },
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: cert.branchId,
      actorUserId: actor.userId,
      action:
        cert.status === 'ISSUED'
          ? 'CERTIFICATE_ISSUED'
          : 'CERTIFICATE_SUBMITTED_FOR_APPROVAL',
      resourceType: 'certificates',
      resourceId: cert.id,
      metadata: {
        certificateNumber: cert.certificateNumber,
        studentUserId: cert.studentUser.id,
        status: cert.status,
      },
      ipAddress,
    });

    if (cert.status === 'ISSUED') {
      await this.notifications.dispatchNotification({
        tenantId: actor.tenantId,
        branchId: cert.branchId,
        userId: cert.studentUser.id,
        actorRole: actor.roleCode,
        type: 'CERTIFICATE_ISSUED',
        title: `Certificate Issued: ${cert.title}`,
        message: `Your certificate ${cert.certificateNumber} for ${cert.course.name} has been issued and is ready to download.`,
        actionNav: 'student_portal',
        dedupKey: `cert-issued:${cert.id}`,
      });
    }

    return cert;
  }

  /** Enforce that students can only view their own ISSUED certificates for active/completed enrollments. */
  private studentCertificateScope(
    actor: AuthenticatedUser,
  ): Prisma.CertificateWhereInput {
    if (actor.roleCode !== 'STUDENT') return {};
    return {
      studentUserId: actor.userId,
      status: 'ISSUED',
      batch: {
        enrollments: {
          some: {
            studentUserId: actor.userId,
            status: { in: ['ACTIVE', 'COMPLETED'] },
          },
        },
      },
    };
  }

  private async resolveTemplateSelection(
    tx: Pick<PrismaClient, 'certificateTemplateConfig'>,
    input: {
      tenantId: string;
      branchId: string;
      courseId: string;
      templateKey?: CertificateTemplateKey;
      templateConfigId?: string;
    },
  ): Promise<{
    resolvedTemplateConfigId: string | null;
    resolvedTemplateKey: CertificateTemplateKey;
  }> {
    let resolvedTemplateConfigId: string | null = null;
    if (input.templateConfigId) {
      const tpl = await tx.certificateTemplateConfig.findFirst({
        where: {
          id: input.templateConfigId,
          tenantId: input.tenantId,
          branchId: input.branchId,
          isActive: true,
        },
        select: { id: true, courseId: true },
      });
      if (!tpl) {
        throw new NotFoundException(
          'Selected center certificate template not found for this branch',
        );
      }
      if (tpl.courseId && tpl.courseId !== input.courseId) {
        throw new BadRequestException(
          'Selected template belongs to a different course',
        );
      }
      resolvedTemplateConfigId = tpl.id;
    } else if (input.templateKey === 'CUSTOM_UPLOAD' || !input.templateKey) {
      const courseSpecific = await tx.certificateTemplateConfig.findFirst({
        where: {
          tenantId: input.tenantId,
          branchId: input.branchId,
          courseId: input.courseId,
          isActive: true,
        },
        select: { id: true },
      });
      const branchDefault = courseSpecific
        ? null
        : await tx.certificateTemplateConfig.findFirst({
            where: {
              tenantId: input.tenantId,
              branchId: input.branchId,
              courseId: null,
              isActive: true,
            },
            select: { id: true },
          });
      resolvedTemplateConfigId =
        courseSpecific?.id ?? branchDefault?.id ?? null;

      if (input.templateKey === 'CUSTOM_UPLOAD' && !resolvedTemplateConfigId) {
        throw new BadRequestException(
          'No uploaded certificate format found for this center/course. Upload a template first or select a built-in style.',
        );
      }
    }

    const resolvedTemplateKey: CertificateTemplateKey =
      input.templateKey ??
      (resolvedTemplateConfigId ? 'CUSTOM_UPLOAD' : 'CLASSIC_FOREST');

    return { resolvedTemplateConfigId, resolvedTemplateKey };
  }

  /** Bulk-issue completion certificates for multiple enrolled students in one batch. */
  async bulkIssueCertificates(
    actor: AuthenticatedUser,
    dto: BulkIssueCertificatesDto,
    ipAddress?: string,
  ) {
    const needsApproval =
      dto.requireApproval === true || actor.roleCode === 'FACULTY';
    const uniqueStudentIds = [...new Set(dto.studentUserIds)];

    const result = await this.prisma.withRlsContext(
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
            courseId: true,
            status: true,
            branch: { select: { code: true } },
            course: { select: { name: true } },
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
            'Cannot issue certificates for another branch',
          );
        }

        const { resolvedTemplateConfigId, resolvedTemplateKey } =
          await this.resolveTemplateSelection(tx, {
            tenantId: actor.tenantId,
            branchId: batch.branchId,
            courseId: batch.courseId,
            templateKey: dto.templateKey,
            templateConfigId: dto.templateConfigId,
          });

        const [enrollments, existingCerts] = await Promise.all([
          tx.batchEnrollment.findMany({
            where: {
              tenantId: actor.tenantId,
              batchId: batch.id,
              studentUserId: { in: uniqueStudentIds },
              status: { in: ['ACTIVE', 'COMPLETED'] },
            },
            select: { studentUserId: true, status: true },
          }),
          tx.certificate.findMany({
            where: {
              tenantId: actor.tenantId,
              batchId: batch.id,
              studentUserId: { in: uniqueStudentIds },
            },
            select: { studentUserId: true },
          }),
        ]);

        const alreadyIssuedSet = new Set(existingCerts.map((c) => c.studentUserId));
        const eligibleEnrollments = enrollments.filter((enr) => {
          if (alreadyIssuedSet.has(enr.studentUserId)) return false;
          if (
            dto.requireCompletedBatch &&
            enr.status !== 'COMPLETED' &&
            batch.status !== 'COMPLETED'
          ) {
            return false;
          }
          return true;
        });

        if (eligibleEnrollments.length === 0) {
          throw new BadRequestException(
            dto.requireCompletedBatch
              ? 'No eligible enrolled students found (either already certified or batch/enrollment not COMPLETED).'
              : 'All selected enrolled students already have a certificate for this batch.',
          );
        }

        const createdCerts: Array<{
          id: string;
          branchId: string;
          certificateNumber: string;
          status: string;
          title: string;
          course: { name: string };
          studentUser: { id: string; fullName: string };
        }> = [];

        for (const enr of eligibleEnrollments) {
          const suffix = `${Date.now().toString(36).toUpperCase()}${randomBytes(2).toString('hex').toUpperCase()}`;
          const certificateNumber = `CERT-${batch.branch.code.slice(0, 6).toUpperCase()}-${suffix}`;
          const created = await tx.certificate.create({
            data: {
              tenantId: actor.tenantId,
              branchId: batch.branchId,
              courseId: batch.courseId,
              batchId: batch.id,
              studentUserId: enr.studentUserId,
              issuedByUserId: actor.userId,
              approvedByUserId: needsApproval ? null : actor.userId,
              approvedAt: needsApproval ? null : new Date(),
              certificateNumber,
              templateKey: resolvedTemplateKey,
              templateConfigId: resolvedTemplateConfigId,
              status: needsApproval ? 'PENDING_APPROVAL' : 'ISSUED',
              title: dto.title.trim(),
              grade: dto.grade?.trim() || null,
              remarks: dto.remarks?.trim() || null,
            },
            select: {
              id: true,
              branchId: true,
              certificateNumber: true,
              status: true,
              title: true,
              course: { select: { name: true } },
              studentUser: { select: { id: true, fullName: true } },
            },
          });
          createdCerts.push(created);
        }

        return {
          branchId: batch.branchId,
          batchId: batch.id,
          issuedCount: createdCerts.length,
          skippedCount: uniqueStudentIds.length - createdCerts.length,
          certificates: createdCerts,
        };
      },
    );

    if (result.issuedCount > 0) {
      await this.recordAudit(actor, {
        tenantId: actor.tenantId,
        branchId: result.branchId,
        actorUserId: actor.userId,
        action: needsApproval
          ? 'CERTIFICATES_BULK_SUBMITTED_FOR_APPROVAL'
          : 'CERTIFICATES_BULK_ISSUED',
        resourceType: 'certificates',
        resourceId: result.batchId,
        metadata: {
          issuedCount: result.issuedCount,
          skippedCount: result.skippedCount,
        },
        ipAddress,
      });

      for (const cert of result.certificates) {
        if (cert.status === 'ISSUED') {
          await this.notifications.dispatchNotification({
            tenantId: actor.tenantId,
            branchId: cert.branchId,
            userId: cert.studentUser.id,
            actorRole: actor.roleCode,
            type: 'CERTIFICATE_ISSUED',
            title: `Certificate Issued: ${cert.title}`,
            message: `Your certificate ${cert.certificateNumber} for ${cert.course.name} has been issued and is ready to download.`,
            actionNav: 'student_portal',
            dedupKey: `cert-issued:${cert.id}`,
          });
        }
      }
    }

    return result;
  }

  async approveCertificate(
    actor: AuthenticatedUser,
    certificateId: string,
    ipAddress?: string,
  ) {
    if (!['SUPER_ADMIN', 'BRANCH_ADMIN'].includes(actor.roleCode)) {
      throw new ForbiddenException(
        'Only Super Admin or Branch Admin can approve certificates',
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
        const cert = await tx.certificate.findFirst({
          where: { id: certificateId, tenantId: actor.tenantId },
          include: {
            course: { select: { name: true } },
          },
        });
        if (!cert) {
          throw new NotFoundException('Certificate not found');
        }
        if (
          actor.roleCode !== 'SUPER_ADMIN' &&
          cert.branchId !== actor.branchId
        ) {
          throw new ForbiddenException(
            'Cannot approve certificate outside your branch',
          );
        }
        if (cert.status === 'REVOKED') {
          throw new BadRequestException('Cannot approve a revoked certificate');
        }
        if (cert.status === 'ISSUED') {
          return cert;
        }

        return tx.certificate.update({
          where: { id: cert.id },
          data: {
            status: 'ISSUED',
            approvedByUserId: actor.userId,
            approvedAt: new Date(),
          },
          include: {
            course: { select: { name: true } },
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: updated.branchId,
      actorUserId: actor.userId,
      action: 'CERTIFICATE_APPROVED',
      resourceType: 'certificates',
      resourceId: updated.id,
      metadata: { certificateNumber: updated.certificateNumber },
      ipAddress,
    });

    await this.notifications.dispatchNotification({
      tenantId: actor.tenantId,
      branchId: updated.branchId,
      userId: updated.studentUserId,
      actorRole: actor.roleCode,
      type: 'CERTIFICATE_ISSUED',
      title: `Certificate Approved: ${updated.title}`,
      message: `Your certificate ${updated.certificateNumber} for ${updated.course.name} has been approved and issued.`,
      actionNav: 'student_portal',
      dedupKey: `cert-issued:${updated.id}`,
    });

    return updated;
  }

  async revokeCertificate(
    actor: AuthenticatedUser,
    certificateId: string,
    dto: RevokeCertificateDto,
    ipAddress?: string,
  ) {
    if (!['SUPER_ADMIN', 'BRANCH_ADMIN'].includes(actor.roleCode)) {
      throw new ForbiddenException(
        'Only Super Admin or Branch Admin can revoke certificates',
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
        const cert = await tx.certificate.findFirst({
          where: { id: certificateId, tenantId: actor.tenantId },
        });
        if (!cert) {
          throw new NotFoundException('Certificate not found');
        }
        if (
          actor.roleCode !== 'SUPER_ADMIN' &&
          cert.branchId !== actor.branchId
        ) {
          throw new ForbiddenException(
            'Cannot revoke certificate outside your branch',
          );
        }
        if (cert.status === 'REVOKED') {
          throw new BadRequestException('Certificate is already revoked');
        }

        return tx.certificate.update({
          where: { id: cert.id },
          data: {
            status: 'REVOKED',
            revokedByUserId: actor.userId,
            revokedAt: new Date(),
            revocationReason: dto.reason.trim(),
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: updated.branchId,
      actorUserId: actor.userId,
      action: 'CERTIFICATE_REVOKED',
      resourceType: 'certificates',
      resourceId: updated.id,
      metadata: {
        certificateNumber: updated.certificateNumber,
        reason: updated.revocationReason,
      },
      ipAddress,
    });

    return updated;
  }

  /**
   * Public QR verification endpoint without exposing private student PII
   * (no email, phone, address, or internal user ID).
   */
  async verifyPublicCertificate(codeOrToken: string) {
    const trimmed = codeOrToken.trim();
    const isUuid = UUID_REGEX.test(trimmed);

    const cert = await this.prisma.getClient().certificate.findFirst({
      where: isUuid
        ? { OR: [{ verificationToken: trimmed }, { certificateNumber: trimmed }] }
        : { certificateNumber: trimmed },
      select: {
        certificateNumber: true,
        status: true,
        title: true,
        grade: true,
        issuedAt: true,
        revokedAt: true,
        revocationReason: true,
        tenant: { select: { name: true } },
        branch: { select: { name: true, code: true } },
        course: { select: { name: true, durationLabel: true } },
        studentUser: { select: { fullName: true } },
      },
    });

    if (!cert) {
      throw new NotFoundException('Certificate record not found');
    }

    return {
      valid: cert.status === 'ISSUED',
      status: cert.status,
      certificateNumber: cert.certificateNumber,
      title: cert.title,
      grade: cert.grade,
      courseName: cert.course.name,
      courseDuration: cert.course.durationLabel,
      instituteName: cert.tenant.name,
      branchName: cert.branch.name,
      maskedStudentName: maskStudentName(cert.studentUser.fullName),
      issuedAt: cert.issuedAt,
      revokedAt: cert.revokedAt,
      revocationReason: cert.status === 'REVOKED' ? cert.revocationReason : null,
    };
  }

  async getCertificatePdf(actor: AuthenticatedUser, certificateId: string) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const cert = await tx.certificate.findFirst({
          where: {
            id: certificateId,
            tenantId: actor.tenantId,
            ...this.studentCertificateScope(actor),
          },
          select: {
            certificateNumber: true,
            verificationToken: true,
            templateKey: true,
            status: true,
            revocationReason: true,
            title: true,
            grade: true,
            issuedAt: true,
            tenant: { select: { name: true } },
            branch: { select: { name: true } },
            course: { select: { name: true, durationLabel: true } },
            batch: { select: { code: true } },
            studentUser: { select: { fullName: true } },
            issuedBy: { select: { fullName: true } },
            templateConfig: {
              select: {
                templateObjectKey: true,
                templateMimeType: true,
                signatureObjectKey: true,
                signatureMimeType: true,
                signatoryName: true,
                signatoryTitle: true,
              },
            },
          },
        });
        if (!cert) {
          throw new NotFoundException('Certificate not found');
        }
        if (actor.roleCode === 'STUDENT' && cert.status === 'PENDING_APPROVAL') {
          throw new ForbiddenException(
            'Certificate is pending administrative approval',
          );
        }

        let templateImage: CertificatePdfImageAsset | null = null;
        let signatureImage: CertificatePdfImageAsset | null = null;

        if (
          cert.templateConfig?.templateObjectKey &&
          cert.templateConfig.templateMimeType
        ) {
          const buf = await this.storage
            .readPrivateObject(cert.templateConfig.templateObjectKey)
            .catch(() => null);
          if (buf) {
            templateImage = {
              buffer: buf,
              mimeType: cert.templateConfig.templateMimeType,
            };
          }
        }
        if (
          cert.templateConfig?.signatureObjectKey &&
          cert.templateConfig.signatureMimeType
        ) {
          const buf = await this.storage
            .readPrivateObject(cert.templateConfig.signatureObjectKey)
            .catch(() => null);
          if (buf) {
            signatureImage = {
              buffer: buf,
              mimeType: cert.templateConfig.signatureMimeType,
            };
          }
        }

        const publicUrl = this.config.get('PUBLIC_APP_URL', { infer: true });
        const verificationUrl = `${publicUrl.replace(/\/$/, '')}/verify/${cert.certificateNumber}`;

        const buffer = buildCertificatePdf({
          tenantName: cert.tenant.name,
          branchName: cert.branch.name,
          certificateNumber: cert.certificateNumber,
          studentName: cert.studentUser.fullName,
          courseName: cert.course.name,
          courseDuration: cert.course.durationLabel,
          batchCode: cert.batch.code,
          title: cert.title,
          grade: cert.grade,
          issuedAt: cert.issuedAt,
          issuedByName: cert.issuedBy.fullName,
          signatoryName: cert.templateConfig?.signatoryName,
          signatoryTitle: cert.templateConfig?.signatoryTitle,
          templateKey: cert.templateKey,
          status: cert.status,
          revocationReason: cert.revocationReason,
          verificationUrl,
          templateImage,
          signatureImage,
        });

        return {
          filename: `${cert.certificateNumber}.pdf`,
          buffer,
        };
      },
    );
  }

  async listTemplates(actor: AuthenticatedUser, branchId?: string) {
    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      branchId &&
      branchId !== actor.branchId
    ) {
      throw new ForbiddenException(
        'Cannot inspect templates outside your permitted branch',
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
        const rows = await tx.certificateTemplateConfig.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
          },
          orderBy: [{ branchId: 'asc' }, { updatedAt: 'desc' }],
          select: {
            id: true,
            branchId: true,
            courseId: true,
            name: true,
            templateObjectKey: true,
            templateMimeType: true,
            templateFileName: true,
            signatureObjectKey: true,
            signatureMimeType: true,
            signatureFileName: true,
            signatoryName: true,
            signatoryTitle: true,
            isActive: true,
            updatedAt: true,
            branch: { select: { id: true, code: true, name: true } },
            course: { select: { id: true, code: true, name: true } },
            uploadedBy: { select: { id: true, fullName: true } },
          },
        });
        return rows.map((row) => ({
          id: row.id,
          branchId: row.branchId,
          courseId: row.courseId,
          name: row.name,
          hasTemplateImage: Boolean(row.templateObjectKey),
          templateMimeType: row.templateMimeType,
          templateFileName: row.templateFileName,
          hasSignatureImage: Boolean(row.signatureObjectKey),
          signatureMimeType: row.signatureMimeType,
          signatureFileName: row.signatureFileName,
          signatoryName: row.signatoryName,
          signatoryTitle: row.signatoryTitle,
          isActive: row.isActive,
          updatedAt: row.updatedAt,
          branch: row.branch,
          course: row.course,
          uploadedBy: row.uploadedBy,
        }));
      },
    );
  }

  async upsertTemplate(
    actor: AuthenticatedUser,
    dto: UpsertCertificateTemplateDto,
    files: {
      templateFile?: Array<{
        buffer: Buffer;
        mimetype: string;
        originalname: string;
        size: number;
      }>;
      signatureFile?: Array<{
        buffer: Buffer;
        mimetype: string;
        originalname: string;
        size: number;
      }>;
    },
    ipAddress?: string,
  ) {
    const targetBranchId =
      actor.roleCode === 'SUPER_ADMIN'
        ? (dto.branchId ?? actor.branchId)
        : actor.branchId;
    if (!targetBranchId) {
      throw new BadRequestException(
        'Please select a center (branch) for this certificate template',
      );
    }
    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      dto.branchId &&
      dto.branchId !== actor.branchId
    ) {
      throw new ForbiddenException(
        'Cannot manage certificate templates for another branch',
      );
    }

    const templateUpload = files.templateFile?.[0];
    const signatureUpload = files.signatureFile?.[0];

    const validatedTemplate = templateUpload
      ? validateTemplateImageUpload(templateUpload, 'Certificate format')
      : null;
    const validatedSignature = signatureUpload
      ? validateTemplateImageUpload(signatureUpload, 'Signature')
      : null;

    const targetCourseId = dto.courseId?.trim() ? dto.courseId.trim() : null;

    const result = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const branch = await tx.branch.findFirst({
          where: { id: targetBranchId, tenantId: actor.tenantId },
          select: { id: true },
        });
        if (!branch) {
          throw new NotFoundException('Center (branch) not found');
        }

        if (targetCourseId) {
          const course = await tx.course.findFirst({
            where: { id: targetCourseId, tenantId: actor.tenantId },
            select: { id: true },
          });
          if (!course) {
            throw new NotFoundException('Course not found');
          }
        }

        const existing = await tx.certificateTemplateConfig.findFirst({
          where: {
            tenantId: actor.tenantId,
            branchId: targetBranchId,
            courseId: targetCourseId,
          },
        });

        if (!existing && !validatedTemplate && !validatedSignature) {
          throw new BadRequestException(
            'Please upload a certificate format image and/or signature image',
          );
        }

        let templateObjectKey = existing?.templateObjectKey ?? null;
        let templateMimeType = existing?.templateMimeType ?? null;
        let templateFileName = existing?.templateFileName ?? null;
        const oldTemplateKey = existing?.templateObjectKey ?? null;

        if (templateUpload && validatedTemplate) {
          templateObjectKey = `certificates/templates/${actor.tenantId}/${targetBranchId}/${randomUUID()}.${validatedTemplate.ext}`;
          await this.storage.uploadPrivateObject({
            key: templateObjectKey,
            body: templateUpload.buffer,
            contentType: templateUpload.mimetype,
          });
          templateMimeType = templateUpload.mimetype;
          templateFileName = validatedTemplate.sanitizedName;
        }

        let signatureObjectKey = existing?.signatureObjectKey ?? null;
        let signatureMimeType = existing?.signatureMimeType ?? null;
        let signatureFileName = existing?.signatureFileName ?? null;
        const oldSignatureKey = existing?.signatureObjectKey ?? null;

        if (signatureUpload && validatedSignature) {
          signatureObjectKey = `certificates/signatures/${actor.tenantId}/${targetBranchId}/${randomUUID()}.${validatedSignature.ext}`;
          await this.storage.uploadPrivateObject({
            key: signatureObjectKey,
            body: signatureUpload.buffer,
            contentType: signatureUpload.mimetype,
          });
          signatureMimeType = signatureUpload.mimetype;
          signatureFileName = validatedSignature.sanitizedName;
        }

        const saved = existing
          ? await tx.certificateTemplateConfig.update({
              where: { id: existing.id },
              data: {
                name: dto.name.trim(),
                templateObjectKey,
                templateMimeType,
                templateFileName,
                signatureObjectKey,
                signatureMimeType,
                signatureFileName,
                signatoryName: dto.signatoryName?.trim() || null,
                signatoryTitle: dto.signatoryTitle?.trim() || null,
                isActive: true,
                uploadedByUserId: actor.userId,
              },
              select: {
                id: true,
                branchId: true,
                courseId: true,
                name: true,
                templateMimeType: true,
                templateFileName: true,
                signatureMimeType: true,
                signatureFileName: true,
                signatoryName: true,
                signatoryTitle: true,
                isActive: true,
                updatedAt: true,
                branch: { select: { id: true, code: true, name: true } },
                course: { select: { id: true, code: true, name: true } },
                uploadedBy: { select: { id: true, fullName: true } },
              },
            })
          : await tx.certificateTemplateConfig.create({
              data: {
                tenantId: actor.tenantId,
                branchId: targetBranchId,
                courseId: targetCourseId,
                name: dto.name.trim(),
                templateObjectKey,
                templateMimeType,
                templateFileName,
                signatureObjectKey,
                signatureMimeType,
                signatureFileName,
                signatoryName: dto.signatoryName?.trim() || null,
                signatoryTitle: dto.signatoryTitle?.trim() || null,
                uploadedByUserId: actor.userId,
              },
              select: {
                id: true,
                branchId: true,
                courseId: true,
                name: true,
                templateMimeType: true,
                templateFileName: true,
                signatureMimeType: true,
                signatureFileName: true,
                signatoryName: true,
                signatoryTitle: true,
                isActive: true,
                updatedAt: true,
                branch: { select: { id: true, code: true, name: true } },
                course: { select: { id: true, code: true, name: true } },
                uploadedBy: { select: { id: true, fullName: true } },
              },
            });

        if (templateUpload && oldTemplateKey && oldTemplateKey !== templateObjectKey) {
          await this.storage.deleteObject(oldTemplateKey);
        }
        if (signatureUpload && oldSignatureKey && oldSignatureKey !== signatureObjectKey) {
          await this.storage.deleteObject(oldSignatureKey);
        }

        return {
          ...saved,
          hasTemplateImage: Boolean(templateObjectKey),
          hasSignatureImage: Boolean(signatureObjectKey),
        };
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: result.branchId,
      actorUserId: actor.userId,
      action: 'CERTIFICATE_TEMPLATE_UPSERTED',
      resourceType: 'certificate_template_configs',
      resourceId: result.id,
      metadata: {
        name: result.name,
        courseId: result.courseId,
        hasTemplateImage: result.hasTemplateImage,
        hasSignatureImage: result.hasSignatureImage,
      },
      ipAddress,
    });

    return result;
  }

  async deleteTemplate(
    actor: AuthenticatedUser,
    templateId: string,
    ipAddress?: string,
  ) {
    const deleted = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const existing = await tx.certificateTemplateConfig.findFirst({
          where: { id: templateId, tenantId: actor.tenantId },
        });
        if (!existing) {
          throw new NotFoundException('Certificate template not found');
        }
        if (
          actor.roleCode !== 'SUPER_ADMIN' &&
          existing.branchId !== actor.branchId
        ) {
          throw new ForbiddenException(
            'Cannot delete certificate template outside your branch',
          );
        }

        await tx.certificateTemplateConfig.delete({
          where: { id: existing.id },
        });

        if (existing.templateObjectKey) {
          await this.storage.deleteObject(existing.templateObjectKey);
        }
        if (existing.signatureObjectKey) {
          await this.storage.deleteObject(existing.signatureObjectKey);
        }

        return { id: existing.id, branchId: existing.branchId, name: existing.name };
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: deleted.branchId,
      actorUserId: actor.userId,
      action: 'CERTIFICATE_TEMPLATE_DELETED',
      resourceType: 'certificate_template_configs',
      resourceId: deleted.id,
      metadata: { name: deleted.name },
      ipAddress,
    });

    return { deleted: true, id: deleted.id };
  }

  async getTemplateAsset(
    actor: AuthenticatedUser,
    templateId: string,
    kind: 'template' | 'signature',
  ) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const tpl = await tx.certificateTemplateConfig.findFirst({
          where: { id: templateId, tenantId: actor.tenantId },
        });
        if (!tpl) {
          throw new NotFoundException('Certificate template not found');
        }
        if (
          actor.roleCode !== 'SUPER_ADMIN' &&
          tpl.branchId !== actor.branchId
        ) {
          throw new ForbiddenException(
            'Cannot access certificate template outside your branch',
          );
        }
        const key =
          kind === 'template' ? tpl.templateObjectKey : tpl.signatureObjectKey;
        const mimeType =
          kind === 'template' ? tpl.templateMimeType : tpl.signatureMimeType;
        const filename =
          kind === 'template' ? tpl.templateFileName : tpl.signatureFileName;

        if (!key || !mimeType) {
          throw new NotFoundException(`No ${kind} image uploaded for this template`);
        }

        const buffer = await this.storage.readPrivateObject(key);
        return {
          buffer,
          mimeType,
          filename: filename ?? `${kind}.png`,
        };
      },
    );
  }

  async getCertificateAsset(
    actor: AuthenticatedUser,
    certificateId: string,
    kind: 'template' | 'signature',
  ) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const cert = await tx.certificate.findFirst({
          where: {
            id: certificateId,
            tenantId: actor.tenantId,
            ...this.studentCertificateScope(actor),
          },
          select: {
            branchId: true,
            templateConfig: true,
          },
        });
        if (!cert || !cert.templateConfig) {
          throw new NotFoundException('Certificate custom asset not found');
        }
        if (
          actor.roleCode !== 'SUPER_ADMIN' &&
          actor.roleCode !== 'STUDENT' &&
          cert.branchId !== actor.branchId
        ) {
          throw new ForbiddenException(
            'Cannot access certificate asset outside your branch',
          );
        }

        const tpl = cert.templateConfig;
        const key =
          kind === 'template' ? tpl.templateObjectKey : tpl.signatureObjectKey;
        const mimeType =
          kind === 'template' ? tpl.templateMimeType : tpl.signatureMimeType;
        const filename =
          kind === 'template' ? tpl.templateFileName : tpl.signatureFileName;

        if (!key || !mimeType) {
          throw new NotFoundException(`No ${kind} image available for this certificate`);
        }

        const buffer = await this.storage.readPrivateObject(key);
        return {
          buffer,
          mimeType,
          filename: filename ?? `${kind}.png`,
        };
      },
    );
  }
}
