-- Password login for staff (scrypt hash, never the password itself)
ALTER TABLE "users" ADD COLUMN "password_hash" VARCHAR(255),
  ADD COLUMN "password_set_at" TIMESTAMP(3);
