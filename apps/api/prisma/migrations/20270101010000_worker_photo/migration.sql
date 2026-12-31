-- The worker's face, shown to customers once staff compared it with the photo ID.
ALTER TABLE "service_providers" ADD COLUMN "photo_file_id" UUID,
ADD COLUMN "photo_checked_at" TIMESTAMP(3);
ALTER TABLE "service_providers" ADD CONSTRAINT "service_providers_photo_file_id_fkey" FOREIGN KEY ("photo_file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;
