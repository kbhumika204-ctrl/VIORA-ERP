-- Phase 1 Hardening: Fix Supabase Security & Performance Advisors

-- 1. Pin search_path on RLS helper functions (fixes function_search_path_mutable)
CREATE OR REPLACE FUNCTION public.app_current_user_id()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT NULLIF(pg_catalog.current_setting('app.current_user_id', true), '');
$$;

CREATE OR REPLACE FUNCTION public.app_current_branch_id()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT NULLIF(pg_catalog.current_setting('app.current_branch_id', true), '');
$$;

CREATE OR REPLACE FUNCTION public.app_current_role()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT NULLIF(pg_catalog.current_setting('app.current_role', true), '');
$$;

CREATE OR REPLACE FUNCTION public.app_current_tenant_id()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT NULLIF(pg_catalog.current_setting('app.current_tenant_id', true), '');
$$;

-- 2. Enable RLS and revoke public Data API access on Prisma's _prisma_migrations table
ALTER TABLE "public"."_prisma_migrations" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."_prisma_migrations" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "public"."_prisma_migrations" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "public"."_prisma_migrations" FROM authenticated;
  END IF;
END
$$;

-- 3. Add covering indexes on branch_id foreign keys (fixes unindexed_foreign_keys)
CREATE INDEX "users_branch_id_idx" ON "users"("branch_id");
CREATE INDEX "audit_logs_branch_id_idx" ON "audit_logs"("branch_id");
