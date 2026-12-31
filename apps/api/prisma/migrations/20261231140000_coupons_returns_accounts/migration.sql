-- CreateEnum
CREATE TYPE "CouponKind" AS ENUM ('percent', 'flat');

-- CreateEnum
CREATE TYPE "ReturnStatus" AS ENUM ('requested', 'approved', 'rejected', 'cancelled', 'completed');

-- CreateEnum
CREATE TYPE "ReturnReason" AS ENUM ('damaged', 'wrong_item', 'not_as_shown', 'expired', 'changed_mind');

-- CreateEnum
CREATE TYPE "LedgerKind" AS ENUM ('commission', 'coupon', 'refund', 'received', 'paid_out', 'adjustment');

-- AlterTable
ALTER TABLE "categories" ADD COLUMN     "returnable" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "returned_qty" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "coupon_code" VARCHAR(20),
ADD COLUMN     "coupon_id" UUID,
ADD COLUMN     "discount_paise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "refunded_paise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "returned_paise" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "service_providers" ADD COLUMN     "payout_upi" VARCHAR(110);

-- AlterTable
ALTER TABLE "vendors" ADD COLUMN     "payout_upi" VARCHAR(110);

-- CreateTable
CREATE TABLE "coupons" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(20) NOT NULL,
    "title_en" VARCHAR(100) NOT NULL,
    "title_hi" VARCHAR(100) NOT NULL,
    "kind" "CouponKind" NOT NULL,
    "value" INTEGER NOT NULL,
    "max_discount_paise" INTEGER,
    "min_order_paise" INTEGER NOT NULL DEFAULT 0,
    "starts_at" TIMESTAMP(3),
    "ends_at" TIMESTAMP(3),
    "max_uses" INTEGER,
    "per_customer" INTEGER NOT NULL DEFAULT 1,
    "first_order_only" BOOLEAN NOT NULL DEFAULT false,
    "is_public" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "return_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "status" "ReturnStatus" NOT NULL DEFAULT 'requested',
    "reason" "ReturnReason" NOT NULL,
    "note" VARCHAR(300),
    "status_reason" VARCHAR(255),
    "goods_paise" INTEGER NOT NULL,
    "discount_paise" INTEGER NOT NULL DEFAULT 0,
    "refund_paise" INTEGER NOT NULL,
    "code" CHAR(4) NOT NULL,
    "code_misses" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "return_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "return_items" (
    "return_id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "qty" INTEGER NOT NULL,

    CONSTRAINT "return_items_pkey" PRIMARY KEY ("return_id","order_item_id")
);

-- CreateTable
CREATE TABLE "ledger_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "vendor_id" UUID,
    "provider_id" UUID,
    "kind" "LedgerKind" NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "order_id" UUID,
    "booking_id" UUID,
    "reference" VARCHAR(60),
    "note" VARCHAR(200),
    "key" VARCHAR(80) NOT NULL,
    "actor_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "coupons_code_key" ON "coupons"("code");

-- CreateIndex
CREATE INDEX "return_requests_order_id_idx" ON "return_requests"("order_id");

-- CreateIndex
CREATE INDEX "return_requests_vendor_id_status_created_at_idx" ON "return_requests"("vendor_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "return_requests_status_created_at_idx" ON "return_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "return_items_order_item_id_idx" ON "return_items"("order_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_key_key" ON "ledger_entries"("key");

-- CreateIndex
CREATE INDEX "ledger_entries_vendor_id_created_at_idx" ON "ledger_entries"("vendor_id", "created_at");

-- CreateIndex
CREATE INDEX "ledger_entries_provider_id_created_at_idx" ON "ledger_entries"("provider_id", "created_at");

-- CreateIndex
CREATE INDEX "orders_coupon_id_idx" ON "orders"("coupon_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_requests" ADD CONSTRAINT "return_requests_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_items" ADD CONSTRAINT "return_items_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "return_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_items" ADD CONSTRAINT "return_items_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "service_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ── Business rules enforced by the database (hand-written) ──
ALTER TABLE "orders" DROP CONSTRAINT "orders_total_adds_up";
ALTER TABLE "orders" ADD CONSTRAINT "orders_total_adds_up" CHECK (
  "total_paise" = "subtotal_paise" + "delivery_paise" - "discount_paise"
  AND "discount_paise" BETWEEN 0 AND "subtotal_paise"
  AND "returned_paise" BETWEEN 0 AND "subtotal_paise"
  AND "refunded_paise" BETWEEN 0 AND "total_paise"
  AND "commission_paise" >= 0);
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_returned_range" CHECK ("returned_qty" BETWEEN 0 AND "qty");
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_value_valid" CHECK ("value" > 0 AND ("kind" = 'flat' OR "value" <= 90));
ALTER TABLE "return_items" ADD CONSTRAINT "return_items_qty_positive" CHECK ("qty" > 0);
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_one_partner" CHECK (num_nonnulls("vendor_id", "provider_id") = 1);
-- Only one return at a time per order, so the refund of each is worked out from a settled order.
CREATE UNIQUE INDEX "return_requests_one_open" ON "return_requests" ("order_id") WHERE "status" IN ('requested', 'approved');

-- Food and hygiene items go back only when something is wrong with them.
UPDATE "categories" SET "returnable" = false
  WHERE "slug" IN ('grocery', 'fruits-vegetables', 'sweets-snacks', 'beauty');

-- Commission on work already finished.
INSERT INTO "ledger_entries" ("vendor_id", "kind", "amount_paise", "order_id", "key", "created_at")
  SELECT "vendor_id", 'commission', -"commission_paise", "id", 'order:' || "id" || ':commission', COALESCE("delivered_at", "updated_at")
  FROM "orders" WHERE "status" = 'delivered' AND "commission_paise" > 0;
INSERT INTO "ledger_entries" ("provider_id", "kind", "amount_paise", "booking_id", "key", "created_at")
  SELECT "provider_id", 'commission', -"commission_paise", "id", 'booking:' || "id" || ':commission', COALESCE("completed_at", "updated_at")
  FROM "bookings" WHERE "status" = 'completed' AND "commission_paise" > 0;
