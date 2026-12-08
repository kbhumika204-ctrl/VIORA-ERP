-- Phase 7: Student Portal, Video Lessons, Assignment Submissions (10MB + AV Scan), MCQ Tests & Certificates

CREATE TYPE "LmsMaterialType" AS ENUM ('PDF_DOCUMENT', 'NOTES', 'VIDEO_LESSON');
CREATE TYPE "BatchTestType" AS ENUM ('WRITTEN_PRACTICAL', 'MCQ');

ALTER TABLE "lms_materials"
  ADD COLUMN "material_type" "LmsMaterialType" NOT NULL DEFAULT 'PDF_DOCUMENT',
  ADD COLUMN "module_index" INTEGER,
  ADD COLUMN "video_url" VARCHAR(500),
  ADD COLUMN "duration_minutes" INTEGER,
  ALTER COLUMN "original_name" DROP NOT NULL,
  ALTER COLUMN "storage_key" DROP NOT NULL,
  ALTER COLUMN "mime_type" DROP NOT NULL,
  ALTER COLUMN "size_bytes" DROP NOT NULL,
  ALTER COLUMN "sha256" DROP NOT NULL;

ALTER TABLE "batch_tests"
  ADD COLUMN "test_type" "BatchTestType" NOT NULL DEFAULT 'WRITTEN_PRACTICAL',
  ADD COLUMN "instructions" TEXT,
  ADD COLUMN "mcq_questions" JSONB;

CREATE TABLE "assignment_submissions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "assignment_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "student_user_id" UUID NOT NULL,
  "graded_by_user_id" UUID,
  "notes" TEXT,
  "original_name" VARCHAR(255) NOT NULL,
  "storage_key" VARCHAR(255) NOT NULL,
  "mime_type" VARCHAR(100) NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "sha256" VARCHAR(64) NOT NULL,
  "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "is_late" BOOLEAN NOT NULL DEFAULT false,
  "marks_obtained" DECIMAL(6,2),
  "faculty_feedback" TEXT,
  "graded_at" TIMESTAMPTZ(3),

  CONSTRAINT "assignment_submissions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "assignment_submissions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "assignment_submissions_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "assignment_submissions_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "batch_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "assignment_submissions_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "assignment_submissions_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "assignment_submissions_graded_by_user_id_fkey" FOREIGN KEY ("graded_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "assignment_submissions_storage_key_key" ON "assignment_submissions"("storage_key");
CREATE INDEX "assignment_submissions_tenant_id_idx" ON "assignment_submissions"("tenant_id");
CREATE INDEX "assignment_submissions_branch_id_idx" ON "assignment_submissions"("branch_id");
CREATE INDEX "assignment_submissions_assignment_id_idx" ON "assignment_submissions"("assignment_id");
CREATE INDEX "assignment_submissions_batch_id_idx" ON "assignment_submissions"("batch_id");
CREATE INDEX "assignment_submissions_student_user_id_idx" ON "assignment_submissions"("student_user_id");
CREATE INDEX "assignment_submissions_graded_by_user_id_idx" ON "assignment_submissions"("graded_by_user_id");

CREATE TABLE "certificates" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "course_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "student_user_id" UUID NOT NULL,
  "issued_by_user_id" UUID NOT NULL,
  "certificate_number" VARCHAR(64) NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "grade" VARCHAR(32),
  "remarks" TEXT,
  "issued_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "certificates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "certificates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "certificates_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "certificates_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "certificates_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "certificates_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "certificates_issued_by_user_id_fkey" FOREIGN KEY ("issued_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "certificates_tenant_id_certificate_number_key" ON "certificates"("tenant_id", "certificate_number");
CREATE UNIQUE INDEX "certificates_batch_id_student_user_id_key" ON "certificates"("batch_id", "student_user_id");
CREATE INDEX "certificates_tenant_id_idx" ON "certificates"("tenant_id");
CREATE INDEX "certificates_branch_id_idx" ON "certificates"("branch_id");
CREATE INDEX "certificates_course_id_idx" ON "certificates"("course_id");
CREATE INDEX "certificates_batch_id_idx" ON "certificates"("batch_id");
CREATE INDEX "certificates_student_user_id_idx" ON "certificates"("student_user_id");
CREATE INDEX "certificates_issued_by_user_id_idx" ON "certificates"("issued_by_user_id");

-- Privileges & Row-Level Security (RLS)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['assignment_submissions', 'certificates']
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
