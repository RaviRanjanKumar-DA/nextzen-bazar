-- Some sources (OpenStreetMap) give no confidence score; store that as null rather than a made-up number.
ALTER TABLE "directory_listings" ALTER COLUMN "confidence" DROP NOT NULL;
