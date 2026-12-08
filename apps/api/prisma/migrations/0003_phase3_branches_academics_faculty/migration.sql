-- Phase 3: Institute, Branch Profile Fields, Global Courses, Batches, Faculty & Enrollments + RLS

-- 1. Enums
CREATE TYPE "CourseStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');
CREATE TYPE "BatchStatus" AS ENUM ('UPCOMING', 'ONGOING', 'COMPLETED', 'CANCELLED');
CREATE TYPE "FacultyStatus" AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE "EnrollmentStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'DROPPED');

-- 2. Extend branches with contact/profile columns
ALTER TABLE "branches"
  ADD COLUMN "state" VARCHAR(100),
  ADD COLUMN "address" VARCHAR(255),
  ADD COLUMN "phone" VARCHAR(32),
  ADD COLUMN "email" VARCHAR(255);

-- 3. Phase 3 Tables
CREATE TABLE "courses" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "code" VARCHAR(40) NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "description" TEXT,
  "duration_label" VARCHAR(80) NOT NULL,
  "duration_hours" INTEGER NOT NULL DEFAULT 0,
  "syllabus" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "default_fee" DECIMAL(12, 2) NOT NULL,
  "registration_fee" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "status" "CourseStatus" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "courses_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "courses_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "courses_tenant_id_code_key" ON "courses"("tenant_id", "code");
CREATE UNIQUE INDEX "courses_tenant_id_name_key" ON "courses"("tenant_id", "name");
CREATE INDEX "courses_tenant_id_idx" ON "courses"("tenant_id");
CREATE INDEX "courses_tenant_id_status_idx" ON "courses"("tenant_id", "status");

CREATE TABLE "faculty_profiles" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "primary_branch_id" UUID NOT NULL,
  "employee_code" VARCHAR(40) NOT NULL,
  "specialization" VARCHAR(160) NOT NULL,
  "qualification" VARCHAR(160),
  "experience_years" INTEGER NOT NULL DEFAULT 0,
  "bio" TEXT,
  "is_multi_branch_approved" BOOLEAN NOT NULL DEFAULT false,
  "status" "FacultyStatus" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "faculty_profiles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "faculty_profiles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "faculty_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "faculty_profiles_primary_branch_id_fkey" FOREIGN KEY ("primary_branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "faculty_profiles_user_id_key" ON "faculty_profiles"("user_id");
CREATE UNIQUE INDEX "faculty_profiles_tenant_id_employee_code_key" ON "faculty_profiles"("tenant_id", "employee_code");
CREATE INDEX "faculty_profiles_tenant_id_idx" ON "faculty_profiles"("tenant_id");
CREATE INDEX "faculty_profiles_primary_branch_id_idx" ON "faculty_profiles"("primary_branch_id");
CREATE INDEX "faculty_profiles_tenant_id_status_idx" ON "faculty_profiles"("tenant_id", "status");

CREATE TABLE "faculty_branch_assignments" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "faculty_profile_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "is_primary" BOOLEAN NOT NULL DEFAULT false,
  "is_approved" BOOLEAN NOT NULL DEFAULT true,
  "approved_by_user_id" UUID,
  "assigned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "faculty_branch_assignments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "faculty_branch_assignments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "faculty_branch_assignments_faculty_profile_id_fkey" FOREIGN KEY ("faculty_profile_id") REFERENCES "faculty_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "faculty_branch_assignments_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "faculty_branch_assignments_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "faculty_branch_assignments_faculty_profile_id_branch_id_key" ON "faculty_branch_assignments"("faculty_profile_id", "branch_id");
CREATE INDEX "faculty_branch_assignments_tenant_id_idx" ON "faculty_branch_assignments"("tenant_id");
CREATE INDEX "faculty_branch_assignments_branch_id_idx" ON "faculty_branch_assignments"("branch_id");
CREATE INDEX "faculty_branch_assignments_approved_by_user_id_idx" ON "faculty_branch_assignments"("approved_by_user_id");

CREATE TABLE "batches" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "course_id" UUID NOT NULL,
  "faculty_profile_id" UUID,
  "code" VARCHAR(48) NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "timing_label" VARCHAR(120) NOT NULL,
  "days_of_week" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "room_or_lab" VARCHAR(80),
  "start_date" DATE NOT NULL,
  "end_date" DATE NOT NULL,
  "capacity" INTEGER NOT NULL DEFAULT 30,
  "status" "BatchStatus" NOT NULL DEFAULT 'UPCOMING',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "batches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "batches_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "batches_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "batches_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "batches_faculty_profile_id_fkey" FOREIGN KEY ("faculty_profile_id") REFERENCES "faculty_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "batches_tenant_id_branch_id_code_key" ON "batches"("tenant_id", "branch_id", "code");
CREATE INDEX "batches_tenant_id_idx" ON "batches"("tenant_id");
CREATE INDEX "batches_branch_id_idx" ON "batches"("branch_id");
CREATE INDEX "batches_course_id_idx" ON "batches"("course_id");
CREATE INDEX "batches_faculty_profile_id_idx" ON "batches"("faculty_profile_id");
CREATE INDEX "batches_tenant_id_branch_id_status_idx" ON "batches"("tenant_id", "branch_id", "status");

CREATE TABLE "batch_enrollments" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "student_user_id" UUID NOT NULL,
  "enrollment_number" VARCHAR(60) NOT NULL,
  "enrolled_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "fee_agreed" DECIMAL(12, 2) NOT NULL,
  "fee_paid" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "status" "EnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
  "notes" VARCHAR(255),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "batch_enrollments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "batch_enrollments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "batch_enrollments_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "batch_enrollments_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "batch_enrollments_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "batch_enrollments_batch_id_student_user_id_key" ON "batch_enrollments"("batch_id", "student_user_id");
CREATE UNIQUE INDEX "batch_enrollments_tenant_id_enrollment_number_key" ON "batch_enrollments"("tenant_id", "enrollment_number");
CREATE INDEX "batch_enrollments_tenant_id_idx" ON "batch_enrollments"("tenant_id");
CREATE INDEX "batch_enrollments_branch_id_idx" ON "batch_enrollments"("branch_id");
CREATE INDEX "batch_enrollments_student_user_id_idx" ON "batch_enrollments"("student_user_id");
CREATE INDEX "batch_enrollments_tenant_id_branch_id_status_idx" ON "batch_enrollments"("tenant_id", "branch_id", "status");

-- 4. Revoke Supabase Data API access on Phase 3 tables & grant minimal runtime privileges
REVOKE ALL ON TABLE "courses", "faculty_profiles", "faculty_branch_assignments", "batches", "batch_enrollments" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "courses", "faculty_profiles", "faculty_branch_assignments", "batches", "batch_enrollments" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "courses", "faculty_profiles", "faculty_branch_assignments", "batches", "batch_enrollments" FROM authenticated;
  END IF;
END
$$;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "courses", "faculty_profiles", "faculty_branch_assignments", "batches", "batch_enrollments" TO erp_runtime;

-- 5. Enable & Force Row-Level Security
ALTER TABLE "courses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "courses" FORCE ROW LEVEL SECURITY;

ALTER TABLE "faculty_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "faculty_profiles" FORCE ROW LEVEL SECURITY;

ALTER TABLE "faculty_branch_assignments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "faculty_branch_assignments" FORCE ROW LEVEL SECURITY;

ALTER TABLE "batches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "batches" FORCE ROW LEVEL SECURITY;

ALTER TABLE "batch_enrollments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "batch_enrollments" FORCE ROW LEVEL SECURITY;

-- 6. RLS Policies (single permissive policy per command to avoid multiple_permissive_policies)
-- Courses: global tenant catalog; only SUPER_ADMIN can mutate global master & fee structure
CREATE POLICY "courses_select_policy" ON "courses"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING ("tenant_id"::text = (select public.app_current_tenant_id()));

CREATE POLICY "courses_insert_policy" ON "courses"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (select public.app_current_role()) = 'SUPER_ADMIN'
  );

CREATE POLICY "courses_update_policy" ON "courses"
  AS PERMISSIVE FOR UPDATE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (select public.app_current_role()) = 'SUPER_ADMIN'
  )
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (select public.app_current_role()) = 'SUPER_ADMIN'
  );

CREATE POLICY "courses_delete_policy" ON "courses"
  AS PERMISSIVE FOR DELETE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (select public.app_current_role()) = 'SUPER_ADMIN'
  );

-- Faculty Profiles: visible to SUPER_ADMIN, primary branch, own user, or any approved branch manager
CREATE POLICY "faculty_profiles_select_policy" ON "faculty_profiles"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "primary_branch_id"::text = (select public.app_current_branch_id())
      OR "user_id"::text = (select public.app_current_user_id())
      OR EXISTS (
        SELECT 1
        FROM "faculty_branch_assignments" fba
        WHERE fba."faculty_profile_id" = "faculty_profiles"."id"
          AND fba."branch_id"::text = (select public.app_current_branch_id())
          AND fba."is_approved" = true
      )
    )
  );

CREATE POLICY "faculty_profiles_insert_policy" ON "faculty_profiles"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "primary_branch_id"::text = (select public.app_current_branch_id())
    )
  );

CREATE POLICY "faculty_profiles_update_policy" ON "faculty_profiles"
  AS PERMISSIVE FOR UPDATE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "primary_branch_id"::text = (select public.app_current_branch_id())
    )
  )
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "primary_branch_id"::text = (select public.app_current_branch_id())
    )
  );

CREATE POLICY "faculty_profiles_delete_policy" ON "faculty_profiles"
  AS PERMISSIVE FOR DELETE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "primary_branch_id"::text = (select public.app_current_branch_id())
    )
  );

-- Faculty Branch Assignments
CREATE POLICY "faculty_branch_assignments_select_policy" ON "faculty_branch_assignments"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
      OR EXISTS (
        SELECT 1
        FROM "faculty_profiles" fp
        WHERE fp."id" = "faculty_branch_assignments"."faculty_profile_id"
          AND (
            fp."user_id"::text = (select public.app_current_user_id())
            OR fp."primary_branch_id"::text = (select public.app_current_branch_id())
          )
      )
    )
  );

CREATE POLICY "faculty_branch_assignments_insert_policy" ON "faculty_branch_assignments"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );

CREATE POLICY "faculty_branch_assignments_update_policy" ON "faculty_branch_assignments"
  AS PERMISSIVE FOR UPDATE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  )
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );

CREATE POLICY "faculty_branch_assignments_delete_policy" ON "faculty_branch_assignments"
  AS PERMISSIVE FOR DELETE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );

-- Batches: visible to SUPER_ADMIN, branch members, and multi-branch approved faculty assigned to that branch
CREATE POLICY "batches_select_policy" ON "batches"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
      OR EXISTS (
        SELECT 1
        FROM "faculty_profiles" fp
        JOIN "faculty_branch_assignments" fba ON fba."faculty_profile_id" = fp."id"
        WHERE fp."tenant_id" = "batches"."tenant_id"
          AND fp."user_id"::text = (select public.app_current_user_id())
          AND fp."is_multi_branch_approved" = true
          AND fba."branch_id" = "batches"."branch_id"
          AND fba."is_approved" = true
      )
    )
  );

CREATE POLICY "batches_insert_policy" ON "batches"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );

CREATE POLICY "batches_update_policy" ON "batches"
  AS PERMISSIVE FOR UPDATE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  )
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );

CREATE POLICY "batches_delete_policy" ON "batches"
  AS PERMISSIVE FOR DELETE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );

-- Batch Enrollments
CREATE POLICY "batch_enrollments_select_policy" ON "batch_enrollments"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
      OR EXISTS (
        SELECT 1
        FROM "batches" b
        JOIN "faculty_profiles" fp ON fp."id" = b."faculty_profile_id"
        WHERE b."id" = "batch_enrollments"."batch_id"
          AND fp."user_id"::text = (select public.app_current_user_id())
      )
    )
  );

CREATE POLICY "batch_enrollments_insert_policy" ON "batch_enrollments"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );

CREATE POLICY "batch_enrollments_update_policy" ON "batch_enrollments"
  AS PERMISSIVE FOR UPDATE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  )
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );

CREATE POLICY "batch_enrollments_delete_policy" ON "batch_enrollments"
  AS PERMISSIVE FOR DELETE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );
