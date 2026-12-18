import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Phase 9 — Notifications, Reminders, Consent & Certificate Lifecycle', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let notificationsService: NotificationsService;

  const createdTenantIds: string[] = [];
  const slug = `phase9-notif-${Date.now()}`;

  let tenantId = '';
  let branchId = '';
  let superAdminToken = '';
  let superAdminUserId = '';
  let studentUserId = '';
  let studentToken = '';
  let courseId = '';
  let batchId = '';
  let enrollmentId = '';
  let certId = '';
  let certNumber = '';
  let verificationToken = '';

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
    notificationsService = app.get(NotificationsService);

    // 1. Bootstrap Tenant
    const bootRes = await request(app.getHttpServer())
      .post('/api/v1/auth/bootstrap')
      .send({
        tenantName: 'Phase 9 Cert Academy',
        tenantSlug: slug,
        primaryBranchName: 'Main Campus',
        primaryBranchCode: 'P9-01',
        adminFullName: 'Phase 9 Admin',
        adminEmail: 'owner@phase9.test',
        adminPassword: 'StrongPassword123!',
      })
      .expect(201);

    tenantId = bootRes.body.tenant.id;
    createdTenantIds.push(tenantId);
    branchId = bootRes.body.branch.id;
    superAdminToken = bootRes.body.accessToken;
    superAdminUserId = bootRes.body.user.id;

    // 2. Course + Batch + Admission (creates student + due installment) + Follow-up due inquiry
    const courseRes = await request(app.getHttpServer())
      .post('/api/v1/academics/courses')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: 'P9-JS',
        name: 'TypeScript Architecture',
        durationLabel: '3 Months',
        defaultFee: 12000,
      })
      .expect(201);
    courseId = courseRes.body.id;

    const batchRes = await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId,
        courseId,
        code: 'P9-B1',
        name: 'Evening Batch',
        timingLabel: '06:00 PM - 08:00 PM',
        daysOfWeek: ['MON', 'WED', 'FRI'],
        startDate: '2026-12-01',
        endDate: '2027-02-28',
        capacity: 25,
      })
      .expect(201);
    batchId = batchRes.body.id;

    const todayIso = new Date().toISOString().slice(0, 10);

    await request(app.getHttpServer())
      .post('/api/v1/crm/inquiries')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId,
        interestedCourseId: courseId,
        assignedCounselorId: superAdminUserId,
        studentName: 'Riya Kulkarni',
        phone: '9811112222',
        source: 'WALK_IN',
        nextFollowUpAt: new Date().toISOString(),
      })
      .expect(201);

    const admRes = await request(app.getHttpServer())
      .post('/api/v1/admissions')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId,
        courseId,
        batchId,
        studentName: 'Kabir Mehta',
        phone: '9811113333',
        email: 'kabir@phase9.test',
        studentPassword: 'StudentPassword123!',
        admissionDate: todayIso,
        discountAmount: 0,
        upfrontPaid: 0,
        installmentCount: 2,
        firstDueDate: todayIso,
      })
      .expect(201);
    studentUserId = admRes.body.studentUserId;
    enrollmentId = admRes.body.batchEnrollmentId;

    const stuLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        tenantSlug: slug,
        email: 'kabir@phase9.test',
        password: 'StudentPassword123!',
      })
      .expect(200);
    studentToken = stuLogin.body.accessToken;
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

  it('dispatches deduplicated reminders, locks SMS/WhatsApp, and enforces user consent', async () => {
    // 1. Scan reminders (follow-up -> admin, fee due -> student)
    const scan1 = await request(app.getHttpServer())
      .post('/api/v1/notifications/reminders/scan')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(201);

    expect(scan1.body.followUpsDispatched).toBe(1);
    expect(scan1.body.feeDuesDispatched).toBeGreaterThanOrEqual(1);
    expect(scan1.body.deduplicatedSkipped).toBe(0);

    // 2. Re-run same day -> duplicate prevention skips all
    const scan2 = await request(app.getHttpServer())
      .post('/api/v1/notifications/reminders/scan')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(201);

    expect(scan2.body.followUpsDispatched).toBe(0);
    expect(scan2.body.feeDuesDispatched).toBe(0);
    expect(scan2.body.deduplicatedSkipped).toBeGreaterThanOrEqual(2);

    // 3. SMS / WhatsApp remain DISABLED_CHANNEL even if requested internally
    await notificationsService.dispatchNotification({
      tenantId,
      branchId,
      userId: studentUserId,
      type: 'SYSTEM_ALERT',
      title: 'Channel Compliance Check',
      message: 'Testing SMS/WhatsApp lock',
      channels: ['IN_APP', 'SMS', 'WHATSAPP'],
    });

    const deliveries = await request(app.getHttpServer())
      .get('/api/v1/notifications/deliveries?pageSize=20')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);

    const smsLog = deliveries.body.items.find(
      (d: { channel: string }) => d.channel === 'SMS',
    );
    const waLog = deliveries.body.items.find(
      (d: { channel: string }) => d.channel === 'WHATSAPP',
    );
    expect(smsLog?.status).toBe('DISABLED_CHANNEL');
    expect(waLog?.status).toBe('DISABLED_CHANNEL');

    // 4. Student can view preferences (SMS/WhatsApp locked) & revoke email consent
    const prefRes = await request(app.getHttpServer())
      .get('/api/v1/notifications/preferences')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    expect(prefRes.body.smsChannelLocked).toBe(true);
    expect(prefRes.body.whatsappChannelLocked).toBe(true);

    await request(app.getHttpServer())
      .patch('/api/v1/notifications/preferences')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ emailConsentGranted: false })
      .expect(200);

    // 5. Mark all student notifications as read
    const inboxRes = await request(app.getHttpServer())
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    expect(inboxRes.body.unreadCount).toBeGreaterThanOrEqual(1);

    await request(app.getHttpServer())
      .post('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(201);
  });

  it('validates course completion, approves, generates PDF, verifies via public QR without PII, and revokes certificates', async () => {
    // 1. Fails completion check while enrollment is ACTIVE
    await request(app.getHttpServer())
      .post('/api/v1/certificates')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        batchId,
        studentUserId,
        title: 'TypeScript Master Certificate',
        grade: 'A+',
        templateKey: 'ROYAL_GOLD',
        requireCompletedBatch: true,
      })
      .expect(400);

    // Mark enrollment COMPLETED
    await prisma.getClient().batchEnrollment.update({
      where: { id: enrollmentId },
      data: { status: 'COMPLETED' },
    });

    // 2. Submit for approval -> PENDING_APPROVAL
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/certificates')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        batchId,
        studentUserId,
        title: 'TypeScript Master Certificate',
        grade: 'A+',
        templateKey: 'ROYAL_GOLD',
        requireApproval: true,
        requireCompletedBatch: true,
      })
      .expect(201);

    expect(createRes.body.status).toBe('PENDING_APPROVAL');
    certId = createRes.body.id;
    certNumber = createRes.body.certificateNumber;
    verificationToken = createRes.body.verificationToken;

    // 3. Approve -> ISSUED + notifies student
    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/certificates/${certId}/approve`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(201);
    expect(approveRes.body.status).toBe('ISSUED');

    // 4. Download PDF
    const pdfRes = await request(app.getHttpServer())
      .get(`/api/v1/certificates/my/${certId}/pdf`)
      .set('Authorization', `Bearer ${studentToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect((pdfRes.body as Buffer).subarray(0, 8).toString('utf8')).toBe('%PDF-1.4');

    // 5. Public QR Verification without auth & without exposing PII
    const verifyRes = await request(app.getHttpServer())
      .get(`/api/v1/certificates/verify/${verificationToken}`)
      .expect(200);

    expect(verifyRes.body.valid).toBe(true);
    expect(verifyRes.body.status).toBe('ISSUED');
    expect(verifyRes.body.certificateNumber).toBe(certNumber);
    expect(verifyRes.body.maskedStudentName).toContain('*');
    expect(verifyRes.body.email).toBeUndefined();
    expect(verifyRes.body.phone).toBeUndefined();

    // Enrolled student sees their own ISSUED certificate; un-enrolled student 2 sees none
    const myCertsRes = await request(app.getHttpServer())
      .get('/api/v1/certificates/my')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    expect(myCertsRes.body).toHaveLength(1);
    expect(myCertsRes.body[0].id).toBe(certId);

    const stu2Signup = await request(app.getHttpServer())
      .post('/api/v1/auth/signup')
      .send({
        tenantSlug: slug,
        branchCode: 'P9-01',
        fullName: 'Meera Unenrolled',
        email: 'meera.p9@test.local',
        password: 'StudentPassword123!',
      })
      .expect(201);
    const student2Token = stu2Signup.body.accessToken as string;
    const student2Id = stu2Signup.body.user.id as string;

    const s2CertsBefore = await request(app.getHttpServer())
      .get('/api/v1/certificates/my')
      .set('Authorization', `Bearer ${student2Token}`)
      .expect(200);
    expect(s2CertsBefore.body).toHaveLength(0);

    // Student 2 cannot download student 1's certificate PDF
    await request(app.getHttpServer())
      .get(`/api/v1/certificates/my/${certId}/pdf`)
      .set('Authorization', `Bearer ${student2Token}`)
      .expect(404);

    // Enroll Student 2 and bulk-generate certificates (Select All flow: skips already-certified Student 1)
    await request(app.getHttpServer())
      .post(`/api/v1/academics/batches/${batchId}/enrollments/bulk`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ studentUserIds: [student2Id], feePaid: 0 })
      .expect(201);

    const bulkCertRes = await request(app.getHttpServer())
      .post('/api/v1/certificates/bulk')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        batchId,
        studentUserIds: [studentUserId, student2Id],
        title: 'TypeScript Master Certificate',
        grade: 'A',
        templateKey: 'CLASSIC_FOREST',
      })
      .expect(201);
    expect(bulkCertRes.body.issuedCount).toBe(1);
    expect(bulkCertRes.body.skippedCount).toBe(1);

    const s2CertsAfter = await request(app.getHttpServer())
      .get('/api/v1/certificates/my')
      .set('Authorization', `Bearer ${student2Token}`)
      .expect(200);
    expect(s2CertsAfter.body).toHaveLength(1);
    expect(s2CertsAfter.body[0].studentUser.id).toBe(student2Id);

    // 6. Revoke with reason -> public verify reflects REVOKED
    await request(app.getHttpServer())
      .post(`/api/v1/certificates/${certId}/revoke`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ reason: 'Administrative re-issuance test' })
      .expect(201);

    const revokedVerify = await request(app.getHttpServer())
      .get(`/api/v1/certificates/verify/${certNumber}`)
      .expect(200);
    expect(revokedVerify.body.valid).toBe(false);
    expect(revokedVerify.body.status).toBe('REVOKED');
    expect(revokedVerify.body.revocationReason).toBe(
      'Administrative re-issuance test',
    );

    // Student can no longer view REVOKED certificate on /certificates/my or dashboard
    const myCertsAfterRevoke = await request(app.getHttpServer())
      .get('/api/v1/certificates/my')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    expect(myCertsAfterRevoke.body).toHaveLength(0);
  });
});
