-- Student portal profile photo and parent/family contact fields
ALTER TABLE "users" ADD COLUMN "father_name" VARCHAR(160);
ALTER TABLE "users" ADD COLUMN "mother_name" VARCHAR(160);
ALTER TABLE "users" ADD COLUMN "parent_phone" VARCHAR(32);
ALTER TABLE "users" ADD COLUMN "photo_object_key" VARCHAR(500);
ALTER TABLE "users" ADD COLUMN "photo_mime_type" VARCHAR(80);
