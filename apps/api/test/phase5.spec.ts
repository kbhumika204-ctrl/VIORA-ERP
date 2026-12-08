import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { getIndianFinancialYear } from '../src/modules/fees/fees.service';

describe('Phase 5 — Finance, Paise Ledger, Row-Locked Concurrency, Receipts & Reversals E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const createdTenantIds: string[] = [];

  const runSuffix = Date.now().toString(36);
  const tenantSlug = `p5-fin-${runSuffix}`;

  let tenantId = '';
  let superAdminToken = '';
  let branch1Id = '';
  let branch2Id = '';
  let branch1AdminToken = '';
  let accountantToken = '';
  let studentToken = '';

  let courseId = '';
  let batch1Id = '';
  let batch2Id = '';
  let admission1Id = '';
  let admission2Id = '';
  let inst1Id = '';
  let inst2Id = '';
  let adm2Inst1Id = '';

  let cashPayment1Id = '';
  let receipt1Id = '';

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

  it('provisions institute, branches, staff, course, batches, and student admissions', async () => {
    const bootRes = await request(app.getHttpServer())
      .post('/api/v1/auth/bootstrap')
      .send({
        tenantName: 'Apex Finance Academy',
        tenantSlug,
        primaryBranchName: 'City Main',
        primaryBranchCode: 'CITY-01',
        primaryBranchCity: 'Pune',
        adminFullName: 'Apex Owner',
        adminEmail: 'owner@apex.test',
        adminPassword: 'StrongPassword123!',
      })
      .expect(201);

    tenantId = bootRes.body.tenant.id;
    branch1Id = bootRes.body.branch.id;
    superAdminToken = bootRes.body.accessToken;
    createdTenantIds.push(tenantId);

    const b2Res = await request(app.getHttpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ name: 'West Wing', code: 'WEST-02', city: 'Pune' })
      .expect(201);
    branch2Id = b2Res.body.id;

    const rolesRes = await request(app.getHttpServer())
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    const roleMap = new Map<string, string>(
      rolesRes.body.map((r: { code: string; id: string }) => [r.code, r.id]),
    );

    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        fullName: 'Branch Manager',
        email: 'bm@apex.test',
        password: 'StrongPassword123!',
        roleId: roleMap.get('BRANCH_ADMIN'),
        branchId: branch1Id,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        fullName: 'Chief Accountant',
        email: 'acc@apex.test',
        password: 'StrongPassword123!',
        roleId: roleMap.get('ACCOUNTANT'),
        branchId: branch1Id,
      })
      .expect(201);

    const login = async (email: string) => {
      const r = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ tenantSlug, email, password: 'StrongPassword123!' })
        .expect(200);
      return r.body.accessToken as string;
    };
    branch1AdminToken = await login('bm@apex.test');
    accountantToken = await login('acc@apex.test');

    const courseRes = await request(app.getHttpServer())
      .post('/api/v1/academics/courses')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: 'FS-01',
        name: 'Full Stack Engineering',
        durationLabel: '6 Months',
        durationHours: 240,
        defaultFee: 10000,
        registrationFee: 0,
        status: 'ACTIVE',
      })
      .expect(201);
    courseId = courseRes.body.id;

    const b1Res = await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch1Id,
        courseId,
        code: 'FS-M1',
        name: 'Morning FS',
        timingLabel: '10:00 AM',
        daysOfWeek: ['MON', 'WED', 'FRI'],
        startDate: '2026-12-10',
        endDate: '2027-06-10',
        capacity: 15,
        status: 'ONGOING',
      })
      .expect(201);
    batch1Id = b1Res.body.id;

    const b2BatchRes = await request(app.getHttpServer())
      .post('/api/v1/academics/batches')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch2Id,
        courseId,
        code: 'FS-W2',
        name: 'West FS',
        timingLabel: '05:00 PM',
        daysOfWeek: ['TUE', 'THU'],
        startDate: '2026-12-10',
        endDate: '2027-06-10',
        capacity: 15,
        status: 'ONGOING',
      })
      .expect(201);
    batch2Id = b2BatchRes.body.id;

    const adm1Res = await request(app.getHttpServer())
      .post('/api/v1/admissions')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch1Id,
        courseId,
        batchId: batch1Id,
        studentName: 'Aarav Joshi',
        phone: '9800112233',
        email: 'aarav@student.test',
        studentPassword: 'StrongPassword123!',
        upfrontPaid: 0,
        installmentCount: 2,
      })
      .expect(201);
    admission1Id = adm1Res.body.id;
    inst1Id = adm1Res.body.installments[0].id;
    inst2Id = adm1Res.body.installments[1].id;

    const adm2Res = await request(app.getHttpServer())
      .post('/api/v1/admissions')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        branchId: branch2Id,
        courseId,
        batchId: batch2Id,
        studentName: 'Meera Nair',
        phone: '9800445566',
        email: 'meera@student.test',
        upfrontPaid: 0,
        installmentCount: 1,
      })
      .expect(201);
    admission2Id = adm2Res.body.id;
    adm2Inst1Id = adm2Res.body.installments[0].id;

    studentToken = await login('aarav@student.test');
  });

  it('validates amounts/references, issues branch+FY sequential receipts, approves cheques, and serves printable PDFs', async () => {
    const fy = getIndianFinancialYear(new Date());

    // Reject zero/negative or over-balance amount
    await request(app.getHttpServer())
      .post('/api/v1/fees/payments')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({
        admissionId: admission1Id,
        installmentId: inst1Id,
        amountPaise: 0,
        paymentMethod: 'CASH',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/fees/payments')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({
        admissionId: admission1Id,
        installmentId: inst1Id,
        amountPaise: 600000,
        paymentMethod: 'CASH',
      })
      .expect(400);

    // Reject Cheque without transactionReference
    await request(app.getHttpServer())
      .post('/api/v1/fees/payments')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({
        admissionId: admission1Id,
        installmentId: inst1Id,
        amountPaise: 200000,
        paymentMethod: 'CHEQUE',
      })
      .expect(400);

    // Accountant cannot approve non-cash immediately
    await request(app.getHttpServer())
      .post('/api/v1/fees/payments')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({
        admissionId: admission1Id,
        installmentId: inst1Id,
        amountPaise: 200000,
        paymentMethod: 'CHEQUE',
        transactionReference: 'CHQ-1001',
        approveImmediately: true,
      })
      .expect(403);

    // Record CASH 300000 paise (₹3,000) -> auto-approved & receipt #1
    const cashRes = await request(app.getHttpServer())
      .post('/api/v1/fees/payments')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({
        admissionId: admission1Id,
        installmentId: inst1Id,
        amountPaise: 300000,
        paymentMethod: 'CASH',
        idempotencyKey: 'idem-cash-1',
      })
      .expect(201);

    cashPayment1Id = cashRes.body.payment.id;
    receipt1Id = cashRes.body.receipt.id;
    expect(cashRes.body.receipt.receiptNumber).toBe(`RCPT-CITY-01-${fy}-0001`);

    // Duplicate idempotencyKey returns existing payment without double-crediting
    const dupRes = await request(app.getHttpServer())
      .post('/api/v1/fees/payments')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({
        admissionId: admission1Id,
        installmentId: inst1Id,
        amountPaise: 300000,
        paymentMethod: 'CASH',
        idempotencyKey: 'idem-cash-1',
      })
      .expect(201);
    expect(dupRes.body.duplicate).toBe(true);
    expect(dupRes.body.receipt.id).toBe(receipt1Id);

    // Accountant submits CHEQUE 200000 paise -> PENDING_APPROVAL
    const chqRes = await request(app.getHttpServer())
      .post('/api/v1/fees/payments')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({
        admissionId: admission1Id,
        installmentId: inst1Id,
        amountPaise: 200000,
        paymentMethod: 'CHEQUE',
        transactionReference: 'CHQ-882211',
      })
      .expect(201);
    expect(chqRes.body.payment.approvalStatus).toBe('PENDING_APPROVAL');
    expect(chqRes.body.receipt).toBeNull();

    // Branch Admin approves CHEQUE -> issues sequential receipt #2
    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/fees/payments/${chqRes.body.payment.id}/decision`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ decision: 'APPROVED' })
      .expect(201);
    expect(approveRes.body.receipt.receiptNumber).toBe(
      `RCPT-CITY-01-${fy}-0002`,
    );

    // Branch 2 payment has independent sequence starting at 0001
    const b2Pay = await request(app.getHttpServer())
      .post('/api/v1/fees/payments')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        admissionId: admission2Id,
        installmentId: adm2Inst1Id,
        amountPaise: 400000,
        paymentMethod: 'BANK_TRANSFER',
        transactionReference: 'UTR-WEST-99',
        approveImmediately: true,
      })
      .expect(201);
    expect(b2Pay.body.receipt.receiptNumber).toBe(`RCPT-WEST-02-${fy}-0001`);

    // Download printable PDF receipt
    const pdfRes = await request(app.getHttpServer())
      .get(`/api/v1/fees/receipts/${receipt1Id}/pdf`)
      .set('Authorization', `Bearer ${accountantToken}`)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    const pdfText = Buffer.from(pdfRes.body).toString('utf8');
    expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfText).toContain(`RCPT-CITY-01-${fy}-0001`);
  });

  it('prevents duplicate credits under concurrent payment requests via PostgreSQL FOR UPDATE row lock', async () => {
    const [resA, resB] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/fees/payments')
        .set('Authorization', `Bearer ${accountantToken}`)
        .send({
          admissionId: admission1Id,
          installmentId: inst2Id,
          amountPaise: 500000,
          paymentMethod: 'CASH',
          idempotencyKey: 'concurrent-a',
        }),
      request(app.getHttpServer())
        .post('/api/v1/fees/payments')
        .set('Authorization', `Bearer ${branch1AdminToken}`)
        .send({
          admissionId: admission1Id,
          installmentId: inst2Id,
          amountPaise: 500000,
          paymentMethod: 'CASH',
          idempotencyKey: 'concurrent-b',
        }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 400]);

    const inst2 = await prisma.getClient().feeInstallment.findUniqueOrThrow({
      where: { id: inst2Id },
      select: { paidAmountPaise: true, status: true },
    });
    expect(inst2.paidAmountPaise).toBe(500000n);
    expect(inst2.status).toBe('PAID');
  });

  it('enforces append-only ledger immutability, processes approved reversals & discounts, and serves dashboard + student fees', async () => {
    // Append-only trigger blocks UPDATE on fee_ledger_entries
    const firstLedger = await prisma.getClient().feeLedgerEntry.findFirstOrThrow({
      where: { tenantId, admissionId: admission1Id },
      select: { id: true },
    });
    await expect(
      prisma.withRlsContext(
        { tenantId, userId: '00000000-0000-0000-0000-000000000000', branchId: branch1Id, role: 'SUPER_ADMIN' },
        async (tx) =>
          tx.$executeRawUnsafe(
            `UPDATE fee_ledger_entries SET amount_paise = 1 WHERE id = '${firstLedger.id}'::uuid`,
          ),
      ),
    ).rejects.toThrow();

    // Accountant requests reversal of cashPayment1Id (300000 paise)
    const revReq = await request(app.getHttpServer())
      .post('/api/v1/fees/reversals')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({
        paymentId: cashPayment1Id,
        reason: 'Entered on wrong receipt book; re-entry needed',
      })
      .expect(201);

    // Duplicate reversal request blocked (409)
    await request(app.getHttpServer())
      .post('/api/v1/fees/reversals')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({
        paymentId: cashPayment1Id,
        reason: 'Duplicate attempt',
      })
      .expect(409);

    // Branch Admin approves reversal -> receipt marked reversed, installment reverts to PARTIAL
    await request(app.getHttpServer())
      .post(`/api/v1/fees/reversals/${revReq.body.id}/decision`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ decision: 'APPROVED' })
      .expect(201);

    const inst1AfterRev = await prisma
      .getClient()
      .feeInstallment.findUniqueOrThrow({
        where: { id: inst1Id },
        select: { paidAmountPaise: true, status: true },
      });
    expect(inst1AfterRev.paidAmountPaise).toBe(200000n);
    expect(inst1AfterRev.status).toBe('PARTIAL');

    const revPdf = await request(app.getHttpServer())
      .get(`/api/v1/fees/receipts/${receipt1Id}/pdf`)
      .set('Authorization', `Bearer ${accountantToken}`)
      .expect(200);
    expect(Buffer.from(revPdf.body).toString('utf8')).toContain(
      'REVERSED / CANCELLED',
    );

    // Discount approval workflow: Accountant requests 100000 paise discount, Branch Admin blocked (403), Super Admin approves
    const discReq = await request(app.getHttpServer())
      .post('/api/v1/fees/discounts')
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({
        admissionId: admission1Id,
        amountPaise: 100000,
        reason: 'Merit scholarship approved by principal',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/fees/discounts/${discReq.body.id}/decision`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ decision: 'APPROVED' })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/fees/discounts/${discReq.body.id}/decision`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ decision: 'APPROVED' })
      .expect(201);

    // Fintech dashboard verifies totals & onlinePayments disabled
    const dash = await request(app.getHttpServer())
      .get(`/api/v1/fees/dashboard?branchId=${branch1Id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    expect(dash.body.totalCollectionPaise).toBe(700000); // 200000 cheque + 500000 concurrent cash
    expect(dash.body.pendingFeesPaise).toBe(200000); // 500000 - 200000 paid - 100000 discount
    expect(dash.body.onlinePayments.enabled).toBe(false);

    // Student self-service access & isolation
    const myFees = await request(app.getHttpServer())
      .get('/api/v1/fees/my-fees')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    expect(myFees.body).toHaveLength(1);
    expect(myFees.body[0].admissionNumber).toBeTruthy();

    await request(app.getHttpServer())
      .get('/api/v1/fees/dashboard')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);
  });
});
