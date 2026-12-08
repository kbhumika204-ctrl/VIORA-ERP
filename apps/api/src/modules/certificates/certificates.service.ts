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
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { AppEnv } from '../../config/env.schema';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService, RecordAuditEntry } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  buildCertificatePdf,
  CertificateTemplateKey,
} from './certificate-pdf.util';

const TEMPLATE_KEYS: readonly CertificateTemplateKey[] = [
  'CLASSIC_FOREST',
  'ROYAL_GOLD',
  'MODERN_EMERALD',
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

export class RevokeCertificateDto {
  @ApiProperty({ example: 'Administrative correction: duplicate entry' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

@Injectable()
export class CertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<AppEnv, true>,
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
      async (tx) =>
        tx.certificate.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
            ...(actor.roleCode === 'STUDENT'
              ? { studentUserId: actor.userId, status: { not: 'PENDING_APPROVAL' } }
              : {}),
          },
          orderBy: { issuedAt: 'desc' },
          select: {
            id: true,
            certificateNumber: true,
            verificationToken: true,
            templateKey: true,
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
          },
        }),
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

        const suffix = Date.now().toString(36).toUpperCase();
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
            templateKey: dto.templateKey ?? 'CLASSIC_FOREST',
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
            ...(actor.roleCode === 'STUDENT'
              ? { studentUserId: actor.userId }
              : {}),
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
          templateKey: cert.templateKey,
          status: cert.status,
          revocationReason: cert.revocationReason,
          verificationUrl,
        });

        return {
          filename: `${cert.certificateNumber}.pdf`,
          buffer,
        };
      },
    );
  }
}
