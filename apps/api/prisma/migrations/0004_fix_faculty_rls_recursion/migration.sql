-- Fix mutual RLS recursion between faculty_profiles and faculty_branch_assignments
DROP POLICY IF EXISTS "faculty_branch_assignments_select_policy" ON "faculty_branch_assignments";

CREATE POLICY "faculty_branch_assignments_select_policy" ON "faculty_branch_assignments"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) IN ('SUPER_ADMIN', 'FACULTY')
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );
