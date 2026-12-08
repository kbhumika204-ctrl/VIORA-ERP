import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Phase 8 — Business Intelligence, Role-Scoped Reporting & Exports', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const createdTenantIds: string[] = [];
  const slug = `phase8-bi-${Date.now()}`;

  let superAdminToken = '';
  let branch1Id = '';
  let branch2Id = '';
  let branch1AdminToken = '';
  let counselor1Id = '';
  let counselor1Token = '';
  let faculty1ProfileId = '';
  let faculty1Token = '';
  let student1Token = '';
  let courseId = '';
  let batch1Id = '';
  let batch2Id = '';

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

    // 1. Bootstrap Tenant
    const bootRes = await request(app.getHttpServer())
      .post('/api/v1/auth/bootstrap')
      .send({
        tenantName: 'Phase 8 BI Academy',
        tenantSlug: slug,
        primaryBranchName: 'BI Main Campus',
        primaryBranchCode: 'BI-01',
        adminFullName: 'BI Super Admin',
        adminEmail: 'owner@phase8.test',
        adminPassword: 'StrongPassword123!',
      })
      .expect(201);

    createdTenantIds.push(bootRes.body.tenant.id);
    superAdminToken = bootRes.body.accessToken;
    branch1Id = bootRes.body.branch.id;

    // 2. Create Branch 2
    const b2Res = await request(app.getHttpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ name: 'BI North Campus', code: 'BI-02' })
      .expect(201);
    branch2Id = b2Res.body.id;

    // 3. Roles lookup
    const rolesRes = await request(app.getHttpServer())
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    const roles = rolesRes.body as Array<{ id: string; code: string }>;
    const branchAdminRoleId = roles.find((r) => r.code === 'BRANCH_ADMIN')!.id;
    const counselorRoleId = roles.find((r) => r.code === 'COUNSELOR')!.id;
    const facultyRoleId = roles.find((r) => r.code === 'FACULTY')!.id;

    // 4. Create Branch 1 Admin, Counselor 1, Faculty 1
    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        email: 'b1admin@phase8.test',
        fullName: 'Branch 1 Manager',
        password: 'Password123!',
        roleId: branchAdminRoleId,
        branchId: branch1Id,
      })
      .expect(201);

    const b1Login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        tenantSlug: slug,
        email: 'b1admin@phase8.test',
        password: 'Password123!',
      })
      .expect(200);
    branch1AdminToken = b1Login.body.accessToken;

    const c1Res = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        email: 'counselor1@phase8.test',
        fullName: 'Counselor One',
        password: 'Password123!',
        roleId: counselorRoleId,
        branchId: branch1Id,
      })
      .expect(201);
    counselor1Id = c1Res.body.id;

    const c1Login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        tenantSlug: slug,
        email: 'counselor1@phase8.test',
        password: 'Password123!',
      })
      .expect(200);
    counselor1Token = c1Login.body.accessToken;

    const f1UserRes = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        email: 'faculty1@phase8.test',
        fullName: 'Faculty One',
        password: 'Password123!',
        roleId: facultyRoleId,
        branchId: branch1Id,
      })
      .expect(201);

    const facProfileRes = await request(app.getHttpServer())
      .post('/api/v1/faculty')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        userId: f1UserRes.body.id,
        primaryBranchId: branch1Id,
        employeeCode: 'FAC-P8-01',
        specialization: 'Full Stack Web',
      })
      .expect(201);
    faculty1ProfileId = facProfileRes.body.id;

    const f1Login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        tenantSlug: slug,
        email: 'faculty1@phase8.test',
        password: 'Password123!',
      })
      .expect(200);
    faculty1Token = f1Login.body.accessToken;

    // 5. Create Course and two Batches (Batch 1 in Branch 1 with Faculty 1, Batch 2 in Branch 2 unassigned)
    const courseRes = await request(app.getHttpServer())
      .post('/api/v1/academics/courses')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: 'P8-FS',
        name: 'Full Stack Engineering',
        durationLabel: '4 Months',
        defaultFee: 20000,
      })
      .expect(201);
    courseId = courseRes.body.id;

    const batch1Res = await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch1Id,
        courseId,
        facultyProfileId: faculty1ProfileId,
        code: 'P8-B1',
        name: 'Morning Batch',
        timingLabel: '09:00 AM - 11:00 AM',
        daysOfWeek: ['MON', 'WED', 'FRI'],
        startDate: '2026-12-01',
        endDate: '2027-03-31',
        capacity: 30,
      })
      .expect(201);
    batch1Id = batch1Res.body.id;

    const batch2Res = await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch2Id,
        courseId,
        code: 'P8-B2',
        name: 'North Batch',
        timingLabel: '02:00 PM - 04:00 PM',
        daysOfWeek: ['TUE', 'THU', 'SAT'],
        startDate: '2026-12-01',
        endDate: '2027-03-31',
        capacity: 30,
      })
      .expect(201);
    batch2Id = batch2Res.body.id;

    // 6. Create Inquiries (1 assigned to Counselor 1 & converted, 1 in Branch 2)
    const inq1Res = await request(app.getHttpServer())
      .post('/api/v1/crm/inquiries')
      .set('Authorization', `Bearer ${counselor1Token}`)
      .send({
        branchId: branch1Id,
        interestedCourseId: courseId,
        assignedCounselorId: counselor1Id,
        studentName: 'Aarav Sharma',
        phone: '9800000001',
        source: 'WALK_IN',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/crm/inquiries')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch2Id,
        interestedCourseId: courseId,
        studentName: 'Neha Verma',
        phone: '9800000002',
        source: 'WEBSITE',
      })
      .expect(201);

    // 7. Create Admissions in Branch 1 (converted from inq1) & Branch 2, then record real FeePayments
    const adm1Res = await request(app.getHttpServer())
      .post('/api/v1/admissions')
      .set('Authorization', `Bearer ${counselor1Token}`)
      .send({
        branchId: branch1Id,
        inquiryId: inq1Res.body.id,
        courseId,
        batchId: batch1Id,
        studentName: 'Aarav Sharma',
        phone: '9800000001',
        email: 'aarav@phase8.test',
        studentPassword: 'StudentPassword123!',
        admissionDate: '2026-12-01',
        discountAmount: 0,
        upfrontPaid: 0,
        installmentCount: 2,
        firstDueDate: '2026-12-15',
      })
      .expect(201);

    const adm2Res = await request(app.getHttpServer())
      .post('/api/v1/admissions')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch2Id,
        courseId,
        batchId: batch2Id,
        studentName: 'Neha Verma',
        phone: '9800000002',
        email: 'neha@phase8.test',
        studentPassword: 'StudentPassword123!',
        admissionDate: '2026-12-02',
        discountAmount: 0,
        upfrontPaid: 0,
        installmentCount: 2,
        firstDueDate: '2026-12-15',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/fees/payments')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        admissionId: adm1Res.body.id,
        installmentId: adm1Res.body.installments[0].id,
        amountPaise: 500000,
        paymentMethod: 'CASH',
        paymentDate: '2026-12-05',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/fees/payments')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        admissionId: adm2Res.body.id,
        installmentId: adm2Res.body.installments[0].id,
        amountPaise: 200000,
        paymentMethod: 'CASH',
        paymentDate: '2026-12-05',
      })
      .expect(201);

    // Login Student 1
    const s1Login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        tenantSlug: slug,
        email: 'aarav@phase8.test',
        password: 'StudentPassword123!',
      })
      .expect(200);
    student1Token = s1Login.body.accessToken;

    // 8. Record Attendance Session in Batch 1 (ABSENT) & Batch 2 (PRESENT)
    const todayIso = new Date().toISOString().slice(0, 10);
    await request(app.getHttpServer())
      .post('/api/v1/attendance/sessions')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .send({
        batchId: batch1Id,
        sessionDate: todayIso,
        topicCovered: 'BI Architecture',
        marks: [
          {
            studentUserId: adm1Res.body.studentUserId,
            status: 'ABSENT',
          },
        ],
      })
      .expect(201);
  }, 180_000);

  afterAll(async () => {
    if (prisma?.isConfigured() && createdTenantIds.length > 0) {
      await prisma.getClient().tenant.deleteMany({
        where: { id: { in: createdTenantIds } },
      });
    }
    if (app) {
      await app.close();
    }
  });

  it('returns real all-branch analytics for SUPER_ADMIN with accurate totals and pagination', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/reports/overview?duesPage=1&duesPageSize=1')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);

    expect(res.body.viewerRole).toBe('SUPER_ADMIN');
    expect(res.body.capabilities.canViewFinance).toBe(true);
    expect(res.body.capabilities.canViewAdmissions).toBe(true);
    expect(res.body.capabilities.canViewAttendance).toBe(true);

    // 5000 + 2000 = 7000 INR collected
    expect(res.body.finance.totalCollectionRupees).toBe(7000);
    // 15000 + 18000 = 33000 INR pending
    expect(res.body.finance.pendingFeesRupees).toBe(33000);
    expect(res.body.finance.branchWiseCollection.length).toBe(2);
    expect(res.body.finance.pendingDues.items.length).toBe(1);
    expect(res.body.finance.pendingDues.total).toBe(2);

    // 2 inquiries (1 converted -> 50%)
    expect(res.body.admissions.totalInquiries).toBe(2);
    expect(res.body.admissions.convertedInquiries).toBe(1);
    expect(res.body.admissions.conversionRatioPct).toBe(50);

    // Attendance: 1 absent record
    expect(res.body.attendance.totalSessions).toBe(1);
    expect(res.body.attendance.absentCount).toBe(1);
    expect(res.body.attendance.studentAbsenteeism.items[0].absenteeismRatePct).toBe(100);

    // VIORA Centralized Executive Overview, Branch Comparison, Sources, Faculty & Student Progress
    expect(res.body.executiveOverview.totalBranches).toBe(2);
    expect(res.body.executiveOverview.totalEnquiries).toBe(2);
    expect(res.body.executiveOverview.totalAdmissions).toBe(2);
    expect(res.body.executiveOverview.totalStudents).toBe(2);
    expect(res.body.executiveOverview.totalRevenueRupees).toBe(7000);
    expect(res.body.executiveOverview.pendingFeesRupees).toBe(33000);
    expect(res.body.executiveOverview.overallConversionRatePct).toBe(50);

    expect(res.body.branchComparison.length).toBe(2);
    expect(res.body.branchHighlights.bestPerformingBranch.revenueRupees).toBe(5000);
    expect(res.body.branchHighlights.lowestPerformingBranch.revenueRupees).toBe(2000);
    expect(res.body.admissions.sourceAnalysis.length).toBe(2);
    expect(res.body.facultyAnalytics.totalFaculty).toBe(1);
    expect(res.body.studentProgress.totalActiveStudents).toBe(2);

    // Academic year filter works cleanly
    const ayRes = await request(app.getHttpServer())
      .get('/api/v1/reports/overview?academicYear=2026-27')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    expect(ayRes.body.filters.academicYear).toBe('2026-27');
    expect(ayRes.body.executiveOverview.totalRevenueRupees).toBe(7000);
  });

  it('enforces branch isolation for BRANCH_ADMIN and rejects cross-branch queries', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/reports/overview')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .expect(200);

    expect(res.body.finance.totalCollectionRupees).toBe(5000);
    expect(res.body.finance.pendingFeesRupees).toBe(15000);
    expect(res.body.admissions.totalAdmissions).toBe(1);

    await request(app.getHttpServer())
      .get(`/api/v1/reports/overview?branchId=${branch2Id}`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .expect(403);
  });

  it('restricts FACULTY to assigned-batch attendance reports and hides finance/CRM', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/reports/overview')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .expect(200);

    expect(res.body.finance).toBeNull();
    expect(res.body.admissions).toBeNull();
    expect(res.body.attendance.batchWise.map((b: { batchId: string }) => b.batchId)).toEqual([
      batch1Id,
    ]);

    await request(app.getHttpServer())
      .get(`/api/v1/reports/overview?batchId=${batch2Id}`)
      .set('Authorization', `Bearer ${faculty1Token}`)
      .expect(403);
  });

  it('restricts COUNSELOR to permitted inquiry/admission pipeline, branch fees, and attendance reports and blocks STUDENT', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/reports/overview')
      .set('Authorization', `Bearer ${counselor1Token}`)
      .expect(200);

    expect(res.body.finance).toBeTruthy();
    expect(res.body.attendance).toBeTruthy();
    expect(res.body.admissions.totalInquiries).toBe(1);
    expect(res.body.admissions.convertedInquiries).toBe(1);
    expect(res.body.admissions.conversionRatioPct).toBe(100);

    await request(app.getHttpServer())
      .get('/api/v1/reports/overview')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(403);
  });

  it('exports valid XLSX and PDF reports directly and via background export jobs', async () => {
    const xlsxRes = await request(app.getHttpServer())
      .get('/api/v1/reports/export?format=xlsx')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);

    expect(xlsxRes.headers['content-type']).toContain('spreadsheetml.sheet');
    // ZIP/XLSX magic bytes 'PK'
    expect((xlsxRes.body as Buffer).subarray(0, 2).toString('utf8')).toBe('PK');

    const pdfRes = await request(app.getHttpServer())
      .get('/api/v1/reports/export?format=pdf')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);

    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect((pdfRes.body as Buffer).subarray(0, 8).toString('utf8')).toBe('%PDF-1.4');

    // Background export job lifecycle
    const jobCreateRes = await request(app.getHttpServer())
      .post('/api/v1/reports/exports?format=pdf')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(201);

    const jobId = jobCreateRes.body.jobId as string;
    let status = jobCreateRes.body.status as string;
    for (let i = 0; i < 15 && status !== 'COMPLETED'; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const statusRes = await request(app.getHttpServer())
        .get(`/api/v1/reports/exports/${jobId}`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(200);
      status = statusRes.body.status;
    }
    expect(status).toBe('COMPLETED');

    const dlRes = await request(app.getHttpServer())
      .get(`/api/v1/reports/exports/${jobId}/download`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect((dlRes.body as Buffer).subarray(0, 8).toString('utf8')).toBe('%PDF-1.4');
  });
});
