-- Tenant-level encrypted Razorpay gateway configuration
ALTER TABLE "tenants" ADD COLUMN "razorpay_key_id" VARCHAR(80);
ALTER TABLE "tenants" ADD COLUMN "razorpay_key_secret_enc" TEXT;
ALTER TABLE "tenants" ADD COLUMN "razorpay_webhook_secret_enc" TEXT;
ALTER TABLE "tenants" ADD COLUMN "razorpay_account_label" VARCHAR(120);
