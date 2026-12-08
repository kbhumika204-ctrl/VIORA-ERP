-- Center Certificate Templates & Signatures
CREATE TABLE "certificate_template_configs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "course_id" UUID,
  "name" VARCHAR(120) NOT NULL,
  "template_object_key" VARCHAR(500),
  "template_mime_type" VARCHAR(80),
  "template_file_name" VARCHAR(180),
  "signature_object_key" VARCHAR(500),
  "signature_mime_type" VARCHAR(80),
  "signature_file_name" VARCHAR(180),
  "signatory_name" VARCHAR(120),
  "signatory_title" VARCHAR(120),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "uploaded_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "certificate_template_configs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "certificate_template_configs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "certificate_template_configs_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "certificate_template_configs_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "certificate_template_configs_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "certificate_template_configs_branch_id_course_id_key" ON "certificate_template_configs"("branch_id", "course_id");
CREATE UNIQUE INDEX "certificate_template_configs_branch_default_key" ON "certificate_template_configs"("branch_id") WHERE "course_id" IS NULL;
CREATE INDEX "certificate_template_configs_tenant_id_idx" ON "certificate_template_configs"("tenant_id");
CREATE INDEX "certificate_template_configs_branch_id_idx" ON "certificate_template_configs"("branch_id");
CREATE INDEX "certificate_template_configs_course_id_idx" ON "certificate_template_configs"("course_id");

ALTER TABLE "certificates" ADD COLUMN "template_config_id" UUID;
CREATE INDEX "certificates_template_config_id_idx" ON "certificates"("template_config_id");
ALTER TABLE "certificates"
  ADD CONSTRAINT "certificates_template_config_id_fkey"
  FOREIGN KEY ("template_config_id") REFERENCES "certificate_template_configs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Privileges & Row-Level Security (RLS)
REVOKE ALL ON TABLE "certificate_template_configs" FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "certificate_template_configs" TO erp_runtime;
ALTER TABLE "certificate_template_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "certificate_template_configs" FORCE ROW LEVEL SECURITY;

CREATE POLICY "certificate_template_configs_select_policy"
  ON "certificate_template_configs" AS PERMISSIVE FOR SELECT TO erp_runtime
  USING ("tenant_id"::text = (select public.app_current_tenant_id()));

CREATE POLICY "certificate_template_configs_insert_policy"
  ON "certificate_template_configs" AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK ("tenant_id"::text = (select public.app_current_tenant_id()));

CREATE POLICY "certificate_template_configs_update_policy"
  ON "certificate_template_configs" AS PERMISSIVE FOR UPDATE TO erp_runtime
  USING ("tenant_id"::text = (select public.app_current_tenant_id()))
  WITH CHECK ("tenant_id"::text = (select public.app_current_tenant_id()));

CREATE POLICY "certificate_template_configs_delete_policy"
  ON "certificate_template_configs" AS PERMISSIVE FOR DELETE TO erp_runtime
  USING ("tenant_id"::text = (select public.app_current_tenant_id()));
