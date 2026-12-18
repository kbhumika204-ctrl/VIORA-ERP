import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Phase 4 — CRM, Inquiries, Follow-ups, Admissions, Fee Plans & Secure Documents E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const createdTenantIds: string[] = [];

  const runSuffix = Date.now().toString(36);
  const tenantASlug = `p4-alpha-${runSuffix}`;
  const tenantBSlug = `p4-beta-${runSuffix}`;

  let tenantAId = '';
  let superAdminToken = '';
  let branch1Id = '';
  let branch2Id = '';

  let counselor1Id = '';
  let counselor2Id = '';
  let counselor1Token = '';
  let counselor2Token = '';
  let branch2CounselorToken = '';
  let accountantToken = '';
  let facultyToken = '';
  let tenantBToken = '';

  let courseId = '';
  let batch1Id = '';
  let batch2Id = '';

  let inquiry1Id = '';
  let inquiry2Id = '';
  let admission1Id = '';
  let admission2Id = '';
  let uploadedDocId = '';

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
    if (tenantAId) {
      await rm(resolve(process.cwd(), '.private-storage', tenantAId), {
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

  it('sets up institute branches, courses, batches, counselors, and secondary tenant cleanly', async () => {
    const bootRes = await request(app.getHttpServer())
      .post('/api/v1/auth/bootstrap')
      .send({
        tenantName: 'Horizon Institute',
        tenantSlug: tenantASlug,
        primaryBranchName: 'City Center',
        primaryBranchCode: 'CITY-01',
        primaryBranchCity: 'Pune',
        adminFullName: 'Institute Owner',
        adminEmail: 'owner@horizon.test',
        adminPassword: 'StrongPassword123!',
      })
      .expect(201);

    tenantAId = bootRes.body.tenant.id;
    branch1Id = bootRes.body.branch.id;
    superAdminToken = bootRes.body.accessToken;
    createdTenantIds.push(tenantAId);

    // Create Branch 2
    const b2Res = await request(app.getHttpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'West Campus',
        code: 'WEST-02',
        city: 'Pune',
      })
      .expect(201);
    branch2Id = b2Res.body.id;

    // Fetch system role IDs
    const rolesRes = await request(app.getHttpServer())
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    const roleMap = new Map<string, string>(
      rolesRes.body.map((r: { code: string; id: string }) => [r.code, r.id]),
    );
    const counselorRoleId = roleMap.get('COUNSELOR')!;
    const accountantRoleId = roleMap.get('ACCOUNTANT')!;
    const facultyRoleId = roleMap.get('FACULTY')!;

    // Create Counselor 1 & Counselor 2 in Branch 1, Counselor 3 in Branch 2, Accountant, Faculty
    const c1User = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        fullName: 'Asha Counselor',
        email: 'asha@horizon.test',
        password: 'StrongPassword123!',
        roleId: counselorRoleId,
        branchId: branch1Id,
      })
      .expect(201);
    counselor1Id = c1User.body.id;

    const c2User = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        fullName: 'Vikram Counselor',
        email: 'vikram@horizon.test',
        password: 'StrongPassword123!',
        roleId: counselorRoleId,
        branchId: branch1Id,
      })
      .expect(201);
    counselor2Id = c2User.body.id;

    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        fullName: 'West Counselor',
        email: 'westc@horizon.test',
        password: 'StrongPassword123!',
        roleId: counselorRoleId,
        branchId: branch2Id,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        fullName: 'Priya Accountant',
        email: 'acc@horizon.test',
        password: 'StrongPassword123!',
        roleId: accountantRoleId,
        branchId: branch1Id,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        fullName: 'Neha Faculty',
        email: 'faculty@horizon.test',
        password: 'StrongPassword123!',
        roleId: facultyRoleId,
        branchId: branch1Id,
      })
      .expect(201);

    const loginStaff = async (email: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          tenantSlug: tenantASlug,
          email,
          password: 'StrongPassword123!',
        })
        .expect(200);
      return res.body.accessToken as string;
    };

    counselor1Token = await loginStaff('asha@horizon.test');
    counselor2Token = await loginStaff('vikram@horizon.test');
    branch2CounselorToken = await loginStaff('westc@horizon.test');
    accountantToken = await loginStaff('acc@horizon.test');
    facultyToken = await loginStaff('faculty@horizon.test');
  });

  it('creates academic course/batches and secondary isolation tenant cleanly', async () => {
    // Create Course & Batches
    const courseRes = await request(app.getHttpServer())
      .post('/api/v1/academics/courses')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: 'PY-DS-01',
        name: 'Python & Data Science',
        durationLabel: '4 Months',
        durationHours: 160,
        defaultFee: 12000,
        registrationFee: 1000,
        status: 'ACTIVE',
      })
      .expect(201);
    courseId = courseRes.body.id;

    const batch1Res = await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch1Id,
        courseId,
        code: 'PY-MOR-01',
        name: 'Morning Batch 1',
        timingLabel: '09:00 AM - 11:00 AM',
        daysOfWeek: ['MON', 'WED', 'FRI'],
        startDate: '2026-12-10',
        endDate: '2027-04-10',
        capacity: 2,
        status: 'ONGOING',
      })
      .expect(201);
    batch1Id = batch1Res.body.id;

    const batch2Res = await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch2Id,
        courseId,
        code: 'PY-EVE-02',
        name: 'West Evening Batch',
        timingLabel: '06:00 PM - 08:00 PM',
        daysOfWeek: ['TUE', 'THU', 'SAT'],
        startDate: '2026-12-10',
        endDate: '2027-04-10',
        capacity: 10,
        status: 'UPCOMING',
      })
      .expect(201);
    batch2Id = batch2Res.body.id;

    // Bootstrap Tenant B for isolation checks
    const bootB = await request(app.getHttpServer())
      .post('/api/v1/auth/bootstrap')
      .send({
        tenantName: 'Other Institute',
        tenantSlug: tenantBSlug,
        primaryBranchName: 'Other Branch',
        primaryBranchCode: 'OTH-01',
        adminFullName: 'Other Owner',
        adminEmail: 'owner@other.test',
        adminPassword: 'StrongPassword123!',
      })
      .expect(201);
    createdTenantIds.push(bootB.body.tenant.id);
    tenantBToken = bootB.body.accessToken;
  });

  it('handles Inquiry CRUD, branch duplicate phone protection, reassignment, follow-up buckets, and pipeline stage rules', async () => {
    const todayFollowUp = new Date();
    todayFollowUp.setHours(
      todayFollowUp.getHours() < 22 ? todayFollowUp.getHours() + 1 : 23,
      30,
      0,
      0,
    );

    // Counselor 1 registers Inquiry 1 in Branch 1
    const inq1Res = await request(app.getHttpServer())
      .post('/api/v1/crm/inquiries')
      .set('Authorization', `Bearer ${counselor1Token}`)
      .send({
        studentName: 'Rutuja Patil',
        phone: '+91-9876543210',
        email: 'rutuja.patil@student.test',
        interestedCourseId: courseId,
        source: 'WALK_IN',
        assignedCounselorId: counselor1Id,
        alternatePhone: '+91 9876543299',
        areaLocality: 'Umbergaon, Station Road',
        educationStatus: 'Graduate / Job Seeker',
        preferredBatchTiming: 'Morning',
        demoScheduled: true,
        demoScheduledDate: '2026-12-20',
        nextFollowUpAt: todayFollowUp.toISOString(),
        notes: 'Interested in morning Python cohort',
        outcome: 'Hot - Ready to Join',
      })
      .expect(201);

    inquiry1Id = inq1Res.body.id;
    expect(inq1Res.body.status).toBe('NEW');
    expect(inq1Res.body.normalizedPhone).toBe('9876543210');
    expect(inq1Res.body.alternatePhone).toBe('+91 9876543299');
    expect(inq1Res.body.areaLocality).toBe('Umbergaon, Station Road');
    expect(inq1Res.body.educationStatus).toBe('Graduate / Job Seeker');
    expect(inq1Res.body.preferredBatchTiming).toBe('Morning');
    expect(inq1Res.body.demoScheduled).toBe(true);
    expect(inq1Res.body.outcome).toBe('Hot - Ready to Join');

    // Duplicate normalized phone in SAME branch must fail with 409
    await request(app.getHttpServer())
      .post('/api/v1/crm/inquiries')
      .set('Authorization', `Bearer ${counselor2Token}`)
      .send({
        studentName: 'Rutuja Duplicate',
        phone: '98765 43210',
        source: 'PHONE_CALL',
      })
      .expect(409);

    // Same phone in DIFFERENT branch (Branch 2) IS allowed
    await request(app.getHttpServer())
      .post('/api/v1/crm/inquiries')
      .set('Authorization', `Bearer ${branch2CounselorToken}`)
      .send({
        studentName: 'Rutuja West Lead',
        phone: '9876543210',
        source: 'WEBSITE',
      })
      .expect(201);

    // Branch 1 Counselor cannot inspect Branch 2 inquiries
    await request(app.getHttpServer())
      .get(`/api/v1/crm/inquiries?branchId=${branch2Id}`)
      .set('Authorization', `Bearer ${counselor1Token}`)
      .expect(403);

    // Register Inquiry 2 with OVERDUE follow-up
    const yesterday = new Date(Date.now() - 36 * 60 * 60 * 1000);
    const inq2Res = await request(app.getHttpServer())
      .post('/api/v1/crm/inquiries')
      .set('Authorization', `Bearer ${counselor1Token}`)
      .send({
        studentName: 'Siddharth Deshmukh',
        phone: '9811122233',
        interestedCourseId: courseId,
        source: 'WHATSAPP',
        assignedCounselorId: counselor1Id,
        nextFollowUpAt: yesterday.toISOString(),
      })
      .expect(201);
    inquiry2Id = inq2Res.body.id;

    // Verify TODAY vs OVERDUE follow-up buckets
    const todayBucket = await request(app.getHttpServer())
      .get('/api/v1/crm/inquiries?followUpBucket=TODAY')
      .set('Authorization', `Bearer ${counselor1Token}`)
      .expect(200);
    expect(todayBucket.body.some((i: { id: string }) => i.id === inquiry1Id)).toBe(
      true,
    );
    expect(todayBucket.body.some((i: { id: string }) => i.id === inquiry2Id)).toBe(
      false,
    );

    const overdueBucket = await request(app.getHttpServer())
      .get('/api/v1/crm/inquiries?followUpBucket=OVERDUE')
      .set('Authorization', `Bearer ${counselor1Token}`)
      .expect(200);
    expect(
      overdueBucket.body.some((i: { id: string }) => i.id === inquiry2Id),
    ).toBe(true);

    // Non-SUPER_ADMIN Counselor cannot reassign Inquiry 1 to another counselor
    await request(app.getHttpServer())
      .patch(`/api/v1/crm/inquiries/${inquiry1Id}`)
      .set('Authorization', `Bearer ${counselor1Token}`)
      .send({ assignedCounselorId: counselor2Id })
      .expect(403);

    // SUPER_ADMIN can reassign Inquiry 1 to Counselor 2
    await request(app.getHttpServer())
      .patch(`/api/v1/crm/inquiries/${inquiry1Id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ assignedCounselorId: counselor2Id })
      .expect(200);

    // Cannot manually set CONVERTED without going through /admissions
    await request(app.getHttpServer())
      .patch(`/api/v1/crm/inquiries/${inquiry1Id}`)
      .set('Authorization', `Bearer ${counselor2Token}`)
      .send({ status: 'CONVERTED' })
      .expect(400);

    // Log Follow-ups advancing pipeline: NEW -> CONTACTED -> INTERESTED
    await request(app.getHttpServer())
      .post(`/api/v1/crm/inquiries/${inquiry1Id}/follow-ups`)
      .set('Authorization', `Bearer ${counselor2Token}`)
      .send({
        notes: 'Spoke with candidate and parent; explained 3-installment option.',
        outcome: 'Callback scheduled',
        nextStatus: 'CONTACTED',
        nextFollowUpAt: todayFollowUp.toISOString(),
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/crm/inquiries/${inquiry1Id}/follow-ups`)
      .set('Authorization', `Bearer ${counselor2Token}`)
      .send({
        notes: 'Confirmed attendance for morning cohort; ready to submit KYC.',
        outcome: 'Ready to enroll',
        nextStatus: 'INTERESTED',
      })
      .expect(201);

    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/crm/inquiries/${inquiry1Id}`)
      .set('Authorization', `Bearer ${counselor2Token}`)
      .expect(200);

    expect(detailRes.body.status).toBe('INTERESTED');
    expect(detailRes.body.assignedCounselor.id).toBe(counselor2Id);
    expect(detailRes.body.followUps.length).toBeGreaterThanOrEqual(4);
    expect(
      detailRes.body.followUps.some(
        (f: { actionType: string }) => f.actionType === 'REASSIGNED',
      ),
    ).toBe(true);
  });

  it('converts inquiry into admission with fee installments, enforces RBAC/discount/capacity guards, and syncs batch payments', async () => {
    // Non-Super-Admin Counselor cannot apply fee discounts
    await request(app.getHttpServer())
      .post('/api/v1/admissions')
      .set('Authorization', `Bearer ${counselor2Token}`)
      .send({
        inquiryId: inquiry1Id,
        courseId,
        batchId: batch1Id,
        discountAmount: 500,
      })
      .expect(403);

    // Counselor 2 converts Inquiry 1 cleanly (12000 tuition + 1000 reg = 13000 net, 3000 upfront, 3 installments)
    const adm1Res = await request(app.getHttpServer())
      .post('/api/v1/admissions')
      .set('Authorization', `Bearer ${counselor2Token}`)
      .send({
        inquiryId: inquiry1Id,
        courseId,
        batchId: batch1Id,
        status: 'PENDING_DOCUMENTS',
        guardianName: 'Suresh Patil',
        qualification: 'B.Sc Computer Science',
        upfrontPaid: 3000,
        installmentCount: 3,
        firstDueDate: '2026-12-05',
        installmentIntervalDays: 30,
      })
      .expect(201);

    admission1Id = adm1Res.body.id;
    expect(adm1Res.body.studentName).toBe('Rutuja Patil');
    expect(adm1Res.body.netFeeTotal).toBe(13000);
    expect(adm1Res.body.totalPaid).toBe(3000);
    expect(adm1Res.body.balanceDue).toBe(10000);
    expect(adm1Res.body.installments).toHaveLength(3);
    expect(adm1Res.body.batchEnrollmentId).toBeTruthy();

    // Verify inquiry is now automatically CONVERTED
    const inqAfter = await request(app.getHttpServer())
      .get(`/api/v1/crm/inquiries/${inquiry1Id}`)
      .set('Authorization', `Bearer ${counselor2Token}`)
      .expect(200);
    expect(inqAfter.body.status).toBe('CONVERTED');
    expect(inqAfter.body.admission.id).toBe(admission1Id);

    // Re-converting the same inquiry must fail with 409
    await request(app.getHttpServer())
      .post('/api/v1/admissions')
      .set('Authorization', `Bearer ${counselor2Token}`)
      .send({
        inquiryId: inquiry1Id,
        courseId,
        batchId: batch1Id,
      })
      .expect(409);

    // Super Admin creates Direct Walk-in Admission 2 with 2000 discount (fills capacity=2 of Batch 1)
    const adm2Res = await request(app.getHttpServer())
      .post('/api/v1/admissions')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch1Id,
        courseId,
        batchId: batch1Id,
        studentName: 'Aman Kulkarni',
        phone: '+91-9765432100',
        email: 'aman.k@student.test',
        discountAmount: 2000,
        upfrontPaid: 1000,
        installmentCount: 2,
      })
      .expect(201);

    admission2Id = adm2Res.body.id;
    expect(adm2Res.body.netFeeTotal).toBe(11000);

    // 3rd student in Batch 1 (capacity=2) must be rejected with 400
    await request(app.getHttpServer())
      .post('/api/v1/admissions')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch1Id,
        courseId,
        batchId: batch1Id,
        studentName: 'Overflow Student',
        phone: '9999900001',
      })
      .expect(400);

    // Pay remainder of Installment #1 for Admission 1
    const inst1 = adm1Res.body.installments[0];
    const remainingInst1 = Number(
      (inst1.amount - inst1.paidAmount).toFixed(2),
    );
    const payRes = await request(app.getHttpServer())
      .post(`/api/v1/admissions/${admission1Id}/installments/${inst1.id}/pay`)
      .set('Authorization', `Bearer ${counselor2Token}`)
      .send({ amountPaid: remainingInst1 })
      .expect(201);

    expect(payRes.body.totalPaid).toBeCloseTo(inst1.amount, 2);
    expect(payRes.body.installments[0].status).toBe('PAID');

    // Verify synced Branch fee collection total (Admission 1 paid + Admission 2 upfront 1000)
    const branchProfile = await request(app.getHttpServer())
      .get(`/api/v1/branches/${branch1Id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    expect(branchProfile.body.stats.enrolledStudentCount).toBe(2);
    expect(branchProfile.body.stats.feeCollectedTotal).toBeCloseTo(
      inst1.amount + 1000,
      2,
    );
  });

  it('enforces private document magic-byte checks, authenticated streaming, RBAC, tenant isolation, dashboard KPIs, and cancellation sync', async () => {
    // Reject spoofed binary masquerading as PDF
    await request(app.getHttpServer())
      .post(`/api/v1/admissions/${admission1Id}/documents`)
      .set('Authorization', `Bearer ${counselor2Token}`)
      .field('documentType', 'ID_PROOF')
      .attach('file', Buffer.from('MZ_FAKE_EXECUTABLE'), {
        filename: 'malware.pdf',
        contentType: 'application/pdf',
      })
      .expect(400);

    // Upload valid PDF
    const validPdf = Buffer.from(
      '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n',
    );
    const upRes = await request(app.getHttpServer())
      .post(`/api/v1/admissions/${admission1Id}/documents`)
      .set('Authorization', `Bearer ${counselor2Token}`)
      .field('documentType', 'ID_PROOF')
      .attach('file', validPdf, {
        filename: 'aadhaar-card.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    uploadedDocId = upRes.body.id;
    expect(upRes.body.originalName).toBe('aadhaar-card.pdf');

    // Authorized user downloads private file securely
    const dlRes = await request(app.getHttpServer())
      .get(`/api/v1/admissions/${admission1Id}/documents/${uploadedDocId}/download`)
      .set('Authorization', `Bearer ${counselor1Token}`)
      .expect(200);
    expect(dlRes.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(dlRes.body).toString('utf8')).toContain('%PDF-1.4');

    // Cross-branch counselor & cross-tenant owner cannot access Admission 1 or its document
    await request(app.getHttpServer())
      .get(`/api/v1/admissions/${admission1Id}/documents/${uploadedDocId}/download`)
      .set('Authorization', `Bearer ${branch2CounselorToken}`)
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/v1/admissions/${admission1Id}`)
      .set('Authorization', `Bearer ${tenantBToken}`)
      .expect(404);

    // Accountant can READ admissions, but cannot WRITE admissions or inquiries
    await request(app.getHttpServer())
      .get('/api/v1/admissions')
      .set('Authorization', `Bearer ${accountantToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/admissions')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({ courseId, batchId: batch2Id, studentName: 'Blocked', phone: '9800000001' })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/crm/inquiries')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({ studentName: 'Blocked', phone: '9800000002' })
      .expect(403);

    // Faculty cannot access CRM or Admissions
    await request(app.getHttpServer())
      .get('/api/v1/crm/inquiries')
      .set('Authorization', `Bearer ${facultyToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/admissions')
      .set('Authorization', `Bearer ${facultyToken}`)
      .expect(403);

    // CRM Dashboard metrics for Branch 1
    const dashRes = await request(app.getHttpServer())
      .get(`/api/v1/crm/dashboard?branchId=${branch1Id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    expect(dashRes.body.totalInquiries).toBe(2);
    expect(dashRes.body.convertedCount).toBe(1);
    expect(dashRes.body.conversionRate).toBe(50);
    expect(dashRes.body.overdueFollowUpsCount).toBe(1);
    expect(Array.isArray(dashRes.body.counselorPerformance)).toBe(true);

    // Cancel Admission 2 and confirm batch enrollment becomes DROPPED & unpaid installment WAIVED
    const cancelRes = await request(app.getHttpServer())
      .patch(`/api/v1/admissions/${admission2Id}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'CANCELLED', notes: 'Student relocated' })
      .expect(200);
    expect(cancelRes.body.status).toBe('CANCELLED');
    expect(
      cancelRes.body.installments.some(
        (i: { status: string }) => i.status === 'WAIVED',
      ),
    ).toBe(true);

    const enrollmentAfterCancel = await prisma
      .getClient()
      .batchEnrollment.findFirst({
        where: { id: cancelRes.body.batchEnrollmentId },
        select: { status: true },
      });
    expect(enrollmentAfterCancel?.status).toBe('DROPPED');

    // Audit trail verification
    const auditLogs = await prisma.getClient().auditLog.findMany({
      where: { tenantId: tenantAId },
      select: { action: true },
    });
    const actions = new Set(auditLogs.map((a) => a.action));
    expect(actions.has('INQUIRY_CREATED')).toBe(true);
    expect(actions.has('INQUIRY_FOLLOW_UP_LOGGED')).toBe(true);
    expect(actions.has('ADMISSION_CREATED')).toBe(true);
    expect(actions.has('ADMISSION_INSTALLMENT_PAID')).toBe(true);
    expect(actions.has('ADMISSION_DOCUMENT_UPLOADED')).toBe(true);
  });
});
