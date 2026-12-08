-- Phase 4: CRM Inquiries, Follow-Up History, Admissions, Fee Installments & Private Admission Documents + RLS

-- 1. Enums
CREATE TYPE "InquiryStatus" AS ENUM ('NEW', 'CONTACTED', 'INTERESTED', 'CONVERTED', 'LOST');
CREATE TYPE "InquirySource" AS ENUM ('WALK_IN', 'PHONE_CALL', 'WEBSITE', 'WHATSAPP', 'REFERRAL', 'SOCIAL_MEDIA', 'OTHER');
CREATE TYPE "AdmissionStatus" AS ENUM ('PENDING_DOCUMENTS', 'CONFIRMED', 'CANCELLED');
CREATE TYPE "InstallmentStatus" AS ENUM ('PENDING', 'PAID', 'OVERDUE', 'WAIVED');
CREATE TYPE "AdmissionDocumentType" AS ENUM ('ID_PROOF', 'PHOTO', 'EDUCATION_CERTIFICATE', 'ADDRESS_PROOF', 'OTHER');

-- 2. Tables
CREATE TABLE "inquiries" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "interested_course_id" UUID,
  "assigned_counselor_id" UUID,
  "created_by_user_id" UUID,
  "inquiry_number" VARCHAR(48) NOT NULL,
  "student_name" VARCHAR(160) NOT NULL,
  "phone" VARCHAR(32) NOT NULL,
  "normalized_phone" VARCHAR(20) NOT NULL,
  "email" VARCHAR(255),
  "source" "InquirySource" NOT NULL DEFAULT 'WALK_IN',
  "status" "InquiryStatus" NOT NULL DEFAULT 'NEW',
  "inquiry_date" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "next_follow_up_at" TIMESTAMPTZ(3),
  "notes" TEXT,
  "outcome" VARCHAR(255),
  "lost_reason" VARCHAR(255),
  "converted_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "inquiries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "inquiries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "inquiries_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "inquiries_interested_course_id_fkey" FOREIGN KEY ("interested_course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "inquiries_assigned_counselor_id_fkey" FOREIGN KEY ("assigned_counselor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "inquiries_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "inquiries_tenant_id_inquiry_number_key" ON "inquiries"("tenant_id", "inquiry_number");
CREATE UNIQUE INDEX "inquiries_tenant_id_branch_id_normalized_phone_key" ON "inquiries"("tenant_id", "branch_id", "normalized_phone");
CREATE INDEX "inquiries_tenant_id_idx" ON "inquiries"("tenant_id");
CREATE INDEX "inquiries_branch_id_idx" ON "inquiries"("branch_id");
CREATE INDEX "inquiries_interested_course_id_idx" ON "inquiries"("interested_course_id");
CREATE INDEX "inquiries_assigned_counselor_id_idx" ON "inquiries"("assigned_counselor_id");
CREATE INDEX "inquiries_created_by_user_id_idx" ON "inquiries"("created_by_user_id");
CREATE INDEX "inquiries_tenant_id_branch_id_status_idx" ON "inquiries"("tenant_id", "branch_id", "status");
CREATE INDEX "inquiries_tenant_id_branch_id_next_follow_up_at_idx" ON "inquiries"("tenant_id", "branch_id", "next_follow_up_at");

CREATE TABLE "inquiry_follow_ups" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "inquiry_id" UUID NOT NULL,
  "actor_user_id" UUID,
  "action_type" VARCHAR(48) NOT NULL,
  "from_status" "InquiryStatus",
  "to_status" "InquiryStatus",
  "follow_up_at" TIMESTAMPTZ(3),
  "next_follow_up_at" TIMESTAMPTZ(3),
  "notes" TEXT,
  "outcome" VARCHAR(255),
  "is_completed" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "inquiry_follow_ups_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "inquiry_follow_ups_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "inquiry_follow_ups_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "inquiry_follow_ups_inquiry_id_fkey" FOREIGN KEY ("inquiry_id") REFERENCES "inquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "inquiry_follow_ups_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "inquiry_follow_ups_tenant_id_idx" ON "inquiry_follow_ups"("tenant_id");
CREATE INDEX "inquiry_follow_ups_branch_id_idx" ON "inquiry_follow_ups"("branch_id");
CREATE INDEX "inquiry_follow_ups_inquiry_id_created_at_idx" ON "inquiry_follow_ups"("inquiry_id", "created_at" DESC);
CREATE INDEX "inquiry_follow_ups_actor_user_id_idx" ON "inquiry_follow_ups"("actor_user_id");

CREATE TABLE "admissions" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "inquiry_id" UUID,
  "student_user_id" UUID NOT NULL,
  "course_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "batch_enrollment_id" UUID,
  "counselor_user_id" UUID,
  "admission_number" VARCHAR(60) NOT NULL,
  "admission_date" DATE NOT NULL,
  "status" "AdmissionStatus" NOT NULL DEFAULT 'CONFIRMED',
  "student_name" VARCHAR(160) NOT NULL,
  "phone" VARCHAR(32) NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "date_of_birth" DATE,
  "gender" VARCHAR(32),
  "guardian_name" VARCHAR(160),
  "guardian_phone" VARCHAR(32),
  "address" VARCHAR(255),
  "qualification" VARCHAR(120),
  "notes" TEXT,
  "tuition_fee" DECIMAL(12, 2) NOT NULL,
  "registration_fee" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "discount_amount" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "net_fee_total" DECIMAL(12, 2) NOT NULL,
  "upfront_paid" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "installment_count" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "admissions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "admissions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "admissions_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "admissions_inquiry_id_fkey" FOREIGN KEY ("inquiry_id") REFERENCES "inquiries"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "admissions_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "admissions_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "admissions_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "admissions_batch_enrollment_id_fkey" FOREIGN KEY ("batch_enrollment_id") REFERENCES "batch_enrollments"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "admissions_counselor_user_id_fkey" FOREIGN KEY ("counselor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "admissions_inquiry_id_key" ON "admissions"("inquiry_id");
CREATE UNIQUE INDEX "admissions_batch_enrollment_id_key" ON "admissions"("batch_enrollment_id");
CREATE UNIQUE INDEX "admissions_tenant_id_admission_number_key" ON "admissions"("tenant_id", "admission_number");
CREATE INDEX "admissions_tenant_id_idx" ON "admissions"("tenant_id");
CREATE INDEX "admissions_branch_id_idx" ON "admissions"("branch_id");
CREATE INDEX "admissions_student_user_id_idx" ON "admissions"("student_user_id");
CREATE INDEX "admissions_course_id_idx" ON "admissions"("course_id");
CREATE INDEX "admissions_batch_id_idx" ON "admissions"("batch_id");
CREATE INDEX "admissions_counselor_user_id_idx" ON "admissions"("counselor_user_id");
CREATE INDEX "admissions_tenant_id_branch_id_status_idx" ON "admissions"("tenant_id", "branch_id", "status");

CREATE TABLE "fee_installments" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "admission_id" UUID NOT NULL,
  "installment_number" INTEGER NOT NULL,
  "title" VARCHAR(80) NOT NULL,
  "due_date" DATE NOT NULL,
  "amount" DECIMAL(12, 2) NOT NULL,
  "paid_amount" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "status" "InstallmentStatus" NOT NULL DEFAULT 'PENDING',
  "paid_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "fee_installments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fee_installments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_installments_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_installments_admission_id_fkey" FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "fee_installments_admission_id_installment_number_key" ON "fee_installments"("admission_id", "installment_number");
CREATE INDEX "fee_installments_tenant_id_idx" ON "fee_installments"("tenant_id");
CREATE INDEX "fee_installments_branch_id_idx" ON "fee_installments"("branch_id");
CREATE INDEX "fee_installments_admission_id_idx" ON "fee_installments"("admission_id");
CREATE INDEX "fee_installments_tenant_id_branch_id_due_date_idx" ON "fee_installments"("tenant_id", "branch_id", "due_date");

CREATE TABLE "admission_documents" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "admission_id" UUID NOT NULL,
  "uploaded_by_user_id" UUID,
  "document_type" "AdmissionDocumentType" NOT NULL,
  "original_name" VARCHAR(255) NOT NULL,
  "storage_key" VARCHAR(255) NOT NULL,
  "mime_type" VARCHAR(100) NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "sha256" VARCHAR(64) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "admission_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "admission_documents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "admission_documents_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "admission_documents_admission_id_fkey" FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "admission_documents_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "admission_documents_storage_key_key" ON "admission_documents"("storage_key");
CREATE INDEX "admission_documents_tenant_id_idx" ON "admission_documents"("tenant_id");
CREATE INDEX "admission_documents_branch_id_idx" ON "admission_documents"("branch_id");
CREATE INDEX "admission_documents_admission_id_idx" ON "admission_documents"("admission_id");
CREATE INDEX "admission_documents_uploaded_by_user_id_idx" ON "admission_documents"("uploaded_by_user_id");

-- 3. Revoke Data API exposure & Grant erp_runtime privileges
REVOKE ALL ON TABLE "inquiries", "inquiry_follow_ups", "admissions", "fee_installments", "admission_documents" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "inquiries", "inquiry_follow_ups", "admissions", "fee_installments", "admission_documents" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "inquiries", "inquiry_follow_ups", "admissions", "fee_installments", "admission_documents" FROM authenticated;
  END IF;
END
$$;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "inquiries", "inquiry_follow_ups", "admissions", "fee_installments", "admission_documents" TO erp_runtime;

-- 4. Enable & Force Row-Level Security
ALTER TABLE "inquiries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "inquiries" FORCE ROW LEVEL SECURITY;

ALTER TABLE "inquiry_follow_ups" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "inquiry_follow_ups" FORCE ROW LEVEL SECURITY;

ALTER TABLE "admissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "admissions" FORCE ROW LEVEL SECURITY;

ALTER TABLE "fee_installments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "fee_installments" FORCE ROW LEVEL SECURITY;

ALTER TABLE "admission_documents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "admission_documents" FORCE ROW LEVEL SECURITY;

-- 5. RLS Policies (Tenant + Branch scoped, single permissive policy per command)
CREATE POLICY "inquiries_select_policy" ON "inquiries"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );
CREATE POLICY "inquiries_insert_policy" ON "inquiries"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );
CREATE POLICY "inquiries_update_policy" ON "inquiries"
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
CREATE POLICY "inquiries_delete_policy" ON "inquiries"
  AS PERMISSIVE FOR DELETE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );

CREATE POLICY "inquiry_follow_ups_select_policy" ON "inquiry_follow_ups"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );
CREATE POLICY "inquiry_follow_ups_insert_policy" ON "inquiry_follow_ups"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );
CREATE POLICY "inquiry_follow_ups_update_policy" ON "inquiry_follow_ups"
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
CREATE POLICY "inquiry_follow_ups_delete_policy" ON "inquiry_follow_ups"
  AS PERMISSIVE FOR DELETE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );

CREATE POLICY "admissions_select_policy" ON "admissions"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );
CREATE POLICY "admissions_insert_policy" ON "admissions"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );
CREATE POLICY "admissions_update_policy" ON "admissions"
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
CREATE POLICY "admissions_delete_policy" ON "admissions"
  AS PERMISSIVE FOR DELETE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );

CREATE POLICY "fee_installments_select_policy" ON "fee_installments"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );
CREATE POLICY "fee_installments_insert_policy" ON "fee_installments"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );
CREATE POLICY "fee_installments_update_policy" ON "fee_installments"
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
CREATE POLICY "fee_installments_delete_policy" ON "fee_installments"
  AS PERMISSIVE FOR DELETE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );

CREATE POLICY "admission_documents_select_policy" ON "admission_documents"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );
CREATE POLICY "admission_documents_insert_policy" ON "admission_documents"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );
CREATE POLICY "admission_documents_update_policy" ON "admission_documents"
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
CREATE POLICY "admission_documents_delete_policy" ON "admission_documents"
  AS PERMISSIVE FOR DELETE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND (
      (select public.app_current_role()) = 'SUPER_ADMIN'
      OR "branch_id"::text = (select public.app_current_branch_id())
    )
  );
