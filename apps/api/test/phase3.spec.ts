import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PERMISSIONS } from '@erp/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Phase 3 — Branches, Courses, Batches, Faculty & Staff/Permissions E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const createdTenantIds: string[] = [];

  const runSuffix = Date.now().toString(36);
  const tenantASlug = `p3-alpha-${runSuffix}`;
  const tenantBSlug = `p3-beta-${runSuffix}`;

  let superAdminToken = '';
  let tenantAId = '';
  let branch1Id = '';
  let branch2Id = '';
  let branch1AdminToken = '';
  let faculty1Token = '';
  let staff1OldToken = '';
  let tenantBToken = '';

  let branchAdminRoleId = '';
  let counselorRoleId = '';
  let accountantRoleId = '';
  let studentRoleId = '';

  let staff1UserId = '';
  let student1UserId = '';
  let student2UserId = '';
  let courseId = '';
  let faculty1Id = '';
  let faculty2Id = '';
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
  });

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

  it('bootstraps institute, manages branches, enforces branch manager restrictions, and verifies branch activation guards', async () => {
    const bootRes = await request(app.getHttpServer())
      .post('/api/v1/auth/bootstrap')
      .send({
        tenantName: 'Viora Tech Academy',
        tenantSlug: tenantASlug,
        primaryBranchName: 'Main Campus',
        primaryBranchCode: 'MAIN-01',
        primaryBranchCity: 'Mumbai',
        adminFullName: 'Super Owner',
        adminEmail: 'owner@viora.test',
        adminPassword: 'StrongPassword123!',
      })
      .expect(201);

    tenantAId = bootRes.body.tenant.id;
    branch1Id = bootRes.body.branch.id;
    superAdminToken = bootRes.body.accessToken;
    createdTenantIds.push(tenantAId);

    const rolesRes = await request(app.getHttpServer())
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    const roleMap = new Map(
      (rolesRes.body as Array<{ code: string; id: string }>).map((r) => [
        r.code,
        r.id,
      ]),
    );
    branchAdminRoleId = roleMap.get('BRANCH_ADMIN')!;
    counselorRoleId = roleMap.get('COUNSELOR')!;
    accountantRoleId = roleMap.get('ACCOUNTANT')!;
    studentRoleId = roleMap.get('STUDENT')!;

    // Super Admin creates Branch 2 with full contact profile
    const br2Res = await request(app.getHttpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'Pune West Campus',
        code: 'PUN-02',
        city: 'Pune',
        state: 'Maharashtra',
        address: '12 FC Road',
        phone: '+91-20-1234567',
        email: 'pune@viora.test',
      })
      .expect(201);
    branch2Id = br2Res.body.id;

    // Duplicate branch code -> 409
    await request(app.getHttpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ name: 'Dup Branch', code: 'PUN-02' })
      .expect(409);

    // Super Admin cannot deactivate primary branch (400), can deactivate/reactivate Branch 2 (200)
    await request(app.getHttpServer())
      .patch(`/api/v1/branches/${branch1Id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ isActive: false })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/branches/${branch2Id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ isActive: false, city: 'Pune Metro' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/branches/${branch2Id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ isActive: true })
      .expect(200);
  });

  it('provisions branch manager, staff, students, and enforces branch isolation', async () => {
    // Provision Branch 1 Admin + Staff + Students
    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        email: 'manager1@viora.test',
        fullName: 'Branch One Manager',
        password: 'Password123!',
        roleId: branchAdminRoleId,
        branchId: branch1Id,
      })
      .expect(201);

    const mgrLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        tenantSlug: tenantASlug,
        email: 'manager1@viora.test',
        password: 'Password123!',
      })
      .expect(200);
    branch1AdminToken = mgrLogin.body.accessToken;

    // Branch Manager CANNOT create or edit branches
    await request(app.getHttpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ name: 'Hack Branch', code: 'HACK-01' })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/branches/${branch1Id}`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ isActive: false })
      .expect(403);

    // Branch Manager sees only permitted Branch 1
    const mgrBranches = await request(app.getHttpServer())
      .get('/api/v1/branches')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .expect(200);
    expect((mgrBranches.body as Array<{ id: string }>).map((b) => b.id)).toEqual([
      branch1Id,
    ]);

    // Staff & Students
    const staffRes = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        email: 'staff1@viora.test',
        fullName: 'Staff One',
        password: 'Password123!',
        roleId: counselorRoleId,
        branchId: branch1Id,
      })
      .expect(201);
    staff1UserId = staffRes.body.id;

    const staffLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        tenantSlug: tenantASlug,
        email: 'staff1@viora.test',
        password: 'Password123!',
      })
      .expect(200);
    staff1OldToken = staffLogin.body.accessToken;

    const st1Res = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        email: 'stud1@viora.test',
        fullName: 'Student Alpha',
        password: 'Password123!',
        roleId: studentRoleId,
        branchId: branch1Id,
      })
      .expect(201);
    student1UserId = st1Res.body.id;

    const st2Res = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        email: 'stud2@viora.test',
        fullName: 'Student Beta',
        password: 'Password123!',
        roleId: studentRoleId,
        branchId: branch1Id,
      })
      .expect(201);
    student2UserId = st2Res.body.id;
  });

  it('creates and edits global courses & fee structures (Super Admin only) with duplicate validation', async () => {
    const courseRes = await request(app.getHttpServer())
      .post('/api/v1/academics/courses')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: 'ADCA-01',
        name: 'Advanced Diploma in Computer Applications',
        description: 'Full-stack office and programming diploma',
        durationLabel: '12 Months',
        durationHours: 360,
        defaultFee: 15000,
        registrationFee: 1000,
        syllabus: [
          { title: 'Fundamentals', hours: 40, topics: ['OS', 'MS Office'] },
          { title: 'Python & SQL', hours: 80, topics: ['Python', 'Postgres'] },
        ],
      })
      .expect(201);
    courseId = courseRes.body.id;
    expect(courseRes.body.defaultFee).toBe(15000);

    // Duplicate course code & case-insensitive name -> 409
    await request(app.getHttpServer())
      .post('/api/v1/academics/courses')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: 'ADCA-01',
        name: 'Another Name',
        durationLabel: '6 Months',
        defaultFee: 10000,
      })
      .expect(409);

    await request(app.getHttpServer())
      .post('/api/v1/academics/courses')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: 'ADCA-02',
        name: 'advanced diploma in computer applications',
        durationLabel: '6 Months',
        defaultFee: 10000,
      })
      .expect(409);

    // Branch Manager CANNOT create or change global courses/fee structures
    await request(app.getHttpServer())
      .post('/api/v1/academics/courses')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({
        code: 'MGR-COURSE',
        name: 'Unauthorized Course',
        durationLabel: '3 Months',
        defaultFee: 5000,
      })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/academics/courses/${courseId}`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ defaultFee: 1000 })
      .expect(403);

    // Super Admin updates course fee to 18000
    const updated = await request(app.getHttpServer())
      .patch(`/api/v1/academics/courses/${courseId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ defaultFee: 18000 })
      .expect(200);
    expect(updated.body.defaultFee).toBe(18000);

    // Branch Manager CAN view courses
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/academics/courses')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .expect(200);
    expect((listRes.body as Array<{ id: string }>).length).toBe(1);
  });

  it('manages faculty profiles and enforces multi-branch approval rules', async () => {
    const fac1Res = await request(app.getHttpServer())
      .post('/api/v1/faculty')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        fullName: 'Prof. Ananya Deshmukh',
        email: 'ananya.fac@viora.test',
        password: 'Password123!',
        primaryBranchId: branch1Id,
        employeeCode: 'FAC-001',
        specialization: 'Python & Cloud Architecture',
        qualification: 'M.Tech',
        experienceYears: 7,
        isMultiBranchApproved: false,
      })
      .expect(201);
    faculty1Id = fac1Res.body.id;

    const facLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        tenantSlug: tenantASlug,
        email: 'ananya.fac@viora.test',
        password: 'Password123!',
      })
      .expect(200);
    faculty1Token = facLogin.body.accessToken;

    // Branch 2 single-branch faculty
    const fac2Res = await request(app.getHttpServer())
      .post('/api/v1/faculty')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        fullName: 'Prof. Vikram Joshi',
        email: 'vikram.fac@viora.test',
        password: 'Password123!',
        primaryBranchId: branch2Id,
        employeeCode: 'FAC-002',
        specialization: 'Tally & Accounting',
      })
      .expect(201);
    faculty2Id = fac2Res.body.id;

    // Duplicate employee code -> 409
    await request(app.getHttpServer())
      .post('/api/v1/faculty')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        fullName: 'Dup Fac',
        email: 'dup.fac@viora.test',
        password: 'Password123!',
        primaryBranchId: branch1Id,
        employeeCode: 'FAC-001',
        specialization: 'Java',
      })
      .expect(409);

    // Assigning Faculty 1 to Branch 2 fails before multi-branch approval (400)
    await request(app.getHttpServer())
      .post(`/api/v1/faculty/${faculty1Id}/branches`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ branchId: branch2Id })
      .expect(400);

    // Branch Manager cannot approve multi-branch work or assign external branches (403)
    await request(app.getHttpServer())
      .patch(`/api/v1/faculty/${faculty1Id}`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ isMultiBranchApproved: true })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/faculty/${faculty1Id}/branches`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ branchId: branch2Id })
      .expect(403);

    // Super Admin approves multi-branch & assigns Faculty 1 to Branch 2
    await request(app.getHttpServer())
      .patch(`/api/v1/faculty/${faculty1Id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ isMultiBranchApproved: true })
      .expect(200);

    const assignedRes = await request(app.getHttpServer())
      .post(`/api/v1/faculty/${faculty1Id}/branches`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ branchId: branch2Id })
      .expect(201);
    expect(assignedRes.body.branchAssignments).toHaveLength(2);

    // Duplicate assignment -> 409; removing primary assignment -> 400
    await request(app.getHttpServer())
      .post(`/api/v1/faculty/${faculty1Id}/branches`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ branchId: branch2Id })
      .expect(409);

    await request(app.getHttpServer())
      .delete(`/api/v1/faculty/${faculty1Id}/branches/${branch1Id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(400);
  });

  it('creates batches, validates faculty branch approval & capacity, records enrollments & branch collections', async () => {
    // Branch 1 Admin cannot even see unapproved Branch 2 faculty (RLS -> 404)
    await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({
        branchId: branch1Id,
        courseId,
        facultyProfileId: faculty2Id,
        code: 'B1-INVALID',
        name: 'Invalid Faculty Batch',
        timingLabel: '09:00 AM - 11:00 AM',
        daysOfWeek: ['MON', 'WED'],
        startDate: '2026-07-01',
        endDate: '2026-12-31',
        capacity: 10,
      })
      .expect(404);

    // Super Admin sees Branch 2 faculty but is blocked from assigning unapproved cross-branch faculty (400)
    await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch1Id,
        courseId,
        facultyProfileId: faculty2Id,
        code: 'B1-INVALID-SA',
        name: 'Invalid Faculty Batch SA',
        timingLabel: '09:00 AM - 11:00 AM',
        daysOfWeek: ['MON', 'WED'],
        startDate: '2026-07-01',
        endDate: '2026-12-31',
        capacity: 10,
      })
      .expect(400);

    // Branch 1 Admin creates Batch 1 with Faculty 1 (capacity 1)
    const b1Res = await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({
        branchId: branch1Id,
        courseId,
        facultyProfileId: faculty1Id,
        code: 'B1-MORN',
        name: 'Branch 1 Morning Batch',
        timingLabel: '09:00 AM - 11:00 AM',
        daysOfWeek: ['MON', 'WED', 'FRI'],
        roomOrLab: 'Lab A',
        startDate: '2026-07-01',
        endDate: '2026-12-31',
        capacity: 1,
        status: 'ONGOING',
      })
      .expect(201);
    batch1Id = b1Res.body.id;

    // Branch 1 Admin CANNOT create batch in Branch 2
    await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({
        branchId: branch2Id,
        courseId,
        code: 'B2-UNAUTH',
        name: 'Unauth Branch 2 Batch',
        timingLabel: '11:00 AM - 01:00 PM',
        daysOfWeek: ['TUE', 'THU'],
        startDate: '2026-07-01',
        endDate: '2026-12-31',
        capacity: 20,
      })
      .expect(403);

    // Super Admin creates Branch 2 batch assigned to multi-branch Faculty 1
    const b2Res = await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch2Id,
        courseId,
        facultyProfileId: faculty1Id,
        code: 'B2-EVE',
        name: 'Branch 2 Evening Batch',
        timingLabel: '04:00 PM - 06:00 PM',
        daysOfWeek: ['TUE', 'THU', 'SAT'],
        startDate: '2026-07-01',
        endDate: '2026-12-31',
        capacity: 15,
      })
      .expect(201);
    batch2Id = b2Res.body.id;

    // Multi-branch Faculty 1 sees BOTH batches across Branch 1 and Branch 2
    const facBatchesRes = await request(app.getHttpServer())
      .get('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${faculty1Token}`)
      .expect(200);
    const facBatchIds = (facBatchesRes.body as Array<{ id: string }>).map(
      (b) => b.id,
    );
    expect(facBatchIds).toContain(batch1Id);
    expect(facBatchIds).toContain(batch2Id);

    // Branch 1 Admin enrolls Student 1 (defaults feeAgreed = 18000)
    await request(app.getHttpServer())
      .post(`/api/v1/academics/batches/${batch1Id}/enrollments`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({
        studentUserId: student1UserId,
        feePaid: 6000,
      })
      .expect(201);

    // Branch Manager cannot override global feeAgreed (403)
    await request(app.getHttpServer())
      .post(`/api/v1/academics/batches/${batch1Id}/enrollments`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({
        studentUserId: student2UserId,
        feeAgreed: 5000,
      })
      .expect(403);

    // Duplicate student in same batch -> 409; capacity reached -> 400
    await request(app.getHttpServer())
      .post(`/api/v1/academics/batches/${batch1Id}/enrollments`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ studentUserId: student1UserId })
      .expect(409);

    await request(app.getHttpServer())
      .post(`/api/v1/academics/batches/${batch1Id}/enrollments`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ studentUserId: student2UserId })
      .expect(400);

    // Branch profile & metrics reflect real student + fee collection summary
    const profileRes = await request(app.getHttpServer())
      .get(`/api/v1/branches/${branch1Id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    expect(profileRes.body.stats.studentCount).toBe(2);
    expect(profileRes.body.stats.enrolledStudentCount).toBe(1);
    expect(profileRes.body.stats.feeAgreedTotal).toBe(18000);
    expect(profileRes.body.stats.feeCollectedTotal).toBe(6000);

    // Batch detail lists enrolled student
    const batchDetailRes = await request(app.getHttpServer())
      .get(`/api/v1/academics/batches/${batch1Id}`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .expect(200);
    expect(batchDetailRes.body.enrollments).toHaveLength(1);
    expect(batchDetailRes.body.enrollments[0].studentUser.id).toBe(
      student1UserId,
    );

    // Branch 1 Admin increases capacity via PATCH and bulk-enrolls Student 1 (skipped) + Student 2
    await request(app.getHttpServer())
      .patch(`/api/v1/academics/batches/${batch1Id}`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ capacity: 5 })
      .expect(200);

    const bulkEnrollRes = await request(app.getHttpServer())
      .post(`/api/v1/academics/batches/${batch1Id}/enrollments/bulk`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ studentUserIds: [student1UserId, student2UserId], feePaid: 2000 })
      .expect(201);
    expect(bulkEnrollRes.body.enrolledCount).toBe(1);
    expect(bulkEnrollRes.body.skippedCount).toBe(1);
  });

  it('updates staff role/branch assignment, manages role permissions, enforces tenant isolation & audit logs', async () => {
    // Reassign Staff 1 from COUNSELOR to ACCOUNTANT -> bumps tokenVersion
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${staff1UserId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ roleId: accountantRoleId, fullName: 'Staff One Updated' })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${staff1OldToken}`)
      .expect(401);

    // Super Admin creates and updates custom role permissions; Branch Admin blocked (403)
    await request(app.getHttpServer())
      .post('/api/v1/roles')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({
        code: 'LAB_ASST',
        name: 'Lab Assistant',
        permissions: [PERMISSIONS.ACADEMICS_READ],
      })
      .expect(403);

    const customRoleRes = await request(app.getHttpServer())
      .post('/api/v1/roles')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: 'LAB_ASST',
        name: 'Lab Assistant',
        permissions: [PERMISSIONS.ACADEMICS_READ],
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/roles/${customRoleRes.body.id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        permissions: [PERMISSIONS.ACADEMICS_READ, PERMISSIONS.ATTENDANCE_READ],
      })
      .expect(200);

    // Tenant B isolation check
    const tenantBRes = await request(app.getHttpServer())
      .post('/api/v1/auth/bootstrap')
      .send({
        tenantName: 'Beta Computer School',
        tenantSlug: tenantBSlug,
        primaryBranchName: 'Beta HQ',
        primaryBranchCode: 'BETA-01',
        adminFullName: 'Beta Owner',
        adminEmail: 'owner@beta-p3.test',
        adminPassword: 'BetaPassword123!',
      })
      .expect(201);
    createdTenantIds.push(tenantBRes.body.tenant.id);
    tenantBToken = tenantBRes.body.accessToken;

    const betaCourses = await request(app.getHttpServer())
      .get('/api/v1/academics/courses')
      .set('Authorization', `Bearer ${tenantBToken}`)
      .expect(200);
    expect(betaCourses.body).toEqual([]);

    const betaBatches = await request(app.getHttpServer())
      .get('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${tenantBToken}`)
      .expect(200);
    expect(betaBatches.body).toEqual([]);

    // Verify all Phase 3 audit actions exist
    const auditRes = await request(app.getHttpServer())
      .get('/api/v1/audit?limit=100')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    const actions = (auditRes.body.items as Array<{ action: string }>).map(
      (i) => i.action,
    );
    expect(actions).toContain('BRANCH_STATUS_UPDATED');
    expect(actions).toContain('COURSE_CREATED');
    expect(actions).toContain('COURSE_UPDATED');
    expect(actions).toContain('FACULTY_CREATED');
    expect(actions).toContain('FACULTY_BRANCH_ASSIGNED');
    expect(actions).toContain('BATCH_CREATED');
    expect(actions).toContain('BATCH_STUDENT_ENROLLED');
    expect(actions).toContain('USER_UPDATED');
    expect(actions).toContain('ROLE_CREATED');
    expect(actions).toContain('ROLE_UPDATED');
  });
});
