-- Register New Inquiry Form Updates: new optional lead profiling and demo tracking fields
ALTER TABLE "inquiries"
  ADD COLUMN "alternate_phone" VARCHAR(32),
  ADD COLUMN "area_locality" VARCHAR(160),
  ADD COLUMN "education_status" VARCHAR(64),
  ADD COLUMN "preferred_batch_timing" VARCHAR(32),
  ADD COLUMN "demo_scheduled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "demo_scheduled_date" DATE;
