import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import {
  scanBufferForMalware,
  signPrivateDownloadToken,
  validateStudentSubmissionUpload,
  verifyPrivateDownloadToken,
} from '../../common/storage/file-security.util';
import {
  LocalPrivateStorageAdapter,
  validateAdmissionUpload,
} from '../../common/storage/local-private-storage.adapter';
import { STORAGE_PORT } from '../../common/storage/storage.port';
import { AppEnv } from '../../config/env.schema';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService, RecordAuditEntry } from '../audit/audit.service';
import {
  CreateBatchAssignmentDto,
  GradeSubmissionDto,
  UploadLmsMaterialDto,
  UpsertSyllabusProgressDto,
} from './dto/faculty-panel.dto';

export interface UploadedLmsFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Injectable()
export class LmsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly config: ConfigService<AppEnv, true>,
    @Inject(STORAGE_PORT)
    private readonly storage: LocalPrivateStorageAdapter,
  ) {}

  private getSigningSecret(): string {
    return (
      this.config.get('JWT_ACCESS_SECRET', { infer: true }) ??
      'erp-dev-private-signed-url-secret-32chars'
    );
  }

  private getSignedUrlTtlSeconds(): number {
    return this.config.get('STORAGE_SIGNED_URL_TTL_SECONDS', { infer: true });
  }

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

  private async assertBatchAccess(
    tx: Parameters<Parameters<PrismaService['withRlsContext']>[1]>[0],
    actor: AuthenticatedUser,
    batchId: string,
    mode: 'read' | 'write',
  ) {
    const batch = await tx.batch.findFirst({
      where: { id: batchId, tenantId: actor.tenantId },
      select: {
        id: true,
        branchId: true,
        facultyProfileId: true,
        course: { select: { syllabus: true } },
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
        'Cannot access batch resources outside your permitted branch',
      );
    }

    if (actor.roleCode === 'FACULTY') {
      const fp = await tx.facultyProfile.findFirst({
        where: {
          tenantId: actor.tenantId,
          userId: actor.userId,
          status: 'ACTIVE',
        },
        select: { id: true },
      });
      if (!fp || batch.facultyProfileId !== fp.id) {
        throw new ForbiddenException(
          'Faculty can only access assigned batches',
        );
      }
    } else if (actor.roleCode === 'STUDENT') {
      if (mode === 'write') {
        throw new ForbiddenException('Students cannot modify batch resources');
      }
      const enrolled = await tx.batchEnrollment.findFirst({
        where: {
          tenantId: actor.tenantId,
          batchId: batch.id,
          studentUserId: actor.userId,
          status: 'ACTIVE',
        },
        select: { id: true },
      });
      if (!enrolled) {
        throw new ForbiddenException(
          'Student is not enrolled in the requested batch',
        );
      }
    }

    return batch;
  }

  async getSyllabusProgress(actor: AuthenticatedUser, batchId: string) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const batch = await this.assertBatchAccess(tx, actor, batchId, 'read');
        const rows = await tx.batchSyllabusProgress.findMany({
          where: { tenantId: actor.tenantId, batchId: batch.id },
          orderBy: { moduleIndex: 'asc' },
        });
        return {
          courseSyllabus: batch.course.syllabus,
          progress: rows,
        };
      },
    );
  }

  async upsertSyllabusProgress(
    actor: AuthenticatedUser,
    batchId: string,
    dto: UpsertSyllabusProgressDto,
    ipAddress?: string,
  ) {
    const saved = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const batch = await this.assertBatchAccess(tx, actor, batchId, 'write');
        return tx.batchSyllabusProgress.upsert({
          where: {
            batchId_moduleIndex: {
              batchId: batch.id,
              moduleIndex: dto.moduleIndex,
            },
          },
          update: {
            moduleTitle: dto.moduleTitle.trim(),
            plannedHours: dto.plannedHours ?? 0,
            completedHours: dto.completedHours,
            isCompleted: dto.isCompleted,
            completedAt: dto.isCompleted ? new Date() : null,
            updatedByUserId: actor.userId,
          },
          create: {
            tenantId: actor.tenantId,
            branchId: batch.branchId,
            batchId: batch.id,
            moduleIndex: dto.moduleIndex,
            moduleTitle: dto.moduleTitle.trim(),
            plannedHours: dto.plannedHours ?? 0,
            completedHours: dto.completedHours,
            isCompleted: dto.isCompleted,
            completedAt: dto.isCompleted ? new Date() : null,
            updatedByUserId: actor.userId,
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: saved.branchId,
      actorUserId: actor.userId,
      action: 'SYLLABUS_PROGRESS_UPDATED',
      resourceType: 'batch_syllabus_progress',
      resourceId: saved.id,
      metadata: {
        batchId: saved.batchId,
        moduleIndex: saved.moduleIndex,
        isCompleted: saved.isCompleted,
      },
      ipAddress,
    });

    return saved;
  }

  async listMaterials(actor: AuthenticatedUser, batchId: string) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const batch = await this.assertBatchAccess(tx, actor, batchId, 'read');
        return tx.lmsMaterial.findMany({
          where: { tenantId: actor.tenantId, batchId: batch.id },
          orderBy: [{ moduleIndex: 'asc' }, { createdAt: 'desc' }],
          select: {
            id: true,
            batchId: true,
            materialType: true,
            moduleIndex: true,
            title: true,
            description: true,
            videoUrl: true,
            durationMinutes: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            createdAt: true,
            uploadedBy: { select: { id: true, fullName: true } },
          },
        });
      },
    );
  }

  async uploadMaterial(
    actor: AuthenticatedUser,
    dto: UploadLmsMaterialDto,
    file: UploadedLmsFile | undefined,
    ipAddress?: string,
  ) {
    const materialType = dto.materialType ?? 'PDF_DOCUMENT';
    if (materialType !== 'VIDEO_LESSON' && !file) {
      throw new BadRequestException('Material file is required');
    }
    if (materialType === 'VIDEO_LESSON' && !file && !dto.videoUrl?.trim()) {
      throw new BadRequestException(
        'Provide either a videoUrl or upload a media file for VIDEO_LESSON',
      );
    }

    let storageKey: string | null = null;
    let sanitizedName: string | null = null;
    let sha256: string | null = null;

    if (file) {
      scanBufferForMalware(file.buffer);
      const validated = validateAdmissionUpload({
        buffer: file.buffer,
        mimetype: file.mimetype,
        originalname: file.originalname,
        size: file.size,
      });
      sanitizedName = validated.sanitizedName;
      sha256 = validated.sha256;
      storageKey = `${actor.tenantId}/lms/${dto.batchId}/${randomUUID()}.${validated.ext}`;
    }

    const material = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const batch = await this.assertBatchAccess(
          tx,
          actor,
          dto.batchId,
          'write',
        );
        if (file && storageKey) {
          await this.storage.uploadPrivateObject({
            key: storageKey,
            body: file.buffer,
            contentType: file.mimetype,
          });
        }

        return tx.lmsMaterial.create({
          data: {
            tenantId: actor.tenantId,
            branchId: batch.branchId,
            batchId: batch.id,
            uploadedByUserId: actor.userId,
            materialType,
            moduleIndex: dto.moduleIndex ?? null,
            title: dto.title.trim(),
            description: dto.description?.trim() || null,
            videoUrl: dto.videoUrl?.trim() || null,
            durationMinutes: dto.durationMinutes ?? null,
            originalName: sanitizedName,
            storageKey,
            mimeType: file?.mimetype ?? null,
            sizeBytes: file?.size ?? null,
            sha256,
          },
          select: {
            id: true,
            branchId: true,
            batchId: true,
            materialType: true,
            moduleIndex: true,
            title: true,
            description: true,
            videoUrl: true,
            durationMinutes: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            createdAt: true,
            uploadedBy: { select: { id: true, fullName: true } },
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: material.branchId,
      actorUserId: actor.userId,
      action: 'LMS_MATERIAL_UPLOADED',
      resourceType: 'lms_materials',
      resourceId: material.id,
      metadata: {
        batchId: material.batchId,
        materialType: material.materialType,
        title: material.title,
      },
      ipAddress,
    });

    return material;
  }

  async downloadMaterial(actor: AuthenticatedUser, materialId: string) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const mat = await tx.lmsMaterial.findFirst({
          where: { id: materialId, tenantId: actor.tenantId },
        });
        if (!mat || !mat.storageKey || !mat.originalName || !mat.mimeType) {
          throw new NotFoundException('Downloadable LMS file not found');
        }
        await this.assertBatchAccess(tx, actor, mat.batchId, 'read');
        const buffer = await this.storage.readPrivateObject(mat.storageKey);
        return {
          originalName: mat.originalName,
          mimeType: mat.mimeType,
          buffer,
        };
      },
    );
  }

  async createMaterialSignedUrl(actor: AuthenticatedUser, materialId: string) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const mat = await tx.lmsMaterial.findFirst({
          where: { id: materialId, tenantId: actor.tenantId },
        });
        if (!mat || !mat.storageKey || !mat.originalName || !mat.mimeType) {
          throw new NotFoundException('Downloadable LMS file not found');
        }
        await this.assertBatchAccess(tx, actor, mat.batchId, 'read');
        const ttlSeconds = this.getSignedUrlTtlSeconds();
        const token = signPrivateDownloadToken(
          {
            key: mat.storageKey,
            tenantId: actor.tenantId,
            userId: actor.userId,
            filename: mat.originalName,
            mimeType: mat.mimeType,
          },
          this.getSigningSecret(),
          ttlSeconds,
        );
        return {
          url: `/api/v1/lms/signed-download?token=${encodeURIComponent(token)}`,
          expiresInSeconds: ttlSeconds,
        };
      },
    );
  }

  async streamSignedDownload(token: string) {
    const claims = verifyPrivateDownloadToken(token, this.getSigningSecret());
    const buffer = await this.storage.readPrivateObject(claims.key);
    return {
      filename: claims.filename,
      mimeType: claims.mimeType,
      buffer,
    };
  }

  async listAssignments(actor: AuthenticatedUser, batchId: string) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const batch = await this.assertBatchAccess(tx, actor, batchId, 'read');
        return tx.batchAssignment.findMany({
          where: { tenantId: actor.tenantId, batchId: batch.id },
          orderBy: { dueDate: 'asc' },
          select: {
            id: true,
            batchId: true,
            title: true,
            description: true,
            dueDate: true,
            maxMarks: true,
            createdAt: true,
            createdBy: { select: { id: true, fullName: true } },
            submissions:
              actor.roleCode === 'STUDENT'
                ? {
                    where: { studentUserId: actor.userId },
                    orderBy: { submittedAt: 'desc' },
                    select: {
                      id: true,
                      originalName: true,
                      sizeBytes: true,
                      submittedAt: true,
                      isLate: true,
                      marksObtained: true,
                      facultyFeedback: true,
                      gradedAt: true,
                    },
                  }
                : undefined,
          },
        });
      },
    );
  }

  async createAssignment(
    actor: AuthenticatedUser,
    dto: CreateBatchAssignmentDto,
    ipAddress?: string,
  ) {
    const created = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const batch = await this.assertBatchAccess(
          tx,
          actor,
          dto.batchId,
          'write',
        );
        return tx.batchAssignment.create({
          data: {
            tenantId: actor.tenantId,
            branchId: batch.branchId,
            batchId: batch.id,
            createdByUserId: actor.userId,
            title: dto.title.trim(),
            description: dto.description.trim(),
            dueDate: new Date(`${dto.dueDate.slice(0, 10)}T00:00:00.000Z`),
            maxMarks: dto.maxMarks ?? 100,
          },
          select: {
            id: true,
            branchId: true,
            batchId: true,
            title: true,
            description: true,
            dueDate: true,
            maxMarks: true,
            createdAt: true,
            createdBy: { select: { id: true, fullName: true } },
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: created.branchId,
      actorUserId: actor.userId,
      action: 'BATCH_ASSIGNMENT_CREATED',
      resourceType: 'batch_assignments',
      resourceId: created.id,
      metadata: { batchId: created.batchId, title: created.title },
      ipAddress,
    });

    return created;
  }

  async submitAssignment(
    actor: AuthenticatedUser,
    assignmentId: string,
    file: UploadedLmsFile | undefined,
    notes: string | undefined,
    ipAddress?: string,
  ) {
    if (!file) {
      throw new BadRequestException('Assignment submission file is required');
    }

    const { ext, sanitizedName, sha256 } = validateStudentSubmissionUpload({
      buffer: file.buffer,
      mimetype: file.mimetype,
      originalname: file.originalname,
      size: file.size,
    });

    const submission = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const assignment = await tx.batchAssignment.findFirst({
          where: { id: assignmentId, tenantId: actor.tenantId },
          select: { id: true, branchId: true, batchId: true, dueDate: true },
        });
        if (!assignment) {
          throw new NotFoundException('Assignment not found');
        }

        const enrolled = await tx.batchEnrollment.findFirst({
          where: {
            tenantId: actor.tenantId,
            batchId: assignment.batchId,
            studentUserId: actor.userId,
            status: 'ACTIVE',
          },
          select: { id: true },
        });
        if (!enrolled) {
          throw new ForbiddenException(
            'Only students enrolled in this batch can submit this assignment',
          );
        }

        const storageKey = `${actor.tenantId}/submissions/${assignment.batchId}/${actor.userId}/${randomUUID()}.${ext}`;
        await this.storage.uploadPrivateObject({
          key: storageKey,
          body: file.buffer,
          contentType: file.mimetype,
        });

        const dueEnd = new Date(assignment.dueDate);
        dueEnd.setUTCHours(23, 59, 59, 999);
        const isLate = new Date() > dueEnd;

        return tx.assignmentSubmission.create({
          data: {
            tenantId: actor.tenantId,
            branchId: assignment.branchId,
            assignmentId: assignment.id,
            batchId: assignment.batchId,
            studentUserId: actor.userId,
            notes: notes?.trim() || null,
            originalName: sanitizedName,
            storageKey,
            mimeType: file.mimetype,
            sizeBytes: file.size,
            sha256,
            isLate,
          },
          select: {
            id: true,
            branchId: true,
            assignmentId: true,
            batchId: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            submittedAt: true,
            isLate: true,
            marksObtained: true,
            facultyFeedback: true,
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: submission.branchId,
      actorUserId: actor.userId,
      action: 'ASSIGNMENT_SUBMITTED',
      resourceType: 'assignment_submissions',
      resourceId: submission.id,
      metadata: {
        assignmentId: submission.assignmentId,
        isLate: submission.isLate,
      },
      ipAddress,
    });

    return submission;
  }

  async listAssignmentSubmissions(
    actor: AuthenticatedUser,
    assignmentId: string,
  ) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const assignment = await tx.batchAssignment.findFirst({
          where: { id: assignmentId, tenantId: actor.tenantId },
          select: { id: true, batchId: true },
        });
        if (!assignment) {
          throw new NotFoundException('Assignment not found');
        }
        await this.assertBatchAccess(tx, actor, assignment.batchId, 'read');

        const rows = await tx.assignmentSubmission.findMany({
          where: {
            tenantId: actor.tenantId,
            assignmentId: assignment.id,
            ...(actor.roleCode === 'STUDENT'
              ? { studentUserId: actor.userId }
              : {}),
          },
          orderBy: { submittedAt: 'desc' },
          select: {
            id: true,
            assignmentId: true,
            batchId: true,
            studentUserId: true,
            notes: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            submittedAt: true,
            isLate: true,
            marksObtained: true,
            facultyFeedback: true,
            gradedAt: true,
            studentUser: { select: { id: true, fullName: true, email: true } },
            gradedBy: { select: { id: true, fullName: true } },
          },
        });

        return rows.map((r) => ({
          ...r,
          marksObtained:
            r.marksObtained !== null ? Number(r.marksObtained) : null,
        }));
      },
    );
  }

  async gradeSubmission(
    actor: AuthenticatedUser,
    submissionId: string,
    dto: GradeSubmissionDto,
    ipAddress?: string,
  ) {
    const updated = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const sub = await tx.assignmentSubmission.findFirst({
          where: { id: submissionId, tenantId: actor.tenantId },
          include: { assignment: { select: { maxMarks: true } } },
        });
        if (!sub) {
          throw new NotFoundException('Submission not found');
        }
        await this.assertBatchAccess(tx, actor, sub.batchId, 'write');
        if (dto.marksObtained > sub.assignment.maxMarks) {
          throw new BadRequestException(
            `Marks (${dto.marksObtained}) cannot exceed maxMarks (${sub.assignment.maxMarks})`,
          );
        }

        return tx.assignmentSubmission.update({
          where: { id: sub.id },
          data: {
            marksObtained: dto.marksObtained,
            facultyFeedback: dto.facultyFeedback?.trim() || null,
            gradedByUserId: actor.userId,
            gradedAt: new Date(),
          },
          select: {
            id: true,
            branchId: true,
            marksObtained: true,
            facultyFeedback: true,
            gradedAt: true,
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: updated.branchId,
      actorUserId: actor.userId,
      action: 'ASSIGNMENT_SUBMISSION_GRADED',
      resourceType: 'assignment_submissions',
      resourceId: updated.id,
      metadata: { marksObtained: Number(updated.marksObtained) },
      ipAddress,
    });

    return {
      ...updated,
      marksObtained:
        updated.marksObtained !== null ? Number(updated.marksObtained) : null,
    };
  }

  async createSubmissionSignedUrl(
    actor: AuthenticatedUser,
    submissionId: string,
  ) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const sub = await tx.assignmentSubmission.findFirst({
          where: { id: submissionId, tenantId: actor.tenantId },
        });
        if (!sub) {
          throw new NotFoundException('Submission not found');
        }
        if (
          actor.roleCode === 'STUDENT' &&
          sub.studentUserId !== actor.userId
        ) {
          throw new ForbiddenException(
            'Students can only download their own assignment submissions',
          );
        }
        await this.assertBatchAccess(tx, actor, sub.batchId, 'read');

        const ttlSeconds = this.getSignedUrlTtlSeconds();
        const token = signPrivateDownloadToken(
          {
            key: sub.storageKey,
            tenantId: actor.tenantId,
            userId: actor.userId,
            filename: sub.originalName,
            mimeType: sub.mimeType,
          },
          this.getSigningSecret(),
          ttlSeconds,
        );
        return {
          url: `/api/v1/lms/signed-download?token=${encodeURIComponent(token)}`,
          expiresInSeconds: ttlSeconds,
        };
      },
    );
  }
}
