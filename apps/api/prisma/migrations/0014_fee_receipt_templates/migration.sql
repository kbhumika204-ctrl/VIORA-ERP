-- Center Fee Receipt Format, Digital Signature & Terms Configuration
CREATE TABLE "fee_receipt_template_configs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "template_object_key" VARCHAR(500),
  "template_mime_type" VARCHAR(80),
  "template_file_name" VARCHAR(180),
  "signature_object_key" VARCHAR(500),
  "signature_mime_type" VARCHAR(80),
  "signature_file_name" VARCHAR(180),
  "signatory_name" VARCHAR(120),
  "signatory_title" VARCHAR(120),
  "terms_and_conditions" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "uploaded_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "fee_receipt_template_configs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fee_receipt_template_configs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_receipt_template_configs_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_receipt_template_configs_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "fee_receipt_template_configs_branch_id_key" ON "fee_receipt_template_configs"("branch_id");
CREATE INDEX "fee_receipt_template_configs_tenant_id_idx" ON "fee_receipt_template_configs"("tenant_id");
CREATE INDEX "fee_receipt_template_configs_branch_id_idx" ON "fee_receipt_template_configs"("branch_id");

-- Privileges & Row-Level Security (RLS)
REVOKE ALL ON TABLE "fee_receipt_template_configs" FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "fee_receipt_template_configs" TO erp_runtime;
ALTER TABLE "fee_receipt_template_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "fee_receipt_template_configs" FORCE ROW LEVEL SECURITY;

CREATE POLICY "fee_receipt_template_configs_select_policy"
  ON "fee_receipt_template_configs" AS PERMISSIVE FOR SELECT TO erp_runtime
  USING ("tenant_id"::text = (select public.app_current_tenant_id()));

CREATE POLICY "fee_receipt_template_configs_insert_policy"
  ON "fee_receipt_template_configs" AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK ("tenant_id"::text = (select public.app_current_tenant_id()));

CREATE POLICY "fee_receipt_template_configs_update_policy"
  ON "fee_receipt_template_configs" AS PERMISSIVE FOR UPDATE TO erp_runtime
  USING ("tenant_id"::text = (select public.app_current_tenant_id()))
  WITH CHECK ("tenant_id"::text = (select public.app_current_tenant_id()));

CREATE POLICY "fee_receipt_template_configs_delete_policy"
  ON "fee_receipt_template_configs" AS PERMISSIVE FOR DELETE TO erp_runtime
  USING ("tenant_id"::text = (select public.app_current_tenant_id()));
