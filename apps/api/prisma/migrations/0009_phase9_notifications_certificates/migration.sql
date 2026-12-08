-- Phase 9: Notifications, Reminders, Delivery Logs, Preferences & Certificate Lifecycle

CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL', 'SMS', 'WHATSAPP');
CREATE TYPE "NotificationType" AS ENUM (
  'FOLLOW_UP_REMINDER',
  'FEE_DUE_REMINDER',
  'ASSIGNMENT_ALERT',
  'TEST_ALERT',
  'CERTIFICATE_ISSUED',
  'SYSTEM_ALERT'
);
CREATE TYPE "NotificationDeliveryStatus" AS ENUM (
  'QUEUED',
  'PROCESSING',
  'SENT',
  'FAILED',
  'SKIPPED_NO_CONSENT',
  'DISABLED_CHANNEL'
);
CREATE TYPE "CertificateStatus" AS ENUM ('PENDING_APPROVAL', 'ISSUED', 'REVOKED');

-- Extend certificates table
ALTER TABLE "certificates"
  ADD COLUMN "approved_by_user_id" UUID,
  ADD COLUMN "revoked_by_user_id" UUID,
  ADD COLUMN "verification_token" UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN "template_key" VARCHAR(32) NOT NULL DEFAULT 'CLASSIC_FOREST',
  ADD COLUMN "status" "CertificateStatus" NOT NULL DEFAULT 'ISSUED',
  ADD COLUMN "approved_at" TIMESTAMPTZ(3),
  ADD COLUMN "revoked_at" TIMESTAMPTZ(3),
  ADD COLUMN "revocation_reason" VARCHAR(500);

CREATE UNIQUE INDEX "certificates_verification_token_key" ON "certificates"("verification_token");
CREATE INDEX "certificates_status_idx" ON "certificates"("status");

ALTER TABLE "certificates"
  ADD CONSTRAINT "certificates_approved_by_user_id_fkey"
    FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "certificates_revoked_by_user_id_fkey"
    FOREIGN KEY ("revoked_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Notifications table
CREATE TABLE "notifications" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID,
  "user_id" UUID NOT NULL,
  "type" "NotificationType" NOT NULL,
  "title" VARCHAR(180) NOT NULL,
  "message" TEXT NOT NULL,
  "action_nav" VARCHAR(48),
  "dedup_key" VARCHAR(160),
  "is_read" BOOLEAN NOT NULL DEFAULT false,
  "read_at" TIMESTAMPTZ(3),
  "metadata" JSONB,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notifications_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "notifications_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "notifications_tenant_id_dedup_key_key" ON "notifications"("tenant_id", "dedup_key");
CREATE INDEX "notifications_tenant_id_user_id_is_read_created_at_idx" ON "notifications"("tenant_id", "user_id", "is_read", "created_at" DESC);
CREATE INDEX "notifications_branch_id_idx" ON "notifications"("branch_id");

-- Notification Delivery Logs table
CREATE TABLE "notification_delivery_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID,
  "notification_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "channel" "NotificationChannel" NOT NULL,
  "status" "NotificationDeliveryStatus" NOT NULL DEFAULT 'QUEUED',
  "recipient_address" VARCHAR(255),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "max_attempts" INTEGER NOT NULL DEFAULT 3,
  "next_retry_at" TIMESTAMPTZ(3),
  "last_error" VARCHAR(500),
  "provider_message_id" VARCHAR(160),
  "sent_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notification_delivery_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_delivery_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "notification_delivery_logs_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "notification_delivery_logs_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "notification_delivery_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "notification_delivery_logs_tenant_id_created_at_idx" ON "notification_delivery_logs"("tenant_id", "created_at" DESC);
CREATE INDEX "notification_delivery_logs_notification_id_idx" ON "notification_delivery_logs"("notification_id");
CREATE INDEX "notification_delivery_logs_user_id_idx" ON "notification_delivery_logs"("user_id");
CREATE INDEX "notification_delivery_logs_status_idx" ON "notification_delivery_logs"("status");

-- Notification Preferences & Consent table
CREATE TABLE "notification_preferences" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "in_app_enabled" BOOLEAN NOT NULL DEFAULT true,
  "email_enabled" BOOLEAN NOT NULL DEFAULT true,
  "email_consent_granted" BOOLEAN NOT NULL DEFAULT true,
  "sms_enabled" BOOLEAN NOT NULL DEFAULT false,
  "whatsapp_enabled" BOOLEAN NOT NULL DEFAULT false,
  "sms_consent_granted" BOOLEAN NOT NULL DEFAULT false,
  "whatsapp_consent_granted" BOOLEAN NOT NULL DEFAULT false,
  "follow_up_reminders" BOOLEAN NOT NULL DEFAULT true,
  "fee_due_reminders" BOOLEAN NOT NULL DEFAULT true,
  "assignment_alerts" BOOLEAN NOT NULL DEFAULT true,
  "test_alerts" BOOLEAN NOT NULL DEFAULT true,
  "certificate_alerts" BOOLEAN NOT NULL DEFAULT true,
  "consent_updated_at" TIMESTAMPTZ(3),
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_preferences_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "notification_preferences_user_id_key" ON "notification_preferences"("user_id");
CREATE INDEX "notification_preferences_tenant_id_idx" ON "notification_preferences"("tenant_id");

-- Privileges & Row-Level Security (RLS) for Phase 9 tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['notifications', 'notification_delivery_logs', 'notification_preferences']
  LOOP
    EXECUTE format('REVOKE ALL ON TABLE %I FROM PUBLIC, anon, authenticated;', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I TO erp_runtime;', tbl);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);

    EXECUTE format(
      'CREATE POLICY "%s_select_policy" ON %I AS PERMISSIVE FOR SELECT TO erp_runtime USING ("tenant_id"::text = (select public.app_current_tenant_id()));',
      tbl, tbl
    );
    EXECUTE format(
      'CREATE POLICY "%s_insert_policy" ON %I AS PERMISSIVE FOR INSERT TO erp_runtime WITH CHECK ("tenant_id"::text = (select public.app_current_tenant_id()));',
      tbl, tbl
    );
    EXECUTE format(
      'CREATE POLICY "%s_update_policy" ON %I AS PERMISSIVE FOR UPDATE TO erp_runtime USING ("tenant_id"::text = (select public.app_current_tenant_id())) WITH CHECK ("tenant_id"::text = (select public.app_current_tenant_id()));',
      tbl, tbl
    );
    EXECUTE format(
      'CREATE POLICY "%s_delete_policy" ON %I AS PERMISSIVE FOR DELETE TO erp_runtime USING ("tenant_id"::text = (select public.app_current_tenant_id()));',
      tbl, tbl
    );
  END LOOP;
END $$;
