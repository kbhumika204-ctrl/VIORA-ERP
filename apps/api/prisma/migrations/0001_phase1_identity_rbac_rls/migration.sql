-- Phase 1: Multi-Tenant SaaS Identity, RBAC, Branches, Sessions & Audit + RLS

-- 1. Enums
CREATE TYPE "TenantStatus" AS ENUM ('ACTIVE', 'SUSPENDED');
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'DISABLED');

-- 2. Tables
CREATE TABLE "tenants" (
  "id" UUID NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "slug" VARCHAR(80) NOT NULL,
  "status" "TenantStatus" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tenants_slug_key" ON "tenants"("slug");

CREATE TABLE "branches" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "code" VARCHAR(40) NOT NULL,
  "city" VARCHAR(100),
  "is_primary" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "branches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "branches_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "branches_tenant_id_code_key" ON "branches"("tenant_id", "code");
CREATE INDEX "branches_tenant_id_idx" ON "branches"("tenant_id");

CREATE TABLE "roles" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "code" VARCHAR(64) NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "description" VARCHAR(255),
  "is_system" BOOLEAN NOT NULL DEFAULT false,
  "permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "roles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "roles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "roles_tenant_id_code_key" ON "roles"("tenant_id", "code");
CREATE INDEX "roles_tenant_id_idx" ON "roles"("tenant_id");

CREATE TABLE "users" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID,
  "role_id" UUID NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "full_name" VARCHAR(160) NOT NULL,
  "phone" VARCHAR(32),
  "password_hash" TEXT NOT NULL,
  "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
  "token_version" INTEGER NOT NULL DEFAULT 0,
  "last_login_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "users_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "users_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "users_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "users_tenant_id_email_key" ON "users"("tenant_id", "email");
CREATE INDEX "users_tenant_id_idx" ON "users"("tenant_id");
CREATE INDEX "users_tenant_id_branch_id_idx" ON "users"("tenant_id", "branch_id");
CREATE INDEX "users_role_id_idx" ON "users"("role_id");

CREATE TABLE "refresh_sessions" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "token_hash" VARCHAR(128) NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "revoked_at" TIMESTAMPTZ(3),
  "replaced_by_session_id" UUID,
  "user_agent" VARCHAR(255),
  "ip_address" VARCHAR(64),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "refresh_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "refresh_sessions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "refresh_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "refresh_sessions_token_hash_key" ON "refresh_sessions"("token_hash");
CREATE INDEX "refresh_sessions_tenant_id_idx" ON "refresh_sessions"("tenant_id");
CREATE INDEX "refresh_sessions_user_id_idx" ON "refresh_sessions"("user_id");

CREATE TABLE "audit_logs" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID,
  "actor_user_id" UUID,
  "action" VARCHAR(80) NOT NULL,
  "resource_type" VARCHAR(80) NOT NULL,
  "resource_id" VARCHAR(128),
  "metadata" JSONB,
  "ip_address" VARCHAR(64),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "audit_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "audit_logs_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "audit_logs_tenant_id_created_at_idx" ON "audit_logs"("tenant_id", "created_at" DESC);
CREATE INDEX "audit_logs_tenant_id_branch_id_idx" ON "audit_logs"("tenant_id", "branch_id");
CREATE INDEX "audit_logs_actor_user_id_idx" ON "audit_logs"("actor_user_id");

-- 3. Multi-tenant RLS session helper
CREATE OR REPLACE FUNCTION app_current_tenant_id()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_tenant_id', true), '');
$$;

-- 4. Least-privilege runtime role (non-BYPASSRLS so RLS is enforced inside SET LOCAL ROLE)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_runtime') THEN
    CREATE ROLE erp_runtime NOLOGIN NOBYPASSRLS;
  END IF;
END
$$;

GRANT erp_runtime TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO erp_runtime;

-- Revoke Supabase public Data API exposure on all Phase 1 tables
REVOKE ALL ON TABLE "tenants", "branches", "roles", "users", "refresh_sessions", "audit_logs" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "tenants", "branches", "roles", "users", "refresh_sessions", "audit_logs" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "tenants", "branches", "roles", "users", "refresh_sessions", "audit_logs" FROM authenticated;
  END IF;
END
$$;

-- Minimal table privileges for runtime role (audit_logs is append-only: SELECT + INSERT only)
GRANT SELECT, INSERT, UPDATE ON TABLE "tenants" TO erp_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "branches", "roles", "users", "refresh_sessions" TO erp_runtime;
GRANT SELECT, INSERT ON TABLE "audit_logs" TO erp_runtime;

-- 5. Enable & Force Row-Level Security on all Phase 1 tables
ALTER TABLE "tenants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenants" FORCE ROW LEVEL SECURITY;

ALTER TABLE "branches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "branches" FORCE ROW LEVEL SECURITY;

ALTER TABLE "roles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "roles" FORCE ROW LEVEL SECURITY;

ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "users" FORCE ROW LEVEL SECURITY;

ALTER TABLE "refresh_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "refresh_sessions" FORCE ROW LEVEL SECURITY;

ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" FORCE ROW LEVEL SECURITY;

-- 6. Tenant & Branch RLS Policies (using (select ...) subqueries for query-plan caching)
CREATE POLICY "tenants_isolation_policy" ON "tenants"
  AS PERMISSIVE
  FOR ALL
  TO erp_runtime
  USING ("id"::text = (select app_current_tenant_id()))
  WITH CHECK ("id"::text = (select app_current_tenant_id()));

CREATE POLICY "branches_tenant_isolation_policy" ON "branches"
  AS PERMISSIVE
  FOR ALL
  TO erp_runtime
  USING ("tenant_id"::text = (select app_current_tenant_id()))
  WITH CHECK ("tenant_id"::text = (select app_current_tenant_id()));

CREATE POLICY "roles_tenant_isolation_policy" ON "roles"
  AS PERMISSIVE
  FOR ALL
  TO erp_runtime
  USING ("tenant_id"::text = (select app_current_tenant_id()))
  WITH CHECK ("tenant_id"::text = (select app_current_tenant_id()));

CREATE POLICY "users_tenant_branch_isolation_policy" ON "users"
  AS PERMISSIVE
  FOR ALL
  TO erp_runtime
  USING (
    "tenant_id"::text = (select app_current_tenant_id())
    AND (
      (select app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select app_current_branch_id())
    )
  )
  WITH CHECK (
    "tenant_id"::text = (select app_current_tenant_id())
    AND (
      (select app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select app_current_branch_id())
    )
  );

CREATE POLICY "refresh_sessions_tenant_isolation_policy" ON "refresh_sessions"
  AS PERMISSIVE
  FOR ALL
  TO erp_runtime
  USING ("tenant_id"::text = (select app_current_tenant_id()))
  WITH CHECK ("tenant_id"::text = (select app_current_tenant_id()));

CREATE POLICY "audit_logs_select_policy" ON "audit_logs"
  AS PERMISSIVE
  FOR SELECT
  TO erp_runtime
  USING (
    "tenant_id"::text = (select app_current_tenant_id())
    AND (
      (select app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select app_current_branch_id())
    )
  );

CREATE POLICY "audit_logs_insert_policy" ON "audit_logs"
  AS PERMISSIVE
  FOR INSERT
  TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select app_current_tenant_id())
    AND (
      (select app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select app_current_branch_id())
    )
  );
