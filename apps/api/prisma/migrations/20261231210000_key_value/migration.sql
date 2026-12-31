-- Short-lived values (login codes, limits, caches) for servers without Redis.
-- UNLOGGED: faster, and losing them in a crash only means asking for a new code.
CREATE UNLOGGED TABLE "key_values" (
    "key" VARCHAR(200) NOT NULL,
    "value" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3),

    CONSTRAINT "key_values_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "key_values_expires_at_idx" ON "key_values"("expires_at");
