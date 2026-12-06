-- Pack A: 2-step verification for staff accounts
ALTER TABLE "users" ADD COLUMN "totp_secret_enc" VARCHAR(255),
  ADD COLUMN "totp_enabled_at" TIMESTAMP(3),
  ADD COLUMN "totp_recovery" TEXT[] DEFAULT ARRAY[]::TEXT[];
