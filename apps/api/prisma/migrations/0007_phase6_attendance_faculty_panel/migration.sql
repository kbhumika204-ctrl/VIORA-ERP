-- Phase 6: Attendance, Backdated Approval, Corrections, Syllabus Progress, LMS Materials, Assignments & Tests

CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LEAVE');
CREATE TYPE "AttendanceSessionStatus" AS ENUM ('APPROVED', 'PENDING_APPROVAL', 'REJECTED');

CREATE TABLE "attendance_sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "marked_by_user_id" UUID NOT NULL,
  "approved_by_user_id" UUID,
  "session_date" DATE NOT NULL,
  "topic_covered" VARCHAR(255),
  "notes" TEXT,
  "is_backdated" BOOLEAN NOT NULL DEFAULT false,
  "approval_status" "AttendanceSessionStatus" NOT NULL DEFAULT 'APPROVED',
  "rejection_reason" VARCHAR(255),
  "approved_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "attendance_sessions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "attendance_sessions_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "attendance_sessions_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "attendance_sessions_marked_by_user_id_fkey" FOREIGN KEY ("marked_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "attendance_sessions_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "attendance_sessions_batch_id_session_date_key" ON "attendance_sessions"("batch_id", "session_date");
CREATE INDEX "attendance_sessions_tenant_id_idx" ON "attendance_sessions"("tenant_id");
CREATE INDEX "attendance_sessions_branch_id_idx" ON "attendance_sessions"("branch_id");
CREATE INDEX "attendance_sessions_batch_id_idx" ON "attendance_sessions"("batch_id");
CREATE INDEX "attendance_sessions_marked_by_user_id_idx" ON "attendance_sessions"("marked_by_user_id");
CREATE INDEX "attendance_sessions_approved_by_user_id_idx" ON "attendance_sessions"("approved_by_user_id");
CREATE INDEX "attendance_sessions_tenant_id_branch_id_session_date_idx" ON "attendance_sessions"("tenant_id", "branch_id", "session_date");

CREATE TABLE "attendance_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "student_user_id" UUID NOT NULL,
  "status" "AttendanceStatus" NOT NULL DEFAULT 'PRESENT',
  "remarks" VARCHAR(255),
  "marked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "attendance_records_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "attendance_records_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "attendance_records_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "attendance_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "attendance_records_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "attendance_records_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "attendance_records_session_id_student_user_id_key" ON "attendance_records"("session_id", "student_user_id");
CREATE INDEX "attendance_records_tenant_id_idx" ON "attendance_records"("tenant_id");
CREATE INDEX "attendance_records_branch_id_idx" ON "attendance_records"("branch_id");
CREATE INDEX "attendance_records_session_id_idx" ON "attendance_records"("session_id");
CREATE INDEX "attendance_records_batch_id_idx" ON "attendance_records"("batch_id");
CREATE INDEX "attendance_records_student_user_id_idx" ON "attendance_records"("student_user_id");

CREATE TABLE "attendance_correction_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "record_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "student_user_id" UUID NOT NULL,
  "requested_by_user_id" UUID NOT NULL,
  "approved_by_user_id" UUID,
  "from_status" "AttendanceStatus" NOT NULL,
  "to_status" "AttendanceStatus" NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "ApprovalDecisionStatus" NOT NULL DEFAULT 'PENDING',
  "rejection_reason" VARCHAR(255),
  "approved_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "attendance_correction_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "attendance_correction_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "attendance_correction_requests_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "attendance_correction_requests_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "attendance_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "attendance_correction_requests_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "attendance_records"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "attendance_correction_requests_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "attendance_correction_requests_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "attendance_correction_requests_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "attendance_correction_requests_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "attendance_correction_requests_tenant_id_idx" ON "attendance_correction_requests"("tenant_id");
CREATE INDEX "attendance_correction_requests_branch_id_idx" ON "attendance_correction_requests"("branch_id");
CREATE INDEX "attendance_correction_requests_session_id_idx" ON "attendance_correction_requests"("session_id");
CREATE INDEX "attendance_correction_requests_record_id_idx" ON "attendance_correction_requests"("record_id");
CREATE INDEX "attendance_correction_requests_batch_id_idx" ON "attendance_correction_requests"("batch_id");
CREATE INDEX "attendance_correction_requests_student_user_id_idx" ON "attendance_correction_requests"("student_user_id");
CREATE INDEX "attendance_correction_requests_requested_by_user_id_idx" ON "attendance_correction_requests"("requested_by_user_id");
CREATE INDEX "attendance_correction_requests_approved_by_user_id_idx" ON "attendance_correction_requests"("approved_by_user_id");

CREATE TABLE "batch_syllabus_progress" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "updated_by_user_id" UUID,
  "module_index" INTEGER NOT NULL,
  "module_title" VARCHAR(160) NOT NULL,
  "planned_hours" INTEGER NOT NULL DEFAULT 0,
  "completed_hours" INTEGER NOT NULL DEFAULT 0,
  "is_completed" BOOLEAN NOT NULL DEFAULT false,
  "completed_at" TIMESTAMPTZ(3),
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "batch_syllabus_progress_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "batch_syllabus_progress_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "batch_syllabus_progress_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "batch_syllabus_progress_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "batch_syllabus_progress_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "batch_syllabus_progress_batch_id_module_index_key" ON "batch_syllabus_progress"("batch_id", "module_index");
CREATE INDEX "batch_syllabus_progress_tenant_id_idx" ON "batch_syllabus_progress"("tenant_id");
CREATE INDEX "batch_syllabus_progress_branch_id_idx" ON "batch_syllabus_progress"("branch_id");
CREATE INDEX "batch_syllabus_progress_batch_id_idx" ON "batch_syllabus_progress"("batch_id");
CREATE INDEX "batch_syllabus_progress_updated_by_user_id_idx" ON "batch_syllabus_progress"("updated_by_user_id");

CREATE TABLE "lms_materials" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "uploaded_by_user_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "description" TEXT,
  "original_name" VARCHAR(255) NOT NULL,
  "storage_key" VARCHAR(255) NOT NULL,
  "mime_type" VARCHAR(100) NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "sha256" VARCHAR(64) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "lms_materials_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lms_materials_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "lms_materials_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "lms_materials_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "lms_materials_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "lms_materials_storage_key_key" ON "lms_materials"("storage_key");
CREATE INDEX "lms_materials_tenant_id_idx" ON "lms_materials"("tenant_id");
CREATE INDEX "lms_materials_branch_id_idx" ON "lms_materials"("branch_id");
CREATE INDEX "lms_materials_batch_id_idx" ON "lms_materials"("batch_id");
CREATE INDEX "lms_materials_uploaded_by_user_id_idx" ON "lms_materials"("uploaded_by_user_id");

CREATE TABLE "batch_assignments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "created_by_user_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "description" TEXT NOT NULL,
  "due_date" DATE NOT NULL,
  "max_marks" INTEGER NOT NULL DEFAULT 100,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "batch_assignments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "batch_assignments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "batch_assignments_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "batch_assignments_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "batch_assignments_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "batch_assignments_tenant_id_idx" ON "batch_assignments"("tenant_id");
CREATE INDEX "batch_assignments_branch_id_idx" ON "batch_assignments"("branch_id");
CREATE INDEX "batch_assignments_batch_id_idx" ON "batch_assignments"("batch_id");
CREATE INDEX "batch_assignments_created_by_user_id_idx" ON "batch_assignments"("created_by_user_id");

CREATE TABLE "batch_tests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "created_by_user_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "test_date" DATE NOT NULL,
  "max_marks" INTEGER NOT NULL DEFAULT 100,
  "passing_marks" INTEGER NOT NULL DEFAULT 40,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "batch_tests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "batch_tests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "batch_tests_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "batch_tests_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "batch_tests_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "batch_tests_tenant_id_idx" ON "batch_tests"("tenant_id");
CREATE INDEX "batch_tests_branch_id_idx" ON "batch_tests"("branch_id");
CREATE INDEX "batch_tests_batch_id_idx" ON "batch_tests"("batch_id");
CREATE INDEX "batch_tests_created_by_user_id_idx" ON "batch_tests"("created_by_user_id");

CREATE TABLE "test_scores" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "test_id" UUID NOT NULL,
  "student_user_id" UUID NOT NULL,
  "graded_by_user_id" UUID NOT NULL,
  "marks_obtained" DECIMAL(6,2) NOT NULL,
  "remarks" VARCHAR(255),
  "graded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "test_scores_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "test_scores_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "test_scores_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "test_scores_test_id_fkey" FOREIGN KEY ("test_id") REFERENCES "batch_tests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "test_scores_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "test_scores_graded_by_user_id_fkey" FOREIGN KEY ("graded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "test_scores_test_id_student_user_id_key" ON "test_scores"("test_id", "student_user_id");
CREATE INDEX "test_scores_tenant_id_idx" ON "test_scores"("tenant_id");
CREATE INDEX "test_scores_branch_id_idx" ON "test_scores"("branch_id");
CREATE INDEX "test_scores_test_id_idx" ON "test_scores"("test_id");
CREATE INDEX "test_scores_student_user_id_idx" ON "test_scores"("student_user_id");
CREATE INDEX "test_scores_graded_by_user_id_idx" ON "test_scores"("graded_by_user_id");

-- Privileges & Row-Level Security (RLS)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'attendance_sessions',
    'attendance_records',
    'attendance_correction_requests',
    'batch_syllabus_progress',
    'lms_materials',
    'batch_assignments',
    'batch_tests',
    'test_scores'
  ]
  LOOP
    EXECUTE format('REVOKE ALL ON TABLE %I FROM PUBLIC, anon, authenticated;', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I TO erp_runtime;', tbl);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);

    EXECUTE format(
      'CREATE POLICY "%s_select_policy" ON %I AS PERMISSIVE FOR SELECT TO erp_runtime USING ("tenant_id"::text = (select public.app_current_tenant_id()) AND ((select public.app_current_role()) = ''SUPER_ADMIN'' OR "branch_id"::text = (select public.app_current_branch_id())));',
      tbl, tbl
    );
    EXECUTE format(
      'CREATE POLICY "%s_insert_policy" ON %I AS PERMISSIVE FOR INSERT TO erp_runtime WITH CHECK ("tenant_id"::text = (select public.app_current_tenant_id()) AND ((select public.app_current_role()) = ''SUPER_ADMIN'' OR "branch_id"::text = (select public.app_current_branch_id())));',
      tbl, tbl
    );
    EXECUTE format(
      'CREATE POLICY "%s_update_policy" ON %I AS PERMISSIVE FOR UPDATE TO erp_runtime USING ("tenant_id"::text = (select public.app_current_tenant_id()) AND ((select public.app_current_role()) = ''SUPER_ADMIN'' OR "branch_id"::text = (select public.app_current_branch_id()))) WITH CHECK ("tenant_id"::text = (select public.app_current_tenant_id()) AND ((select public.app_current_role()) = ''SUPER_ADMIN'' OR "branch_id"::text = (select public.app_current_branch_id())));',
      tbl, tbl
    );
    EXECUTE format(
      'CREATE POLICY "%s_delete_policy" ON %I AS PERMISSIVE FOR DELETE TO erp_runtime USING ("tenant_id"::text = (select public.app_current_tenant_id()) AND ((select public.app_current_role()) = ''SUPER_ADMIN'' OR "branch_id"::text = (select public.app_current_branch_id())));',
      tbl, tbl
    );
  END LOOP;
END $$;
