-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('requested', 'assigned', 'on_the_way', 'in_progress', 'completed', 'cancelled');


-- CreateTable
CREATE TABLE "service_categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(60) NOT NULL,
    "name_en" VARCHAR(80) NOT NULL,
    "name_hi" VARCHAR(80) NOT NULL,
    "icon" VARCHAR(16) NOT NULL DEFAULT '🛠️',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "service_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "services" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(80) NOT NULL,
    "category_id" UUID NOT NULL,
    "name_en" VARCHAR(100) NOT NULL,
    "name_hi" VARCHAR(100) NOT NULL,
    "details_en" VARCHAR(400),
    "details_hi" VARCHAR(400),
    "price_paise" INTEGER NOT NULL,
    "minutes" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_providers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "about" VARCHAR(500),
    "phone" VARCHAR(15) NOT NULL,
    "city_id" UUID NOT NULL,
    "address_line" VARCHAR(250) NOT NULL,
    "pincode" CHAR(6) NOT NULL,
    "experience_years" INTEGER NOT NULL DEFAULT 0,
    "status" "VendorStatus" NOT NULL DEFAULT 'pending',
    "status_reason" VARCHAR(255),
    "is_online" BOOLEAN NOT NULL DEFAULT true,
    "id_checked_at" TIMESTAMP(3),
    "rating_sum" INTEGER NOT NULL DEFAULT 0,
    "rating_count" INTEGER NOT NULL DEFAULT 0,
    "jobs_done" INTEGER NOT NULL DEFAULT 0,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_skills" (
    "provider_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,

    CONSTRAINT "provider_skills_pkey" PRIMARY KEY ("provider_id","category_id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "number" SERIAL NOT NULL,
    "request_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "city_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "provider_id" UUID,
    "status" "BookingStatus" NOT NULL DEFAULT 'requested',
    "status_reason" VARCHAR(255),
    "slot_start" TIMESTAMP(3) NOT NULL,
    "slot_end" TIMESTAMP(3) NOT NULL,
    "minutes" INTEGER NOT NULL,
    "payment_method" "PaymentMethod" NOT NULL DEFAULT 'cod',
    "payment_status" "PaymentStatus" NOT NULL DEFAULT 'pending',
    "subtotal_paise" INTEGER NOT NULL,
    "extra_paise" INTEGER NOT NULL DEFAULT 0,
    "extra_note" VARCHAR(200),
    "total_paise" INTEGER NOT NULL,
    "commission_paise" INTEGER NOT NULL,
    "visit_name" VARCHAR(120) NOT NULL,
    "visit_phone" VARCHAR(15) NOT NULL,
    "visit_address" VARCHAR(600) NOT NULL,
    "visit_pincode" CHAR(6) NOT NULL,
    "note" VARCHAR(300),
    "finish_code" CHAR(4) NOT NULL,
    "finish_code_misses" INTEGER NOT NULL DEFAULT 0,
    "rating" INTEGER,
    "comment" VARCHAR(1000),
    "rated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "service_id" UUID,
    "name_en" VARCHAR(100) NOT NULL,
    "name_hi" VARCHAR(100) NOT NULL,
    "price_paise" INTEGER NOT NULL,
    "qty" INTEGER NOT NULL,

    CONSTRAINT "booking_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "status" "BookingStatus" NOT NULL,
    "note" VARCHAR(255),
    "actor_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "service_categories_slug_key" ON "service_categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "services_slug_key" ON "services"("slug");

-- CreateIndex
CREATE INDEX "services_category_id_is_active_idx" ON "services"("category_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "service_providers_user_id_key" ON "service_providers"("user_id");

-- CreateIndex
CREATE INDEX "service_providers_city_id_status_idx" ON "service_providers"("city_id", "status");

-- CreateIndex
CREATE INDEX "service_providers_status_created_at_idx" ON "service_providers"("status", "created_at");

-- CreateIndex
CREATE INDEX "provider_skills_category_id_idx" ON "provider_skills"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_number_key" ON "bookings"("number");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_request_id_key" ON "bookings"("request_id");

-- CreateIndex
CREATE INDEX "bookings_customer_id_created_at_idx" ON "bookings"("customer_id", "created_at");

-- CreateIndex
CREATE INDEX "bookings_provider_id_status_slot_start_idx" ON "bookings"("provider_id", "status", "slot_start");

-- CreateIndex
CREATE INDEX "bookings_city_id_status_slot_start_idx" ON "bookings"("city_id", "status", "slot_start");

-- CreateIndex
CREATE INDEX "bookings_category_id_rated_at_idx" ON "bookings"("category_id", "rated_at");

-- CreateIndex
CREATE INDEX "booking_items_booking_id_idx" ON "booking_items"("booking_id");

-- CreateIndex
CREATE INDEX "booking_events_booking_id_created_at_idx" ON "booking_events"("booking_id", "created_at");

-- AddForeignKey
ALTER TABLE "services" ADD CONSTRAINT "services_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "service_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_providers" ADD CONSTRAINT "service_providers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_providers" ADD CONSTRAINT "service_providers_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_skills" ADD CONSTRAINT "provider_skills_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "service_providers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_skills" ADD CONSTRAINT "provider_skills_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "service_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "service_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "service_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_events" ADD CONSTRAINT "booking_events_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ── Business rules enforced by the database (hand-written) ──
ALTER TABLE "services" ADD CONSTRAINT "services_price_minutes_positive" CHECK ("price_paise" > 0 AND "minutes" > 0);
ALTER TABLE "service_providers" ADD CONSTRAINT "service_providers_pincode_format" CHECK ("pincode" ~ '^[1-9][0-9]{5}$');
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_qty_positive" CHECK ("qty" > 0);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_total_adds_up" CHECK ("total_paise" = "subtotal_paise" + "extra_paise" AND "extra_paise" >= 0 AND "commission_paise" >= 0);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_slot_valid" CHECK ("slot_end" > "slot_start");
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_rating_range" CHECK ("rating" IS NULL OR "rating" BETWEEN 1 AND 5);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_worker_set" CHECK ("provider_id" IS NOT NULL OR "status" IN ('requested', 'cancelled'));

-- Booking numbers start at 100001 (shown as NS100001).
ALTER SEQUENCE "bookings_number_seq" RESTART WITH 100001;
