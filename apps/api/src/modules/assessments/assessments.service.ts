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
  CreateBatchTestDto,
  RecordTestMarksDto,
  SubmitMcqTestDto,
} from '../lms/dto/faculty-panel.dto';

interface StoredMcqQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  marks: number;
}

@Injectable()
export class AssessmentsService {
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

  private async assertBatchAccess(
    tx: Parameters<Parameters<PrismaService['withRlsContext']>[1]>[0],
    actor: AuthenticatedUser,
    batchId: string,
    mode: 'read' | 'write',
  ) {
    const batch = await tx.batch.findFirst({
      where: { id: batchId, tenantId: actor.tenantId },
      select: { id: true, branchId: true, facultyProfileId: true },
    });
    if (!batch) {
      throw new NotFoundException('Batch not found');
    }
    if (
      actor.roleCode !== 'SUPER_ADMIN' &&
      batch.branchId !== actor.branchId
    ) {
      throw new ForbiddenException(
        'Cannot access tests outside your permitted branch',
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
          'Faculty can only manage tests for assigned batches',
        );
      }
    } else if (actor.roleCode === 'STUDENT') {
      if (mode === 'write') {
        throw new ForbiddenException('Students cannot create or grade tests');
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
        throw new ForbiddenException('Student is not enrolled in this batch');
      }
    }
    return batch;
  }

  async listTests(actor: AuthenticatedUser, batchId: string) {
    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const batch = await this.assertBatchAccess(tx, actor, batchId, 'read');
        const rows = await tx.batchTest.findMany({
          where: { tenantId: actor.tenantId, batchId: batch.id },
          orderBy: { testDate: 'desc' },
          select: {
            id: true,
            batchId: true,
            testType: true,
            title: true,
            instructions: true,
            mcqQuestions: true,
            testDate: true,
            maxMarks: true,
            passingMarks: true,
            createdAt: true,
            createdBy: { select: { id: true, fullName: true } },
            scores: {
              where:
                actor.roleCode === 'STUDENT'
                  ? { studentUserId: actor.userId }
                  : undefined,
              select: {
                id: true,
                studentUserId: true,
                marksObtained: true,
                remarks: true,
                gradedAt: true,
                studentUser: { select: { id: true, fullName: true } },
              },
            },
          },
        });
        return rows.map((t) => {
          const questions = Array.isArray(t.mcqQuestions)
            ? (t.mcqQuestions as unknown as StoredMcqQuestion[])
            : null;
          // Strip correctIndex for STUDENT so answers cannot be leaked before submission
          const safeQuestions =
            questions && actor.roleCode === 'STUDENT'
              ? questions.map((q) => ({
                  question: q.question,
                  options: q.options,
                  marks: q.marks,
                }))
              : questions;

          return {
            ...t,
            mcqQuestions: safeQuestions,
            scores: t.scores.map((s) => ({
              ...s,
              marksObtained: Number(s.marksObtained),
            })),
          };
        });
      },
    );
  }

  async createTest(
    actor: AuthenticatedUser,
    dto: CreateBatchTestDto,
    ipAddress?: string,
  ) {
    if (dto.passingMarks > dto.maxMarks) {
      throw new BadRequestException(
        'Passing marks cannot exceed maximum marks',
      );
    }

    const testType = dto.testType ?? 'WRITTEN_PRACTICAL';
    if (testType === 'MCQ') {
      if (!dto.mcqQuestions || dto.mcqQuestions.length === 0) {
        throw new BadRequestException(
          'MCQ tests require at least one question in mcqQuestions',
        );
      }
      for (const q of dto.mcqQuestions) {
        if (q.correctIndex >= q.options.length) {
          throw new BadRequestException(
            `Invalid correctIndex for MCQ question "${q.question}"`,
          );
        }
      }
    }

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
        return tx.batchTest.create({
          data: {
            tenantId: actor.tenantId,
            branchId: batch.branchId,
            batchId: batch.id,
            createdByUserId: actor.userId,
            testType,
            title: dto.title.trim(),
            instructions: dto.instructions?.trim() || null,
            mcqQuestions:
              testType === 'MCQ' && dto.mcqQuestions
                ? JSON.parse(JSON.stringify(dto.mcqQuestions))
                : undefined,
            testDate: new Date(`${dto.testDate.slice(0, 10)}T00:00:00.000Z`),
            maxMarks: dto.maxMarks,
            passingMarks: dto.passingMarks,
          },
          select: {
            id: true,
            branchId: true,
            batchId: true,
            testType: true,
            title: true,
            instructions: true,
            mcqQuestions: true,
            testDate: true,
            maxMarks: true,
            passingMarks: true,
            createdAt: true,
          },
        });
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: created.branchId,
      actorUserId: actor.userId,
      action: 'BATCH_TEST_CREATED',
      resourceType: 'batch_tests',
      resourceId: created.id,
      metadata: {
        batchId: created.batchId,
        testType: created.testType,
        title: created.title,
      },
      ipAddress,
    });

    return created;
  }

  async submitMcqTest(
    actor: AuthenticatedUser,
    testId: string,
    dto: SubmitMcqTestDto,
    ipAddress?: string,
  ) {
    const result = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const test = await tx.batchTest.findFirst({
          where: { id: testId, tenantId: actor.tenantId },
          select: {
            id: true,
            branchId: true,
            batchId: true,
            testType: true,
            maxMarks: true,
            passingMarks: true,
            mcqQuestions: true,
          },
        });
        if (!test) {
          throw new NotFoundException('Test not found');
        }
        if (test.testType !== 'MCQ' || !Array.isArray(test.mcqQuestions)) {
          throw new BadRequestException('This test is not an MCQ assessment');
        }

        const enrolled = await tx.batchEnrollment.findFirst({
          where: {
            tenantId: actor.tenantId,
            batchId: test.batchId,
            studentUserId: actor.userId,
            status: 'ACTIVE',
          },
          select: { id: true },
        });
        if (!enrolled) {
          throw new ForbiddenException(
            'Only enrolled students can submit this MCQ test',
          );
        }

        const alreadySubmitted = await tx.testScore.findUnique({
          where: {
            testId_studentUserId: {
              testId: test.id,
              studentUserId: actor.userId,
            },
          },
        });
        if (alreadySubmitted) {
          throw new ConflictException(
            'You have already submitted this MCQ assessment',
          );
        }

        const questions = test.mcqQuestions as unknown as StoredMcqQuestion[];
        if (dto.answers.length !== questions.length) {
          throw new BadRequestException(
            `Expected ${questions.length} answers, received ${dto.answers.length}`,
          );
        }

        let totalObtained = 0;
        let correctCount = 0;
        for (let i = 0; i < questions.length; i += 1) {
          if (dto.answers[i] === questions[i].correctIndex) {
            totalObtained += questions[i].marks;
            correctCount += 1;
          }
        }
        const cappedMarks = Math.min(totalObtained, test.maxMarks);

        const score = await tx.testScore.create({
          data: {
            tenantId: actor.tenantId,
            branchId: test.branchId,
            testId: test.id,
            studentUserId: actor.userId,
            gradedByUserId: actor.userId,
            marksObtained: cappedMarks,
            remarks: `MCQ Auto-Graded (${correctCount}/${questions.length} correct)`,
          },
          select: {
            id: true,
            marksObtained: true,
            remarks: true,
            gradedAt: true,
          },
        });

        return {
          ...score,
          branchId: test.branchId,
          marksObtained: Number(score.marksObtained),
          maxMarks: test.maxMarks,
          passingMarks: test.passingMarks,
          passed: Number(score.marksObtained) >= test.passingMarks,
          correctCount,
          totalQuestions: questions.length,
        };
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: result.branchId,
      actorUserId: actor.userId,
      action: 'MCQ_TEST_SUBMITTED',
      resourceType: 'test_scores',
      resourceId: result.id,
      metadata: {
        marksObtained: result.marksObtained,
        correctCount: result.correctCount,
      },
      ipAddress,
    });

    return result;
  }

  async recordMarks(
    actor: AuthenticatedUser,
    testId: string,
    dto: RecordTestMarksDto,
    ipAddress?: string,
  ) {
    const savedScores = await this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const test = await tx.batchTest.findFirst({
          where: { id: testId, tenantId: actor.tenantId },
          select: { id: true, branchId: true, batchId: true, maxMarks: true },
        });
        if (!test) {
          throw new NotFoundException('Test not found');
        }
        await this.assertBatchAccess(tx, actor, test.batchId, 'write');

        const activeEnrollments = await tx.batchEnrollment.findMany({
          where: {
            tenantId: actor.tenantId,
            batchId: test.batchId,
            status: 'ACTIVE',
          },
          select: { studentUserId: true },
        });
        const allowedStudents = new Set(
          activeEnrollments.map((e) => e.studentUserId),
        );

        const out = [];
        for (const item of dto.scores) {
          if (!allowedStudents.has(item.studentUserId)) {
            throw new ForbiddenException(
              `Student ${item.studentUserId} is not enrolled in this batch`,
            );
          }
          if (item.marksObtained > test.maxMarks) {
            throw new BadRequestException(
              `Marks (${item.marksObtained}) cannot exceed maxMarks (${test.maxMarks})`,
            );
          }
          const score = await tx.testScore.upsert({
            where: {
              testId_studentUserId: {
                testId: test.id,
                studentUserId: item.studentUserId,
              },
            },
            update: {
              marksObtained: item.marksObtained,
              remarks: item.remarks?.trim() || null,
              gradedByUserId: actor.userId,
              gradedAt: new Date(),
            },
            create: {
              tenantId: actor.tenantId,
              branchId: test.branchId,
              testId: test.id,
              studentUserId: item.studentUserId,
              gradedByUserId: actor.userId,
              marksObtained: item.marksObtained,
              remarks: item.remarks?.trim() || null,
            },
            select: {
              id: true,
              studentUserId: true,
              marksObtained: true,
              remarks: true,
              gradedAt: true,
            },
          });
          out.push({
            ...score,
            marksObtained: Number(score.marksObtained),
          });
        }
        return { testId: test.id, branchId: test.branchId, scores: out };
      },
    );

    await this.recordAudit(actor, {
      tenantId: actor.tenantId,
      branchId: savedScores.branchId,
      actorUserId: actor.userId,
      action: 'BATCH_TEST_MARKS_RECORDED',
      resourceType: 'batch_tests',
      resourceId: savedScores.testId,
      metadata: { gradedCount: savedScores.scores.length },
      ipAddress,
    });

    return savedScores;
  }
}
