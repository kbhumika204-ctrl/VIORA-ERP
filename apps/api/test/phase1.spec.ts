import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SYSTEM_ROLE_CODES } from '@erp/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Phase 1 — Multi-Tenant Auth, RBAC, Branches, Users, Audit & PostgreSQL RLS', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const createdTenantIds: string[] = [];

  const runSuffix = Date.now().toString(36);
  const tenantASlug = `test-inst-a-${runSuffix}`;
  const tenantBSlug = `test-inst-b-${runSuffix}`;

  let tenantAAdminToken = '';
  let tenantAAdminRefresh = '';
  let tenantAId = '';
  let tenantABranch1Id = '';
  let tenantABranch2Id = '';
  let branchAdminRoleId = '';
  let counselorRoleId = '';
  let studentRoleId = '';
  let superAdminRoleId = '';
  let branch1AdminUserId = '';
  let branch1AdminToken = '';
  let branch2StudentUserId = '';
  let tenantBAdminToken = '';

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

  it('bootstraps Tenant A with primary branch, 6 standard roles, and SUPER_ADMIN', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/bootstrap')
      .send({
        tenantName: 'Alpha Computer Academy',
        tenantSlug: tenantASlug,
        primaryBranchName: 'Main Campus',
        primaryBranchCode: 'MAIN-01',
        primaryBranchCity: 'Mumbai',
        adminFullName: 'Alpha Owner',
        adminEmail: 'owner@alpha.test',
        adminPassword: 'StrongPassword123!',
      })
      .expect(201);

    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
    expect(res.body.user.roleCode).toBe('SUPER_ADMIN');
    expect(res.body.user.passwordHash).toBeUndefined();

    tenantAId = res.body.tenant.id;
    tenantABranch1Id = res.body.branch.id;
    tenantAAdminToken = res.body.accessToken;
    tenantAAdminRefresh = res.body.refreshToken;
    createdTenantIds.push(tenantAId);

    const rolesRes = await request(app.getHttpServer())
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${tenantAAdminToken}`)
      .expect(200);

    const roleCodes = (rolesRes.body as Array<{ code: string; id: string }>).map(
      (r) => r.code,
    );
    expect(roleCodes.sort()).toEqual([...SYSTEM_ROLE_CODES].sort());

    const byCode = new Map(
      (rolesRes.body as Array<{ code: string; id: string }>).map((r) => [
        r.code,
        r.id,
      ]),
    );
    superAdminRoleId = byCode.get('SUPER_ADMIN')!;
    branchAdminRoleId = byCode.get('BRANCH_ADMIN')!;
    counselorRoleId = byCode.get('COUNSELOR')!;
    studentRoleId = byCode.get('STUDENT')!;
  });

  it('rejects duplicate tenantSlug on bootstrap and rejects invalid credentials on login', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/bootstrap')
      .send({
        tenantName: 'Duplicate Academy',
        tenantSlug: tenantASlug,
        primaryBranchName: 'Main',
        primaryBranchCode: 'MAIN-01',
        adminFullName: 'Dup',
        adminEmail: 'dup@alpha.test',
        adminPassword: 'StrongPassword123!',
      })
      .expect(409);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        tenantSlug: tenantASlug,
        email: 'owner@alpha.test',
        password: 'WrongPassword999!',
      })
      .expect(401);

    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
  });

  it('creates Branch 2, Branch 1 Admin, and Branch 2 Student in Tenant A', async () => {
    const branch2Res = await request(app.getHttpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${tenantAAdminToken}`)
      .send({
        name: 'Pune West Campus',
        code: 'PUN-02',
        city: 'Pune',
      })
      .expect(201);
    tenantABranch2Id = branch2Res.body.id;

    const branch1AdminRes = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${tenantAAdminToken}`)
      .send({
        email: 'b1admin@alpha.test',
        fullName: 'Branch One Admin',
        password: 'BranchPassword123!',
        roleId: branchAdminRoleId,
        branchId: tenantABranch1Id,
      })
      .expect(201);
    branch1AdminUserId = branch1AdminRes.body.id;
    expect(branch1AdminRes.body.passwordHash).toBeUndefined();

    const branch2StudentRes = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${tenantAAdminToken}`)
      .send({
        email: 'student2@alpha.test',
        fullName: 'Branch Two Student',
        password: 'StudentPassword123!',
        roleId: studentRoleId,
        branchId: tenantABranch2Id,
      })
      .expect(201);
    branch2StudentUserId = branch2StudentRes.body.id;
  });

  it('enforces branch isolation and prevents privilege escalation for BRANCH_ADMIN', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        tenantSlug: tenantASlug,
        email: 'b1admin@alpha.test',
        password: 'BranchPassword123!',
      })
      .expect(200);
    branch1AdminToken = loginRes.body.accessToken;

    // Branch 1 Admin cannot see Branch 2 Student (enforced by PostgreSQL RLS)
    const usersRes = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .expect(200);
    const visibleUserIds = (usersRes.body as Array<{ id: string }>).map(
      (u) => u.id,
    );
    expect(visibleUserIds).toContain(branch1AdminUserId);
    expect(visibleUserIds).not.toContain(branch2StudentUserId);

    // Branch 1 Admin cannot create user in Branch 2
    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({
        email: 'crossbranch@alpha.test',
        fullName: 'Cross Branch',
        password: 'Password123!',
        roleId: counselorRoleId,
        branchId: tenantABranch2Id,
      })
      .expect(403);

    // Branch 1 Admin cannot escalate to SUPER_ADMIN
    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({
        email: 'escalate@alpha.test',
        fullName: 'Escalate Admin',
        password: 'Password123!',
        roleId: superAdminRoleId,
        branchId: tenantABranch1Id,
      })
      .expect(403);

    // Branch 1 Admin cannot create branches (missing branches:write permission)
    await request(app.getHttpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ name: 'Unauthorized Branch', code: 'UNAUTH-1' })
      .expect(403);

    // Branch 1 Admin CAN create Counselor inside Branch 1
    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({
        email: 'counselor1@alpha.test',
        fullName: 'Branch One Counselor',
        password: 'CounselorPassword123!',
        roleId: counselorRoleId,
        branchId: tenantABranch1Id,
      })
      .expect(201);
  });

  it('enforces multi-tenant isolation between Tenant A and Tenant B at API and PostgreSQL RLS layers', async () => {
    const tenantBRes = await request(app.getHttpServer())
      .post('/api/v1/auth/bootstrap')
      .send({
        tenantName: 'Beta Tech Institute',
        tenantSlug: tenantBSlug,
        primaryBranchName: 'Beta Campus',
        primaryBranchCode: 'BETA-01',
        adminFullName: 'Beta Owner',
        adminEmail: 'owner@beta.test',
        adminPassword: 'BetaPassword123!',
      })
      .expect(201);

    createdTenantIds.push(tenantBRes.body.tenant.id);
    tenantBAdminToken = tenantBRes.body.accessToken;

    const tenantBUsers = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${tenantBAdminToken}`)
      .expect(200);
    const tenantBUserEmails = (tenantBUsers.body as Array<{ email: string }>).map(
      (u) => u.email,
    );
    expect(tenantBUserEmails).toEqual(['owner@beta.test']);

    // Direct PostgreSQL RLS verification: Tenant B context cannot read Tenant A user ID
    const leaked = await prisma.withRlsContext(
      {
        tenantId: tenantBRes.body.tenant.id,
        userId: tenantBRes.body.user.id,
        branchId: tenantBRes.body.branch.id,
        role: 'SUPER_ADMIN',
      },
      async (tx) =>
        tx.user.findUnique({
          where: { id: branch1AdminUserId },
          select: { id: true },
        }),
    );
    expect(leaked).toBeNull();

    // Direct PostgreSQL privilege check: audit_logs cannot be updated by erp_runtime
    await expect(
      prisma.withRlsContext(
        {
          tenantId: tenantAId,
          role: 'SUPER_ADMIN',
        },
        async (tx) =>
          tx.$executeRawUnsafe(
            `UPDATE "audit_logs" SET "action" = 'TAMPERED' WHERE "tenant_id" = $1::uuid`,
            tenantAId,
          ),
      ),
    ).rejects.toThrow(/permission denied/i);
  });

  it('rotates refresh tokens, detects replay reuse, and revokes disabled user sessions', async () => {
    const refresh1 = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: tenantAAdminRefresh })
      .expect(200);
    expect(refresh1.body.accessToken).toBeTruthy();
    expect(refresh1.body.refreshToken).not.toBe(tenantAAdminRefresh);

    // Replaying already-rotated refresh token must trigger reuse detection and revoke session
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: tenantAAdminRefresh })
      .expect(401);

    // Previously issued access token for that user is now invalidated via tokenVersion bump
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tenantAAdminToken}`)
      .expect(401);

    // Re-login as SUPER_ADMIN and disable Branch 1 Admin -> immediately revokes Branch 1 Admin JWT
    const relogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        tenantSlug: tenantASlug,
        email: 'owner@alpha.test',
        password: 'StrongPassword123!',
      })
      .expect(200);
    tenantAAdminToken = relogin.body.accessToken;

    await request(app.getHttpServer())
      .patch(`/api/v1/users/${branch1AdminUserId}/status`)
      .set('Authorization', `Bearer ${tenantAAdminToken}`)
      .send({ status: 'DISABLED' })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .expect(401);

    // Audit trail recorded key actions including reuse detection & status change
    const auditRes = await request(app.getHttpServer())
      .get('/api/v1/audit?limit=50')
      .set('Authorization', `Bearer ${tenantAAdminToken}`)
      .expect(200);
    const actions = (auditRes.body.items as Array<{ action: string }>).map(
      (i) => i.action,
    );
    expect(actions).toContain('TENANT_BOOTSTRAPPED');
    expect(actions).toContain('BRANCH_CREATED');
    expect(actions).toContain('USER_CREATED');
    expect(actions).toContain('AUTH_REFRESH_REUSE_DETECTED');
    expect(actions).toContain('USER_STATUS_UPDATED');
  });

  it('allows public student self-signup into an active institute without privilege escalation', async () => {
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/auth/signup')
      .send({
        tenantSlug: tenantASlug,
        fullName: 'Self Registered Student',
        email: 'selfstudent@alpha.test',
        phone: '9876543210',
        password: 'StudentPassword123!',
      })
      .expect(201);

    expect(signupRes.body.accessToken).toBeTruthy();
    expect(signupRes.body.refreshToken).toBeTruthy();
    expect(signupRes.body.user.roleCode).toBe('STUDENT');
    expect(signupRes.body.user.email).toBe('selfstudent@alpha.test');

    // Duplicate email within the same institute returns 409 Conflict
    await request(app.getHttpServer())
      .post('/api/v1/auth/signup')
      .send({
        tenantSlug: tenantASlug,
        fullName: 'Duplicate Student',
        email: 'selfstudent@alpha.test',
        password: 'StudentPassword123!',
      })
      .expect(409);

    // Audit trail logs STUDENT_SELF_SIGNUP
    const auditRes = await request(app.getHttpServer())
      .get('/api/v1/audit?limit=50')
      .set('Authorization', `Bearer ${tenantAAdminToken}`)
      .expect(200);
    const actions = (auditRes.body.items as Array<{ action: string }>).map(
      (i) => i.action,
    );
    expect(actions).toContain('STUDENT_SELF_SIGNUP');
  });
});
