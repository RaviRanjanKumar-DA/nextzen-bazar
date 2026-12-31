-- Browsers that get alerts: their push address, its keys, language and login.
ALTER TABLE "devices" ALTER COLUMN "push_token" SET DATA TYPE VARCHAR(1024);
ALTER TABLE "devices" ADD COLUMN "push_keys" JSONB,
ADD COLUMN "locale" "Locale" NOT NULL DEFAULT 'hi',
ADD COLUMN "session_id" UUID;
