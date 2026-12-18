import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { scanBufferForMalware } from '../../common/storage/file-security.util';
import { LocalPrivateStorageAdapter } from '../../common/storage/local-private-storage.adapter';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_PHOTO_MIMES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

function matchesPhotoMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (mimeType === 'image/png') {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mimeType === 'image/jpeg') {
    return (
      buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export class UpdateStudentProfileDto {
  @ApiPropertyOptional({ example: '+91-9820012345' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional({ example: 'Rajesh Sharma' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  fatherName?: string;

  @ApiPropertyOptional({ example: 'Sunita Sharma' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  motherName?: string;

  @ApiPropertyOptional({ example: '+91-9820099999' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  parentPhone?: string;
}

@Injectable()
export class StudentPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: LocalPrivateStorageAdapter,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  async getStudentDashboard(actor: AuthenticatedUser) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const user = await tx.user.findFirst({
          where: { id: actor.userId, tenantId: actor.tenantId },
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            fatherName: true,
            motherName: true,
            parentPhone: true,
            photoObjectKey: true,
            branch: { select: { id: true, code: true, name: true, city: true } },
            role: { select: { code: true, name: true } },
          },
        });
        if (!user) {
          throw new NotFoundException('Student profile not found');
        }
        const { photoObjectKey, ...userProfile } = user;

        const enrollments = await tx.batchEnrollment.findMany({
          where: {
            tenantId: actor.tenantId,
            studentUserId: actor.userId,
            status: { in: ['ACTIVE', 'COMPLETED'] },
          },
          orderBy: { enrolledAt: 'desc' },
          select: {
            id: true,
            enrollmentNumber: true,
            enrolledAt: true,
            status: true,
            batch: {
              select: {
                id: true,
                code: true,
                name: true,
                timingLabel: true,
                daysOfWeek: true,
                roomOrLab: true,
                startDate: true,
                endDate: true,
                status: true,
                course: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                    durationLabel: true,
                    durationHours: true,
                    syllabus: true,
                  },
                },
                facultyProfile: {
                  select: {
                    employeeCode: true,
                    user: { select: { fullName: true } },
                  },
                },
                syllabusProgress: {
                  orderBy: { moduleIndex: 'asc' },
                  select: {
                    moduleIndex: true,
                    moduleTitle: true,
                    plannedHours: true,
                    completedHours: true,
                    isCompleted: true,
                    completedAt: true,
                  },
                },
              },
            },
          },
        });

        const enrolledCourses = enrollments.map((e) => {
          const syllabus = Array.isArray(e.batch.course.syllabus)
            ? (e.batch.course.syllabus as Array<{
                title: string;
                hours: number;
                topics: string[];
              }>)
            : [];
          const totalModules = Math.max(
            syllabus.length,
            e.batch.syllabusProgress.length,
          );
          const completedModules = e.batch.syllabusProgress.filter(
            (p) => p.isCompleted,
          ).length;
          const progressPercentage =
            totalModules > 0
              ? Math.round((completedModules / totalModules) * 100)
              : 0;

          return {
            enrollmentId: e.id,
            enrollmentNumber: e.enrollmentNumber,
            enrollmentStatus: e.status,
            enrolledAt: e.enrolledAt,
            progressPercentage,
            completedModules,
            totalModules,
            batch: e.batch,
          };
        });

        const attendanceRecords = await tx.attendanceRecord.findMany({
          where: {
            tenantId: actor.tenantId,
            studentUserId: actor.userId,
            session: { approvalStatus: 'APPROVED' },
          },
          orderBy: { session: { sessionDate: 'desc' } },
          select: {
            id: true,
            status: true,
            session: { select: { sessionDate: true, topicCovered: true } },
            batch: { select: { code: true, name: true } },
          },
        });

        let presentCount = 0;
        let absentCount = 0;
        let leaveCount = 0;
        for (const r of attendanceRecords) {
          if (r.status === 'PRESENT') presentCount += 1;
          else if (r.status === 'ABSENT') absentCount += 1;
          else if (r.status === 'LEAVE') leaveCount += 1;
        }
        const totalAtt = presentCount + absentCount + leaveCount;
        const attendancePercentage =
          totalAtt > 0
            ? Number(((presentCount / totalAtt) * 100).toFixed(1))
            : 0;

        const admissions = await tx.admission.findMany({
          where: { tenantId: actor.tenantId, studentUserId: actor.userId },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            admissionNumber: true,
            status: true,
            netFeeTotal: true,
            discountAmount: true,
            course: { select: { code: true, name: true } },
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
                issuedAt: true,
                isReversed: true,
              },
            },
          },
        });

        let totalFeePaise = 0n;
        let totalPaidPaise = 0n;
        const formattedAdmissions = admissions.map((a) => {
          let admPaid = 0n;
          let admAgreed = 0n;
          const insts = a.installments.map((i) => {
            if (i.status !== 'WAIVED') admAgreed += i.amountPaise;
            admPaid += i.paidAmountPaise;
            return {
              ...i,
              amountPaise: Number(i.amountPaise),
              amountRupees: Number((Number(i.amountPaise) / 100).toFixed(2)),
              paidAmountPaise: Number(i.paidAmountPaise),
              paidAmountRupees: Number(
                (Number(i.paidAmountPaise) / 100).toFixed(2),
              ),
            };
          });
          totalFeePaise += admAgreed;
          totalPaidPaise += admPaid;
          return {
            ...a,
            netFeeTotal: Number(a.netFeeTotal),
            discountAmount: Number(a.discountAmount),
            installments: insts,
            receipts: a.receipts.map((r) => ({
              ...r,
              amountPaise: Number(r.amountPaise),
              amountRupees: Number((Number(r.amountPaise) / 100).toFixed(2)),
            })),
          };
        });

        const testScores = await tx.testScore.findMany({
          where: { tenantId: actor.tenantId, studentUserId: actor.userId },
          orderBy: { gradedAt: 'desc' },
          select: {
            id: true,
            marksObtained: true,
            remarks: true,
            gradedAt: true,
            test: {
              select: {
                id: true,
                title: true,
                testType: true,
                testDate: true,
                maxMarks: true,
                passingMarks: true,
                batch: { select: { code: true, name: true } },
              },
            },
          },
        });

        const assignmentGrades = await tx.assignmentSubmission.findMany({
          where: {
            tenantId: actor.tenantId,
            studentUserId: actor.userId,
            marksObtained: { not: null },
          },
          orderBy: { gradedAt: 'desc' },
          select: {
            id: true,
            marksObtained: true,
            facultyFeedback: true,
            gradedAt: true,
            assignment: {
              select: { id: true, title: true, maxMarks: true },
            },
          },
        });

        const certificates = await tx.certificate.findMany({
          where: {
            tenantId: actor.tenantId,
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
          },
          orderBy: { issuedAt: 'desc' },
          select: {
            id: true,
            certificateNumber: true,
            title: true,
            grade: true,
            issuedAt: true,
            course: { select: { code: true, name: true } },
            batch: { select: { code: true, name: true } },
          },
        });

        return {
          profile: {
            ...userProfile,
            hasPhoto: Boolean(photoObjectKey),
          },
          enrolledCourses,
          attendanceSummary: {
            presentCount,
            absentCount,
            leaveCount,
            totalRecords: totalAtt,
            attendancePercentage,
            recentSessions: attendanceRecords.slice(0, 10),
          },
          feeSummary: {
            totalFeeRupees: Number((Number(totalFeePaise) / 100).toFixed(2)),
            totalPaidRupees: Number((Number(totalPaidPaise) / 100).toFixed(2)),
            balanceDueRupees: Number(
              (Number(totalFeePaise - totalPaidPaise) / 100).toFixed(2),
            ),
            admissions: formattedAdmissions,
          },
          marksAndResults: {
            tests: testScores.map((t) => ({
              ...t,
              marksObtained: Number(t.marksObtained),
              passed: Number(t.marksObtained) >= t.test.passingMarks,
            })),
            assignments: assignmentGrades.map((g) => ({
              ...g,
              marksObtained:
                g.marksObtained !== null ? Number(g.marksObtained) : null,
            })),
          },
          certificates,
        };
      },
    );
  }

  async updateProfile(
    actor: AuthenticatedUser,
    dto: UpdateStudentProfileDto,
    photoFile?: {
      buffer: Buffer;
      mimetype: string;
      originalname: string;
      size: number;
    },
    ipAddress?: string,
  ) {
    let ext: string | null = null;
    if (photoFile) {
      if (!photoFile.buffer || photoFile.size <= 0) {
        throw new BadRequestException('Uploaded photo is empty');
      }
      if (photoFile.size > MAX_PHOTO_BYTES) {
        throw new BadRequestException('Photo exceeds maximum size of 5 MB');
      }
      ext = ALLOWED_PHOTO_MIMES[photoFile.mimetype] ?? null;
      if (!ext) {
        throw new BadRequestException('Photo must be PNG, JPG, or WEBP');
      }
      if (!matchesPhotoMagicBytes(photoFile.buffer, photoFile.mimetype)) {
        throw new BadRequestException(
          'Photo file signature does not match declared image type',
        );
      }
      scanBufferForMalware(photoFile.buffer);
    }

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const existing = await tx.user.findFirst({
          where: { id: actor.userId, tenantId: actor.tenantId },
          select: { id: true, photoObjectKey: true },
        });
        if (!existing) {
          throw new NotFoundException('Student user not found');
        }

        let newPhotoKey: string | undefined;
        let newPhotoMime: string | undefined;
        if (photoFile && ext) {
          newPhotoKey = `students/photos/${actor.tenantId}/${actor.userId}/${randomUUID()}.${ext}`;
          await this.storage.uploadPrivateObject({
            key: newPhotoKey,
            body: photoFile.buffer,
            contentType: photoFile.mimetype,
          });
          newPhotoMime = photoFile.mimetype;
        }

        const updated = await tx.user.update({
          where: { id: existing.id },
          data: {
            ...(dto.phone !== undefined
              ? { phone: dto.phone.trim() || null }
              : {}),
            ...(dto.fatherName !== undefined
              ? { fatherName: dto.fatherName.trim() || null }
              : {}),
            ...(dto.motherName !== undefined
              ? { motherName: dto.motherName.trim() || null }
              : {}),
            ...(dto.parentPhone !== undefined
              ? { parentPhone: dto.parentPhone.trim() || null }
              : {}),
            ...(newPhotoKey
              ? { photoObjectKey: newPhotoKey, photoMimeType: newPhotoMime }
              : {}),
          },
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            fatherName: true,
            motherName: true,
            parentPhone: true,
            photoObjectKey: true,
          },
        });

        if (newPhotoKey && existing.photoObjectKey) {
          await this.storage.deleteObject(existing.photoObjectKey);
        }

        if (this.auditService) {
          await this.auditService.recordWithClient(tx, {
            tenantId: actor.tenantId,
            branchId: actor.branchId,
            actorUserId: actor.userId,
            action: 'STUDENT_PROFILE_UPDATED',
            resourceType: 'users',
            resourceId: updated.id,
            metadata: {
              updatedPhoto: Boolean(newPhotoKey),
              hasFatherName: Boolean(updated.fatherName),
              hasMotherName: Boolean(updated.motherName),
              hasParentPhone: Boolean(updated.parentPhone),
            },
            ipAddress,
          });
        }

        const { photoObjectKey, ...rest } = updated;
        return {
          ...rest,
          hasPhoto: Boolean(photoObjectKey),
        };
      },
    );
  }

  async getMyPhoto(actor: AuthenticatedUser) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const user = await tx.user.findFirst({
          where: { id: actor.userId, tenantId: actor.tenantId },
          select: { photoObjectKey: true, photoMimeType: true },
        });
        if (!user?.photoObjectKey || !user.photoMimeType) {
          throw new NotFoundException('Student photo not uploaded');
        }
        const buffer = await this.storage.readPrivateObject(user.photoObjectKey);
        return { buffer, mimeType: user.photoMimeType };
      },
    );
  }
}
