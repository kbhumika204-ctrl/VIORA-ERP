-- Phase 0: PostgreSQL Row-Level Security (RLS) Preparation
-- Creates session-context helper functions that read transaction-local GUCs
-- set by the application via SET LOCAL inside each scoped Prisma transaction.
-- No domain tables are created in Phase 0.

CREATE OR REPLACE FUNCTION app_current_user_id()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_user_id', true), '');
$$;

CREATE OR REPLACE FUNCTION app_current_branch_id()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_branch_id', true), '');
$$;

CREATE OR REPLACE FUNCTION app_current_role()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_role', true), '');
$$;
