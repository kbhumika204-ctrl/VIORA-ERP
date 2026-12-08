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

describe('Phase 7 — Student Portal, Video LMS, 10MB AV-Scanned Submissions, Signed URLs, MCQ & Certificates E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const createdTenantIds: string[] = [];

  const runSuffix = Date.now().toString(36);
  const tenantSlug = `p7-lms-${runSuffix}`;

  let tenantId = '';
  let superAdminToken = '';
  let branch1Id = '';
  let facultyToken = '';
  let student1Token = '';
  let student2Token = '';

  let student1Id = '';
  let student2Id = '';
  let batch1Id = '';
  let batch2Id = '';

  let pdfMaterialId = '';
  let pastAssignmentId = '';
  let submission1Id = '';
  let mcqTestId = '';
  let certificateId = '';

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

  it('provisions institute, faculty, 2 batches, and 2 isolated students', async () => {
    const bootRes = await request(app.getHttpServer())
      .post('/api/v1/auth/bootstrap')
      .send({
        tenantName: 'Nalanda Digital University',
        tenantSlug,
        primaryBranchName: 'Central Campus',
        primaryBranchCode: 'CENT-01',
        adminFullName: 'Chancellor',
        adminEmail: 'owner@nalanda.test',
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

    const facUserId = await createUser('Prof. Vikram', 'vikram@nalanda.test', 'FACULTY');
    student1Id = await createUser('Aarti Student', 'aarti@nalanda.test', 'STUDENT');
    student2Id = await createUser('Kunal Student', 'kunal@nalanda.test', 'STUDENT');

    const facRes = await request(app.getHttpServer())
      .post('/api/v1/faculty')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        userId: facUserId,
        primaryBranchId: branch1Id,
        employeeCode: 'FAC-P7',
        specialization: 'Web & Cloud',
      })
      .expect(201);

    const courseRes = await request(app.getHttpServer())
      .post('/api/v1/academics/courses')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: 'FSW-07',
        name: 'Full Stack Web',
        durationLabel: '6 Months',
        durationHours: 200,
        defaultFee: 15000,
        registrationFee: 1000,
        syllabus: [
          { title: 'HTML & CSS', hours: 30, topics: ['Semantic HTML', 'Flexbox'] },
          { title: 'TypeScript & Node', hours: 50, topics: ['Types', 'APIs'] },
        ],
      })
      .expect(201);

    const b1Res = await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch1Id,
        courseId: courseRes.body.id,
        facultyProfileId: facRes.body.id,
        code: 'FSW-B1',
        name: 'Batch Alpha',
        timingLabel: '10:00 AM',
        daysOfWeek: ['MON', 'WED', 'FRI'],
        startDate: '2026-12-01',
        endDate: '2027-06-01',
        capacity: 20,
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
        code: 'FSW-B2',
        name: 'Batch Beta',
        timingLabel: '03:00 PM',
        daysOfWeek: ['TUE', 'THU'],
        startDate: '2026-12-01',
        endDate: '2027-06-01',
        capacity: 20,
        status: 'ONGOING',
      })
      .expect(201);
    batch2Id = b2Res.body.id;

    await request(app.getHttpServer())
      .post(`/api/v1/academics/batches/${batch1Id}/enrollments`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ studentUserId: student1Id, feeAgreed: 16000, feePaid: 5000 })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/academics/batches/${batch2Id}/enrollments`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ studentUserId: student2Id, feeAgreed: 16000, feePaid: 0 })
      .expect(201);

    const login = async (email: string) => {
      const r = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ tenantSlug, email, password: 'StrongPassword123!' })
        .expect(200);
      return r.body.accessToken as string;
    };

    facultyToken = await login('vikram@nalanda.test');
    student1Token = await login('aarti@nalanda.test');
    student2Token = await login('kunal@nalanda.test');
  });

  it('publishes video & PDF LMS content, enforces enrolled-student-only access, and issues short-lived signed URLs', async () => {
    // Video Lesson creation
    await request(app.getHttpServer())
      .post('/api/v1/lms/materials')
      .set('Authorization', `Bearer ${facultyToken}`)
      .field('batchId', batch1Id)
      .field('materialType', 'VIDEO_LESSON')
      .field('moduleIndex', '0')
      .field('title', 'Lesson 1: Semantic HTML & Layout')
      .field('videoUrl', 'https://videos.nalanda.test/lesson1.mp4')
      .field('durationMinutes', '28')
      .expect(201);

    // PDF Material upload
    const pdfBuf = Buffer.from('%PDF-1.4\n%Phase7Notes\n%%EOF\n');
    const pdfRes = await request(app.getHttpServer())
      .post('/api/v1/lms/materials')
      .set('Authorization', `Bearer ${facultyToken}`)
      .field('batchId', batch1Id)
      .field('materialType', 'PDF_DOCUMENT')
      .field('title', 'Week 1 Handout')
      .attach('file', pdfBuf, {
        filename: 'handout.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    pdfMaterialId = pdfRes.body.id;

    // Enrolled Student 1 generates signed URL & downloads cleanly
    const signedRes = await request(app.getHttpServer())
      .post(`/api/v1/lms/materials/${pdfMaterialId}/signed-url`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(201);
    expect(signedRes.body.expiresInSeconds).toBeGreaterThan(0);

    const dlRes = await request(app.getHttpServer())
      .get(signedRes.body.url)
      .expect(200);
    expect(dlRes.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(dlRes.body).toString('utf8')).toContain('%PDF-1.4');

    // Tampered signed URL must fail with 401
    await request(app.getHttpServer())
      .get(`${signedRes.body.url}tampered`)
      .expect(401);

    // Unenrolled Student 2 (in Batch 2) is blocked from Batch 1 materials & signed URLs
    await request(app.getHttpServer())
      .get(`/api/v1/lms/batches/${batch1Id}/materials`)
      .set('Authorization', `Bearer ${student2Token}`)
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/lms/materials/${pdfMaterialId}/signed-url`)
      .set('Authorization', `Bearer ${student2Token}`)
      .expect(403);
  });

  it('enforces antivirus scanning, magic-byte validation, late assignment flags, grading, and submission isolation', async () => {
    const assignRes = await request(app.getHttpServer())
      .post('/api/v1/lms/assignments')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        batchId: batch1Id,
        title: 'Build Responsive Portfolio',
        description: 'Submit PDF report of portfolio implementation',
        dueDate: dateOffsetStr(-2), // past due -> tests isLate flag
        maxMarks: 100,
      })
      .expect(201);
    pastAssignmentId = assignRes.body.id;

    // Reject EICAR antivirus test payload
    const eicar = Buffer.from(
      'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*',
    );
    await request(app.getHttpServer())
      .post(`/api/v1/lms/assignments/${pastAssignmentId}/submissions`)
      .set('Authorization', `Bearer ${student1Token}`)
      .attach('file', eicar, {
        filename: 'eicar.txt',
        contentType: 'text/plain',
      })
      .expect(400);

    // Reject PE/MZ executable disguised as PDF
    await request(app.getHttpServer())
      .post(`/api/v1/lms/assignments/${pastAssignmentId}/submissions`)
      .set('Authorization', `Bearer ${student1Token}`)
      .attach('file', Buffer.from('MZ_EXECUTABLE_HEADER'), {
        filename: 'payload.pdf',
        contentType: 'application/pdf',
      })
      .expect(400);

    // Reject spoofed PDF (wrong magic bytes)
    await request(app.getHttpServer())
      .post(`/api/v1/lms/assignments/${pastAssignmentId}/submissions`)
      .set('Authorization', `Bearer ${student1Token}`)
      .attach('file', Buffer.from('NOT_A_REAL_PDF'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      })
      .expect(400);

    // Valid clean PDF submission -> accepted with isLate = true
    const cleanPdf = Buffer.from('%PDF-1.4\n%CleanSubmission\n%%EOF\n');
    const subRes = await request(app.getHttpServer())
      .post(`/api/v1/lms/assignments/${pastAssignmentId}/submissions`)
      .set('Authorization', `Bearer ${student1Token}`)
      .field('notes', 'Completed all sections')
      .attach('file', cleanPdf, {
        filename: 'portfolio-report.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    submission1Id = subRes.body.id;
    expect(subRes.body.isLate).toBe(true);

    // Student 2 cannot access Student 1's submission signed URL
    await request(app.getHttpServer())
      .post(`/api/v1/lms/submissions/${submission1Id}/signed-url`)
      .set('Authorization', `Bearer ${student2Token}`)
      .expect(403);

    // Faculty grades submission with marks & feedback
    const gradeRes = await request(app.getHttpServer())
      .post(`/api/v1/lms/submissions/${submission1Id}/grade`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        marksObtained: 92,
        facultyFeedback: 'Great structure and responsive layout.',
      })
      .expect(201);
    expect(gradeRes.body.marksObtained).toBe(92);
  });

  it('supports MCQ auto-grading (without leaking answer key), Student Portal Dashboard, and Certificate PDF issuance', async () => {
    // Create MCQ test
    const testRes = await request(app.getHttpServer())
      .post('/api/v1/assessments/tests')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({
        batchId: batch1Id,
        testType: 'MCQ',
        title: 'HTML & TypeScript Quiz 1',
        instructions: 'Select one option per question.',
        testDate: dateOffsetStr(0),
        maxMarks: 20,
        passingMarks: 10,
        mcqQuestions: [
          {
            question: 'Which HTML tag defines the main content?',
            options: ['<div_main>', '<main>', '<header>', '<aside>'],
            correctIndex: 1,
            marks: 10,
          },
          {
            question: 'Which TypeScript type represents no return value?',
            options: ['null', 'never', 'void', 'unknown'],
            correctIndex: 2,
            marks: 10,
          },
        ],
      })
      .expect(201);
    mcqTestId = testRes.body.id;

    // Student fetches tests -> answer key (correctIndex) MUST be stripped
    const stTests = await request(app.getHttpServer())
      .get(`/api/v1/assessments/batches/${batch1Id}/tests`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(stTests.body[0].mcqQuestions[0].correctIndex).toBeUndefined();

    // Student 1 submits MCQ answers -> auto-graded 20/20
    const mcqRes = await request(app.getHttpServer())
      .post(`/api/v1/assessments/tests/${mcqTestId}/submit-mcq`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ answers: [1, 2] })
      .expect(201);
    expect(mcqRes.body.marksObtained).toBe(20);
    expect(mcqRes.body.passed).toBe(true);

    // Duplicate MCQ submission rejected
    await request(app.getHttpServer())
      .post(`/api/v1/assessments/tests/${mcqTestId}/submit-mcq`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ answers: [1, 2] })
      .expect(409);

    // Admin issues completion certificate to Student 1
    const certRes = await request(app.getHttpServer())
      .post('/api/v1/certificates')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        batchId: batch1Id,
        studentUserId: student1Id,
        title: 'Certificate of Excellence - Full Stack Web',
        grade: 'A+',
      })
      .expect(201);
    certificateId = certRes.body.id;

    // Student 1 lists & downloads own PDF certificate
    const myCerts = await request(app.getHttpServer())
      .get('/api/v1/certificates/my')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(myCerts.body).toHaveLength(1);

    const certPdf = await request(app.getHttpServer())
      .get(`/api/v1/certificates/my/${certificateId}/pdf`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(Buffer.from(certPdf.body).toString('utf8').startsWith('%PDF-1.4')).toBe(
      true,
    );

    // Student 2 cannot download Student 1's certificate
    await request(app.getHttpServer())
      .get(`/api/v1/certificates/my/${certificateId}/pdf`)
      .set('Authorization', `Bearer ${student2Token}`)
      .expect(404);

    // Student 1 Portal Dashboard returns strictly own records
    const dashRes = await request(app.getHttpServer())
      .get('/api/v1/student-portal/dashboard')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(dashRes.body.profile.id).toBe(student1Id);
    expect(dashRes.body.enrolledCourses).toHaveLength(1);
    expect(dashRes.body.marksAndResults.tests).toHaveLength(1);
    expect(dashRes.body.marksAndResults.assignments).toHaveLength(1);
    expect(dashRes.body.certificates).toHaveLength(1);
  });
});
