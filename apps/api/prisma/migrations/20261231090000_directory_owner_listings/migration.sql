-- Free listings added by shop owners, checked by staff before they are public.
ALTER TYPE "DirectoryStatus" ADD VALUE 'pending';
ALTER TYPE "DirectoryStatus" ADD VALUE 'rejected';

ALTER TABLE "directory_listings"
  ADD COLUMN "submitted_by_id" UUID,
  ADD COLUMN "status_reason" VARCHAR(255),
  ADD COLUMN "reviewed_at" TIMESTAMP(3),
  ALTER COLUMN "lat" DROP NOT NULL,
  ALTER COLUMN "lng" DROP NOT NULL;

CREATE INDEX "directory_listings_submitted_by_id_idx" ON "directory_listings"("submitted_by_id");
ALTER TABLE "directory_listings" ADD CONSTRAINT "directory_listings_submitted_by_id_fkey"
  FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
