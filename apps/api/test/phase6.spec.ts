import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

function dateOffsetStr(daysDelta: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysDelta);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

describe('Phase 6 — Attendance, Backdated Approval, Corrections, Percentage & Faculty Panel E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const createdTenantIds: string[] = [];

  const runSuffix = Date.now().toString(36);
  const tenantSlug = `p6-att-${runSuffix}`;

  let tenantId = '';
  let superAdminToken = '';
  let branch1Id = '';
  let branchManagerToken = '';
  let faculty1Token = '';
  let faculty2Token = '';
  let student1Token = '';

  let student1Id = '';
  let student2Id = '';
  let student3Id = '';
  let batch1Id = '';
  let batch2Id = '';

  let todaySessionId = '';
  let todayStudent2RecordId = '';
  let backdatedSessionId = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (tenantId) {
      await rm(resolve(process.cwd(), '.private-storage', tenantId), {
        recursive: true,
        force: true,
      }).catch(() => undefined);
    }
    if (prisma?.isConfigured() && createdTenantIds.length > 0) {
      await prisma.getClient().tenant.deleteMany({
        where: { id: { in: createdTenantIds } },
      });
    }
    if (app) {
      await app.close();
    }
  });

  it('provisions institute, faculty profiles, assigned batches, and enrolled students', async () => {
    const bootRes = await request(app.getHttpServer())
      .post('/api/v1/auth/bootstrap')
      .send({
        tenantName: 'Takshashila Academy',
        tenantSlug,
        primaryBranchName: 'Main Branch',
        primaryBranchCode: 'MAIN-01',
        adminFullName: 'Institute Owner',
        adminEmail: 'owner@taksha.test',
        adminPassword: 'StrongPassword123!',
      })
      .expect(201);

    tenantId = bootRes.body.tenant.id;
    branch1Id = bootRes.body.branch.id;
    superAdminToken = bootRes.body.accessToken;
    createdTenantIds.push(tenantId);

    const rolesRes = await request(app.getHttpServer())
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    const roleMap = new Map<string, string>(
      rolesRes.body.map((r: { code: string; id: string }) => [r.code, r.id]),
    );

    const createUser = async (
      fullName: string,
      email: string,
      roleCode: string,
    ) => {
      const r = await request(app.getHttpServer())
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          fullName,
          email,
          password: 'StrongPassword123!',
          roleId: roleMap.get(roleCode),
          branchId: branch1Id,
        })
        .expect(201);
      return r.body.id as string;
    };

    await createUser('Branch Manager', 'bm@taksha.test', 'BRANCH_ADMIN');
    const fac1UserId = await createUser('Prof. Ananya', 'ananya@taksha.test', 'FACULTY');
    const fac2UserId = await createUser('Prof. Kabir', 'kabir@taksha.test', 'FACULTY');
    student1Id = await createUser('Rohan Student', 'rohan@taksha.test', 'STUDENT');
    student2Id = await createUser('Kavya Student', 'kavya@taksha.test', 'STUDENT');
    student3Id = await createUser('Outside Student', 'outside@taksha.test', 'STUDENT');

    const fac1Res = await request(app.getHttpServer())
      .post('/api/v1/faculty')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        userId: fac1UserId,
        primaryBranchId: branch1Id,
        employeeCode: 'FAC-01',
        specialization: 'Python & ML',
      })
      .expect(201);

    const fac2Res = await request(app.getHttpServer())
      .post('/api/v1/faculty')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        userId: fac2UserId,
        primaryBranchId: branch1Id,
        employeeCode: 'FAC-02',
        specialization: 'Java & Spring',
      })
      .expect(201);

    const courseRes = await request(app.getHttpServer())
      .post('/api/v1/academics/courses')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: 'PY-01',
        name: 'Python Mastery',
        durationLabel: '3 Months',
        durationHours: 120,
        defaultFee: 10000,
        registrationFee: 500,
        syllabus: [
          { title: 'Core Python', hours: 40, topics: ['Variables', 'Functions'] },
          { title: 'Data Structures', hours: 40, topics: ['Lists', 'Dicts'] },
        ],
      })
      .expect(201);

    const b1Res = await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch1Id,
        courseId: courseRes.body.id,
        facultyProfileId: fac1Res.body.id,
        code: 'PY-B1',
        name: 'Python Batch 1',
        timingLabel: '09:00 AM - 11:00 AM',
        daysOfWeek: ['MON', 'WED', 'FRI'],
        startDate: '2026-12-01',
        endDate: '2027-03-01',
        capacity: 15,
        status: 'ONGOING',
      })
      .expect(201);
    batch1Id = b1Res.body.id;

    const b2Res = await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch1Id,
        courseId: courseRes.body.id,
        facultyProfileId: fac2Res.body.id,
        code: 'PY-B2',
        name: 'Python Batch 2',
        timingLabel: '04:00 PM - 06:00 PM',
        daysOfWeek: ['TUE', 'THU', 'SAT'],
        startDate: '2026-12-01',
        endDate: '2027-03-01',
        capacity: 15,
        status: 'ONGOING',
      })
      .expect(201);
    batch2Id = b2Res.body.id;

    await request(app.getHttpServer())
      .post(`/api/v1/academics/batches/${batch1Id}/enrollments`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ studentUserId: student1Id, feeAgreed: 10500, feePaid: 0 })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/academics/batches/${batch1Id}/enrollments`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ studentUserId: student2Id, feeAgreed: 10500, feePaid: 0 })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/academics/batches/${batch2Id}/enrollments`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ studentUserId: student3Id, feeAgreed: 10500, feePaid: 0 })
      .expect(201);

    const login = async (email: string) => {
      const r = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ tenantSlug, email, password: 'StrongPassword123!' })
        .expect(200);
      return r.body.accessToken as string;
    };

    branchManagerToken = await login('bm@taksha.test');
    faculty1Token = await login('ananya@taksha.test');
    faculty2Token = await login('kabir@taksha.test');
    student1Token = await login('rohan@taksha.test');
  });

  it('enforces faculty batch isolation, blocks fee visibility, and rejects outside-batch student marking', async () => {
    // Faculty 1 sees only Batch 1
    const myBatches = await request(app.getHttpServer())
      .get('/api/v1/attendance/batches')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .expect(200);
    expect(myBatches.body).toHaveLength(1);
    expect(myBatches.body[0].id).toBe(batch1Id);

    // Faculty 1 cannot view Batch 2 students
    await request(app.getHttpServer())
      .get(`/api/v1/attendance/batches/${batch2Id}/students`)
      .set('Authorization', `Bearer ${faculty1Token}`)
      .expect(403);

    // Faculty 1 Batch 1 roster contains zero fee fields
    const rosterRes = await request(app.getHttpServer())
      .get(`/api/v1/attendance/batches/${batch1Id}/students`)
      .set('Authorization', `Bearer ${faculty1Token}`)
      .expect(200);
    expect(rosterRes.body).toHaveLength(2);
    expect(rosterRes.body[0].feeAgreed).toBeUndefined();
    expect(rosterRes.body[0].feePaid).toBeUndefined();

    // Faculty cannot access Finance endpoints
    await request(app.getHttpServer())
      .get('/api/v1/fees/dashboard')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .expect(403);

    // Faculty cannot mark student3 (who belongs to Batch 2) in Batch 1
    await request(app.getHttpServer())
      .post('/api/v1/attendance/sessions')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        batchId: batch1Id,
        sessionDate: dateOffsetStr(0),
        marks: [{ studentUserId: student3Id, status: 'PRESENT' }],
      })
      .expect(403);
  });

  it('handles session marking, duplicate-free re-submission, backdated approval, correction workflow, and percentage math', async () => {
    const today = dateOffsetStr(0);
    const yesterday = dateOffsetStr(-1);

    // Same-day attendance by Faculty 1 -> immediately APPROVED
    const s1Res = await request(app.getHttpServer())
      .post('/api/v1/attendance/sessions')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        batchId: batch1Id,
        sessionDate: today,
        topicCovered: 'Core Python Variables',
        marks: [
          { studentUserId: student1Id, status: 'PRESENT' },
          { studentUserId: student2Id, status: 'ABSENT' },
        ],
      })
      .expect(201);
    todaySessionId = s1Res.body.id;
    expect(s1Res.body.approvalStatus).toBe('APPROVED');

    // Re-submission for same date updates the SAME session (no duplicate)
    const s1Updated = await request(app.getHttpServer())
      .post('/api/v1/attendance/sessions')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        batchId: batch1Id,
        sessionDate: today,
        topicCovered: 'Core Python Variables & Loops',
        marks: [
          { studentUserId: student1Id, status: 'PRESENT' },
          { studentUserId: student2Id, status: 'LEAVE' },
        ],
      })
      .expect(201);
    expect(s1Updated.body.id).toBe(todaySessionId);
    todayStudent2RecordId = s1Updated.body.records.find(
      (r: { studentUserId: string }) => r.studentUserId === student2Id,
    ).id;

    // Backdated attendance by Faculty 1 -> PENDING_APPROVAL
    const backRes = await request(app.getHttpServer())
      .post('/api/v1/attendance/sessions')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        batchId: batch1Id,
        sessionDate: yesterday,
        topicCovered: 'Orientation',
        marks: [
          { studentUserId: student1Id, status: 'PRESENT' },
          { studentUserId: student2Id, status: 'ABSENT' },
        ],
      })
      .expect(201);
    backdatedSessionId = backRes.body.id;
    expect(backRes.body.isBackdated).toBe(true);
    expect(backRes.body.approvalStatus).toBe('PENDING_APPROVAL');

    // Report before approval only counts today's approved session (1P, 0A, 1L -> 50%)
    const repBefore = await request(app.getHttpServer())
      .get('/api/v1/attendance/reports')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .expect(200);
    expect(repBefore.body.presentCount).toBe(1);
    expect(repBefore.body.leaveCount).toBe(1);
    expect(repBefore.body.attendancePercentage).toBe(50);

    // Faculty cannot self-approve backdated session
    await request(app.getHttpServer())
      .post(`/api/v1/attendance/sessions/${backdatedSessionId}/decision`)
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({ decision: 'APPROVED' })
      .expect(403);

    // Branch Manager approves backdated session -> now 2P, 1A, 1L (50%, batch absenteeism 25%)
    await request(app.getHttpServer())
      .post(`/api/v1/attendance/sessions/${backdatedSessionId}/decision`)
      .set('Authorization', `Bearer ${branchManagerToken}`)
      .send({ decision: 'APPROVED' })
      .expect(201);

    const repAfter = await request(app.getHttpServer())
      .get('/api/v1/attendance/reports')
      .set('Authorization', `Bearer ${branchManagerToken}`)
      .expect(200);
    expect(repAfter.body.presentCount).toBe(2);
    expect(repAfter.body.absentCount).toBe(1);
    expect(repAfter.body.leaveCount).toBe(1);
    expect(repAfter.body.attendancePercentage).toBe(50);
    expect(repAfter.body.batchAbsenteeism[0].absenteeismRate).toBe(25);

    // Attendance correction workflow: LEAVE -> PRESENT for student2
    const corrReq = await request(app.getHttpServer())
      .post('/api/v1/attendance/corrections')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        recordId: todayStudent2RecordId,
        toStatus: 'PRESENT',
        reason: 'Student joined late with prior permission',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/attendance/corrections/${corrReq.body.id}/decision`)
      .set('Authorization', `Bearer ${branchManagerToken}`)
      .send({ decision: 'APPROVED' })
      .expect(201);

    const repFinal = await request(app.getHttpServer())
      .get('/api/v1/attendance/reports')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .expect(200);
    expect(repFinal.body.presentCount).toBe(3);
    expect(repFinal.body.absentCount).toBe(1);
    expect(repFinal.body.leaveCount).toBe(0);
    expect(repFinal.body.attendancePercentage).toBe(75);
  });

  it('supports syllabus progress, LMS upload/download, assignments, tests & marks entry with strict batch permissions', async () => {
    // Syllabus progress update by Faculty 1
    await request(app.getHttpServer())
      .put(`/api/v1/lms/batches/${batch1Id}/syllabus`)
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        moduleIndex: 0,
        moduleTitle: 'Core Python',
        plannedHours: 40,
        completedHours: 40,
        isCompleted: true,
      })
      .expect(200);

    // LMS material upload by Faculty 1 & download by Student 1
    const pdfBuf = Buffer.from('%PDF-1.4\n%Phase6LMS\n%%EOF\n');
    const upRes = await request(app.getHttpServer())
      .post('/api/v1/lms/materials')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .field('batchId', batch1Id)
      .field('title', 'Python Notes Week 1')
      .attach('file', pdfBuf, {
        filename: 'week1.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    const dlRes = await request(app.getHttpServer())
      .get(`/api/v1/lms/materials/${upRes.body.id}/download`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(Buffer.from(dlRes.body).toString('utf8')).toContain('%PDF-1.4');

    // Faculty 2 cannot upload or create assignments on Batch 1
    await request(app.getHttpServer())
      .post('/api/v1/lms/assignments')
      .set('Authorization', `Bearer ${faculty2Token}`)
      .send({
        batchId: batch1Id,
        title: 'Unauthorized Assignment',
        description: 'Should be rejected',
        dueDate: dateOffsetStr(5),
      })
      .expect(403);

    // Faculty 1 creates assignment & test + enters marks
    await request(app.getHttpServer())
      .post('/api/v1/lms/assignments')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        batchId: batch1Id,
        title: 'Lab 1: Loops & Functions',
        description: 'Solve all 10 exercises',
        dueDate: dateOffsetStr(5),
        maxMarks: 100,
      })
      .expect(201);

    const testRes = await request(app.getHttpServer())
      .post('/api/v1/assessments/tests')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        batchId: batch1Id,
        title: 'Unit Test 1',
        testDate: dateOffsetStr(0),
        maxMarks: 50,
        passingMarks: 20,
      })
      .expect(201);

    const marksRes = await request(app.getHttpServer())
      .post(`/api/v1/assessments/tests/${testRes.body.id}/marks`)
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        scores: [
          { studentUserId: student1Id, marksObtained: 46, remarks: 'Great work' },
          { studentUserId: student2Id, marksObtained: 38 },
        ],
      })
      .expect(201);
    expect(marksRes.body.scores).toHaveLength(2);

    // Student 1 self-service attendance check
    const myAtt = await request(app.getHttpServer())
      .get('/api/v1/attendance/my-attendance')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(myAtt.body.presentCount).toBe(2);
    expect(myAtt.body.attendancePercentage).toBe(100);
  });
});
