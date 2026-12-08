-- Phase 5: Finance, Fees, Payments, Receipts, Reversals & Append-Only Paise Ledger

-- 1. Extend InstallmentStatus with PARTIAL
ALTER TYPE "InstallmentStatus" ADD VALUE IF NOT EXISTS 'PARTIAL';

-- 2. New Enums
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CHEQUE', 'BANK_TRANSFER');
CREATE TYPE "PaymentApprovalStatus" AS ENUM ('APPROVED', 'PENDING_APPROVAL', 'REJECTED');
CREATE TYPE "LedgerEntryType" AS ENUM ('FEE_ASSESSED', 'DISCOUNT_APPLIED', 'PAYMENT_CREDIT', 'PAYMENT_REVERSAL', 'FEE_WAIVED');
CREATE TYPE "LedgerDirection" AS ENUM ('DEBIT', 'CREDIT');
CREATE TYPE "ApprovalDecisionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- 3. Add integer paise columns to fee_installments and backfill
ALTER TABLE "fee_installments"
  ADD COLUMN "amount_paise" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "paid_amount_paise" BIGINT NOT NULL DEFAULT 0;

UPDATE "fee_installments"
SET
  "amount_paise" = ROUND("amount" * 100)::BIGINT,
  "paid_amount_paise" = ROUND("paid_amount" * 100)::BIGINT;

ALTER TABLE "fee_installments"
  ADD CONSTRAINT "fee_installments_paise_check"
  CHECK ("amount_paise" >= 0 AND "paid_amount_paise" >= 0 AND "paid_amount_paise" <= "amount_paise");

-- 4. Create fee_payments
CREATE TABLE "fee_payments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "admission_id" UUID NOT NULL,
  "installment_id" UUID NOT NULL,
  "student_user_id" UUID NOT NULL,
  "recorded_by_user_id" UUID NOT NULL,
  "approved_by_user_id" UUID,
  "amount_paise" BIGINT NOT NULL,
  "payment_method" "PaymentMethod" NOT NULL,
  "transaction_reference" VARCHAR(120),
  "payment_date" TIMESTAMPTZ(3) NOT NULL,
  "approval_status" "PaymentApprovalStatus" NOT NULL DEFAULT 'APPROVED',
  "idempotency_key" VARCHAR(120),
  "rejection_reason" VARCHAR(255),
  "notes" TEXT,
  "approved_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "fee_payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fee_payments_positive_paise_check" CHECK ("amount_paise" > 0),
  CONSTRAINT "fee_payments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_payments_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_payments_admission_id_fkey" FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_payments_installment_id_fkey" FOREIGN KEY ("installment_id") REFERENCES "fee_installments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_payments_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_payments_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "fee_payments_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "fee_payments_tenant_id_idempotency_key_key" ON "fee_payments"("tenant_id", "idempotency_key");
CREATE INDEX "fee_payments_tenant_id_idx" ON "fee_payments"("tenant_id");
CREATE INDEX "fee_payments_branch_id_idx" ON "fee_payments"("branch_id");
CREATE INDEX "fee_payments_admission_id_idx" ON "fee_payments"("admission_id");
CREATE INDEX "fee_payments_installment_id_idx" ON "fee_payments"("installment_id");
CREATE INDEX "fee_payments_student_user_id_idx" ON "fee_payments"("student_user_id");
CREATE INDEX "fee_payments_recorded_by_user_id_idx" ON "fee_payments"("recorded_by_user_id");
CREATE INDEX "fee_payments_approved_by_user_id_idx" ON "fee_payments"("approved_by_user_id");
CREATE INDEX "fee_payments_tenant_id_branch_id_payment_date_idx" ON "fee_payments"("tenant_id", "branch_id", "payment_date");

-- 5. Create branch_receipt_sequences
CREATE TABLE "branch_receipt_sequences" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "financial_year" VARCHAR(16) NOT NULL,
  "last_sequence" INTEGER NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "branch_receipt_sequences_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "branch_receipt_sequences_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "branch_receipt_sequences_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "branch_receipt_sequences_tenant_id_branch_id_financial_year_key"
  ON "branch_receipt_sequences"("tenant_id", "branch_id", "financial_year");
CREATE INDEX "branch_receipt_sequences_tenant_id_idx" ON "branch_receipt_sequences"("tenant_id");
CREATE INDEX "branch_receipt_sequences_branch_id_idx" ON "branch_receipt_sequences"("branch_id");

-- 6. Create fee_receipts
CREATE TABLE "fee_receipts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "admission_id" UUID NOT NULL,
  "payment_id" UUID NOT NULL,
  "student_user_id" UUID NOT NULL,
  "issued_by_user_id" UUID NOT NULL,
  "receipt_number" VARCHAR(64) NOT NULL,
  "financial_year" VARCHAR(16) NOT NULL,
  "sequence_number" INTEGER NOT NULL,
  "amount_paise" BIGINT NOT NULL,
  "payment_method" "PaymentMethod" NOT NULL,
  "transaction_reference" VARCHAR(120),
  "issued_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "is_reversed" BOOLEAN NOT NULL DEFAULT false,

  CONSTRAINT "fee_receipts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fee_receipts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_receipts_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_receipts_admission_id_fkey" FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_receipts_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "fee_payments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_receipts_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_receipts_issued_by_user_id_fkey" FOREIGN KEY ("issued_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "fee_receipts_payment_id_key" ON "fee_receipts"("payment_id");
CREATE UNIQUE INDEX "fee_receipts_tenant_id_receipt_number_key" ON "fee_receipts"("tenant_id", "receipt_number");
CREATE INDEX "fee_receipts_tenant_id_idx" ON "fee_receipts"("tenant_id");
CREATE INDEX "fee_receipts_branch_id_idx" ON "fee_receipts"("branch_id");
CREATE INDEX "fee_receipts_admission_id_idx" ON "fee_receipts"("admission_id");
CREATE INDEX "fee_receipts_student_user_id_idx" ON "fee_receipts"("student_user_id");
CREATE INDEX "fee_receipts_issued_by_user_id_idx" ON "fee_receipts"("issued_by_user_id");
CREATE INDEX "fee_receipts_tenant_id_branch_id_financial_year_idx" ON "fee_receipts"("tenant_id", "branch_id", "financial_year");

-- 7. Create payment_reversals
CREATE TABLE "payment_reversals" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "admission_id" UUID NOT NULL,
  "payment_id" UUID NOT NULL,
  "installment_id" UUID NOT NULL,
  "requested_by_user_id" UUID NOT NULL,
  "approved_by_user_id" UUID,
  "amount_paise" BIGINT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "ApprovalDecisionStatus" NOT NULL DEFAULT 'PENDING',
  "rejection_reason" VARCHAR(255),
  "approved_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "payment_reversals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_reversals_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payment_reversals_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payment_reversals_admission_id_fkey" FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payment_reversals_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "fee_payments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payment_reversals_installment_id_fkey" FOREIGN KEY ("installment_id") REFERENCES "fee_installments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payment_reversals_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "payment_reversals_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "payment_reversals_tenant_id_idx" ON "payment_reversals"("tenant_id");
CREATE INDEX "payment_reversals_branch_id_idx" ON "payment_reversals"("branch_id");
CREATE INDEX "payment_reversals_admission_id_idx" ON "payment_reversals"("admission_id");
CREATE INDEX "payment_reversals_payment_id_idx" ON "payment_reversals"("payment_id");
CREATE INDEX "payment_reversals_installment_id_idx" ON "payment_reversals"("installment_id");
CREATE INDEX "payment_reversals_requested_by_user_id_idx" ON "payment_reversals"("requested_by_user_id");
CREATE INDEX "payment_reversals_approved_by_user_id_idx" ON "payment_reversals"("approved_by_user_id");

-- 8. Create discount_approval_requests
CREATE TABLE "discount_approval_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "admission_id" UUID NOT NULL,
  "requested_by_user_id" UUID NOT NULL,
  "approved_by_user_id" UUID,
  "amount_paise" BIGINT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "ApprovalDecisionStatus" NOT NULL DEFAULT 'PENDING',
  "rejection_reason" VARCHAR(255),
  "approved_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "discount_approval_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "discount_approval_requests_positive_paise_check" CHECK ("amount_paise" > 0),
  CONSTRAINT "discount_approval_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "discount_approval_requests_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "discount_approval_requests_admission_id_fkey" FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "discount_approval_requests_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "discount_approval_requests_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "discount_approval_requests_tenant_id_idx" ON "discount_approval_requests"("tenant_id");
CREATE INDEX "discount_approval_requests_branch_id_idx" ON "discount_approval_requests"("branch_id");
CREATE INDEX "discount_approval_requests_admission_id_idx" ON "discount_approval_requests"("admission_id");
CREATE INDEX "discount_approval_requests_requested_by_user_id_idx" ON "discount_approval_requests"("requested_by_user_id");
CREATE INDEX "discount_approval_requests_approved_by_user_id_idx" ON "discount_approval_requests"("approved_by_user_id");

-- 9. Create append-only fee_ledger_entries
CREATE TABLE "fee_ledger_entries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "admission_id" UUID NOT NULL,
  "installment_id" UUID,
  "payment_id" UUID,
  "reversal_id" UUID,
  "discount_request_id" UUID,
  "created_by_user_id" UUID,
  "entry_type" "LedgerEntryType" NOT NULL,
  "direction" "LedgerDirection" NOT NULL,
  "amount_paise" BIGINT NOT NULL,
  "running_balance_paise" BIGINT NOT NULL,
  "description" VARCHAR(255) NOT NULL,
  "reference_code" VARCHAR(80),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "fee_ledger_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fee_ledger_entries_positive_paise_check" CHECK ("amount_paise" >= 0),
  CONSTRAINT "fee_ledger_entries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_ledger_entries_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_ledger_entries_admission_id_fkey" FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fee_ledger_entries_installment_id_fkey" FOREIGN KEY ("installment_id") REFERENCES "fee_installments"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "fee_ledger_entries_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "fee_payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "fee_ledger_entries_reversal_id_fkey" FOREIGN KEY ("reversal_id") REFERENCES "payment_reversals"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "fee_ledger_entries_discount_request_id_fkey" FOREIGN KEY ("discount_request_id") REFERENCES "discount_approval_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "fee_ledger_entries_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "fee_ledger_entries_tenant_id_idx" ON "fee_ledger_entries"("tenant_id");
CREATE INDEX "fee_ledger_entries_branch_id_idx" ON "fee_ledger_entries"("branch_id");
CREATE INDEX "fee_ledger_entries_admission_id_idx" ON "fee_ledger_entries"("admission_id");
CREATE INDEX "fee_ledger_entries_installment_id_idx" ON "fee_ledger_entries"("installment_id");
CREATE INDEX "fee_ledger_entries_payment_id_idx" ON "fee_ledger_entries"("payment_id");
CREATE INDEX "fee_ledger_entries_reversal_id_idx" ON "fee_ledger_entries"("reversal_id");
CREATE INDEX "fee_ledger_entries_discount_request_id_idx" ON "fee_ledger_entries"("discount_request_id");
CREATE INDEX "fee_ledger_entries_created_by_user_id_idx" ON "fee_ledger_entries"("created_by_user_id");
CREATE INDEX "fee_ledger_entries_tenant_id_admission_id_created_at_idx" ON "fee_ledger_entries"("tenant_id", "admission_id", "created_at");

-- 10. Append-only ledger immutability trigger
CREATE OR REPLACE FUNCTION public.prevent_fee_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'fee_ledger_entries is append-only; use reversal entries instead of updating rows';
  END IF;
  IF TG_OP = 'DELETE' AND current_user = 'erp_runtime' THEN
    RAISE EXCEPTION 'fee_ledger_entries is append-only; completed financial history cannot be deleted';
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER "fee_ledger_entries_immutable_trg"
  BEFORE UPDATE OR DELETE ON "fee_ledger_entries"
  FOR EACH ROW EXECUTE FUNCTION public.prevent_fee_ledger_mutation();

-- 11. Privileges & Row-Level Security (RLS)
REVOKE ALL ON TABLE "fee_payments" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE "branch_receipt_sequences" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE "fee_receipts" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE "payment_reversals" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE "discount_approval_requests" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE "fee_ledger_entries" FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE "fee_payments" TO erp_runtime;
GRANT SELECT, INSERT, UPDATE ON TABLE "branch_receipt_sequences" TO erp_runtime;
GRANT SELECT, INSERT, UPDATE ON TABLE "fee_receipts" TO erp_runtime;
GRANT SELECT, INSERT, UPDATE ON TABLE "payment_reversals" TO erp_runtime;
GRANT SELECT, INSERT, UPDATE ON TABLE "discount_approval_requests" TO erp_runtime;
GRANT SELECT, INSERT ON TABLE "fee_ledger_entries" TO erp_runtime;

ALTER TABLE "fee_payments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "fee_payments" FORCE ROW LEVEL SECURITY;
ALTER TABLE "branch_receipt_sequences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "branch_receipt_sequences" FORCE ROW LEVEL SECURITY;
ALTER TABLE "fee_receipts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "fee_receipts" FORCE ROW LEVEL SECURITY;
ALTER TABLE "payment_reversals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payment_reversals" FORCE ROW LEVEL SECURITY;
ALTER TABLE "discount_approval_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "discount_approval_requests" FORCE ROW LEVEL SECURITY;
ALTER TABLE "fee_ledger_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "fee_ledger_entries" FORCE ROW LEVEL SECURITY;

-- Policies for tenant + branch isolation
CREATE POLICY "fee_payments_select_policy" ON "fee_payments"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );
CREATE POLICY "fee_payments_insert_policy" ON "fee_payments"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );
CREATE POLICY "fee_payments_update_policy" ON "fee_payments"
  AS PERMISSIVE FOR UPDATE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  )
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );

CREATE POLICY "branch_receipt_sequences_select_policy" ON "branch_receipt_sequences"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );
CREATE POLICY "branch_receipt_sequences_insert_policy" ON "branch_receipt_sequences"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );
CREATE POLICY "branch_receipt_sequences_update_policy" ON "branch_receipt_sequences"
  AS PERMISSIVE FOR UPDATE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  )
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );

CREATE POLICY "fee_receipts_select_policy" ON "fee_receipts"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );
CREATE POLICY "fee_receipts_insert_policy" ON "fee_receipts"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );
CREATE POLICY "fee_receipts_update_policy" ON "fee_receipts"
  AS PERMISSIVE FOR UPDATE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  )
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );

CREATE POLICY "payment_reversals_select_policy" ON "payment_reversals"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );
CREATE POLICY "payment_reversals_insert_policy" ON "payment_reversals"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );
CREATE POLICY "payment_reversals_update_policy" ON "payment_reversals"
  AS PERMISSIVE FOR UPDATE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  )
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );

CREATE POLICY "discount_approval_requests_select_policy" ON "discount_approval_requests"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );
CREATE POLICY "discount_approval_requests_insert_policy" ON "discount_approval_requests"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );
CREATE POLICY "discount_approval_requests_update_policy" ON "discount_approval_requests"
  AS PERMISSIVE FOR UPDATE TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  )
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );

CREATE POLICY "fee_ledger_entries_select_policy" ON "fee_ledger_entries"
  AS PERMISSIVE FOR SELECT TO erp_runtime
  USING (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );
CREATE POLICY "fee_ledger_entries_insert_policy" ON "fee_ledger_entries"
  AS PERMISSIVE FOR INSERT TO erp_runtime
  WITH CHECK (
    "tenant_id"::text = (select public.app_current_tenant_id())
    AND ((select public.app_current_role()) = 'SUPER_ADMIN' OR "branch_id"::text = (select public.app_current_branch_id()))
  );
